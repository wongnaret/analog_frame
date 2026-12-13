import { describe, it, expect } from 'vitest';
import { computeCanvasLayout, fitRectInBox, getRotatedDimensions } from './layout';
import { formatSplitFooterLines } from './typography';

describe('layout geometry', () => {
  it('defaults to 3:4 (2160 x 2880) at full scale with footer and watermark regions', () => {
    const layout = computeCanvasLayout('3:4', 1, false);
    expect(layout.width).toBe(2160);
    expect(layout.height).toBe(2880);
    expect(layout.frameRegion.width).toBeGreaterThan(0);
    expect(layout.footerRegion.height).toBeGreaterThanOrEqual(300);
    expect(layout.watermarkRegion.height).toBeGreaterThan(0);
    expect(layout.watermarkRegion.y).toBeGreaterThan(
      layout.footerRegion.y + layout.footerRegion.height,
    );
  });

  it('fits landscape, portrait, and square images inside frame box without cropping', () => {
    const box = { x: 100, y: 100, width: 1000, height: 1200 };

    const landscape = fitRectInBox(3000, 2000, box);
    expect(landscape.width).toBeCloseTo(1000);
    expect(landscape.height).toBeCloseTo(666.67, 1);

    const portrait = fitRectInBox(2000, 3000, box);
    expect(portrait.height).toBeCloseTo(1200);
    expect(portrait.width).toBeCloseTo(800);

    const square = fitRectInBox(2000, 2000, box);
    expect(square.width).toBeCloseTo(1000);
    expect(square.height).toBeCloseTo(1000);
  });

  it('swaps dimensions on 90 and 270 degree rotations', () => {
    expect(getRotatedDimensions(3000, 2000, 0)).toEqual({ width: 3000, height: 2000 });
    expect(getRotatedDimensions(3000, 2000, 90)).toEqual({ width: 2000, height: 3000 });
    expect(getRotatedDimensions(3000, 2000, 180)).toEqual({ width: 3000, height: 2000 });
    expect(getRotatedDimensions(3000, 2000, 270)).toEqual({ width: 2000, height: 3000 });
  });
});

describe('formatSplitFooterLines', () => {
  it('places camera on line 1 left, lens on line 2 left, scanner on line 3 left, and film + ISO on the right', () => {
    const lines = formatSplitFooterLines(
      {
        mode: 'film',
        camera: 'Pentax 17',
        lens: '25mm F3.5',
        scanner: 'Frontier SP-3000',
        filmStock: 'Ilford HP5 Plus 400',
        boxIso: '400',
        iso: '400',
        pushPull: '',
        devProcess: '',
        focalLength: '',
        aperture: '',
        shutterSpeed: '',
        date: '2026-09-13',
        exifDateTime: '2026:09:13 12:00:00',
        artist: 'Edd',
        frameNumber: '04A',
        caption: 'Wedding day',
      },
      {
        showDate: true,
        showArtist: true,
        showFrameNumber: true,
        showCaption: true,
        showWatermark: true,
      },
    );

    expect(lines.leftPrimary).toBe('CAMERA: PENTAX 17');
    expect(lines.leftSecondary).toBe('LENS: 25MM F3.5');
    expect(lines.leftTertiary).toBe('SCANNER: Frontier SP-3000  ·  ARTIST: Edd');
    expect(lines.rightPrimary).toBe('FILM: ILFORD HP5 PLUS 400');
    expect(lines.rightSecondary).toBe('ISO: 400');
    expect(lines.captionLine).toBe('Wedding day');
  });

  it('handles missing camera or scanner cleanly and respects hidden toggles', () => {
    const lines = formatSplitFooterLines(
      {
        mode: 'film',
        camera: '',
        lens: '50mm f/1.8',
        scanner: '',
        filmStock: 'Kodak Portra 400',
        boxIso: '400',
        iso: '400',
        pushPull: '',
        devProcess: '',
        focalLength: '',
        aperture: '',
        shutterSpeed: '',
        date: '2026-09-13',
        exifDateTime: '2026:09:13 12:00:00',
        artist: 'Edd',
        frameNumber: '04A',
        caption: 'Hidden caption',
      },
      {
        showDate: false,
        showArtist: false,
        showFrameNumber: false,
        showCaption: false,
        showWatermark: true,
      },
    );

    expect(lines.leftPrimary).toBe('LENS: 50MM F/1.8');
    expect(lines.leftSecondary).toBe('');
    expect(lines.leftTertiary).toBe('');
    expect(lines.rightPrimary).toBe('FILM: KODAK PORTRA 400');
    expect(lines.rightSecondary).toBe('ISO: 400');
    expect(lines.captionLine).toBe('');
  });

  it('formats digital mode with camera/lens on separate lines, artist on line 3, and exposure settings + ISO on right', () => {
    const lines = formatSplitFooterLines(
      {
        mode: 'digital',
        camera: 'Sony A7C II',
        lens: 'FE 35mm F1.4 GM',
        scanner: '',
        filmStock: '',
        boxIso: '',
        iso: '400',
        pushPull: '',
        devProcess: '',
        focalLength: '35mm',
        aperture: 'f/1.4',
        shutterSpeed: '1/500s',
        date: '2026-09-13',
        exifDateTime: '2026:09:13 12:00:00',
        artist: 'Edd',
        frameNumber: '',
        caption: 'Blue hour',
      },
      {
        showDate: true,
        showArtist: true,
        showFrameNumber: true,
        showCaption: true,
        showWatermark: true,
      },
    );

    expect(lines.leftPrimary).toBe('CAMERA: SONY A7C II');
    expect(lines.leftSecondary).toBe('LENS: FE 35MM F1.4 GM');
    expect(lines.leftTertiary).toBe('ARTIST: Edd');
    expect(lines.rightPrimary).toBe('35MM  ·  F/1.4  ·  1/500S');
    expect(lines.rightSecondary).toBe('ISO: 400');
    expect(lines.captionLine).toBe('Blue hour');
  });

  it('formats off-box EI and Push/Pull process cleanly on film frames', () => {
    const offBoxNormal = formatSplitFooterLines(
      {
        mode: 'film',
        camera: 'Praktica FX',
        lens: '50mm f/2.8',
        scanner: 'Noritsu HS-1800',
        filmStock: 'Kodak Vision3 500T',
        boxIso: '500',
        iso: '400',
        pushPull: '',
        devProcess: 'ECN-2',
        focalLength: '',
        aperture: '',
        shutterSpeed: '',
        date: '',
        exifDateTime: '',
        artist: '',
        frameNumber: '',
        caption: '',
      },
      {
        showDate: false,
        showArtist: false,
        showFrameNumber: false,
        showCaption: false,
        showWatermark: true,
      },
    );
    expect(offBoxNormal.rightSecondary).toBe('EI: 400 (BOX 500)  ·  ECN-2');

    const pushed = formatSplitFooterLines(
      {
        mode: 'film',
        camera: 'Nikon F3',
        lens: '35mm f/2',
        scanner: 'Noritsu HS-1800',
        filmStock: 'Ilford HP5 Plus 400',
        boxIso: '400',
        iso: '1600',
        pushPull: '+2',
        devProcess: 'C-41',
        focalLength: '',
        aperture: '',
        shutterSpeed: '',
        date: '',
        exifDateTime: '',
        artist: '',
        frameNumber: '',
        caption: '',
      },
      {
        showDate: false,
        showArtist: false,
        showFrameNumber: false,
        showCaption: false,
        showWatermark: true,
      },
    );
    expect(pushed.rightSecondary).toBe('EI: 1600 (PUSH +2)  ·  C-41');
  });
});
