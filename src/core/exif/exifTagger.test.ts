import exifr from 'exifr';
import { describe, expect, it } from 'vitest';
import type { PhotoMetadata } from '../types';
import {
  buildDistributedExifTimestamps,
  buildSequentialExifTimestamp,
  compareFileNamesNaturally,
  detectDuplicateTimestampIds,
  formatCompactExifTimestamp,
  isJpegFileName,
  shiftIsoDate,
  suggestNextStartTimeForDate,
} from './fileSystem';
import { parseAnalogExif } from './parser';
import { writeExifToJpegDataUrl } from './writer';

const MINIMAL_1X1_JPEG_DATA_URL =
  'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=';

const BASE_FILM_META: PhotoMetadata = {
  mode: 'film',
  camera: 'Praktica FX',
  lens: 'Carl Zeiss Jena Tessar 50mm f/2.8',
  scanner: 'Noritsu HS-1800',
  filmStock: 'Kodak Vision3 500T AHU',
  boxIso: '500',
  iso: '400',
  pushPull: '',
  devProcess: 'ECN-2',
  focalLength: '',
  aperture: '',
  shutterSpeed: '',
  date: '2026-12-14',
  exifDateTime: '2026:12:14 14:30:00',
  artist: 'Wongnaret',
  frameNumber: '07',
  caption: '',
};

describe('EXIF Tagger helpers (fileSystem & lossless writer)', () => {
  it('filters JPEG filenames and sorts roll frames naturally', () => {
    expect(isJpegFileName('000041400001.jpg')).toBe(true);
    expect(isJpegFileName('SCAN_02.JPEG')).toBe(true);
    expect(isJpegFileName('frame.png')).toBe(false);
    expect(isJpegFileName('notes.txt')).toBe(false);

    const names = ['roll_10.jpg', 'roll_2.jpg', 'roll_1.jpg', 'roll_20.jpg'];
    expect([...names].sort(compareFileNamesNaturally)).toEqual([
      'roll_1.jpg',
      'roll_2.jpg',
      'roll_10.jpg',
      'roll_20.jpg',
    ]);
  });

  it('builds sequential +1s wall-clock EXIF timestamps across a roll', () => {
    expect(buildSequentialExifTimestamp('2026-12-14', '14:30:59', 0)).toEqual({
      date: '2026-12-14',
      exifDateTime: '2026:12:14 14:30:59',
    });
    expect(buildSequentialExifTimestamp('2026-12-14', '14:30:59', 1)).toEqual({
      date: '2026-12-14',
      exifDateTime: '2026:12:14 14:31:00',
    });
    expect(buildSequentialExifTimestamp('invalid', '12:00:00', 0)).toBeNull();
  });

  it('distributes timestamps by Step (+1m) or Spread (Start -> End) and auto-continues without collisions', () => {
    const stepped = buildDistributedExifTimestamps({
      date: '2026-09-13',
      startTime: '09:00:00',
      mode: 'step',
      stepSeconds: 60,
      count: 3,
    });
    expect(stepped.map((s) => s.exifDateTime)).toEqual([
      '2026:09:13 09:00:00',
      '2026:09:13 09:01:00',
      '2026:09:13 09:02:00',
    ]);

    const spread = buildDistributedExifTimestamps({
      date: '2026-09-13',
      startTime: '09:00:00',
      endTime: '10:00:00',
      mode: 'spread',
      stepSeconds: 1,
      count: 5,
    });
    expect(spread.map((s) => s.exifDateTime)).toEqual([
      '2026:09:13 09:00:00',
      '2026:09:13 09:15:00',
      '2026:09:13 09:30:00',
      '2026:09:13 09:45:00',
      '2026:09:13 10:00:00',
    ]);

    const mockItems = [
      { id: '1', metadata: { date: '2026-09-13', exifDateTime: '2026:09:13 09:00:00' } },
      { id: '2', metadata: { date: '2026-09-13', exifDateTime: '2026:09:13 09:05:00' } },
      { id: '3', metadata: { date: '2026-09-13', exifDateTime: '2026:09:13 09:05:00' } },
      { id: '4', metadata: { date: '', exifDateTime: '' } },
    ];
    expect(
      suggestNextStartTimeForDate(mockItems, new Set(['4']), '2026-09-13', 60),
    ).toEqual({ startTime: '09:06:00', sourceIndex: 2 });

    expect(Array.from(detectDuplicateTimestampIds(mockItems))).toEqual(['2', '3']);
    expect(formatCompactExifTimestamp('2026:09:13 09:05:00', '2026-09-13')).toBe(
      '09/13 09:05:00',
    );
    expect(shiftIsoDate('2026-09-30', 1)).toBe('2026-10-01');
    expect(shiftIsoDate('2026-10-01', -1)).toBe('2026-09-30');
  });

  it('preserves scanner Software tag and merges EXIF losslessly in scanner mode', async () => {
    const firstPass = writeExifToJpegDataUrl(
      MINIMAL_1X1_JPEG_DATA_URL,
      BASE_FILM_META,
      { preserveExistingExif: true, softwareMode: 'scanner' },
    );

    // Second pass: change only Lens (simulating per-frame lens tagging in a mixed folder)
    const secondPass = writeExifToJpegDataUrl(
      firstPass,
      {
        ...BASE_FILM_META,
        lens: 'Helios 44-2 58mm f/2',
      },
      { preserveExistingExif: true, softwareMode: 'scanner' },
    );

    const base64 = secondPass.split(',')[1];
    const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
    const raw = (await exifr.parse(bytes, {
      tiff: true,
      exif: true,
      userComment: true,
    })) as Record<string, unknown>;

    const { metadata, detected } = parseAnalogExif(raw);
    expect(metadata.camera).toBe('Praktica FX');
    expect(metadata.lens).toBe('Helios 44-2 58mm f/2');
    expect(metadata.scanner).toBe('Noritsu HS-1800');
    expect(metadata.filmStock).toBe('Kodak Vision3 500T AHU');
    expect(metadata.boxIso).toBe('500');
    expect(metadata.iso).toBe('400');
    expect(metadata.devProcess).toBe('ECN-2');
    expect(metadata.exifDateTime).toBe('2026:12:14 14:30:00');
    expect(detected.scanner).toBe(true);
    expect(detected.devProcess).toBe(true);
  });
});
