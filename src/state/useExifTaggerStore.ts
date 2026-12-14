import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  buildDistributedExifTimestamps,
  compareFileNamesNaturally,
  detectDuplicateTimestampIds,
  exportTaggedJpegsAsZip,
  generateThumbnailUrl,
  isJpegFileName,
  pickJpegFolder,
  supportsDirectoryPicker,
  writeTaggedJpegInPlace,
  type FileSystemFileHandleLike,
  type TaggerFileSource,
  type TimeDistributionMode,
} from '../core/exif/fileSystem';
import { DEFAULT_SCANNER } from '../core/exif/parser';
import { readExifFromFile } from '../core/exif/reader';
import { inferIsoFromFilmStock } from '../core/presets/filmStocks';
import {
  loadGearHistory,
  recordMetadataInGearHistory,
} from '../core/presets/gearStorage';
import type { ExifDetectedFlags, GearHistory, PhotoMetadata } from '../core/types';

export interface TaggerItem {
  id: string;
  fileName: string;
  fileSize: number;
  thumbUrl: string;
  handle: FileSystemFileHandleLike | null;
  file: File | null;
  metadata: PhotoMetadata;
  exifDetected: ExifDetectedFlags;
}

const LOAD_CONCURRENCY = 4;

function createId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `tag_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

export function useExifTaggerStore() {
  const [folderName, setFolderName] = useState<string>('');
  const [items, setItems] = useState<TaggerItem[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [lastClickedId, setLastClickedId] = useState<string | null>(null);
  const [dirtyIds, setDirtyIds] = useState<Set<string>>(new Set());
  const [savedIds, setSavedIds] = useState<Set<string>>(new Set());
  const [loadProgress, setLoadProgress] = useState<{
    completed: number;
    total: number;
  } | null>(null);
  const [saveProgress, setSaveProgress] = useState<{
    completed: number;
    total: number;
  } | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [gearHistory, setGearHistory] = useState<GearHistory>(() =>
    loadGearHistory(),
  );

  const itemsRef = useRef<TaggerItem[]>(items);
  itemsRef.current = items;

  const revokeAllThumbs = useCallback((list: TaggerItem[]) => {
    for (const item of list) {
      if (item.thumbUrl) {
        URL.revokeObjectURL(item.thumbUrl);
      }
    }
  }, []);

  useEffect(() => {
    return () => {
      revokeAllThumbs(itemsRef.current);
    };
  }, [revokeAllThumbs]);

  const loadSources = useCallback(
    async (nextFolderName: string, sources: TaggerFileSource[]) => {
      setErrorMessage(null);
      setStatusMessage(null);

      if (sources.length === 0) {
        setErrorMessage('No JPEG (.jpg / .jpeg) files found in the selected folder.');
        return;
      }

      revokeAllThumbs(itemsRef.current);
      setFolderName(nextFolderName);
      setItems([]);
      setSelectedIds(new Set());
      setLastClickedId(null);
      setDirtyIds(new Set());
      setSavedIds(new Set());
      setLoadProgress({ completed: 0, total: sources.length });

      const loaded: TaggerItem[] = new Array(sources.length);
      let completedCount = 0;

      for (let start = 0; start < sources.length; start += LOAD_CONCURRENCY) {
        const slice = sources.slice(start, start + LOAD_CONCURRENCY);
        await Promise.all(
          slice.map(async (src, offset) => {
            const index = start + offset;
            try {
              const file = src.handle ? await src.handle.getFile() : src.file;
              if (!file) return;

              const [exif, thumb] = await Promise.all([
                readExifFromFile(file),
                generateThumbnailUrl(file, 300),
              ]);

              const isFilm = exif.metadata.mode === 'film';
              const inferredStockIso = isFilm
                ? inferIsoFromFilmStock(exif.metadata.filmStock)
                : null;
              const iso = exif.metadata.iso || inferredStockIso || '';
              const boxIso =
                exif.metadata.boxIso ||
                (isFilm ? inferredStockIso || iso : '');

              loaded[index] = {
                id: createId(),
                fileName: src.name,
                fileSize: file.size,
                thumbUrl: thumb.thumbUrl,
                handle: src.handle,
                file: src.handle ? null : file,
                exifDetected: exif.detected,
                metadata: {
                  ...exif.metadata,
                  scanner: exif.metadata.scanner || (isFilm ? DEFAULT_SCANNER : ''),
                  boxIso,
                  iso,
                },
              };
            } catch {
              // Skip unreadable file
            } finally {
              completedCount += 1;
              setLoadProgress({ completed: completedCount, total: sources.length });
            }
          }),
        );

        const readySoFar = loaded.filter((item): item is TaggerItem => Boolean(item));
        setItems(readySoFar);
      }

      const finalItems = loaded.filter((item): item is TaggerItem => Boolean(item));
      setItems(finalItems);
      setLoadProgress(null);

      if (finalItems.length > 0) {
        setSelectedIds(new Set([finalItems[0].id]));
        setLastClickedId(finalItems[0].id);
        setStatusMessage(`Loaded ${finalItems.length} JPEG(s) from ${nextFolderName}`);
        setGearHistory((prev) => {
          let next = prev;
          for (const item of finalItems) {
            next = recordMetadataInGearHistory(next, item.metadata);
          }
          return next;
        });
      }
    },
    [revokeAllThumbs],
  );

  const openFolder = useCallback(async () => {
    setErrorMessage(null);
    try {
      const picked = await pickJpegFolder();
      if (!picked) return;
      await loadSources(picked.folderName, picked.entries);
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : 'Failed to open folder',
      );
    }
  }, [loadSources]);

  const openFiles = useCallback(
    async (fileList: FileList | File[]) => {
      const arr = Array.from(fileList)
        .filter((f) => isJpegFileName(f.name) || f.type === 'image/jpeg')
        .sort((a, b) => compareFileNamesNaturally(a.name, b.name));

      const sources: TaggerFileSource[] = arr.map((file) => ({
        name: file.name,
        handle: null,
        file,
      }));
      await loadSources('Selected JPEGs', sources);
    },
    [loadSources],
  );

  const selectSingle = useCallback((id: string) => {
    setSelectedIds(new Set([id]));
    setLastClickedId(id);
  }, []);

  const toggleSelect = useCallback((id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
    setLastClickedId(id);
  }, []);

  const selectRange = useCallback(
    (targetId: string) => {
      const list = itemsRef.current;
      const targetIdx = list.findIndex((item) => item.id === targetId);
      if (targetIdx === -1) return;

      const anchorIdx = lastClickedId
        ? list.findIndex((item) => item.id === lastClickedId)
        : targetIdx;
      const start = Math.min(anchorIdx === -1 ? targetIdx : anchorIdx, targetIdx);
      const end = Math.max(anchorIdx === -1 ? targetIdx : anchorIdx, targetIdx);

      setSelectedIds((prev) => {
        const next = new Set(prev);
        for (let i = start; i <= end; i++) {
          next.add(list[i].id);
        }
        return next;
      });
      setLastClickedId(targetId);
    },
    [lastClickedId],
  );

  const selectAll = useCallback(() => {
    setSelectedIds(new Set(itemsRef.current.map((item) => item.id)));
  }, []);

  const clearSelection = useCallback(() => {
    setSelectedIds(new Set());
  }, []);

  const selectByLens = useCallback((lens: string) => {
    const clean = lens.trim().toLowerCase();
    const matched = itemsRef.current
      .filter((item) => item.metadata.lens.trim().toLowerCase() === clean)
      .map((item) => item.id);
    setSelectedIds(new Set(matched));
  }, []);

  const selectByDate = useCallback((date: string) => {
    const clean = date.trim();
    const matched = itemsRef.current
      .filter((item) => item.metadata.date.trim() === clean)
      .map((item) => item.id);
    setSelectedIds(new Set(matched));
  }, []);

  const applyPatch = useCallback(
    (patch: Partial<PhotoMetadata>, scope: 'selected' | 'all' = 'selected') => {
      const targetIds =
        scope === 'all'
          ? new Set(itemsRef.current.map((i) => i.id))
          : selectedIds;
      if (targetIds.size === 0) return;

      setItems((prev) =>
        prev.map((item) =>
          targetIds.has(item.id)
            ? {
                ...item,
                metadata: { ...item.metadata, ...patch },
              }
            : item,
        ),
      );
      setDirtyIds((prev) => {
        const next = new Set(prev);
        for (const id of targetIds) next.add(id);
        return next;
      });
      setSavedIds((prev) => {
        const next = new Set(prev);
        for (const id of targetIds) next.delete(id);
        return next;
      });
    },
    [selectedIds],
  );

  const applyDistributedTimestamps = useCallback(
    (params: {
      date: string;
      startTime: string;
      endTime?: string;
      mode: TimeDistributionMode;
      stepSeconds: number;
      scope: 'selected' | 'all';
    }) => {
      const list = itemsRef.current;
      const targetList =
        params.scope === 'all'
          ? list
          : list.filter((item) => selectedIds.has(item.id));
      if (targetList.length === 0) return;

      const stamps = buildDistributedExifTimestamps({
        date: params.date,
        startTime: params.startTime,
        endTime: params.endTime,
        mode: params.mode,
        stepSeconds: params.stepSeconds,
        count: targetList.length,
      });
      if (stamps.length !== targetList.length) return;

      const stampById = new Map<string, { date: string; exifDateTime: string }>();
      targetList.forEach((item, idx) => {
        stampById.set(item.id, stamps[idx]);
      });

      setItems((prev) =>
        prev.map((item) => {
          const stamped = stampById.get(item.id);
          if (!stamped) return item;
          return {
            ...item,
            metadata: {
              ...item.metadata,
              date: stamped.date,
              exifDateTime: stamped.exifDateTime,
            },
          };
        }),
      );

      setDirtyIds((prev) => {
        const next = new Set(prev);
        for (const id of stampById.keys()) next.add(id);
        return next;
      });
      setSavedIds((prev) => {
        const next = new Set(prev);
        for (const id of stampById.keys()) next.delete(id);
        return next;
      });

      const firstTime = stamps[0]?.exifDateTime.split(' ')[1] ?? '';
      const lastTime = stamps[stamps.length - 1]?.exifDateTime.split(' ')[1] ?? '';
      setStatusMessage(
        targetList.length === 1
          ? `Stamped ${params.date} ${firstTime} on 1 frame`
          : `Stamped ${params.date} (${firstTime} → ${lastTime}) across ${targetList.length} frames`,
      );
    },
    [selectedIds],
  );

  const canWriteInPlace = useMemo(
    () => items.length > 0 && items.every((item) => item.handle !== null),
    [items],
  );

  const saveChanges = useCallback(
    async (scope: 'dirty' | 'all' = 'dirty') => {
      const list = itemsRef.current;
      const targets =
        scope === 'all'
          ? list
          : list.filter((item) => dirtyIds.has(item.id));

      if (targets.length === 0) {
        setStatusMessage('No modified frames to write.');
        return;
      }

      setErrorMessage(null);
      setSaveProgress({ completed: 0, total: targets.length });

      try {
        if (canWriteInPlace) {
          const nextSaved = new Set(savedIds);
          const nextDirty = new Set(dirtyIds);
          let failedCount = 0;

          for (let i = 0; i < targets.length; i++) {
            const item = targets[i];
            if (!item.handle) continue;
            try {
              await writeTaggedJpegInPlace(item.handle, item.metadata);
              nextSaved.add(item.id);
              nextDirty.delete(item.id);
            } catch {
              failedCount += 1;
            }
            setSaveProgress({ completed: i + 1, total: targets.length });
          }

          setSavedIds(nextSaved);
          setDirtyIds(nextDirty);
          setStatusMessage(
            failedCount === 0
              ? `Losslessly wrote EXIF to ${targets.length} JPEG(s) in "${folderName}"`
              : `Wrote ${targets.length - failedCount}/${targets.length} JPEG(s) (${failedCount} failed)`,
          );
        } else {
          await exportTaggedJpegsAsZip(targets, folderName, (completed, total) => {
            setSaveProgress({ completed, total });
          });
          setSavedIds((prev) => {
            const next = new Set(prev);
            for (const item of targets) next.add(item.id);
            return next;
          });
          setDirtyIds((prev) => {
            const next = new Set(prev);
            for (const item of targets) next.delete(item.id);
            return next;
          });
          setStatusMessage(
            `Exported ${targets.length} EXIF-tagged JPEG(s) to ZIP`,
          );
        }

        // Persist newly entered cameras/lenses/scanners/films into gear history
        setGearHistory((prev) => {
          let next = prev;
          for (const item of targets) {
            next = recordMetadataInGearHistory(next, item.metadata);
          }
          return next;
        });
      } catch (error) {
        setErrorMessage(
          error instanceof Error ? error.message : 'Failed to write EXIF',
        );
      } finally {
        setSaveProgress(null);
      }
    },
    [canWriteInPlace, dirtyIds, folderName, savedIds],
  );

  const resolveSelectedFiles = useCallback(async (): Promise<File[]> => {
    const list = itemsRef.current;
    const targets =
      selectedIds.size > 0
        ? list.filter((item) => selectedIds.has(item.id))
        : list.slice(0, 1);

    const files: File[] = [];
    for (const item of targets) {
      if (item.handle) {
        files.push(await item.handle.getFile());
      } else if (item.file) {
        files.push(item.file);
      }
    }
    return files;
  }, [selectedIds]);

  const selectedItems = useMemo(
    () => items.filter((item) => selectedIds.has(item.id)),
    [items, selectedIds],
  );

  const uniqueLensesInFolder = useMemo(() => {
    const set = new Set<string>();
    for (const item of items) {
      const l = item.metadata.lens.trim();
      if (l) set.add(l);
    }
    return Array.from(set);
  }, [items]);

  const uniqueDatesInFolder = useMemo(() => {
    const set = new Set<string>();
    for (const item of items) {
      const d = item.metadata.date.trim();
      if (d) set.add(d);
    }
    return Array.from(set).sort();
  }, [items]);

  const duplicateTimestampIds = useMemo(
    () => detectDuplicateTimestampIds(items),
    [items],
  );

  return {
    folderName,
    items,
    selectedIds,
    selectedItems,
    dirtyIds,
    savedIds,
    loadProgress,
    saveProgress,
    statusMessage,
    errorMessage,
    gearHistory,
    canWriteInPlace,
    supportsFolderPicker: supportsDirectoryPicker(),
    uniqueLensesInFolder,
    uniqueDatesInFolder,
    duplicateTimestampIds,
    openFolder,
    openFiles,
    selectSingle,
    toggleSelect,
    selectRange,
    selectAll,
    clearSelection,
    selectByLens,
    selectByDate,
    applyPatch,
    applyDistributedTimestamps,
    saveChanges,
    resolveSelectedFiles,
  };
}
