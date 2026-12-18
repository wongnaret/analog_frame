import { Cookie, ShieldCheck, SlidersHorizontal, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { CookieConsentChoice } from '../core/presets/cookieConsent';

interface CookieConsentBannerProps {
  hasPhotos: boolean;
  consent: CookieConsentChoice | null;
  isPreferencesOpen: boolean;
  onOpenPreferences: () => void;
  onClosePreferences: () => void;
  onSaveConsent: (choice: CookieConsentChoice) => void;
}

export function CookieConsentBanner({
  hasPhotos,
  consent,
  isPreferencesOpen,
  onOpenPreferences,
  onClosePreferences,
  onSaveConsent,
}: CookieConsentBannerProps) {
  const [analyticsEnabled, setAnalyticsEnabled] = useState(
    consent === 'accepted',
  );

  // Sync toggle with saved consent each time the modal opens
  useEffect(() => {
    if (isPreferencesOpen) {
      setAnalyticsEnabled(consent === 'accepted');
    }
  }, [isPreferencesOpen, consent]);

  // Close modal on Escape key
  useEffect(() => {
    if (!isPreferencesOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClosePreferences();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isPreferencesOpen, onClosePreferences]);

  return (
    <>
      {/* First-Visit Cookie Consent Banner */}
      {consent === null && !isPreferencesOpen && (
        <aside
          role="dialog"
          aria-label="Cookie and local storage consent"
          className={`fixed inset-x-3 z-40 mx-auto max-w-2xl rounded-2xl border p-4 shadow-2xl backdrop-blur-md transition-all ${
            hasPhotos ? 'bottom-20 lg:bottom-4' : 'bottom-4'
          }`}
          style={{
            backgroundColor:
              'color-mix(in srgb, var(--bg-surface) 95%, transparent)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <div
                className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border"
                style={{
                  backgroundColor: 'var(--accent-amber-soft)',
                  borderColor: 'var(--accent-amber)',
                  color: 'var(--accent-amber)',
                }}
              >
                <Cookie className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-xs font-semibold uppercase tracking-wider">
                  Cookies &amp; Browser Storage
                </h2>
                <p
                  className="mt-0.5 text-xs leading-relaxed"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  We use essential storage to remember your theme, gear presets,
                  and watermark, plus optional anonymous analytics (GA4) when
                  accepted. Your photos stay 100% on your device.
                </p>
              </div>
            </div>

            <div className="flex shrink-0 flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                onClick={onOpenPreferences}
                className="inline-flex items-center gap-1 rounded-xl border px-3 py-2 text-xs font-medium transition hover:opacity-85"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-secondary)',
                }}
              >
                <SlidersHorizontal className="h-3 w-3" />
                <span>Customize</span>
              </button>
              <button
                type="button"
                onClick={() => onSaveConsent('essential')}
                className="rounded-xl border px-3 py-2 text-xs font-medium transition hover:opacity-85"
                style={{
                  backgroundColor: 'var(--bg-elevated)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-primary)',
                }}
              >
                Essential Only
              </button>
              <button
                type="button"
                onClick={() => onSaveConsent('accepted')}
                className="rounded-xl px-4 py-2 text-xs font-semibold text-black transition hover:brightness-105 active:scale-[0.98]"
                style={{ backgroundColor: 'var(--accent-amber)' }}
              >
                Accept All
              </button>
            </div>
          </div>
        </aside>
      )}

      {/* Standard Cookie & Privacy Preferences Modal */}
      {isPreferencesOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ backgroundColor: 'rgba(0, 0, 0, 0.72)' }}
          onClick={onClosePreferences}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="cookie-prefs-title"
            className="w-full max-w-lg rounded-2xl border p-5 shadow-2xl"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border"
                  style={{
                    backgroundColor: 'var(--accent-amber-soft)',
                    borderColor: 'var(--accent-amber)',
                    color: 'var(--accent-amber)',
                  }}
                >
                  <Cookie className="h-4 w-4" />
                </div>
                <div>
                  <h2
                    id="cookie-prefs-title"
                    className="text-sm font-semibold tracking-tight"
                  >
                    Cookie &amp; Privacy Preferences
                  </h2>
                  <p
                    className="text-[11px]"
                    style={{ color: 'var(--text-secondary)' }}
                  >
                    Manage how Analog Frame uses browser storage and analytics
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClosePreferences}
                aria-label="Close cookie preferences"
                className="rounded-lg border p-1.5 transition hover:opacity-80"
                style={{
                  backgroundColor: 'var(--bg-elevated)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-secondary)',
                }}
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* 100% Client-Side Privacy Notice */}
            <div
              className="mt-4 flex items-start gap-2.5 rounded-xl border p-3 text-xs leading-relaxed"
              style={{
                backgroundColor: 'var(--bg-elevated)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-secondary)',
              }}
            >
              <ShieldCheck
                className="mt-0.5 h-4 w-4 shrink-0"
                style={{ color: 'var(--accent-amber)' }}
              />
              <div>
                <strong style={{ color: 'var(--text-primary)' }}>
                  100% Client-Side Processing:
                </strong>{' '}
                All photo decoding, EXIF reading/writing, canvas framing, and
                ZIP exports run locally in your browser. Your images are never
                uploaded to or stored on any server.
              </div>
            </div>

            {/* Cookie Categories */}
            <div className="mt-4 space-y-3">
              {/* Strictly Necessary */}
              <div
                className="rounded-xl border p-3.5"
                style={{
                  backgroundColor: 'var(--bg-elevated)',
                  borderColor: 'var(--border-subtle)',
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold">
                    Strictly Necessary Storage
                  </span>
                  <span
                    className="font-mono-tech rounded-full border px-2 py-0.5 text-[10px] font-semibold"
                    style={{
                      backgroundColor: 'rgba(16, 185, 129, 0.14)',
                      borderColor: 'rgba(16, 185, 129, 0.45)',
                      color: '#34d399',
                    }}
                  >
                    Always On
                  </span>
                </div>
                <p
                  className="mt-1.5 text-[11px] leading-relaxed"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  Required for core studio preferences stored locally on your
                  device: dark/light theme, saved camera/lens/film/scanner gear
                  history, footer watermark, caption preferences, and your
                  cookie choice.
                </p>
              </div>

              {/* Analytics (GA4) */}
              <div
                className="rounded-xl border p-3.5"
                style={{
                  backgroundColor: 'var(--bg-elevated)',
                  borderColor: analyticsEnabled
                    ? 'var(--accent-amber)'
                    : 'var(--border-subtle)',
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold">
                    Anonymous Analytics (GA4)
                  </span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={analyticsEnabled}
                    aria-label="Toggle anonymous analytics"
                    onClick={() => setAnalyticsEnabled((prev) => !prev)}
                    className="relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full border transition-colors"
                    style={{
                      backgroundColor: analyticsEnabled
                        ? 'var(--accent-amber)'
                        : 'var(--bg-surface)',
                      borderColor: analyticsEnabled
                        ? 'var(--accent-amber)'
                        : 'var(--border-subtle)',
                    }}
                  >
                    <span
                      className={`inline-block h-3.5 w-3.5 transform rounded-full transition-transform ${
                        analyticsEnabled ? 'translate-x-4' : 'translate-x-0.5'
                      }`}
                      style={{
                        backgroundColor: analyticsEnabled
                          ? '#000'
                          : 'var(--text-secondary)',
                      }}
                    />
                  </button>
                </div>
                <p
                  className="mt-1.5 text-[11px] leading-relaxed"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  Optional Google Analytics 4 (Consent Mode v2) used only to
                  understand which frame templates and export formats are most
                  useful. Never tracks photo contents, filenames, or personal
                  data.
                </p>
              </div>
            </div>

            {/* Footer Action Buttons */}
            <div className="mt-5 flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => onSaveConsent('essential')}
                className="rounded-xl border px-3 py-2 text-xs font-medium transition hover:opacity-85"
                style={{
                  backgroundColor: 'var(--bg-elevated)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-secondary)',
                }}
              >
                Essential Only
              </button>
              <button
                type="button"
                onClick={() =>
                  onSaveConsent(analyticsEnabled ? 'accepted' : 'essential')
                }
                className="rounded-xl border px-3.5 py-2 text-xs font-semibold transition hover:opacity-85"
                style={{
                  backgroundColor: 'var(--bg-elevated)',
                  borderColor: 'var(--accent-amber)',
                  color: 'var(--accent-amber)',
                }}
              >
                Save Preferences
              </button>
              <button
                type="button"
                onClick={() => onSaveConsent('accepted')}
                className="rounded-xl px-4 py-2 text-xs font-semibold text-black transition hover:brightness-105"
                style={{ backgroundColor: 'var(--accent-amber)' }}
              >
                Accept All
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
