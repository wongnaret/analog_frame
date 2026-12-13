import { describe, it, expect, beforeEach } from 'vitest';
import {
  ASPECT_RATIO_PRESETS,
  DEFAULT_ASPECT_RATIO_ID,
  getAspectRatioPreset,
} from './aspectRatios';
import {
  calculateFilmExposureDelta,
  formatFilmExposureDisplay,
  getFilmAccentColor,
  inferIsoFromFilmStock,
  normalizePushPull,
} from './filmStocks';
import { DEFAULT_MATTE_ID, getMattePalette } from './mattePalettes';
import {
  loadGearHistory,
  loadSavedWatermarkText,
  recordMetadataInGearHistory,
  saveWatermarkText,
} from './gearStorage';
import { loadCookieConsent, saveCookieConsent } from './cookieConsent';

describe('aspectRatios preset', () => {
  it('uses 3:4 Profile Grid (2160 x 2880) as default', () => {
    expect(DEFAULT_ASPECT_RATIO_ID).toBe('3:4');
    const preset = getAspectRatioPreset(DEFAULT_ASPECT_RATIO_ID);
    expect(preset.width).toBe(2160);
    expect(preset.height).toBe(2880);
  });

  it('includes all 4 Instagram presets', () => {
    expect(ASPECT_RATIO_PRESETS.map((p) => p.id)).toEqual(['3:4', '4:5', '1:1', '9:16']);
  });
});

describe('mattePalettes preset', () => {
  it('defaults to white matte', () => {
    expect(DEFAULT_MATTE_ID).toBe('white');
    expect(getMattePalette('white').background).toBe('#FFFFFF');
    expect(getMattePalette('darkroom').background).toBe('#101010');
  });
});

describe('filmStocks preset', () => {
  it('infers ISO from preset and custom names', () => {
    expect(inferIsoFromFilmStock('Ilford HP5 Plus 400')).toBe('400');
    expect(inferIsoFromFilmStock('Kodak Vision3 250D')).toBe('250');
    expect(inferIsoFromFilmStock('Custom Film 800')).toBe('800');
  });

  it('returns brand-specific accent colors', () => {
    expect(getFilmAccentColor('Kodak Portra 400')).toBe('#E8A838');
    expect(getFilmAccentColor('Fujifilm C200')).toBe('#63B86A');
    expect(getFilmAccentColor('Ilford HP5 Plus 400')).toBe('#D6D4CE');
    expect(getFilmAccentColor('CineStill 800T')).toBe('#E86A42');
  });

  it('calculates stop delta and formats Box ISO / Shot EI / Push-Pull display', () => {
    expect(normalizePushPull('Push +2')).toBe('+2');
    expect(normalizePushPull('pull -1')).toBe('-1');
    expect(normalizePushPull('Normal')).toBe('');

    const delta500t = calculateFilmExposureDelta('500', '400');
    expect(delta500t?.summary).toBe('Rated +1/3 stop over box');
    expect(delta500t?.suggestedPushPull).toBe('');

    const deltaPush2 = calculateFilmExposureDelta('400', '1600');
    expect(deltaPush2?.summary).toBe('Rated 2 stops under box');
    expect(deltaPush2?.suggestedPushPull).toBe('+2');

    expect(
      formatFilmExposureDisplay({ boxIso: '400', iso: '400', pushPull: '' }),
    ).toEqual({
      footerText: 'ISO: 400',
      cardPrimaryLabel: 'ISO',
      cardPrimaryValue: '400',
      cardProcessValue: '',
      captionFilmSuffix: '',
    });

    expect(
      formatFilmExposureDisplay({ boxIso: '500', iso: '400', pushPull: '' }),
    ).toEqual({
      footerText: 'EI: 400 (BOX 500)',
      cardPrimaryLabel: 'EI',
      cardPrimaryValue: '400 (BOX 500)',
      cardProcessValue: '',
      captionFilmSuffix: '(EI 400)',
    });

    expect(
      formatFilmExposureDisplay({
        boxIso: '400',
        iso: '1600',
        pushPull: '+2',
        devProcess: 'C-41',
      }),
    ).toEqual({
      footerText: 'EI: 1600 (PUSH +2)  ·  C-41',
      cardPrimaryLabel: 'EI',
      cardPrimaryValue: '1600 (BOX 400)',
      cardProcessValue: 'C-41 · PUSH +2',
      captionFilmSuffix: '(EI 1600 · Push +2 · C-41)',
    });

    expect(
      formatFilmExposureDisplay({
        boxIso: '250',
        iso: '250',
        pushPull: '',
        devProcess: 'ECN-2',
      }),
    ).toEqual({
      footerText: 'ISO: 250  ·  ECN-2',
      cardPrimaryLabel: 'ISO',
      cardPrimaryValue: '250',
      cardProcessValue: 'ECN-2',
      captionFilmSuffix: '(ECN-2)',
    });
  });
});

describe('gearStorage', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('records unique gear items in localStorage', () => {
    let history = loadGearHistory();
    history = recordMetadataInGearHistory(history, {
      camera: 'Pentax 17',
      lens: '25mm F3.5',
      scanner: 'Frontier SP-3000',
      filmStock: 'Kodak Portra 400',
      artist: 'W. Studio',
    });
    history = recordMetadataInGearHistory(history, {
      camera: 'Leica M6',
      lens: '35mm Summicron',
    });

    const loaded = loadGearHistory();
    expect(loaded.cameras).toEqual(['Leica M6', 'Pentax 17']);
    expect(loaded.lenses).toEqual(['35mm Summicron', '25mm F3.5']);
    expect(loaded.scanners).toEqual(['Frontier SP-3000']);
    expect(loaded.filmStocks).toEqual(['Kodak Portra 400']);
    expect(loaded.artists).toEqual(['W. Studio']);
  });

  it('persists and clears custom watermark text with fallback', () => {
    expect(loadSavedWatermarkText('ANALOG FRAME')).toBe('ANALOG FRAME');

    saveWatermarkText('  @film.studio  ');
    expect(loadSavedWatermarkText('ANALOG FRAME')).toBe('@film.studio');

    saveWatermarkText('   ');
    expect(loadSavedWatermarkText('ANALOG FRAME')).toBe('ANALOG FRAME');
  });
});

describe('cookieConsent', () => {
  beforeEach(() => {
    localStorage.clear();
    document.cookie = 'analog_frame_consent=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/';
  });

  it('returns null initially and persists accepted or essential choice', () => {
    expect(loadCookieConsent()).toBeNull();

    saveCookieConsent('accepted');
    expect(loadCookieConsent()).toBe('accepted');

    localStorage.clear();
    expect(loadCookieConsent()).toBe('accepted');

    saveCookieConsent('essential');
    expect(loadCookieConsent()).toBe('essential');
  });
});
