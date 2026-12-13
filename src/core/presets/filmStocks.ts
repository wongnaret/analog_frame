import type { FilmStockPreset } from '../types';

export const FILM_STOCK_PRESETS: FilmStockPreset[] = [
  { name: 'Kodak Gold 200', brand: 'Kodak', defaultIso: '200', type: 'Color Negative' },
  { name: 'Kodak ColorPlus 200', brand: 'Kodak', defaultIso: '200', type: 'Color Negative' },
  { name: 'Kodak Ultramax 400', brand: 'Kodak', defaultIso: '400', type: 'Color Negative' },
  { name: 'Kodak Portra 160', brand: 'Kodak', defaultIso: '160', type: 'Color Negative' },
  { name: 'Kodak Portra 400', brand: 'Kodak', defaultIso: '400', type: 'Color Negative' },
  { name: 'Kodak Portra 800', brand: 'Kodak', defaultIso: '800', type: 'Color Negative' },
  { name: 'Kodak Ektar 100', brand: 'Kodak', defaultIso: '100', type: 'Color Negative' },
  { name: 'Kodak Tri-X 400', brand: 'Kodak', defaultIso: '400', type: 'B&W' },
  { name: 'Kodak Vision3 250D', brand: 'Kodak', defaultIso: '250', type: 'Cinema' },
  { name: 'Kodak Vision3 250D AHU', brand: 'Kodak', defaultIso: '250', type: 'Cinema' },
  { name: 'Kodak Vision3 500T', brand: 'Kodak', defaultIso: '500', type: 'Cinema' },
  { name: 'Kodak Vision3 500T AHU', brand: 'Kodak', defaultIso: '500', type: 'Cinema' },
  { name: 'Ilford HP5 Plus 400', brand: 'Ilford', defaultIso: '400', type: 'B&W' },
  { name: 'Ilford FP4 Plus 125', brand: 'Ilford', defaultIso: '125', type: 'B&W' },
  { name: 'Ilford Delta 400', brand: 'Ilford', defaultIso: '400', type: 'B&W' },
  { name: 'Ilford XP2 Super 400', brand: 'Ilford', defaultIso: '400', type: 'B&W' },
  { name: 'Fujifilm Superia X-TRA 400', brand: 'Fujifilm', defaultIso: '400', type: 'Color Negative' },
  { name: 'Fujifilm C200', brand: 'Fujifilm', defaultIso: '200', type: 'Color Negative' },
  { name: 'Fujifilm Pro 400H', brand: 'Fujifilm', defaultIso: '400', type: 'Color Negative' },
  { name: 'Fujifilm Neopan Acros 100 II', brand: 'Fujifilm', defaultIso: '100', type: 'B&W' },
  { name: 'CineStill 800T', brand: 'CineStill', defaultIso: '800', type: 'Cinema' },
  { name: 'CineStill 400D', brand: 'CineStill', defaultIso: '400', type: 'Cinema' },
  { name: 'Harman Phoenix 200', brand: 'Harman', defaultIso: '200', type: 'Color Negative' },
];

export function inferIsoFromFilmStock(filmStock: string): string | null {
  const trimmed = filmStock.trim();
  if (!trimmed) return null;

  const preset = FILM_STOCK_PRESETS.find(
    (item) => item.name.toLowerCase() === trimmed.toLowerCase(),
  );
  if (preset) return preset.defaultIso;

  const match = trimmed.match(/\b(50|64|100|125|160|200|250|320|400|500|800|1600|3200)\b/);
  return match ? match[1] : null;
}

export function getFilmAccentColor(filmStock: string): string {
  const lower = filmStock.toLowerCase();
  if (lower.includes('cinestill')) return '#E86A42';
  if (lower.includes('fuji')) return '#63B86A';
  if (lower.includes('ilford') || lower.includes('tri-x') || lower.includes('acros') || lower.includes('hp5') || lower.includes('fp4') || lower.includes('delta')) {
    return '#D6D4CE';
  }
  if (lower.includes('kodak') || lower.includes('portra') || lower.includes('gold') || lower.includes('ektar') || lower.includes('ultramax') || lower.includes('vision')) {
    return '#E8A838';
  }
  if (lower.includes('harman') || lower.includes('phoenix')) return '#E07A4B';
  return '#DFC99B';
}

export function normalizePushPull(raw: string | undefined): string {
  const clean = (raw ?? '').trim();
  if (!clean || /^(?:0|normal|box|n)$/i.test(clean)) {
    return '';
  }

  const pushExplicit = /push/i.test(clean);
  const pullExplicit = /pull/i.test(clean);
  const numMatch = clean.match(/([+-]?\d+(?:\.\d+)?)/);
  if (!numMatch) return '';

  const num = Number.parseFloat(numMatch[1]);
  if (!Number.isFinite(num) || num === 0) return '';

  const absStr = Number.isInteger(Math.abs(num))
    ? String(Math.abs(num))
    : String(Number(Math.abs(num).toFixed(1)));

  if (pullExplicit || num < 0) return `-${absStr}`;
  if (pushExplicit || num > 0) return `+${absStr}`;
  return '';
}

export function formatPushPullLabel(pushPull: string | undefined): string {
  const norm = normalizePushPull(pushPull);
  if (!norm) return '';
  return norm.startsWith('-') ? `PULL ${norm}` : `PUSH ${norm}`;
}

export function formatPushPullTitleCase(pushPull: string | undefined): string {
  const norm = normalizePushPull(pushPull);
  if (!norm) return '';
  return norm.startsWith('-') ? `Pull ${norm}` : `Push ${norm}`;
}

function formatThirdStopMagnitude(absStops: number): string {
  const thirds = Math.round(absStops * 3);
  const whole = Math.floor(thirds / 3);
  const rem = thirds % 3;
  if (whole === 0 && rem === 0) return '0';
  const frac = rem === 1 ? '1/3' : rem === 2 ? '2/3' : '';
  if (whole > 0 && frac) return `${whole} ${frac}`;
  return whole > 0 ? String(whole) : frac;
}

export interface FilmExposureDelta {
  stops: number; // positive = shot faster than box (underexposed at box -> needs Push), negative = overexposed
  suggestedPushPull: string;
  summary: string;
}

export function calculateFilmExposureDelta(
  boxIsoRaw: string | undefined,
  shotEiRaw: string | undefined,
): FilmExposureDelta | null {
  const box = Number.parseFloat((boxIsoRaw ?? '').trim());
  const shot = Number.parseFloat((shotEiRaw ?? '').trim());
  if (!Number.isFinite(box) || !Number.isFinite(shot) || box <= 0 || shot <= 0) {
    return null;
  }

  const stops = Math.log2(shot / box);
  if (Math.abs(stops) < 0.08) {
    return {
      stops: 0,
      suggestedPushPull: '',
      summary: 'At box speed',
    };
  }

  const mag = formatThirdStopMagnitude(Math.abs(stops));
  const stopUnit =
    mag === '1' || mag === '1/3' || mag === '2/3' ? 'stop' : 'stops';
  const rounded = Math.round(stops);
  const suggestedPushPull =
    Math.abs(stops) >= 0.75 && rounded !== 0
      ? rounded > 0
        ? `+${rounded}`
        : String(rounded)
      : '';

  if (stops < 0) {
    return {
      stops,
      suggestedPushPull,
      summary: `Rated +${mag} ${stopUnit} over box`,
    };
  }

  return {
    stops,
    suggestedPushPull,
    summary: `Rated ${mag} ${stopUnit} under box`,
  };
}

export interface FilmExposureDisplay {
  footerText: string;
  cardPrimaryLabel: 'ISO' | 'EI';
  cardPrimaryValue: string;
  cardProcessValue: string;
  captionFilmSuffix: string;
}

export const DEV_PROCESS_PRESETS = ['C-41', 'ECN-2', 'B&W', 'E-6'] as const;

export function formatFilmExposureDisplay(input: {
  boxIso?: string;
  iso?: string;
  pushPull?: string;
  devProcess?: string;
}): FilmExposureDisplay {
  const shotEi = (input.iso ?? '').trim();
  const boxIso = (input.boxIso ?? '').trim();
  const pushPull = normalizePushPull(input.pushPull);
  const pushPullUpper = formatPushPullLabel(pushPull);
  const pushPullTitle = formatPushPullTitleCase(pushPull);
  const devClean = (input.devProcess ?? '').trim();
  const devUpper = devClean.toUpperCase();
  const isOffBox = Boolean(shotEi && boxIso && shotEi !== boxIso);

  const cardProcessValue = [devUpper, pushPullUpper].filter(Boolean).join(' · ');

  const captionParts: string[] = [];
  if (shotEi && (isOffBox || pushPull)) {
    captionParts.push(`EI ${shotEi}`);
  }
  if (pushPullTitle) {
    captionParts.push(pushPullTitle);
  }
  if (devClean) {
    captionParts.push(devClean);
  }
  const captionFilmSuffix =
    captionParts.length > 0 ? `(${captionParts.join(' · ')})` : '';

  if (!isOffBox && !pushPull) {
    const baseFooter = shotEi ? `ISO: ${shotEi}` : '';
    const footerText =
      baseFooter && devUpper
        ? `${baseFooter}  ·  ${devUpper}`
        : baseFooter || (devUpper ? `DEV: ${devUpper}` : '');
    return {
      footerText,
      cardPrimaryLabel: 'ISO',
      cardPrimaryValue: shotEi || '—',
      cardProcessValue,
      captionFilmSuffix,
    };
  }

  if (pushPull) {
    const baseFooter = shotEi
      ? `EI: ${shotEi} (${pushPullUpper})`
      : pushPullUpper;
    const footerText = devUpper ? `${baseFooter}  ·  ${devUpper}` : baseFooter;
    const cardPrimaryValue =
      isOffBox && boxIso ? `${shotEi} (BOX ${boxIso})` : shotEi || '—';

    return {
      footerText,
      cardPrimaryLabel: 'EI',
      cardPrimaryValue,
      cardProcessValue,
      captionFilmSuffix,
    };
  }

  // Off box speed with Normal development (e.g. 500T rated at EI 400)
  const baseFooter = `EI: ${shotEi} (BOX ${boxIso})`;
  return {
    footerText: devUpper ? `${baseFooter}  ·  ${devUpper}` : baseFooter,
    cardPrimaryLabel: 'EI',
    cardPrimaryValue: `${shotEi} (BOX ${boxIso})`,
    cardProcessValue,
    captionFilmSuffix,
  };
}
