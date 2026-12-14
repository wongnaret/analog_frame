import { zipSync } from 'fflate';
import { triggerBlobDownload } from '../export/exporter';
import type { PhotoMetadata } from '../types';
import { writeExifToJpegBlob } from './writer';

export interface FileSystemWritableFileStreamLike {
  write: (data: Blob | BufferSource | string) => Promise<void>;
  close: () => Promise<void>;
}

export interface FileSystemFileHandleLike {
  kind: 'file';
  name: string;
  getFile: () => Promise<File>;
  createWritable: () => Promise<FileSystemWritableFileStreamLike>;
}

export interface FileSystemDirectoryHandleLike {
  kind: 'directory';
  name: string;
  values: () => AsyncIterable<FileSystemFileHandleLike | { kind: 'directory'; name: string }>;
}

export interface TaggerFileSource {
  name: string;
  handle: FileSystemFileHandleLike | null;
  file: File | null;
}

const JPEG_EXT_REGEX = /\.jpe?g$/i;

export function isJpegFileName(name: string): boolean {
  return JPEG_EXT_REGEX.test(name.trim());
}

export function supportsDirectoryPicker(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof (window as unknown as { showDirectoryPicker?: unknown })
      .showDirectoryPicker === 'function'
  );
}

const naturalCollator = new Intl.Collator(undefined, {
  numeric: true,
  sensitivity: 'base',
});

export function compareFileNamesNaturally(a: string, b: string): number {
  return naturalCollator.compare(a, b);
}

export async function pickJpegFolder(): Promise<{
  folderName: string;
  entries: TaggerFileSource[];
} | null> {
  if (!supportsDirectoryPicker()) {
    throw new Error(
      'Direct folder access requires Chrome or Edge on desktop. Use "Select JPEG Files" instead.',
    );
  }

  const picker = (
    window as unknown as {
      showDirectoryPicker: (options?: {
        mode?: 'read' | 'readwrite';
      }) => Promise<FileSystemDirectoryHandleLike>;
    }
  ).showDirectoryPicker;

  try {
    const dirHandle = await picker({ mode: 'readwrite' });
    const entries: TaggerFileSource[] = [];

    for await (const entry of dirHandle.values()) {
      if (entry.kind === 'file' && isJpegFileName(entry.name)) {
        entries.push({
          name: entry.name,
          handle: entry,
          file: null,
        });
      }
    }

    entries.sort((a, b) => compareFileNamesNaturally(a.name, b.name));
    return {
      folderName: dirHandle.name,
      entries,
    };
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') {
      return null;
    }
    throw error;
  }
}

export async function generateThumbnailUrl(
  file: File,
  maxWidth = 300,
): Promise<{ thumbUrl: string; width: number; height: number }> {
  // Fast native browser decode+resize path (avoids holding 24MP bitmaps in RAM)
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file, {
        resizeWidth: maxWidth,
        resizeQuality: 'medium',
      });
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, bitmap.width);
      canvas.height = Math.max(1, bitmap.height);
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(bitmap, 0, 0);
      }
      const width = bitmap.width;
      const height = bitmap.height;
      bitmap.close();

      const thumbBlob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, 'image/jpeg', 0.76),
      );
      if (thumbBlob) {
        return {
          thumbUrl: URL.createObjectURL(thumbBlob),
          width,
          height,
        };
      }
    } catch {
      // Fall back to standard Image element decoding
    }
  }

  const rawUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Failed to decode JPEG thumbnail'));
      el.src = rawUrl;
    });

    const scale = Math.min(1, maxWidth / Math.max(1, img.naturalWidth));
    const width = Math.max(1, Math.round(img.naturalWidth * scale));
    const height = Math.max(1, Math.round(img.naturalHeight * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.drawImage(img, 0, 0, width, height);
    }

    const thumbBlob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/jpeg', 0.76),
    );
    if (!thumbBlob) {
      return { thumbUrl: rawUrl, width: img.naturalWidth, height: img.naturalHeight };
    }

    URL.revokeObjectURL(rawUrl);
    return {
      thumbUrl: URL.createObjectURL(thumbBlob),
      width: img.naturalWidth,
      height: img.naturalHeight,
    };
  } catch (error) {
    URL.revokeObjectURL(rawUrl);
    throw error;
  }
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

/**
 * Computes sequential wall-clock EXIF timestamps (+offsetSeconds) without UTC shift,
 * matching fix_exif.ps1 (+1s per frame so photo libraries preserve exact roll order).
 */
export function buildSequentialExifTimestamp(
  dateStr: string,
  startTimeStr: string,
  offsetSeconds: number,
): { date: string; exifDateTime: string } | null {
  const dateMatch = dateStr.trim().match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (!dateMatch) return null;

  const timeClean = startTimeStr.trim() || '12:00:00';
  const timeMatch = timeClean.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
  const hh = timeMatch ? Number(timeMatch[1]) : 12;
  const mm = timeMatch ? Number(timeMatch[2]) : 0;
  const ss = timeMatch ? Number(timeMatch[3] ?? 0) : 0;

  const base = new Date(
    Number(dateMatch[1]),
    Number(dateMatch[2]) - 1,
    Number(dateMatch[3]),
    hh,
    mm,
    ss + Math.max(0, Math.round(offsetSeconds)),
  );

  if (Number.isNaN(base.getTime())) return null;

  const y = base.getFullYear();
  const m = pad2(base.getMonth() + 1);
  const d = pad2(base.getDate());
  const outH = pad2(base.getHours());
  const outM = pad2(base.getMinutes());
  const outS = pad2(base.getSeconds());

  return {
    date: `${y}-${m}-${d}`,
    exifDateTime: `${y}:${m}:${d} ${outH}:${outM}:${outS}`,
  };
}

export async function writeTaggedJpegInPlace(
  handle: FileSystemFileHandleLike,
  metadata: PhotoMetadata,
): Promise<void> {
  const originalFile = await handle.getFile();
  const taggedBlob = await writeExifToJpegBlob(originalFile, metadata, {
    preserveExistingExif: true,
    softwareMode: 'scanner',
  });
  const writable = await handle.createWritable();
  try {
    await writable.write(taggedBlob);
  } finally {
    await writable.close();
  }
}

export async function exportTaggedJpegsAsZip(
  items: Array<{
    fileName: string;
    handle: FileSystemFileHandleLike | null;
    file: File | null;
    metadata: PhotoMetadata;
  }>,
  folderName: string,
  onProgress?: (completed: number, total: number) => void,
): Promise<void> {
  const entries: Record<string, Uint8Array> = {};
  const usedNames = new Map<string, number>();

  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    const sourceFile = item.handle ? await item.handle.getFile() : item.file;
    if (!sourceFile) {
      onProgress?.(i + 1, items.length);
      continue;
    }

    const taggedBlob = await writeExifToJpegBlob(sourceFile, item.metadata, {
      preserveExistingExif: true,
      softwareMode: 'scanner',
    });
    const bytes = new Uint8Array(await taggedBlob.arrayBuffer());

    let name = item.fileName;
    const count = usedNames.get(name) ?? 0;
    usedNames.set(name, count + 1);
    if (count > 0) {
      name = name.replace(/(\.[^.]+)$/, `_${count + 1}$1`);
    }

    entries[name] = bytes;
    onProgress?.(i + 1, items.length);
  }

  const zipBytes = zipSync(entries, { level: 0 });
  const zipBlob = new Blob([zipBytes], { type: 'application/zip' });
  const safeFolder =
    folderName
      .trim()
      .replace(/[^a-zA-Z0-9_-]+/g, '_')
      .replace(/^_+|_+$/g, '') || 'exif_tagged';
  triggerBlobDownload(zipBlob, `${safeFolder}_exif.zip`);
}
