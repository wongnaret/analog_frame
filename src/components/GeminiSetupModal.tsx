import {
  Check,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';

interface GeminiSetupModalProps {
  isOpen: boolean;
  apiKey: string;
  onChangeApiKey: (key: string) => void;
  onClose: () => void;
}

const AI_STUDIO_KEY_URL = 'https://aistudio.google.com/apikey';

export function GeminiSetupModal({
  isOpen,
  apiKey,
  onChangeApiKey,
  onClose,
}: GeminiSetupModalProps) {
  const [draftKey, setDraftKey] = useState(apiKey);
  const [showKey, setShowKey] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setDraftKey(apiKey);
    }
  }, [isOpen, apiKey]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    onChangeApiKey(draftKey.trim());
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="gemini-setup-title"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-2xl border p-5 shadow-2xl"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-subtle)',
        }}
      >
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
              <Sparkles className="h-4 w-4" />
            </div>
            <div>
              <h2
                id="gemini-setup-title"
                className="text-sm font-semibold tracking-tight"
              >
                Setup Gemini API Key (BYOK)
              </h2>
              <p
                className="text-[11px]"
                style={{ color: 'var(--text-secondary)' }}
              >
                Powered by Gemini 3.5 Flash-Lite · Free tier supported
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close setup guide"
            className="rounded-lg p-1.5 transition hover:opacity-80"
            style={{ color: 'var(--text-secondary)' }}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <ol className="mt-4 space-y-2.5 text-xs">
          <li
            className="flex items-start gap-2.5 rounded-xl border p-3"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            <span
              className="font-mono-tech flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold text-black"
              style={{ backgroundColor: 'var(--accent-amber)' }}
            >
              1
            </span>
            <div className="flex-1 space-y-1.5">
              <p className="font-medium">Open Google AI Studio</p>
              <p style={{ color: 'var(--text-secondary)' }}>
                Sign in with your Google account to manage your personal API keys.
              </p>
              <a
                href={AI_STUDIO_KEY_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition hover:opacity-85"
                style={{
                  backgroundColor: 'var(--accent-amber-soft)',
                  borderColor: 'var(--accent-amber)',
                  color: 'var(--accent-amber)',
                }}
              >
                <span>Open Google AI Studio</span>
                <ExternalLink className="h-3 w-3" />
              </a>
            </div>
          </li>

          <li
            className="flex items-start gap-2.5 rounded-xl border p-3"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            <span
              className="font-mono-tech flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold text-black"
              style={{ backgroundColor: 'var(--accent-amber)' }}
            >
              2
            </span>
            <div>
              <p className="font-medium">Click &ldquo;Create API key&rdquo;</p>
              <p className="mt-0.5" style={{ color: 'var(--text-secondary)' }}>
                Select an existing Google Cloud project (or create a new one) and
                copy the key starting with <code className="font-mono-tech">AIza...</code>.
              </p>
            </div>
          </li>

          <li
            className="flex items-start gap-2.5 rounded-xl border p-3"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            <span
              className="font-mono-tech flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold text-black"
              style={{ backgroundColor: 'var(--accent-amber)' }}
            >
              3
            </span>
            <div>
              <p className="font-medium">Paste &amp; save below</p>
              <p className="mt-0.5" style={{ color: 'var(--text-secondary)' }}>
                Then click <strong>Generate with AI</strong> anytime in the Caption
                tab to analyze your photo.
              </p>
            </div>
          </li>
        </ol>

        <form onSubmit={handleSave} className="mt-4 space-y-3">
          <div>
            <div className="mb-1 flex items-center justify-between">
              <label
                htmlFor="gemini-modal-key-input"
                className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider"
              >
                <KeyRound className="h-3 w-3" />
                <span>Your Gemini API Key</span>
              </label>
              {draftKey && (
                <button
                  type="button"
                  onClick={() => {
                    setDraftKey('');
                    onChangeApiKey('');
                  }}
                  className="text-[10px] underline"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  Clear
                </button>
              )}
            </div>

            <div className="relative">
              <input
                id="gemini-modal-key-input"
                type={showKey ? 'text' : 'password'}
                value={draftKey}
                onChange={(e) => setDraftKey(e.target.value)}
                placeholder="Paste your Gemini API key (AIza...)"
                className="font-mono-tech w-full rounded-xl border py-2 pl-3 pr-9 text-xs outline-none focus:ring-1"
                style={{
                  backgroundColor: 'var(--bg-elevated)',
                  borderColor: 'var(--border-subtle)',
                }}
              />
              <button
                type="button"
                onClick={() => setShowKey((v) => !v)}
                aria-label={showKey ? 'Hide API key' : 'Show API key'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 opacity-70 transition hover:opacity-100"
              >
                {showKey ? (
                  <EyeOff className="h-3.5 w-3.5" />
                ) : (
                  <Eye className="h-3.5 w-3.5" />
                )}
              </button>
            </div>
          </div>

          <div
            className="flex items-start gap-2 rounded-xl border px-3 py-2 text-[11px]"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-secondary)',
            }}
          >
            <ShieldCheck
              className="mt-0.5 h-3.5 w-3.5 shrink-0"
              style={{ color: 'var(--accent-amber)' }}
            />
            <span>
              Your key stays strictly in your browser&apos;s{' '}
              <code className="font-mono-tech">localStorage</code>. Only a 1024px
              JPEG preview and gear specs are sent directly to Google Gemini.
            </span>
          </div>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border px-3.5 py-2 text-xs font-medium transition hover:opacity-85"
              style={{
                backgroundColor: 'var(--bg-elevated)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-secondary)',
              }}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold text-black transition hover:brightness-105"
              style={{ backgroundColor: 'var(--accent-amber)' }}
            >
              <Check className="h-3.5 w-3.5" />
              <span>Save Key</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
