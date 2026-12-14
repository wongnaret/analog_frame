import piexifModule from 'piexifjs';
import type { PhotoMetadata } from '../types';
import { buildExifFilmDescription, splitCameraMakeModel } from './parser';

// Handle ESM/CJS interop across Vite & Node test environments
const piexif =
  (piexifModule as unknown as { default?: typeof piexifModule }).default ?? piexifModule;

function toAsciiSafe(input: string): string {
  // piexifjs throws if ASCII EXIF fields contain characters outside 0x00..0x7F
  return input
    .normalize('NFKD')
    .replace(/[^\x20-\x7E]/g, '')
    .trim();
}

function resolveExifDateTime(metadata: PhotoMetadata): string {
  if (/^\d{4}:\d{2}:\d{2}\s\d{2}:\d{2}:\d{2}$/.test(metadata.exifDateTime.trim())) {
    return metadata.exifDateTime.trim();
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(metadata.date.trim())) {
    return `${metadata.date.trim().replace(/-/g, ':')} 12:00:00`;
  }
  return '';
}

export interface WriteExifOptions {
  /** Merge updated fields on top of existing EXIF segments instead of replacing everything. */
  preserveExistingExif?: boolean;
  /** 'analog-frame' (default for framed exports) or 'scanner' (for in-place scan tagging). */
  softwareMode?: 'analog-frame' | 'scanner';
}

export function writeExifToJpegDataUrl(
  jpegDataUrl: string,
  metadata: PhotoMetadata,
  options: WriteExifOptions = {},
): string {
  const { preserveExistingExif = false, softwareMode = 'analog-frame' } = options;

  let baseExifObj: Record<string, unknown> = {};
  if (preserveExistingExif) {
    try {
      const loaded = piexif.load(jpegDataUrl) as unknown as Record<string, unknown>;
      if (loaded && typeof loaded === 'object') {
        baseExifObj = loaded;
      }
    } catch {
      baseExifObj = {};
    }
  }

  const zeroth: Record<number, string | number | number[]> = {
    ...((baseExifObj['0th'] as Record<number, string | number | number[]>) ?? {}),
  };
  const exif: Record<number, string | number | number[]> = {
    ...((baseExifObj['Exif'] as Record<number, string | number | number[]>) ?? {}),
  };

  if (softwareMode === 'scanner') {
    const safeScanner = toAsciiSafe(metadata.scanner ?? '');
    if (safeScanner) {
      zeroth[piexif.ImageIFD.Software] = safeScanner;
    }
  } else {
    zeroth[piexif.ImageIFD.Software] = 'Analog Frame';
  }

  if (metadata.camera.trim()) {
    const { make, model } = splitCameraMakeModel(metadata.camera);
    const safeMake = toAsciiSafe(make);
    const safeModel = toAsciiSafe(model);
    if (safeMake) zeroth[piexif.ImageIFD.Make] = safeMake;
    if (safeModel) zeroth[piexif.ImageIFD.Model] = safeModel;
  }

  if (metadata.mode !== 'digital') {
    const desc = toAsciiSafe(
      buildExifFilmDescription(
        metadata.filmStock,
        metadata.iso,
        metadata.boxIso,
        metadata.pushPull,
        metadata.devProcess,
      ),
    );
    const safeFrame = toAsciiSafe(metadata.frameNumber).replace(/^#/, '');
    const userCommentParts = [desc, safeFrame ? `Frame: ${safeFrame}` : ''].filter(Boolean);
    if (desc) {
      zeroth[piexif.ImageIFD.ImageDescription] = desc;
    } else if (preserveExistingExif) {
      delete zeroth[piexif.ImageIFD.ImageDescription];
    }
    if (userCommentParts.length > 0) {
      exif[piexif.ExifIFD.UserComment] = `ASCII\0\0\0${userCommentParts.join(' | ')}`;
    } else if (preserveExistingExif) {
      delete exif[piexif.ExifIFD.UserComment];
    }

    const parsedFrameNum = Number.parseInt(safeFrame, 10);
    if (Number.isFinite(parsedFrameNum) && parsedFrameNum >= 0 && piexif.ImageIFD.ImageNumber) {
      zeroth[piexif.ImageIFD.ImageNumber] = parsedFrameNum;
    }
  }

  if (metadata.artist.trim()) {
    const safeArtist = toAsciiSafe(metadata.artist);
    if (safeArtist) {
      zeroth[piexif.ImageIFD.Artist] = safeArtist;
      zeroth[piexif.ImageIFD.Copyright] = safeArtist;
    }
  } else if (preserveExistingExif) {
    delete zeroth[piexif.ImageIFD.Artist];
    delete zeroth[piexif.ImageIFD.Copyright];
  }

  const lensTag = piexif.ExifIFD.LensModel ?? 0xa434;
  const safeLens = toAsciiSafe(metadata.lens);
  if (safeLens) {
    exif[lensTag] = safeLens;
  } else if (preserveExistingExif) {
    delete exif[lensTag];
  }

  const parsedIso = Number.parseInt(metadata.iso.trim(), 10);
  if (Number.isFinite(parsedIso) && parsedIso > 0) {
    exif[piexif.ExifIFD.ISOSpeedRatings] = parsedIso;
  }

  const exifDateTime = resolveExifDateTime(metadata);
  if (exifDateTime) {
    zeroth[piexif.ImageIFD.DateTime] = exifDateTime;
    exif[piexif.ExifIFD.DateTimeOriginal] = exifDateTime;
    exif[piexif.ExifIFD.DateTimeDigitized] = exifDateTime;
  }

  const nextExifObj: Record<string, unknown> = preserveExistingExif
    ? { ...baseExifObj, '0th': zeroth, Exif: exif }
    : { '0th': zeroth, Exif: exif };

  const exifBytes = piexif.dump(nextExifObj as Parameters<typeof piexif.dump>[0]);
  return piexif.insert(exifBytes, jpegDataUrl);
}

export function dataUrlToBlob(dataUrl: string): Blob {
  const [header, base64] = dataUrl.split(',');
  const mimeMatch = header.match(/data:([^;]+)/);
  const mime = mimeMatch ? mimeMatch[1] : 'image/jpeg';
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mime });
}

export async function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error ?? new Error('Failed to read blob'));
    reader.readAsDataURL(blob);
  });
}

export async function writeExifToJpegBlob(
  blob: Blob,
  metadata: PhotoMetadata,
  options?: WriteExifOptions,
): Promise<Blob> {
  try {
    const dataUrl = await blobToDataUrl(blob);
    const taggedDataUrl = writeExifToJpegDataUrl(dataUrl, metadata, options);
    return dataUrlToBlob(taggedDataUrl);
  } catch {
    return blob;
  }
}
