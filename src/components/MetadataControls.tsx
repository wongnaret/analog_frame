import { BookmarkPlus, CheckCircle2, Layers } from 'lucide-react';
import {
  calculateFilmExposureDelta,
  DEV_PROCESS_PRESETS,
  FILM_STOCK_PRESETS,
  formatPushPullTitleCase,
  inferIsoFromFilmStock,
} from '../core/presets/filmStocks';
import type { GearHistory, PhotoItem, PhotoMetadata } from '../core/types';
import { WatermarkField } from './WatermarkField';

const DEFAULT_SCANNER_PRESETS = ['Noritsu HS-1800', 'Frontier SP-3000', 'Plustek 8200i'];
const PUSH_PULL_OPTIONS = [
  { value: '', label: 'Normal (Box)' },
  { value: '+1', label: 'Push +1 stop' },
  { value: '+2', label: 'Push +2 stops' },
  { value: '+3', label: 'Push +3 stops' },
  { value: '-1', label: 'Pull -1 stop' },
  { value: '-2', label: 'Pull -2 stops' },
];

interface MetadataControlsProps {
  photo: PhotoItem;
  totalPhotos: number;
  gearHistory: GearHistory;
  onUpdateMetadata: (patch: Partial<PhotoMetadata>) => void;
  onChangeWatermarkText: (watermarkText: string) => void;
  onToggleWatermark: () => void;
  onSaveGearToHistory: () => void;
  onApplyGearToAll: () => void;
}

export function MetadataControls({
  photo,
  totalPhotos,
  gearHistory,
  onUpdateMetadata,
  onChangeWatermarkText,
  onToggleWatermark,
  onSaveGearToHistory,
  onApplyGearToAll,
}: MetadataControlsProps) {
  const { metadata, exifDetected } = photo;
  const anyExifFound = Object.values(exifDetected).some(Boolean);
  const scannerSuggestions = Array.from(
    new Set([...(gearHistory.scanners ?? []), ...DEFAULT_SCANNER_PRESETS]),
  ).slice(0, 4);

  const handleFilmChange = (value: string) => {
    const inferred = inferIsoFromFilmStock(value);
    const prevBox = (metadata.boxIso ?? '').trim();
    const shouldSyncShotEi =
      !metadata.iso.trim() || (prevBox !== '' && metadata.iso.trim() === prevBox);

    if (inferred) {
      onUpdateMetadata({
        filmStock: value,
        boxIso: inferred,
        ...(shouldSyncShotEi ? { iso: inferred } : {}),
      });
    } else {
      onUpdateMetadata({ filmStock: value });
    }
  };

  const isDigital = (metadata.mode ?? 'film') === 'digital';
  const exposureDelta = !isDigital
    ? calculateFilmExposureDelta(metadata.boxIso, metadata.iso)
    : null;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <CheckCircle2
            className="h-3.5 w-3.5"
            style={{
              color: anyExifFound
                ? 'var(--accent-amber)'
                : 'var(--text-secondary)',
            }}
          />
          <span
            className="text-xs font-medium"
            style={{ color: 'var(--text-secondary)' }}
          >
            {anyExifFound
              ? 'EXIF detected from file'
              : 'No EXIF found — fill manually'}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onSaveGearToHistory}
            title="Remember current Camera, Lens, Film & Artist"
            className="inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium transition hover:opacity-80"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            <BookmarkPlus className="h-3 w-3" />
            <span>Save Gear</span>
          </button>

          {totalPhotos > 1 && (
            <button
              type="button"
              onClick={onApplyGearToAll}
              className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium transition hover:opacity-80"
              style={{
                backgroundColor: 'var(--accent-amber-soft)',
                color: 'var(--accent-amber)',
              }}
            >
              <Layers className="h-3 w-3" />
              <span>Apply Gear to All</span>
            </button>
          )}
        </div>
      </div>

      <div
        className="flex items-center justify-between gap-2 rounded-lg border px-3 py-2"
        style={{
          backgroundColor: 'var(--bg-elevated)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        <div>
          <span className="block text-[11px] font-semibold uppercase tracking-wider">
            Capture Mode
          </span>
          <span className="text-[10px]" style={{ color: 'var(--text-secondary)' }}>
            {isDigital
              ? 'Digital EXIF (exposure settings, no film/scanner)'
              : 'Film scan (stock, scanner & frame rebates)'}
          </span>
        </div>
        <div
          className="inline-flex rounded-md border p-0.5"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          {(['film', 'digital'] as const).map((modeOption) => {
            const active = (metadata.mode ?? 'film') === modeOption;
            return (
              <button
                key={modeOption}
                type="button"
                onClick={() => onUpdateMetadata({ mode: modeOption })}
                className="rounded px-2.5 py-1 text-[11px] font-semibold capitalize transition"
                style={{
                  backgroundColor: active ? 'var(--accent-amber)' : 'transparent',
                  color: active ? '#0d0d0f' : 'var(--text-secondary)',
                }}
              >
                {modeOption}
              </button>
            );
          })}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1 flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider">
            <span>Camera</span>
            {exifDetected.camera && (
              <span className="font-mono-tech text-[10px]" style={{ color: 'var(--accent-amber)' }}>
                EXIF
              </span>
            )}
          </span>
          <input
            type="text"
            value={metadata.camera}
            onChange={(e) => onUpdateMetadata({ camera: e.target.value })}
            placeholder="e.g. Pentax 17, Leica M6"
            className="w-full rounded-lg border px-3 py-2 text-xs outline-none focus:ring-1"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              borderColor: 'var(--border-subtle)',
            }}
          />
          {gearHistory.cameras.length > 0 && (
            <div className="mt-1.5 flex flex-wrap gap-1">
              {gearHistory.cameras.slice(0, 4).map((cam) => (
                <button
                  key={cam}
                  type="button"
                  onClick={() => onUpdateMetadata({ camera: cam })}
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
          <span className="mb-1 flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider">
            <span>Lens</span>
            {exifDetected.lens && (
              <span className="font-mono-tech text-[10px]" style={{ color: 'var(--accent-amber)' }}>
                EXIF
              </span>
            )}
          </span>
          <input
            type="text"
            value={metadata.lens}
            onChange={(e) => onUpdateMetadata({ lens: e.target.value })}
            placeholder="e.g. 25mm F3.5, 50mm f/1.8"
            className="w-full rounded-lg border px-3 py-2 text-xs outline-none focus:ring-1"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              borderColor: 'var(--border-subtle)',
            }}
          />
          {gearHistory.lenses.length > 0 && (
            <div className="mt-1.5 flex flex-wrap gap-1">
              {gearHistory.lenses.slice(0, 4).map((lens) => (
                <button
                  key={lens}
                  type="button"
                  onClick={() => onUpdateMetadata({ lens })}
                  className="rounded border px-1.5 py-0.5 text-[10px] transition hover:opacity-80"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-secondary)',
                  }}
                >
                  {lens}
                </button>
              ))}
            </div>
          )}
        </label>

        {!isDigital ? (
          <>
            <label className="block sm:col-span-2">
              <span className="mb-1 flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider">
                <span>Scanner</span>
                {exifDetected.scanner && (
                  <span className="font-mono-tech text-[10px]" style={{ color: 'var(--accent-amber)' }}>
                    EXIF
                  </span>
                )}
              </span>
              <input
                type="text"
                value={metadata.scanner ?? ''}
                onChange={(e) => onUpdateMetadata({ scanner: e.target.value })}
                placeholder="e.g. Frontier SP-3000, Noritsu HS-1800"
                className="w-full rounded-lg border px-3 py-2 text-xs outline-none focus:ring-1"
                style={{
                  backgroundColor: 'var(--bg-elevated)',
                  borderColor: 'var(--border-subtle)',
                }}
              />
              <div className="mt-1.5 flex flex-wrap gap-1">
                {scannerSuggestions.map((scanner) => (
                  <button
                    key={scanner}
                    type="button"
                    onClick={() => onUpdateMetadata({ scanner })}
                    className="rounded border px-1.5 py-0.5 text-[10px] transition hover:opacity-80"
                    style={{
                      backgroundColor: 'var(--bg-surface)',
                      borderColor: 'var(--border-subtle)',
                      color: 'var(--text-secondary)',
                    }}
                  >
                    {scanner}
                  </button>
                ))}
              </div>
            </label>

            <div className="sm:col-span-2">
              <span className="mb-1 flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider">
                <span>Film Stock</span>
                {exifDetected.filmStock && (
                  <span className="font-mono-tech text-[10px]" style={{ color: 'var(--accent-amber)' }}>
                    EXIF
                  </span>
                )}
              </span>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <input
                  type="text"
                  value={metadata.filmStock}
                  onChange={(e) => handleFilmChange(e.target.value)}
                  placeholder="e.g. Ilford HP5 Plus 400"
                  className="w-full rounded-lg border px-3 py-2 text-xs outline-none focus:ring-1"
                  style={{
                    backgroundColor: 'var(--bg-elevated)',
                    borderColor: 'var(--border-subtle)',
                  }}
                />
                <select
                  aria-label="Choose preset film stock"
                  value=""
                  onChange={(e) => {
                    if (e.target.value) {
                      const preset = FILM_STOCK_PRESETS.find((f) => f.name === e.target.value);
                      const prevBox = (metadata.boxIso ?? '').trim();
                      const shouldSyncShotEi =
                        !metadata.iso.trim() ||
                        (prevBox !== '' && metadata.iso.trim() === prevBox);
                      onUpdateMetadata({
                        filmStock: e.target.value,
                        boxIso: preset ? preset.defaultIso : metadata.boxIso,
                        iso:
                          preset && shouldSyncShotEi
                            ? preset.defaultIso
                            : metadata.iso,
                      });
                    }
                  }}
                  className="w-full rounded-lg border px-3 py-2 text-xs outline-none"
                  style={{
                    backgroundColor: 'var(--bg-elevated)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-primary)',
                  }}
                >
                  <option value="">Quick pick film stock...</option>
                  {FILM_STOCK_PRESETS.map((film) => (
                    <option key={film.name} value={film.name}>
                      {film.name} ({film.type})
                    </option>
                  ))}
                </select>
              </div>
              {gearHistory.filmStocks.length > 0 && (
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {gearHistory.filmStocks.slice(0, 4).map((stock) => (
                    <button
                      key={stock}
                      type="button"
                      onClick={() => handleFilmChange(stock)}
                      className="rounded border px-1.5 py-0.5 text-[10px] transition hover:opacity-80"
                      style={{
                        backgroundColor: 'var(--bg-surface)',
                        borderColor: 'var(--border-subtle)',
                        color: 'var(--text-secondary)',
                      }}
                    >
                      {stock}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </>
        ) : (
          <div className="grid grid-cols-3 gap-2 sm:col-span-2">
            <label className="block">
              <span className="mb-1 flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider">
                <span>Focal</span>
                {exifDetected.focalLength && (
                  <span className="font-mono-tech text-[10px]" style={{ color: 'var(--accent-amber)' }}>
                    EXIF
                  </span>
                )}
              </span>
              <input
                type="text"
                value={metadata.focalLength}
                onChange={(e) => onUpdateMetadata({ focalLength: e.target.value })}
                placeholder="35mm"
                className="font-mono-tech w-full rounded-lg border px-2.5 py-2 text-xs outline-none focus:ring-1"
                style={{
                  backgroundColor: 'var(--bg-elevated)',
                  borderColor: 'var(--border-subtle)',
                }}
              />
            </label>

            <label className="block">
              <span className="mb-1 flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider">
                <span>Aperture</span>
                {exifDetected.aperture && (
                  <span className="font-mono-tech text-[10px]" style={{ color: 'var(--accent-amber)' }}>
                    EXIF
                  </span>
                )}
              </span>
              <input
                type="text"
                value={metadata.aperture}
                onChange={(e) => onUpdateMetadata({ aperture: e.target.value })}
                placeholder="f/1.4"
                className="font-mono-tech w-full rounded-lg border px-2.5 py-2 text-xs outline-none focus:ring-1"
                style={{
                  backgroundColor: 'var(--bg-elevated)',
                  borderColor: 'var(--border-subtle)',
                }}
              />
            </label>

            <label className="block">
              <span className="mb-1 flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider">
                <span>Shutter</span>
                {exifDetected.shutterSpeed && (
                  <span className="font-mono-tech text-[10px]" style={{ color: 'var(--accent-amber)' }}>
                    EXIF
                  </span>
                )}
              </span>
              <input
                type="text"
                value={metadata.shutterSpeed}
                onChange={(e) => onUpdateMetadata({ shutterSpeed: e.target.value })}
                placeholder="1/500s"
                className="font-mono-tech w-full rounded-lg border px-2.5 py-2 text-xs outline-none focus:ring-1"
                style={{
                  backgroundColor: 'var(--bg-elevated)',
                  borderColor: 'var(--border-subtle)',
                }}
              />
            </label>
          </div>
        )}

        {!isDigital ? (
          <div className="space-y-2 sm:col-span-2">
            <div className="grid grid-cols-3 gap-2">
              <label className="block">
                <span className="mb-1 flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider">
                  <span>Box ISO</span>
                  {exifDetected.boxIso && (
                    <span className="font-mono-tech text-[10px]" style={{ color: 'var(--accent-amber)' }}>
                      EXIF
                    </span>
                  )}
                </span>
                <input
                  type="text"
                  inputMode="numeric"
                  value={metadata.boxIso ?? ''}
                  onChange={(e) => onUpdateMetadata({ boxIso: e.target.value })}
                  placeholder="400"
                  className="font-mono-tech w-full rounded-lg border px-2.5 py-2 text-xs outline-none focus:ring-1"
                  style={{
                    backgroundColor: 'var(--bg-elevated)',
                    borderColor: 'var(--border-subtle)',
                  }}
                />
              </label>

              <label className="block">
                <span className="mb-1 flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider">
                  <span>Shot EI</span>
                  {exifDetected.iso && (
                    <span className="font-mono-tech text-[10px]" style={{ color: 'var(--accent-amber)' }}>
                      EXIF
                    </span>
                  )}
                </span>
                <input
                  type="text"
                  inputMode="numeric"
                  value={metadata.iso}
                  onChange={(e) => onUpdateMetadata({ iso: e.target.value })}
                  placeholder="400"
                  className="font-mono-tech w-full rounded-lg border px-2.5 py-2 text-xs outline-none focus:ring-1"
                  style={{
                    backgroundColor: 'var(--bg-elevated)',
                    borderColor: 'var(--border-subtle)',
                  }}
                />
              </label>

              <label className="block">
                <span className="mb-1 flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider">
                  <span>Push / Pull</span>
                  {exifDetected.pushPull && (
                    <span className="font-mono-tech text-[10px]" style={{ color: 'var(--accent-amber)' }}>
                      EXIF
                    </span>
                  )}
                </span>
                <select
                  aria-label="Push or pull development"
                  value={metadata.pushPull ?? ''}
                  onChange={(e) => onUpdateMetadata({ pushPull: e.target.value })}
                  className="font-mono-tech w-full rounded-lg border px-2 py-2 text-xs outline-none"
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
                  {metadata.pushPull &&
                    !PUSH_PULL_OPTIONS.some((o) => o.value === metadata.pushPull) && (
                      <option value={metadata.pushPull}>
                        {formatPushPullTitleCase(metadata.pushPull)}
                      </option>
                    )}
                </select>
              </label>
            </div>

            {exposureDelta && exposureDelta.stops !== 0 && (
              <div
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-[11px]"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-secondary)',
                }}
              >
                <span>
                  {exposureDelta.summary}
                  {!(metadata.pushPull ?? '') ? ' · Normal dev' : ` · ${formatPushPullTitleCase(metadata.pushPull)}`}
                </span>
                {exposureDelta.suggestedPushPull &&
                  exposureDelta.suggestedPushPull !== (metadata.pushPull ?? '') && (
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateMetadata({ pushPull: exposureDelta.suggestedPushPull })
                      }
                      className="font-mono-tech rounded border px-2 py-0.5 text-[10px] font-semibold transition hover:opacity-85"
                      style={{
                        backgroundColor: 'var(--accent-amber-soft)',
                        borderColor: 'var(--accent-amber)',
                        color: 'var(--accent-amber)',
                      }}
                    >
                      Set {formatPushPullTitleCase(exposureDelta.suggestedPushPull)}
                    </button>
                  )}
              </div>
            )}

            <div className="pt-0.5">
              <div className="mb-1 flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider">
                <span>Dev Process (Optional)</span>
                <div className="flex items-center gap-2">
                  {exifDetected.devProcess && (
                    <span className="font-mono-tech text-[10px]" style={{ color: 'var(--accent-amber)' }}>
                      EXIF
                    </span>
                  )}
                  {metadata.devProcess && (
                    <button
                      type="button"
                      onClick={() => onUpdateMetadata({ devProcess: '' })}
                      className="text-[10px] font-normal normal-case underline"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      Clear
                    </button>
                  )}
                </div>
              </div>
              <input
                type="text"
                value={metadata.devProcess ?? ''}
                onChange={(e) => onUpdateMetadata({ devProcess: e.target.value })}
                placeholder="e.g. ECN-2, C-41, B&W, D-76"
                className="font-mono-tech w-full rounded-lg border px-2.5 py-2 text-xs outline-none focus:ring-1"
                style={{
                  backgroundColor: 'var(--bg-elevated)',
                  borderColor: 'var(--border-subtle)',
                }}
              />
              <div className="mt-1.5 flex flex-wrap gap-1">
                {DEV_PROCESS_PRESETS.map((proc) => {
                  const active = (metadata.devProcess ?? '').toUpperCase() === proc;
                  return (
                    <button
                      key={proc}
                      type="button"
                      onClick={() =>
                        onUpdateMetadata({ devProcess: active ? '' : proc })
                      }
                      className="font-mono-tech rounded border px-2 py-0.5 text-[10px] font-medium transition hover:opacity-85"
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
          </div>
        ) : (
          <label className="block">
            <span className="mb-1 flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider">
              <span>ISO</span>
              {exifDetected.iso && (
                <span className="font-mono-tech text-[10px]" style={{ color: 'var(--accent-amber)' }}>
                  EXIF
                </span>
              )}
            </span>
            <input
              type="text"
              inputMode="numeric"
              value={metadata.iso}
              onChange={(e) => onUpdateMetadata({ iso: e.target.value })}
              placeholder="400"
              className="font-mono-tech w-full rounded-lg border px-3 py-2 text-xs outline-none focus:ring-1"
              style={{
                backgroundColor: 'var(--bg-elevated)',
                borderColor: 'var(--border-subtle)',
              }}
            />
          </label>
        )}

        <label className="block">
          <span className="mb-1 block text-[11px] font-semibold uppercase tracking-wider">
            Shooting Date
          </span>
          <input
            type="date"
            value={metadata.date}
            onChange={(e) => {
              const nextDate = e.target.value;
              onUpdateMetadata({
                date: nextDate,
                exifDateTime: nextDate ? `${nextDate.replace(/-/g, ':')} 12:00:00` : '',
              });
            }}
            className="font-mono-tech w-full rounded-lg border px-3 py-2 text-xs outline-none focus:ring-1"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              borderColor: 'var(--border-subtle)',
            }}
          />
        </label>

        <label className="block">
          <span className="mb-1 block text-[11px] font-semibold uppercase tracking-wider">
            Artist / Credit
          </span>
          <input
            type="text"
            value={metadata.artist}
            onChange={(e) => onUpdateMetadata({ artist: e.target.value })}
            placeholder="Photographer name"
            className="w-full rounded-lg border px-3 py-2 text-xs outline-none focus:ring-1"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              borderColor: 'var(--border-subtle)',
            }}
          />
        </label>

        {!isDigital && (
          <label className="block">
            <span className="mb-1 flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider">
              <span>Frame No.</span>
              {exifDetected.frameNumber && (
                <span className="font-mono-tech text-[10px]" style={{ color: 'var(--accent-amber)' }}>
                  EXIF
                </span>
              )}
            </span>
            <input
              type="text"
              value={metadata.frameNumber}
              onChange={(e) => onUpdateMetadata({ frameNumber: e.target.value })}
              placeholder="01A"
              className="font-mono-tech w-full rounded-lg border px-3 py-2 text-xs outline-none focus:ring-1"
              style={{
                backgroundColor: 'var(--bg-elevated)',
                borderColor: 'var(--border-subtle)',
              }}
            />
          </label>
        )}

        <label className="block sm:col-span-2">
          <span className="mb-1 block text-[11px] font-semibold uppercase tracking-wider">
            Custom Caption
          </span>
          <input
            type="text"
            value={metadata.caption}
            onChange={(e) => onUpdateMetadata({ caption: e.target.value })}
            placeholder="Optional note (enable Caption in Canvas tab)"
            className="w-full rounded-lg border px-3 py-2 text-xs outline-none focus:ring-1"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              borderColor: 'var(--border-subtle)',
            }}
          />
        </label>
      </div>

      <WatermarkField
        watermarkText={photo.settings.watermarkText}
        showWatermark={photo.settings.visibility.showWatermark}
        onChangeWatermarkText={onChangeWatermarkText}
        onToggleWatermark={onToggleWatermark}
      />
    </div>
  );
}
