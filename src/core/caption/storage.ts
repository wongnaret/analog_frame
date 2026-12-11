import { normalizeHashtag } from './hashtags';
import type {
  CaptionMoodId,
  CaptionPreferences,
  DailyAiUsage,
} from './types';

const CAPTION_PREFS_STORAGE_KEY = 'analog_frame_caption_prefs_v1';
const AI_USAGE_STORAGE_KEY = 'analog_frame_ai_usage_v1';
const MAX_CUSTOM_HASHTAGS = 20;
export const DEFAULT_DAILY_AI_LIMIT = 50;

const VALID_MOODS: CaptionMoodId[] = [
  'auto',
  'stoic',
  'light',
  'street',
  'mechanical',
  'night',
  'monochrome',
];

export const DEFAULT_CAPTION_PREFERENCES: CaptionPreferences = {
  includeOpeningLine: false,
  includeScanner: false,
  mood: 'auto',
  customHashtags: [],
  geminiApiKey: '',
};

export function loadCaptionPreferences(): CaptionPreferences {
  try {
    if (typeof localStorage === 'undefined') {
      return { ...DEFAULT_CAPTION_PREFERENCES };
    }
    const raw = localStorage.getItem(CAPTION_PREFS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_CAPTION_PREFERENCES };
    const parsed = JSON.parse(raw) as Partial<CaptionPreferences>;

    const customHashtags = Array.isArray(parsed.customHashtags)
      ? parsed.customHashtags
          .map((tag) => (typeof tag === 'string' ? normalizeHashtag(tag) : ''))
          .filter(Boolean)
          .slice(0, MAX_CUSTOM_HASHTAGS)
      : [];

    const mood =
      typeof parsed.mood === 'string' &&
      VALID_MOODS.includes(parsed.mood as CaptionMoodId)
        ? (parsed.mood as CaptionMoodId)
        : 'auto';

    return {
      includeOpeningLine: Boolean(parsed.includeOpeningLine),
      includeScanner: Boolean(parsed.includeScanner),
      mood,
      customHashtags,
      geminiApiKey:
        typeof parsed.geminiApiKey === 'string' ? parsed.geminiApiKey.trim() : '',
    };
  } catch {
    return { ...DEFAULT_CAPTION_PREFERENCES };
  }
}

export function saveCaptionPreferences(prefs: CaptionPreferences): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(CAPTION_PREFS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

export function rememberCustomHashtag(
  prefs: CaptionPreferences,
  rawTag: string,
): CaptionPreferences {
  const normalized = normalizeHashtag(rawTag);
  if (!normalized) return prefs;
  const nextList = [
    normalized,
    ...prefs.customHashtags.filter((tag) => tag !== normalized),
  ].slice(0, MAX_CUSTOM_HASHTAGS);
  const next = { ...prefs, customHashtags: nextList };
  saveCaptionPreferences(next);
  return next;
}

export function getLocalDateKey(now = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function defaultDailyUsage(today: string, dailyLimit = DEFAULT_DAILY_AI_LIMIT): DailyAiUsage {
  return {
    date: today,
    requests: 0,
    totalTokens: 0,
    lastTokens: 0,
    dailyLimit,
  };
}

export function loadDailyAiUsage(today = getLocalDateKey()): DailyAiUsage {
  try {
    if (typeof localStorage === 'undefined') {
      return defaultDailyUsage(today);
    }
    const raw = localStorage.getItem(AI_USAGE_STORAGE_KEY);
    if (!raw) return defaultDailyUsage(today);
    const parsed = JSON.parse(raw) as Partial<DailyAiUsage>;
    const dailyLimit =
      typeof parsed.dailyLimit === 'number' &&
      Number.isFinite(parsed.dailyLimit) &&
      parsed.dailyLimit >= 1
        ? Math.min(10000, Math.round(parsed.dailyLimit))
        : DEFAULT_DAILY_AI_LIMIT;

    if (parsed.date !== today) {
      return defaultDailyUsage(today, dailyLimit);
    }

    return {
      date: today,
      requests:
        typeof parsed.requests === 'number' && parsed.requests >= 0
          ? Math.round(parsed.requests)
          : 0,
      totalTokens:
        typeof parsed.totalTokens === 'number' && parsed.totalTokens >= 0
          ? Math.round(parsed.totalTokens)
          : 0,
      lastTokens:
        typeof parsed.lastTokens === 'number' && parsed.lastTokens >= 0
          ? Math.round(parsed.lastTokens)
          : 0,
      dailyLimit,
    };
  } catch {
    return defaultDailyUsage(today);
  }
}

function saveDailyAiUsage(usage: DailyAiUsage): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(AI_USAGE_STORAGE_KEY, JSON.stringify(usage));
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

export function recordDailyAiUsage(
  tokens: number,
  today = getLocalDateKey(),
): DailyAiUsage {
  const current = loadDailyAiUsage(today);
  const safeTokens = Number.isFinite(tokens) && tokens > 0 ? Math.round(tokens) : 0;
  const next: DailyAiUsage = {
    ...current,
    date: today,
    requests: current.requests + 1,
    totalTokens: current.totalTokens + safeTokens,
    lastTokens: safeTokens,
  };
  saveDailyAiUsage(next);
  return next;
}

export function updateDailyAiLimit(
  limit: number,
  today = getLocalDateKey(),
): DailyAiUsage {
  const current = loadDailyAiUsage(today);
  const clamped = Number.isFinite(limit)
    ? Math.max(1, Math.min(10000, Math.round(limit)))
    : DEFAULT_DAILY_AI_LIMIT;
  const next: DailyAiUsage = {
    ...current,
    dailyLimit: clamped,
  };
  saveDailyAiUsage(next);
  return next;
}
