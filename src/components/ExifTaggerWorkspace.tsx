import {
  AlertTriangle,
  Archive,
  Check,
  CheckCircle2,
  Clock,
  Film,
  FolderOpen,
  Layers,
  Save,
  ShieldCheck,
  Tag,
  Upload,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  formatCompactExifTimestamp,
  shiftIsoDate,
  suggestNextStartTimeForDate,
  type TimeDistributionMode,
} from '../core/exif/fileSystem';
import {
  calculateFilmExposureDelta,
  DEV_PROCESS_PRESETS,
  FILM_STOCK_PRESETS,
  formatFilmExposureDisplay,
  formatPushPullTitleCase,
  inferIsoFromFilmStock,
} from '../core/presets/filmStocks';
import type { useExifTaggerStore } from '../state/useExifTaggerStore';

type ExifTaggerStore = ReturnType<typeof useExifTaggerStore>;

interface ExifTaggerWorkspaceProps {
  tagger: ExifTaggerStore;
  onSendSelectedToFrameStudio: () => Promise<void>;
}

const DEFAULT_SCANNER_PRESETS = [
  'Noritsu HS-1800',
  'Frontier SP-3000',
  'Plustek 8200i',
];

const PUSH_PULL_OPTIONS = [
  { value: '', label: 'Normal (Box)' },
  { value: '+1', label: 'Push +1 stop' },
  { value: '+2', label: 'Push +2 stops' },
  { value: '+3', label: 'Push +3 stops' },
  { value: '-1', label: 'Pull -1 stop' },
  { value: '-2', label: 'Pull -2 stops' },
];

const LENS_BADGE_COLORS = [
  { bg: 'rgba(232, 168, 56, 0.18)', border: '#E8A838', text: '#F4C97A' },
  { bg: 'rgba(99, 184, 106, 0.18)', border: '#63B86A', text: '#9BE0A0' },
  { bg: 'rgba(96, 165, 250, 0.18)', border: '#60A5FA', text: '#93C5FD' },
  { bg: 'rgba(244, 114, 182, 0.18)', border: '#F472B6', text: '#F9A8D4' },
  { bg: 'rgba(192, 132, 252, 0.18)', border: '#C084FC', text: '#D8B4FE' },
];

function getLensBadgeStyle(lens: string, paletteIndexMap: Map<string, number>) {
  const key = lens.trim().toLowerCase();
  const idx = paletteIndexMap.get(key) ?? 0;
  return LENS_BADGE_COLORS[idx % LENS_BADGE_COLORS.length];
}

const STEP_PRESETS = [
  { seconds: 1, label: '+1s' },
  { seconds: 60, label: '+1m' },
  { seconds: 300, label: '+5m' },
] as const;

export function ExifTaggerWorkspace({
  tagger,
  onSendSelectedToFrameStudio,
}: ExifTaggerWorkspaceProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [quickLensInput, setQuickLensInput] = useState('');
  const [includeDateTime, setIncludeDateTime] = useState(true);
  const [timeMode, setTimeMode] = useState<TimeDistributionMode>('step');
  const [stepSeconds, setStepSeconds] = useState<number>(1);
  const [startTimeInput, setStartTimeInput] = useState('12:00:00');
  const [endTimeInput, setEndTimeInput] = useState('13:00:00');
  const [isSendingToStudio, setIsSendingToStudio] = useState(false);

  // Representative item to populate inspector inputs (first selected or first overall)
  const activeItem = tagger.selectedItems[0] ?? tagger.items[0] ?? null;

  const [formDate, setFormDate] = useState('');
  const [formCamera, setFormCamera] = useState('');
  const [formScanner, setFormScanner] = useState('Noritsu HS-1800');
  const [formFilm, setFormFilm] = useState('');
  const [formBoxIso, setFormBoxIso] = useState('');
  const [formIso, setFormIso] = useState('');
  const [formPushPull, setFormPushPull] = useState('');
  const [formDevProcess, setFormDevProcess] = useState('');
  const [formArtist, setFormArtist] = useState('');

  // Compute whether the active lens selection has mixed lenses
  const lensSelectionState = useMemo(() => {
    const targets = tagger.selectedItems.length > 0 ? tagger.selectedItems : tagger.items;
    const distinctSet = new Set<string>();
    let untaggedCount = 0;

    for (const item of targets) {
      const lens = item.metadata.lens.trim();
      if (lens) {
        distinctSet.add(lens);
      } else {
        untaggedCount += 1;
      }
    }

    const distinctLenses = Array.from(distinctSet);
    const isMixed =
      distinctLenses.length > 1 ||
      (distinctLenses.length === 1 && untaggedCount > 0);
    const singleLens = !isMixed && distinctLenses.length === 1 ? distinctLenses[0] : '';

    return {
      isMixed,
      distinctLenses,
      untaggedCount,
      singleLens,
    };
  }, [tagger.selectedItems, tagger.items]);

  useEffect(() => {
    if (!activeItem) return;
    setFormDate(activeItem.metadata.date);
    setFormCamera(activeItem.metadata.camera);
    setFormScanner(activeItem.metadata.scanner || 'Noritsu HS-1800');
    setFormFilm(activeItem.metadata.filmStock);
    setFormBoxIso(activeItem.metadata.boxIso);
    setFormIso(activeItem.metadata.iso);
    setFormPushPull(activeItem.metadata.pushPull);
    setFormDevProcess(activeItem.metadata.devProcess);
    setFormArtist(activeItem.metadata.artist);
  }, [activeItem?.id]);

  // Keep Quick Assign Lens input synced with uniform lens, or blank when mixed
  useEffect(() => {
    if (lensSelectionState.isMixed) {
      setQuickLensInput('');
    } else {
      setQuickLensInput(lensSelectionState.singleLens);
    }
  }, [lensSelectionState.isMixed, lensSelectionState.singleLens, activeItem?.id, tagger.selectedIds]);

  const lensPaletteIndex = useMemo(() => {
    const map = new Map<string, number>();
    tagger.uniqueLensesInFolder.forEach((lens, idx) => {
      map.set(lens.toLowerCase(), idx);
    });
    return map;
  }, [tagger.uniqueLensesInFolder]);

  const lensSuggestions = useMemo(() => {
    return Array.from(
      new Set([
        ...tagger.uniqueLensesInFolder,
        ...(tagger.gearHistory.lenses ?? []),
      ]),
    ).slice(0, 8);
  }, [tagger.uniqueLensesInFolder, tagger.gearHistory.lenses]);

  const scannerSuggestions = useMemo(() => {
    return Array.from(
      new Set([
        ...(tagger.gearHistory.scanners ?? []),
        ...DEFAULT_SCANNER_PRESETS,
      ]),
    ).slice(0, 4);
  }, [tagger.gearHistory.scanners]);

  const untaggedLensCount = useMemo(
    () => tagger.items.filter((i) => !i.metadata.lens.trim()).length,
    [tagger.items],
  );

  const undatedCountInFolder = useMemo(
    () => tagger.items.filter((i) => !i.metadata.date.trim()).length,
    [tagger.items],
  );

  const isMultiDayRoll = tagger.uniqueDatesInFolder.length > 1;

  const dateSelectionState = useMemo(() => {
    const targets = tagger.selectedItems.length > 0 ? tagger.selectedItems : tagger.items;
    const distinctSet = new Set<string>();
    let undatedCount = 0;
    for (const item of targets) {
      const d = item.metadata.date.trim();
      if (d) {
        distinctSet.add(d);
      } else {
        undatedCount += 1;
      }
    }
    const distinctDates = Array.from(distinctSet).sort();
    const isMixed =
      distinctDates.length > 1 ||
      (distinctDates.length === 1 && undatedCount > 0);
    return { isMixed, distinctDates, undatedCount };
  }, [tagger.selectedItems, tagger.items]);

  const exposureDelta = useMemo(
    () => calculateFilmExposureDelta(formBoxIso, formIso),
    [formBoxIso, formIso],
  );

  const suggestedNextTime = useMemo(
    () =>
      suggestNextStartTimeForDate(
        tagger.items,
        tagger.selectedIds,
        formDate,
        stepSeconds,
      ),
    [tagger.items, tagger.selectedIds, formDate, stepSeconds],
  );

  // Auto-advance Start Time when selecting a later batch on the same date so times never collide
  useEffect(() => {
    if (!suggestedNextTime) return;
    setStartTimeInput(suggestedNextTime.startTime);
  }, [suggestedNextTime?.startTime, suggestedNextTime?.sourceIndex]);

  const isBusy = Boolean(tagger.loadProgress || tagger.saveProgress);
  const selectedCount = tagger.selectedIds.size;
  const dirtyCount = tagger.dirtyIds.size;
  const duplicateCount = tagger.duplicateTimestampIds.size;

  const handleApplyLens = (lensValue: string) => {
    const trimmed = lensValue.trim();
    setQuickLensInput(trimmed);
    tagger.applyPatch({ lens: trimmed }, selectedCount > 0 ? 'selected' : 'all');
  };

  const handleApplyRollMetadata = (scope: 'selected' | 'all') => {
    tagger.applyPatch(
      {
        mode: 'film',
        camera: formCamera.trim(),
        scanner: formScanner.trim(),
        filmStock: formFilm.trim(),
        boxIso: formBoxIso.trim(),
        iso: formIso.trim(),
        pushPull: formPushPull,
        devProcess: formDevProcess.trim(),
        artist: formArtist.trim(),
      },
      scope,
    );
    // Protect multi-day rolls: "Apply Roll to All" preserves per-day timestamps
    // when the roll already spans multiple dates. Use "Stamp Time Only" or "Apply to Selected"
    // to stamp specific date/time groups.
    const shouldStampTimestamps =
      includeDateTime &&
      Boolean(formDate.trim()) &&
      !(scope === 'all' && isMultiDayRoll);

    if (shouldStampTimestamps) {
      tagger.applyDistributedTimestamps({
        date: formDate.trim(),
        startTime: startTimeInput,
        endTime: endTimeInput,
        mode: timeMode,
        stepSeconds,
        scope,
      });
    }
  };

  const handleApplyTimeOnly = (scope: 'selected' | 'all') => {
    if (!formDate.trim()) return;
    tagger.applyDistributedTimestamps({
      date: formDate.trim(),
      startTime: startTimeInput,
      endTime: endTimeInput,
      mode: timeMode,
      stepSeconds,
      scope,
    });
  };

  const handleFilmInputChange = (value: string) => {
    setFormFilm(value);
    const inferred = inferIsoFromFilmStock(value);
    if (inferred) {
      const prevBox = formBoxIso.trim();
      const shouldSyncShot = !formIso.trim() || (prevBox !== '' && formIso.trim() === prevBox);
      setFormBoxIso(inferred);
      if (shouldSyncShot) setFormIso(inferred);
    }
  };

  const handleSendToStudio = async () => {
    setIsSendingToStudio(true);
    try {
      await onSendSelectedToFrameStudio();
    } finally {
      setIsSendingToStudio(false);
    }
  };

  // Empty state before opening a folder
  if (tagger.items.length === 0 && !tagger.loadProgress) {
    return (
      <div className="mx-auto flex max-w-2xl flex-col items-center justify-center px-4 py-12 sm:py-20">
        <input
          ref={fileInputRef}
          type="file"
          accept=".jpg,.jpeg,image/jpeg"
          multiple
          className="hidden"
          onChange={(e) => {
            if (e.target.files?.length) {
              void tagger.openFiles(e.target.files);
              e.target.value = '';
            }
          }}
        />

        <div
          className="w-full rounded-2xl border-2 border-dashed p-8 text-center sm:p-12"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <div
            className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-2xl border"
            style={{
              backgroundColor: 'var(--accent-amber-soft)',
              borderColor: 'var(--accent-amber)',
              color: 'var(--accent-amber)',
            }}
          >
            <Tag className="h-6 w-6" />
          </div>

          <h2 className="text-xl font-semibold tracking-tight sm:text-2xl">
            Visual Film EXIF Tagger
          </h2>
          <p
            className="mx-auto mt-2 max-w-md text-sm"
            style={{ color: 'var(--text-secondary)' }}
          >
            Open a folder of 30–70 hi-res JPEG scans, select frames by lens with{' '}
            <span className="font-mono-tech">Shift+Click</span>, and write EXIF
            losslessly back into the original files — no folder splitting needed.
          </p>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            {tagger.supportsFolderPicker && (
              <button
                type="button"
                onClick={() => void tagger.openFolder()}
                className="inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold text-black transition hover:brightness-105 active:scale-[0.98]"
                style={{ backgroundColor: 'var(--accent-amber)' }}
              >
                <FolderOpen className="h-4 w-4" />
                <span>Open Scan Folder</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-medium transition hover:opacity-85"
              style={{
                backgroundColor: tagger.supportsFolderPicker
                  ? 'var(--bg-elevated)'
                  : 'var(--accent-amber)',
                borderColor: 'var(--border-subtle)',
                color: tagger.supportsFolderPicker ? 'var(--text-primary)' : '#000',
              }}
            >
              <Upload className="h-4 w-4" />
              <span>Select JPEG Files</span>
            </button>
          </div>

          {tagger.errorMessage && (
            <p className="mt-4 rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-400">
              {tagger.errorMessage}
            </p>
          )}

          <div
            className="mx-auto mt-6 inline-flex max-w-lg items-center gap-2 rounded-xl border px-3.5 py-2 text-left text-xs"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-secondary)',
            }}
          >
            <ShieldCheck
              className="h-4 w-4 shrink-0"
              style={{ color: 'var(--accent-amber)' }}
            />
            <span>
              <strong style={{ color: 'var(--text-primary)' }}>
                Lossless &amp; 100% On-Device:
              </strong>{' '}
              Injects EXIF headers directly without re-compressing image pixels.
              Chrome/Edge writes directly into your folder; other browsers export
              a ZIP.
            </span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <main className="mx-auto grid max-w-7xl grid-cols-1 gap-6 px-4 pt-4 pb-10 lg:grid-cols-12 lg:pt-6">
      <input
        ref={fileInputRef}
        type="file"
        accept=".jpg,.jpeg,image/jpeg"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files?.length) {
            void tagger.openFiles(e.target.files);
            e.target.value = '';
          }
        }}
      />

      {/* Left Column: Contact Sheet Grid */}
      <section className="space-y-3 lg:col-span-8">
        {/* Top Toolbar */}
        <div
          className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border px-4 py-3"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <FolderOpen
                className="h-4 w-4 shrink-0"
                style={{ color: 'var(--accent-amber)' }}
              />
              <h2 className="truncate text-sm font-semibold">
                {tagger.folderName}
              </h2>
              <span
                className="font-mono-tech rounded px-1.5 py-0.5 text-[10px]"
                style={{
                  backgroundColor: 'var(--bg-elevated)',
                  color: 'var(--text-secondary)',
                }}
              >
                {tagger.items.length} JPEGs
              </span>
              {dirtyCount > 0 && (
                <span
                  className="font-mono-tech rounded px-1.5 py-0.5 text-[10px] font-semibold"
                  style={{
                    backgroundColor: 'var(--accent-amber-soft)',
                    color: 'var(--accent-amber)',
                  }}
                >
                  {dirtyCount} unsaved
                </span>
              )}
              {duplicateCount > 0 && (
                <span
                  title="Some frames share the exact same EXIF timestamp"
                  className="font-mono-tech inline-flex items-center gap-1 rounded border border-amber-500/40 bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-medium text-amber-400"
                >
                  <AlertTriangle className="h-3 w-3" />
                  <span>{duplicateCount} dup time</span>
                </span>
              )}
            </div>
            <p
              className="mt-0.5 text-[11px]"
              style={{ color: 'var(--text-secondary)' }}
            >
              Click to select · <span className="font-mono-tech">Shift+Click</span>{' '}
              range · <span className="font-mono-tech">Ctrl/Cmd+Click</span> toggle
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={tagger.selectAll}
              className="rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition hover:opacity-85"
              style={{
                backgroundColor: 'var(--bg-elevated)',
                borderColor: 'var(--border-subtle)',
              }}
            >
              Select All
            </button>
            <button
              type="button"
              onClick={tagger.clearSelection}
              className="rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition hover:opacity-85"
              style={{
                backgroundColor: 'var(--bg-elevated)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-secondary)',
              }}
            >
              Clear
            </button>
            {tagger.supportsFolderPicker ? (
              <button
                type="button"
                disabled={isBusy}
                onClick={() => void tagger.openFolder()}
                className="rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition hover:opacity-85 disabled:opacity-50"
                style={{
                  backgroundColor: 'var(--bg-elevated)',
                  borderColor: 'var(--border-subtle)',
                }}
              >
                Switch Folder
              </button>
            ) : (
              <button
                type="button"
                disabled={isBusy}
                onClick={() => fileInputRef.current?.click()}
                className="rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition hover:opacity-85 disabled:opacity-50"
                style={{
                  backgroundColor: 'var(--bg-elevated)',
                  borderColor: 'var(--border-subtle)',
                }}
              >
                Change Files
              </button>
            )}
            <button
              type="button"
              disabled={isBusy || isSendingToStudio || tagger.items.length === 0}
              onClick={() => void handleSendToStudio()}
              className="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition hover:opacity-85 disabled:opacity-50"
              style={{
                backgroundColor: 'var(--accent-amber-soft)',
                borderColor: 'var(--accent-amber)',
                color: 'var(--accent-amber)',
              }}
            >
              <Film className="h-3.5 w-3.5" />
              <span>
                {isSendingToStudio
                  ? 'Opening...'
                  : `Open ${selectedCount > 0 ? selectedCount : 1} in Frame Studio`}
              </span>
            </button>
          </div>
        </div>

        {/* Lens Quick-Select Filter Pills */}
        {(tagger.uniqueLensesInFolder.length > 0 || untaggedLensCount > 0) && (
          <div className="flex flex-wrap items-center gap-1.5 px-1">
            <span
              className="text-[10px] font-semibold uppercase tracking-wider"
              style={{ color: 'var(--text-secondary)' }}
            >
              Select by Lens:
            </span>
            {tagger.uniqueLensesInFolder.map((lens) => {
              const count = tagger.items.filter(
                (i) => i.metadata.lens.trim() === lens,
              ).length;
              const badge = getLensBadgeStyle(lens, lensPaletteIndex);
              return (
                <button
                  key={lens}
                  type="button"
                  onClick={() => tagger.selectByLens(lens)}
                  className="font-mono-tech rounded-full border px-2.5 py-0.5 text-[10px] font-medium transition hover:opacity-85"
                  style={{
                    backgroundColor: badge.bg,
                    borderColor: badge.border,
                    color: badge.text,
                  }}
                >
                  {lens} ({count})
                </button>
              );
            })}
            {untaggedLensCount > 0 && (
              <button
                type="button"
                onClick={() => tagger.selectByLens('')}
                className="font-mono-tech rounded-full border px-2.5 py-0.5 text-[10px] transition hover:opacity-85"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-secondary)',
                }}
              >
                No Lens ({untaggedLensCount})
              </button>
            )}
          </div>
        )}

        {/* Multi-Day Date Group Filter Pills */}
        {(tagger.uniqueDatesInFolder.length > 0 || undatedCountInFolder > 0) && (
          <div className="flex flex-wrap items-center gap-1.5 px-1">
            <span
              className="text-[10px] font-semibold uppercase tracking-wider"
              style={{ color: 'var(--text-secondary)' }}
            >
              Select by Date:
            </span>
            {tagger.uniqueDatesInFolder.map((dateStr) => {
              const count = tagger.items.filter(
                (i) => i.metadata.date.trim() === dateStr,
              ).length;
              const shortLabel = dateStr.replace(/^\d{4}-(\d{2})-(\d{2})$/, '$1/$2');
              return (
                <button
                  key={dateStr}
                  type="button"
                  onClick={() => tagger.selectByDate(dateStr)}
                  title={`Select all ${count} frame(s) on ${dateStr}`}
                  className="font-mono-tech rounded-full border px-2.5 py-0.5 text-[10px] font-medium transition hover:opacity-85"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-primary)',
                  }}
                >
                  {shortLabel} ({count})
                </button>
              );
            })}
            {undatedCountInFolder > 0 && (
              <button
                type="button"
                onClick={() => tagger.selectByDate('')}
                className="font-mono-tech rounded-full border px-2.5 py-0.5 text-[10px] transition hover:opacity-85"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-secondary)',
                }}
              >
                No Date ({undatedCountInFolder})
              </button>
            )}
          </div>
        )}

        {/* Loading Progress Bar */}
        {tagger.loadProgress && (
          <div
            className="rounded-xl border p-3"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            <div className="mb-1.5 flex items-center justify-between text-xs">
              <span>Generating 300px thumbnails &amp; reading EXIF...</span>
              <span className="font-mono-tech">
                {tagger.loadProgress.completed} / {tagger.loadProgress.total}
              </span>
            </div>
            <div
              className="h-1.5 w-full overflow-hidden rounded-full"
              style={{ backgroundColor: 'var(--bg-elevated)' }}
            >
              <div
                className="h-full rounded-full transition-all"
                style={{
                  width: `${Math.round(
                    (tagger.loadProgress.completed /
                      Math.max(1, tagger.loadProgress.total)) *
                      100,
                  )}%`,
                  backgroundColor: 'var(--accent-amber)',
                }}
              />
            </div>
          </div>
        )}

        {/* Contact Sheet Grid */}
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5">
          {tagger.items.map((item, idx) => {
            const isSelected = tagger.selectedIds.has(item.id);
            const isDirty = tagger.dirtyIds.has(item.id);
            const isSaved = tagger.savedIds.has(item.id);
            const isDuplicateTime = tagger.duplicateTimestampIds.has(item.id);
            const compactTime = formatCompactExifTimestamp(
              item.metadata.exifDateTime,
              item.metadata.date,
            );
            const lensText = item.metadata.lens.trim();
            const lensStyle = lensText
              ? getLensBadgeStyle(lensText, lensPaletteIndex)
              : null;
            const exposure = formatFilmExposureDisplay(item.metadata);

            return (
              <div
                key={item.id}
                role="button"
                tabIndex={0}
                onClick={(e) => {
                  if (e.shiftKey) {
                    tagger.selectRange(item.id);
                  } else if (e.ctrlKey || e.metaKey) {
                    tagger.toggleSelect(item.id);
                  } else {
                    tagger.selectSingle(item.id);
                  }
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    tagger.toggleSelect(item.id);
                  }
                }}
                className="group relative flex cursor-pointer flex-col overflow-hidden rounded-xl border-2 transition select-none"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: isSelected
                    ? 'var(--accent-amber)'
                    : 'var(--border-subtle)',
                }}
              >
                <div className="relative aspect-[4/3] w-full overflow-hidden bg-black/40">
                  <img
                    src={item.thumbUrl}
                    alt={item.fileName}
                    loading="lazy"
                    decoding="async"
                    className="h-full w-full object-cover"
                  />

                  {/* Top-left Checkbox Toggle */}
                  <button
                    type="button"
                    aria-label={isSelected ? `Deselect ${item.fileName}` : `Select ${item.fileName}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      tagger.toggleSelect(item.id);
                    }}
                    className="absolute left-1.5 top-1.5 flex h-5 w-5 items-center justify-center rounded-md border text-black transition"
                    style={{
                      backgroundColor: isSelected
                        ? 'var(--accent-amber)'
                        : 'rgba(14, 14, 16, 0.72)',
                      borderColor: isSelected
                        ? 'var(--accent-amber)'
                        : 'rgba(255, 255, 255, 0.35)',
                    }}
                  >
                    {isSelected && <Check className="h-3 w-3 stroke-[3]" />}
                  </button>

                  {/* Top-right Frame Index & Dirty/Saved Badge */}
                  <div className="absolute right-1.5 top-1.5 flex items-center gap-1">
                    {isDirty && (
                      <span
                        title="Unsaved EXIF changes"
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ backgroundColor: 'var(--accent-amber)' }}
                      />
                    )}
                    {!isDirty && isSaved && (
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 drop-shadow" />
                    )}
                    <span className="font-mono-tech rounded bg-black/75 px-1.5 py-0.5 text-[9px] font-semibold text-white">
                      #{String(idx + 1).padStart(2, '0')}
                    </span>
                  </div>
                </div>

                <div className="space-y-1 p-2">
                  <div
                    className="font-mono-tech truncate text-[10px]"
                    title={item.fileName}
                    style={{ color: 'var(--text-secondary)' }}
                  >
                    {item.fileName}
                  </div>

                  {lensStyle ? (
                    <div
                      className="font-mono-tech truncate rounded border px-1.5 py-0.5 text-[10px] font-semibold"
                      title={lensText}
                      style={{
                        backgroundColor: lensStyle.bg,
                        borderColor: lensStyle.border,
                        color: lensStyle.text,
                      }}
                    >
                      {lensText}
                    </div>
                  ) : (
                    <div
                      className="font-mono-tech truncate rounded border border-dashed px-1.5 py-0.5 text-[10px]"
                      style={{
                        borderColor: 'var(--border-subtle)',
                        color: 'var(--text-secondary)',
                      }}
                    >
                      No lens
                    </div>
                  )}

                  {compactTime && (
                    <div
                      className="font-mono-tech flex items-center gap-1 truncate text-[10px]"
                      title={
                        isDuplicateTime
                          ? `Duplicate timestamp: ${item.metadata.exifDateTime}`
                          : item.metadata.exifDateTime || item.metadata.date
                      }
                      style={{
                        color: isDuplicateTime
                          ? 'var(--accent-amber)'
                          : 'var(--text-secondary)',
                      }}
                    >
                      <Clock className="h-2.5 w-2.5 shrink-0 opacity-75" />
                      <span className="truncate">{compactTime}</span>
                    </div>
                  )}

                  <div
                    className="truncate text-[10px]"
                    style={{ color: 'var(--text-secondary)' }}
                  >
                    {[
                      item.metadata.camera.trim(),
                      item.metadata.filmStock.trim(),
                      exposure.footerText,
                    ]
                      .filter(Boolean)
                      .join(' · ') || 'No EXIF yet'}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Right Column: Sticky Batch EXIF Inspector */}
      <section className="lg:sticky lg:top-20 lg:col-span-4 lg:self-start">
        <div
          className="space-y-4 rounded-2xl border p-4 sm:p-5"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          {/* Target Banner */}
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-semibold uppercase tracking-wider">
              EXIF Inspector
            </h3>
            <span
              className="font-mono-tech rounded-md px-2 py-0.5 text-[11px] font-semibold"
              style={{
                backgroundColor: 'var(--accent-amber-soft)',
                color: 'var(--accent-amber)',
              }}
            >
              {selectedCount > 0
                ? `${selectedCount} selected`
                : `All ${tagger.items.length} frames`}
            </span>
          </div>

          {/* Quick Lens Assigner (Primary Pain Point!) */}
          <div
            className="space-y-2 rounded-xl border p-3"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              borderColor: lensSelectionState.isMixed
                ? 'var(--accent-amber)'
                : 'var(--border-subtle)',
            }}
          >
            <div className="flex flex-wrap items-center justify-between gap-1.5">
              <span className="text-[11px] font-semibold uppercase tracking-wider">
                Quick Assign Lens ({selectedCount > 0 ? `${selectedCount} selected` : 'All'})
              </span>
              {lensSelectionState.isMixed && (
                <span
                  className="font-mono-tech rounded px-1.5 py-0.5 text-[10px] font-semibold"
                  style={{
                    backgroundColor: 'var(--accent-amber-soft)',
                    color: 'var(--accent-amber)',
                  }}
                  title={`Lenses in selection: ${[
                    ...lensSelectionState.distinctLenses,
                    ...(lensSelectionState.untaggedCount > 0
                      ? [`${lensSelectionState.untaggedCount} untagged`]
                      : []),
                  ].join(', ')}`}
                >
                  Mixed (
                  {lensSelectionState.distinctLenses.length}
                  {lensSelectionState.untaggedCount > 0
                    ? ` + ${lensSelectionState.untaggedCount} empty`
                    : ' lenses'}
                  )
                </span>
              )}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (lensSelectionState.isMixed && !quickLensInput.trim()) return;
                handleApplyLens(quickLensInput);
              }}
              className="flex items-center gap-1.5"
            >
              <input
                type="text"
                value={quickLensInput}
                onChange={(e) => setQuickLensInput(e.target.value)}
                placeholder={
                  lensSelectionState.isMixed
                    ? 'Mixed lenses — type to overwrite all...'
                    : 'e.g. Carl Zeiss Tessar 50mm f/2.8'
                }
                className="w-full rounded-lg border px-2.5 py-1.5 text-xs outline-none focus:ring-1"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-subtle)',
                }}
              />
              <button
                type="submit"
                disabled={lensSelectionState.isMixed && !quickLensInput.trim()}
                className="shrink-0 rounded-lg px-3 py-1.5 text-xs font-semibold text-black transition hover:brightness-105 disabled:opacity-40"
                style={{ backgroundColor: 'var(--accent-amber)' }}
              >
                Set
              </button>
            </form>

            {lensSelectionState.isMixed && (
              <p
                className="text-[10px] leading-snug"
                style={{ color: 'var(--text-secondary)' }}
              >
                Roll updates below preserve each frame&apos;s lens. Click <strong>Set</strong> or a chip to overwrite selected frames.
              </p>
            )}

            {lensSuggestions.length > 0 && (
              <div className="flex flex-wrap gap-1 pt-0.5">
                {lensSuggestions.map((lens) => (
                  <button
                    key={lens}
                    type="button"
                    onClick={() => handleApplyLens(lens)}
                    className="rounded border px-2 py-0.5 text-[10px] font-medium transition hover:opacity-85"
                    style={{
                      backgroundColor: 'var(--bg-surface)',
                      borderColor: 'var(--border-subtle)',
                      color: 'var(--text-primary)',
                    }}
                  >
                    {lens}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Smart Date & Time Section */}
          <div
            className="space-y-2.5 rounded-xl border p-3"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              borderColor: dateSelectionState.isMixed
                ? 'var(--accent-amber)'
                : 'var(--border-subtle)',
            }}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <label className="inline-flex cursor-pointer items-center gap-2 text-[11px] font-semibold uppercase tracking-wider">
                  <input
                    type="checkbox"
                    checked={includeDateTime}
                    onChange={(e) => setIncludeDateTime(e.target.checked)}
                    className="h-3.5 w-3.5 rounded accent-amber-500"
                  />
                  <span>Date &amp; Time</span>
                </label>
                {dateSelectionState.isMixed && (
                  <span
                    className="font-mono-tech rounded px-1.5 py-0.5 text-[10px] font-semibold"
                    style={{
                      backgroundColor: 'var(--accent-amber-soft)',
                      color: 'var(--accent-amber)',
                    }}
                    title={`Dates in selection: ${[
                      ...dateSelectionState.distinctDates,
                      ...(dateSelectionState.undatedCount > 0
                        ? [`${dateSelectionState.undatedCount} undated`]
                        : []),
                    ].join(', ')}`}
                  >
                    Mixed (
                    {dateSelectionState.distinctDates.length}
                    {dateSelectionState.undatedCount > 0
                      ? ` + ${dateSelectionState.undatedCount} empty`
                      : ' days'}
                    )
                  </span>
                )}
              </div>

              {includeDateTime && (
                <div
                  className="inline-flex rounded-md border p-0.5 text-[10px] font-semibold"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-subtle)',
                  }}
                >
                  {(
                    [
                      { id: 'step', label: 'Step' },
                      { id: 'spread', label: 'Spread' },
                    ] as const
                  ).map((opt) => {
                    const active = timeMode === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setTimeMode(opt.id)}
                        className="rounded px-2 py-0.5 transition"
                        style={{
                          backgroundColor: active
                            ? 'var(--accent-amber)'
                            : 'transparent',
                          color: active ? '#000' : 'var(--text-secondary)',
                        }}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {includeDateTime ? (
              <>
                <div className="grid grid-cols-2 gap-2">
                  <label className="block">
                    <span className="mb-1 flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider">
                      <span>Shooting Date</span>
                      {formDate.trim() && (
                        <span className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.preventDefault();
                              setFormDate((prev) => shiftIsoDate(prev, -1));
                            }}
                            title="Previous day (-1d)"
                            className="font-mono-tech rounded border px-1 py-0 text-[9px] font-semibold transition hover:opacity-80"
                            style={{
                              backgroundColor: 'var(--bg-surface)',
                              borderColor: 'var(--border-subtle)',
                              color: 'var(--text-secondary)',
                            }}
                          >
                            -1d
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.preventDefault();
                              setFormDate((prev) => shiftIsoDate(prev, 1));
                            }}
                            title="Next day (+1d)"
                            className="font-mono-tech rounded border px-1 py-0 text-[9px] font-semibold transition hover:opacity-80"
                            style={{
                              backgroundColor: 'var(--bg-surface)',
                              borderColor: 'var(--border-subtle)',
                              color: 'var(--accent-amber)',
                            }}
                          >
                            +1d
                          </button>
                        </span>
                      )}
                    </span>
                    <input
                      type="date"
                      value={formDate}
                      onChange={(e) => setFormDate(e.target.value)}
                      className="font-mono-tech w-full rounded-lg border px-2 py-1.5 text-xs outline-none focus:ring-1"
                      style={{
                        backgroundColor: 'var(--bg-surface)',
                        borderColor: 'var(--border-subtle)',
                      }}
                    />
                  </label>

                  <label className="block">
                    <span className="mb-1 flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider">
                      <span>Start Time</span>
                      <Clock className="h-3 w-3 opacity-60" />
                    </span>
                    <input
                      type="text"
                      value={startTimeInput}
                      onChange={(e) => setStartTimeInput(e.target.value)}
                      placeholder="12:00:00"
                      className="font-mono-tech w-full rounded-lg border px-2 py-1.5 text-xs outline-none focus:ring-1"
                      style={{
                        backgroundColor: 'var(--bg-surface)',
                        borderColor: 'var(--border-subtle)',
                      }}
                    />
                  </label>
                </div>

                {timeMode === 'step' ? (
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1">
                      <span
                        className="text-[10px] uppercase"
                        style={{ color: 'var(--text-secondary)' }}
                      >
                        Step:
                      </span>
                      {STEP_PRESETS.map((preset) => {
                        const active = stepSeconds === preset.seconds;
                        return (
                          <button
                            key={preset.seconds}
                            type="button"
                            onClick={() => setStepSeconds(preset.seconds)}
                            className="font-mono-tech rounded border px-2 py-0.5 text-[10px] font-semibold transition"
                            style={{
                              backgroundColor: active
                                ? 'var(--accent-amber-soft)'
                                : 'var(--bg-surface)',
                              borderColor: active
                                ? 'var(--accent-amber)'
                                : 'var(--border-subtle)',
                              color: active
                                ? 'var(--accent-amber)'
                                : 'var(--text-secondary)',
                            }}
                          >
                            {preset.label}
                          </button>
                        );
                      })}
                    </div>

                    <button
                      type="button"
                      disabled={!formDate.trim()}
                      onClick={() =>
                        handleApplyTimeOnly(selectedCount > 0 ? 'selected' : 'all')
                      }
                      className="font-mono-tech rounded border px-2 py-0.5 text-[10px] font-semibold transition hover:opacity-85 disabled:opacity-40"
                      style={{
                        backgroundColor: 'var(--bg-surface)',
                        borderColor: 'var(--border-subtle)',
                        color: 'var(--text-primary)',
                      }}
                    >
                      Stamp Time Only
                    </button>
                  </div>
                ) : (
                  <div className="flex items-end gap-2">
                    <label className="block flex-1">
                      <span className="mb-1 block text-[10px] font-semibold uppercase tracking-wider">
                        End Time (Evenly Spread)
                      </span>
                      <input
                        type="text"
                        value={endTimeInput}
                        onChange={(e) => setEndTimeInput(e.target.value)}
                        placeholder="13:00:00"
                        className="font-mono-tech w-full rounded-lg border px-2 py-1.5 text-xs outline-none focus:ring-1"
                        style={{
                          backgroundColor: 'var(--bg-surface)',
                          borderColor: 'var(--border-subtle)',
                        }}
                      />
                    </label>
                    <button
                      type="button"
                      disabled={!formDate.trim()}
                      onClick={() =>
                        handleApplyTimeOnly(selectedCount > 0 ? 'selected' : 'all')
                      }
                      className="font-mono-tech shrink-0 rounded-lg border px-2.5 py-1.5 text-[10px] font-semibold transition hover:opacity-85 disabled:opacity-40"
                      style={{
                        backgroundColor: 'var(--bg-surface)',
                        borderColor: 'var(--border-subtle)',
                      }}
                    >
                      Stamp Only
                    </button>
                  </div>
                )}

                {suggestedNextTime && (
                  <div
                    className="font-mono-tech flex items-center justify-between gap-2 text-[10px]"
                    style={{ color: 'var(--text-secondary)' }}
                  >
                    <span>
                      Auto-continues after #{String(suggestedNextTime.sourceIndex + 1).padStart(2, '0')}
                    </span>
                    {startTimeInput !== suggestedNextTime.startTime && (
                      <button
                        type="button"
                        onClick={() =>
                          setStartTimeInput(suggestedNextTime.startTime)
                        }
                        className="underline"
                        style={{ color: 'var(--accent-amber)' }}
                      >
                        Use {suggestedNextTime.startTime}
                      </button>
                    )}
                  </div>
                )}
                {isMultiDayRoll && (
                  <p
                    className="text-[10px] leading-snug"
                    style={{ color: 'var(--text-secondary)' }}
                  >
                    Multi-day roll ({tagger.uniqueDatesInFolder.length} days): <strong>Apply Roll to All</strong> preserves per-day dates. Select a group + <strong>Stamp Time Only</strong> to update a specific day.
                  </p>
                )}
              </>
            ) : (
              <p className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                Existing per-frame dates &amp; times will be preserved when applying
                gear or roll defaults.
              </p>
            )}
          </div>

          {/* Roll Metadata Form */}
          <div className="space-y-3">

            <div className="grid grid-cols-2 gap-2">
              <label className="block">
                <span className="mb-1 block text-[11px] font-semibold uppercase tracking-wider">
                  Camera
                </span>
                <input
                  type="text"
                  value={formCamera}
                  onChange={(e) => setFormCamera(e.target.value)}
                  placeholder="e.g. Praktica FX"
                  className="w-full rounded-lg border px-2.5 py-1.5 text-xs outline-none focus:ring-1"
                  style={{
                    backgroundColor: 'var(--bg-elevated)',
                    borderColor: 'var(--border-subtle)',
                  }}
                />
                {tagger.gearHistory.cameras.length > 0 && (
                  <div className="mt-1 flex flex-wrap gap-1">
                    {tagger.gearHistory.cameras.slice(0, 3).map((cam) => (
                      <button
                        key={cam}
                        type="button"
                        onClick={() => setFormCamera(cam)}
                        className="rounded border px-1.5 py-0.5 text-[10px] transition hover:opacity-80"
                        style={{
                          backgroundColor: 'var(--bg-surface)',
                          borderColor: 'var(--border-subtle)',
                          color: 'var(--text-secondary)',
                        }}
                      >
                        {cam}
                      </button>
                    ))}
                  </div>
                )}
              </label>

              <label className="block">
                <span className="mb-1 block text-[11px] font-semibold uppercase tracking-wider">
                  Scanner
                </span>
                <input
                  type="text"
                  value={formScanner}
                  onChange={(e) => setFormScanner(e.target.value)}
                  placeholder="Noritsu HS-1800"
                  className="w-full rounded-lg border px-2.5 py-1.5 text-xs outline-none focus:ring-1"
                  style={{
                    backgroundColor: 'var(--bg-elevated)',
                    borderColor: 'var(--border-subtle)',
                  }}
                />
                <div className="mt-1 flex flex-wrap gap-1">
                  {scannerSuggestions.slice(0, 2).map((sc) => (
                    <button
                      key={sc}
                      type="button"
                      onClick={() => setFormScanner(sc)}
                      className="rounded border px-1.5 py-0.5 text-[10px] transition hover:opacity-80"
                      style={{
                        backgroundColor: 'var(--bg-surface)',
                        borderColor: 'var(--border-subtle)',
                        color: 'var(--text-secondary)',
                      }}
                    >
                      {sc}
                    </button>
                  ))}
                </div>
              </label>
            </div>

            <div>
              <span className="mb-1 block text-[11px] font-semibold uppercase tracking-wider">
                Film Stock
              </span>
              <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                <input
                  type="text"
                  value={formFilm}
                  onChange={(e) => handleFilmInputChange(e.target.value)}
                  placeholder="e.g. Kodak Vision3 500T AHU"
                  className="w-full rounded-lg border px-2.5 py-1.5 text-xs outline-none focus:ring-1"
                  style={{
                    backgroundColor: 'var(--bg-elevated)',
                    borderColor: 'var(--border-subtle)',
                  }}
                />
                <select
                  aria-label="Quick pick film stock"
                  value=""
                  onChange={(e) => {
                    if (e.target.value) handleFilmInputChange(e.target.value);
                  }}
                  className="w-full rounded-lg border px-2 py-1.5 text-xs outline-none"
                  style={{
                    backgroundColor: 'var(--bg-elevated)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-primary)',
                  }}
                >
                  <option value="">Quick pick film...</option>
                  {FILM_STOCK_PRESETS.map((film) => (
                    <option key={film.name} value={film.name}>
                      {film.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <label className="block">
                <span className="mb-1 block text-[11px] font-semibold uppercase tracking-wider">
                  Box ISO
                </span>
                <input
                  type="text"
                  inputMode="numeric"
                  value={formBoxIso}
                  onChange={(e) => setFormBoxIso(e.target.value)}
                  placeholder="400"
                  className="font-mono-tech w-full rounded-lg border px-2 py-1.5 text-xs outline-none focus:ring-1"
                  style={{
                    backgroundColor: 'var(--bg-elevated)',
                    borderColor: 'var(--border-subtle)',
                  }}
                />
              </label>

              <label className="block">
                <span className="mb-1 block text-[11px] font-semibold uppercase tracking-wider">
                  Shot EI
                </span>
                <input
                  type="text"
                  inputMode="numeric"
                  value={formIso}
                  onChange={(e) => setFormIso(e.target.value)}
                  placeholder="400"
                  className="font-mono-tech w-full rounded-lg border px-2 py-1.5 text-xs outline-none focus:ring-1"
                  style={{
                    backgroundColor: 'var(--bg-elevated)',
                    borderColor: 'var(--border-subtle)',
                  }}
                />
              </label>

              <label className="block">
                <span className="mb-1 block text-[11px] font-semibold uppercase tracking-wider">
                  Push/Pull
                </span>
                <select
                  aria-label="Push or pull process"
                  value={formPushPull}
                  onChange={(e) => setFormPushPull(e.target.value)}
                  className="font-mono-tech w-full rounded-lg border px-1.5 py-1.5 text-xs outline-none"
                  style={{
                    backgroundColor: 'var(--bg-elevated)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-primary)',
                  }}
                >
                  {PUSH_PULL_OPTIONS.map((opt) => (
                    <option key={opt.value || 'normal'} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            {exposureDelta && exposureDelta.stops !== 0 && (
              <div
                className="flex flex-wrap items-center justify-between gap-1 rounded-lg border px-2.5 py-1 text-[10px]"
                style={{
                  backgroundColor: 'var(--bg-elevated)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-secondary)',
                }}
              >
                <span>{exposureDelta.summary}</span>
                {exposureDelta.suggestedPushPull &&
                  exposureDelta.suggestedPushPull !== formPushPull && (
                    <button
                      type="button"
                      onClick={() =>
                        setFormPushPull(exposureDelta.suggestedPushPull)
                      }
                      className="font-mono-tech underline"
                      style={{ color: 'var(--accent-amber)' }}
                    >
                      Set {formatPushPullTitleCase(exposureDelta.suggestedPushPull)}
                    </button>
                  )}
              </div>
            )}

            <div className="grid grid-cols-2 gap-2">
              <div>
                <span className="mb-1 block text-[11px] font-semibold uppercase tracking-wider">
                  Dev Process
                </span>
                <input
                  type="text"
                  value={formDevProcess}
                  onChange={(e) => setFormDevProcess(e.target.value)}
                  placeholder="ECN-2, C-41..."
                  className="font-mono-tech w-full rounded-lg border px-2.5 py-1.5 text-xs outline-none focus:ring-1"
                  style={{
                    backgroundColor: 'var(--bg-elevated)',
                    borderColor: 'var(--border-subtle)',
                  }}
                />
                <div className="mt-1 flex flex-wrap gap-1">
                  {DEV_PROCESS_PRESETS.map((proc) => {
                    const active = formDevProcess.toUpperCase() === proc;
                    return (
                      <button
                        key={proc}
                        type="button"
                        onClick={() => setFormDevProcess(active ? '' : proc)}
                        className="font-mono-tech rounded border px-1.5 py-0.5 text-[10px] transition"
                        style={{
                          backgroundColor: active
                            ? 'var(--accent-amber-soft)'
                            : 'var(--bg-surface)',
                          borderColor: active
                            ? 'var(--accent-amber)'
                            : 'var(--border-subtle)',
                          color: active
                            ? 'var(--accent-amber)'
                            : 'var(--text-secondary)',
                        }}
                      >
                        {proc}
                      </button>
                    );
                  })}
                </div>
              </div>

              <label className="block">
                <span className="mb-1 block text-[11px] font-semibold uppercase tracking-wider">
                  Artist / Credit
                </span>
                <input
                  type="text"
                  value={formArtist}
                  onChange={(e) => setFormArtist(e.target.value)}
                  placeholder="Optional"
                  className="w-full rounded-lg border px-2.5 py-1.5 text-xs outline-none focus:ring-1"
                  style={{
                    backgroundColor: 'var(--bg-elevated)',
                    borderColor: 'var(--border-subtle)',
                  }}
                />
              </label>
            </div>

            {/* Apply Metadata Buttons */}
            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                disabled={selectedCount === 0}
                onClick={() => handleApplyRollMetadata('selected')}
                className="rounded-xl border px-3 py-2 text-xs font-semibold transition hover:opacity-85 disabled:opacity-40"
                style={{
                  backgroundColor: 'var(--bg-elevated)',
                  borderColor: 'var(--border-subtle)',
                }}
              >
                Apply to Selected ({selectedCount})
              </button>
              <button
                type="button"
                onClick={() => handleApplyRollMetadata('all')}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition hover:opacity-85"
                style={{
                  backgroundColor: 'var(--accent-amber-soft)',
                  borderColor: 'var(--accent-amber)',
                  color: 'var(--accent-amber)',
                }}
              >
                <Layers className="h-3.5 w-3.5" />
                <span>Apply Roll to All ({tagger.items.length})</span>
              </button>
            </div>
          </div>

          {/* Save / Write EXIF Action */}
          <div
            className="space-y-2 border-t pt-3"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            <button
              type="button"
              disabled={isBusy || tagger.items.length === 0}
              onClick={() =>
                void tagger.saveChanges(dirtyCount > 0 ? 'dirty' : 'all')
              }
              className="flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold text-black transition hover:brightness-105 active:scale-[0.99] disabled:opacity-50"
              style={{ backgroundColor: 'var(--accent-amber)' }}
            >
              {tagger.canWriteInPlace ? (
                <Save className="h-4 w-4" />
              ) : (
                <Archive className="h-4 w-4" />
              )}
              <span>
                {tagger.saveProgress
                  ? `Writing ${tagger.saveProgress.completed} / ${tagger.saveProgress.total}...`
                  : tagger.canWriteInPlace
                    ? dirtyCount > 0
                      ? `Write EXIF to Folder (${dirtyCount} modified)`
                      : `Write EXIF to All (${tagger.items.length} JPEGs)`
                    : `Download Tagged ZIP (${dirtyCount > 0 ? dirtyCount : tagger.items.length} JPEGs)`}
              </span>
            </button>

            {tagger.saveProgress && (
              <div
                className="h-1.5 w-full overflow-hidden rounded-full"
                style={{ backgroundColor: 'var(--bg-elevated)' }}
              >
                <div
                  className="h-full rounded-full transition-all"
                  style={{
                    width: `${Math.round(
                      (tagger.saveProgress.completed /
                        Math.max(1, tagger.saveProgress.total)) *
                        100,
                    )}%`,
                    backgroundColor: 'var(--accent-amber)',
                  }}
                />
              </div>
            )}

            {tagger.errorMessage && (
              <p className="rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-400">
                {tagger.errorMessage}
              </p>
            )}

            {tagger.statusMessage && (
              <p
                className="font-mono-tech rounded-lg border px-3 py-2 text-center text-[11px]"
                style={{
                  backgroundColor: 'var(--bg-elevated)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-secondary)',
                }}
              >
                {tagger.statusMessage}
              </p>
            )}
          </div>
        </div>
      </section>
    </main>
  );
}
