import { Cookie, Scale, ShieldCheck } from 'lucide-react';
import type { CookieConsentChoice } from '../core/presets/cookieConsent';

interface FooterProps {
  cookieConsent: CookieConsentChoice | null;
  onOpenCookiePreferences: () => void;
}

const GITHUB_REPO_URL = 'https://github.com/wongnaret/analog_frame';
const LICENSE_URL = 'https://github.com/wongnaret/analog_frame/blob/main/LICENSE';

export function Footer({
  cookieConsent,
  onOpenCookiePreferences,
}: FooterProps) {
  const consentLabel =
    cookieConsent === 'accepted'
      ? 'Analytics On'
      : cookieConsent === 'essential'
        ? 'Essential Only'
        : null;

  return (
    <footer
      className="mt-10 border-t px-4 py-4"
      style={{ borderColor: 'var(--border-subtle)' }}
    >
      <div
        className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-3 text-[11px] sm:flex-row"
        style={{ color: 'var(--text-secondary)' }}
      >
        <div className="flex items-center gap-1.5 text-center sm:text-left">
          <ShieldCheck
            className="h-3.5 w-3.5 shrink-0"
            style={{ color: 'var(--accent-amber)' }}
          />
          <span>100% Client-Side · Your photos never leave your device</span>
        </div>

        <nav
          aria-label="Legal and privacy"
          className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2"
        >
          <button
            type="button"
            onClick={onOpenCookiePreferences}
            className="inline-flex items-center gap-1.5 font-medium transition hover:opacity-85"
            style={{ color: 'var(--text-primary)' }}
          >
            <Cookie
              className="h-3.5 w-3.5"
              style={{ color: 'var(--accent-amber)' }}
            />
            <span>Cookie Preferences</span>
            {consentLabel && (
              <span
                className="font-mono-tech rounded px-1.5 py-0.5 text-[10px]"
                style={{
                  backgroundColor: 'var(--bg-elevated)',
                  color: 'var(--text-secondary)',
                }}
              >
                {consentLabel}
              </span>
            )}
          </button>

          <a
            href={LICENSE_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 transition hover:underline"
          >
            <Scale className="h-3 w-3 opacity-75" />
            <span>GPL-3.0 License</span>
          </a>

          <a
            href={GITHUB_REPO_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="transition hover:underline"
          >
            GitHub
          </a>
        </nav>
      </div>
    </footer>
  );
}
