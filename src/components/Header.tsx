import { Coffee, Film, Moon, Plus, Sun, Tag } from 'lucide-react';
import { useRef } from 'react';
import { trackSupportCoffeeClick } from '../core/analytics/ga4';

const COFFEE_DONATION_URL = (import.meta.env.VITE_COFFEE_URL ?? '').trim();

export type AppMode = 'frame' | 'exif';

interface HeaderProps {
  appMode: AppMode;
  onChangeAppMode: (mode: AppMode) => void;
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  onAddFiles: (files: FileList) => void;
}

export function Header({
  appMode,
  onChangeAppMode,
  theme,
  onToggleTheme,
  onAddFiles,
}: HeaderProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  return (
    <header
      className="sticky top-0 z-30 border-b backdrop-blur-md"
      style={{
        backgroundColor: 'color-mix(in srgb, var(--bg-app) 88%, transparent)',
        borderColor: 'var(--border-subtle)',
      }}
    >
      <div className="mx-auto flex h-14 max-w-7xl items-center justify-between px-4">
        <div className="flex items-center gap-2.5">
          <div
            className="flex h-8 w-8 items-center justify-center rounded-lg border"
            style={{
              backgroundColor: 'var(--accent-amber-soft)',
              borderColor: 'var(--accent-amber)',
              color: 'var(--accent-amber)',
            }}
          >
            <Film className="h-4 w-4" />
          </div>
          <div>
            <h1 className="text-sm font-semibold tracking-wider uppercase">
              Analog Frame
            </h1>
            <p
              className="font-mono-tech hidden text-[10px] md:block"
              style={{ color: 'var(--text-secondary)' }}
            >
              IG FILM FRAMING · CLIENT-SIDE
            </p>
          </div>
        </div>

        {/* Mode Switcher: Frame Studio | EXIF Tagger */}
        <div
          className="inline-flex rounded-xl border p-0.5"
          style={{
            backgroundColor: 'var(--bg-elevated)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          {(
            [
              { id: 'frame', label: 'Frame Studio', short: 'Frame', icon: Film },
              { id: 'exif', label: 'EXIF Tagger', short: 'EXIF', icon: Tag },
            ] as const
          ).map(({ id, label, short, icon: Icon }) => {
            const active = appMode === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => onChangeAppMode(id)}
                className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold transition"
                style={{
                  backgroundColor: active ? 'var(--bg-surface)' : 'transparent',
                  color: active ? 'var(--accent-amber)' : 'var(--text-secondary)',
                }}
              >
                <Icon className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">{label}</span>
                <span className="sm:hidden">{short}</span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          <input
            ref={inputRef}
            type="file"
            accept="image/*"
            multiple
            className="hidden"
            onChange={(e) => {
              if (e.target.files?.length) {
                onAddFiles(e.target.files);
                e.target.value = '';
              }
            }}
          />

          {appMode === 'frame' && (
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition hover:opacity-85 active:scale-[0.98]"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-subtle)',
              }}
            >
              <Plus className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Add Photos</span>
            </button>
          )}

          {COFFEE_DONATION_URL && (
            <a
              href={COFFEE_DONATION_URL}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Buy me a coffee"
              title="Buy me a coffee"
              onClick={() => trackSupportCoffeeClick(COFFEE_DONATION_URL)}
              className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold text-black transition hover:brightness-105 active:scale-[0.98]"
              style={{ backgroundColor: 'var(--accent-amber)' }}
            >
              <Coffee className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Buy Me a Coffee</span>
            </a>
          )}

          <button
            type="button"
            onClick={onToggleTheme}
            aria-label="Toggle color theme"
            className="flex h-8 w-8 items-center justify-center rounded-lg border transition hover:opacity-80"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-secondary)',
            }}
          >
            {theme === 'dark' ? (
              <Sun className="h-4 w-4" />
            ) : (
              <Moon className="h-4 w-4" />
            )}
          </button>
        </div>
      </div>
    </header>
  );
}
