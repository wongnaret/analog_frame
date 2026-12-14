import { zipSync } from 'fflate';
import { triggerBlobDownload } from '../export/exporter';
import type { PhotoMetadata } from '../types';
import { writeExifToJpegBlob } from './writer';

export interface FileSystemWritableFileStreamLike {
  write: (data: Blob | BufferSource | string) => Promise<void>;
  close: () => Promise<void>;
}

export interface FileSystemFileHandleLike {
  kind: 'file';
  name: string;
  getFile: () => Promise<File>;
  createWritable: () => Promise<FileSystemWritableFileStreamLike>;
}

export interface FileSystemDirectoryHandleLike {
  kind: 'directory';
  name: string;
  values: () => AsyncIterable<FileSystemFileHandleLike | { kind: 'directory'; name: string }>;
}

export interface TaggerFileSource {
  name: string;
  handle: FileSystemFileHandleLike | null;
  file: File | null;
}

const JPEG_EXT_REGEX = /\.jpe?g$/i;

export function isJpegFileName(name: string): boolean {
  return JPEG_EXT_REGEX.test(name.trim());
}

export function supportsDirectoryPicker(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof (window as unknown as { showDirectoryPicker?: unknown })
      .showDirectoryPicker === 'function'
  );
}

const naturalCollator = new Intl.Collator(undefined, {
  numeric: true,
  sensitivity: 'base',
});

export function compareFileNamesNaturally(a: string, b: string): number {
  return naturalCollator.compare(a, b);
}

export async function pickJpegFolder(): Promise<{
  folderName: string;
  entries: TaggerFileSource[];
} | null> {
  if (!supportsDirectoryPicker()) {
    throw new Error(
      'Direct folder access requires Chrome or Edge on desktop. Use "Select JPEG Files" instead.',
    );
  }

  const picker = (
    window as unknown as {
      showDirectoryPicker: (options?: {
        mode?: 'read' | 'readwrite';
      }) => Promise<FileSystemDirectoryHandleLike>;
    }
  ).showDirectoryPicker;

  try {
    const dirHandle = await picker({ mode: 'readwrite' });
    const entries: TaggerFileSource[] = [];

    for await (const entry of dirHandle.values()) {
      if (entry.kind === 'file' && isJpegFileName(entry.name)) {
        entries.push({
          name: entry.name,
          handle: entry,
          file: null,
        });
      }
    }

    entries.sort((a, b) => compareFileNamesNaturally(a.name, b.name));
    return {
      folderName: dirHandle.name,
      entries,
    };
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') {
      return null;
    }
    throw error;
  }
}

export async function generateThumbnailUrl(
  file: File,
  maxWidth = 300,
): Promise<{ thumbUrl: string; width: number; height: number }> {
  // Fast native browser decode+resize path (avoids holding 24MP bitmaps in RAM)
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file, {
        resizeWidth: maxWidth,
        resizeQuality: 'medium',
      });
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, bitmap.width);
      canvas.height = Math.max(1, bitmap.height);
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(bitmap, 0, 0);
      }
      const width = bitmap.width;
      const height = bitmap.height;
      bitmap.close();

      const thumbBlob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, 'image/jpeg', 0.76),
      );
      if (thumbBlob) {
        return {
          thumbUrl: URL.createObjectURL(thumbBlob),
          width,
          height,
        };
      }
    } catch {
      // Fall back to standard Image element decoding
    }
  }

  const rawUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Failed to decode JPEG thumbnail'));
      el.src = rawUrl;
    });

    const scale = Math.min(1, maxWidth / Math.max(1, img.naturalWidth));
    const width = Math.max(1, Math.round(img.naturalWidth * scale));
    const height = Math.max(1, Math.round(img.naturalHeight * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.drawImage(img, 0, 0, width, height);
    }

    const thumbBlob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/jpeg', 0.76),
    );
    if (!thumbBlob) {
      return { thumbUrl: rawUrl, width: img.naturalWidth, height: img.naturalHeight };
    }

    URL.revokeObjectURL(rawUrl);
    return {
      thumbUrl: URL.createObjectURL(thumbBlob),
      width: img.naturalWidth,
      height: img.naturalHeight,
    };
  } catch (error) {
    URL.revokeObjectURL(rawUrl);
    throw error;
  }
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export type TimeDistributionMode = 'step' | 'spread';

function parseTimeToSeconds(timeStr: string): number {
  const clean = timeStr.trim() || '12:00:00';
  const match = clean.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
  if (!match) return 12 * 3600;
  const hh = Math.max(0, Math.min(23, Number(match[1])));
  const mm = Math.max(0, Math.min(59, Number(match[2])));
  const ss = Math.max(0, Math.min(59, Number(match[3] ?? 0)));
  return hh * 3600 + mm * 60 + ss;
}

export function formatSecondsToTime(totalSeconds: number): string {
  const normalized = ((Math.round(totalSeconds) % 86400) + 86400) % 86400;
  const hh = Math.floor(normalized / 3600);
  const mm = Math.floor((normalized % 3600) / 60);
  const ss = normalized % 60;
  return `${pad2(hh)}:${pad2(mm)}:${pad2(ss)}`;
}

/**
 * Computes sequential wall-clock EXIF timestamps (+offsetSeconds) without UTC shift,
 * matching fix_exif.ps1 (+1s per frame so photo libraries preserve exact roll order).
 */
export function buildSequentialExifTimestamp(
  dateStr: string,
  startTimeStr: string,
  offsetSeconds: number,
): { date: string; exifDateTime: string } | null {
  const dateMatch = dateStr.trim().match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (!dateMatch) return null;

  const startSec = parseTimeToSeconds(startTimeStr);
  const hh = Math.floor(startSec / 3600);
  const mm = Math.floor((startSec % 3600) / 60);
  const ss = startSec % 60;

  const base = new Date(
    Number(dateMatch[1]),
    Number(dateMatch[2]) - 1,
    Number(dateMatch[3]),
    hh,
    mm,
    ss + Math.max(0, Math.round(offsetSeconds)),
  );

  if (Number.isNaN(base.getTime())) return null;

  const y = base.getFullYear();
  const m = pad2(base.getMonth() + 1);
  const d = pad2(base.getDate());
  const outH = pad2(base.getHours());
  const outM = pad2(base.getMinutes());
  const outS = pad2(base.getSeconds());

  return {
    date: `${y}-${m}-${d}`,
    exifDateTime: `${y}:${m}:${d} ${outH}:${outM}:${outS}`,
  };
}

/**
 * Distributes unique, strictly increasing EXIF timestamps across `count` frames
 * either by fixed `stepSeconds` (+1s, +1m, +5m) or evenly spread between `startTime` and `endTime`.
 */
export function buildDistributedExifTimestamps(params: {
  date: string;
  startTime: string;
  endTime?: string;
  mode: TimeDistributionMode;
  stepSeconds: number;
  count: number;
}): Array<{ date: string; exifDateTime: string }> {
  const { date, startTime, endTime, mode, count } = params;
  const safeStep = Math.max(1, Math.round(params.stepSeconds || 1));
  if (count <= 0) return [];

  const offsets: number[] = [];

  if (mode === 'spread' && count > 1 && endTime?.trim()) {
    const startSec = parseTimeToSeconds(startTime);
    const endSec = parseTimeToSeconds(endTime);
    const span = endSec - startSec;
    if (span > 0) {
      let prev = -1;
      for (let i = 0; i < count; i++) {
        const ideal = Math.round((span * i) / (count - 1));
        const nextOffset = i === 0 ? 0 : Math.max(prev + 1, ideal);
        offsets.push(nextOffset);
        prev = nextOffset;
      }
    }
  }

  if (offsets.length === 0) {
    for (let i = 0; i < count; i++) {
      offsets.push(i * safeStep);
    }
  }

  const results: Array<{ date: string; exifDateTime: string }> = [];
  for (const offset of offsets) {
    const stamped = buildSequentialExifTimestamp(date, startTime, offset);
    if (!stamped) return [];
    results.push(stamped);
  }
  return results;
}

/**
 * Finds the next non-colliding start time on `targetDate` continuing after the latest
 * earlier frame on the same date, preventing duplicate timestamps across batches.
 */
export function suggestNextStartTimeForDate(
  items: Array<{ id: string; metadata: { date: string; exifDateTime: string } }>,
  selectedIds: Set<string>,
  targetDate: string,
  stepSeconds: number,
): { startTime: string; sourceIndex: number } | null {
  const cleanDate = targetDate.trim();
  if (!cleanDate) return null;

  const firstSelectedIdx =
    selectedIds.size > 0
      ? items.findIndex((item) => selectedIds.has(item.id))
      : -1;
  const searchEnd = firstSelectedIdx > 0 ? firstSelectedIdx : items.length;

  let latestSec = -1;
  let sourceIndex = -1;

  for (let i = 0; i < searchEnd; i++) {
    const item = items[i];
    if (selectedIds.has(item.id)) continue;
    const exifDt = item.metadata.exifDateTime.trim();
    const match = exifDt.match(/^(\d{4}):(\d{2}):(\d{2})\s+(\d{2}):(\d{2}):(\d{2})$/);
    if (!match) continue;
    const itemDate = `${match[1]}-${match[2]}-${match[3]}`;
    if (itemDate !== cleanDate) continue;

    const sec = Number(match[4]) * 3600 + Number(match[5]) * 60 + Number(match[6]);
    if (sec >= latestSec) {
      latestSec = sec;
      sourceIndex = i;
    }
  }

  if (latestSec < 0 || sourceIndex < 0) return null;
  const safeStep = Math.max(1, Math.round(stepSeconds || 1));
  return {
    startTime: formatSecondsToTime(latestSec + safeStep),
    sourceIndex,
  };
}

export function detectDuplicateTimestampIds(
  items: Array<{ id: string; metadata: { exifDateTime: string } }>,
): Set<string> {
  const byStamp = new Map<string, string[]>();
  for (const item of items) {
    const dt = item.metadata.exifDateTime.trim();
    if (!dt) continue;
    const list = byStamp.get(dt) ?? [];
    list.push(item.id);
    byStamp.set(dt, list);
  }
  const dupes = new Set<string>();
  for (const ids of byStamp.values()) {
    if (ids.length > 1) {
      for (const id of ids) dupes.add(id);
    }
  }
  return dupes;
}

export function shiftIsoDate(dateStr: string, deltaDays: number): string {
  const match = dateStr.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return dateStr;
  const dt = new Date(
    Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]) + deltaDays),
  );
  if (Number.isNaN(dt.getTime())) return dateStr;
  return `${dt.getUTCFullYear()}-${pad2(dt.getUTCMonth() + 1)}-${pad2(dt.getUTCDate())}`;
}

export function formatCompactExifTimestamp(
  exifDateTime: string,
  dateFallback: string,
): string {
  const match = exifDateTime
    .trim()
    .match(/^\d{4}:(\d{2}):(\d{2})\s+(\d{2}:\d{2}:\d{2})$/);
  if (match) {
    return `${match[1]}/${match[2]} ${match[3]}`;
  }
  const dateMatch = dateFallback.trim().match(/^\d{4}-(\d{2})-(\d{2})$/);
  if (dateMatch) {
    return `${dateMatch[1]}/${dateMatch[2]}`;
  }
  return '';
}

export async function writeTaggedJpegInPlace(
  handle: FileSystemFileHandleLike,
  metadata: PhotoMetadata,
): Promise<void> {
  const originalFile = await handle.getFile();
  const taggedBlob = await writeExifToJpegBlob(originalFile, metadata, {
    preserveExistingExif: true,
    softwareMode: 'scanner',
  });
  const writable = await handle.createWritable();
  try {
    await writable.write(taggedBlob);
  } finally {
    await writable.close();
  }
}

export async function exportTaggedJpegsAsZip(
  items: Array<{
    fileName: string;
    handle: FileSystemFileHandleLike | null;
    file: File | null;
    metadata: PhotoMetadata;
  }>,
  folderName: string,
  onProgress?: (completed: number, total: number) => void,
): Promise<void> {
  const entries: Record<string, Uint8Array> = {};
  const usedNames = new Map<string, number>();

  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    const sourceFile = item.handle ? await item.handle.getFile() : item.file;
    if (!sourceFile) {
      onProgress?.(i + 1, items.length);
      continue;
    }

    const taggedBlob = await writeExifToJpegBlob(sourceFile, item.metadata, {
      preserveExistingExif: true,
      softwareMode: 'scanner',
    });
    const bytes = new Uint8Array(await taggedBlob.arrayBuffer());

    let name = item.fileName;
    const count = usedNames.get(name) ?? 0;
    usedNames.set(name, count + 1);
    if (count > 0) {
      name = name.replace(/(\.[^.]+)$/, `_${count + 1}$1`);
    }

    entries[name] = bytes;
    onProgress?.(i + 1, items.length);
  }

  const zipBytes = zipSync(entries, { level: 0 });
  const zipBlob = new Blob([zipBytes], { type: 'application/zip' });
  const safeFolder =
    folderName
      .trim()
      .replace(/[^a-zA-Z0-9_-]+/g, '_')
      .replace(/^_+|_+$/g, '') || 'exif_tagged';
  triggerBlobDownload(zipBlob, `${safeFolder}_exif.zip`);
}
