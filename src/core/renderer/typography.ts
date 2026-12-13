import { formatFilmExposureDisplay } from '../presets/filmStocks';
import type { MattePalette, MetadataVisibility, PhotoMetadata } from '../types';
import type { Rect } from './layout';

export const DEFAULT_WATERMARK_TEXT = 'ANALOG FRAME';

export interface SplitFooterLines {
  leftPrimary: string;
  leftSecondary: string;
  leftTertiary: string;
  rightPrimary: string;
  rightSecondary: string;
  captionLine: string;
}

export function formatSplitFooterLines(
  metadata: PhotoMetadata,
  visibility: MetadataVisibility,
): SplitFooterLines {
  const camera = metadata.camera.trim();
  const lens = metadata.lens.trim();
  const scanner = (metadata.scanner ?? '').trim();
  const artist = visibility.showArtist ? metadata.artist.trim() : '';

  const captionLine =
    visibility.showCaption && metadata.caption.trim()
      ? metadata.caption.trim()
      : '';

  const leftPrimary = (
    camera ? `CAMERA: ${camera}` : lens ? `LENS: ${lens}` : ''
  ).toUpperCase();
  const leftSecondary =
    camera && lens ? `LENS: ${lens}`.toUpperCase() : '';

  if (metadata.mode === 'digital') {
    const leftTertiary = artist ? `ARTIST: ${artist}` : '';

    const rightPrimary = [
      metadata.focalLength?.trim() ?? '',
      metadata.aperture?.trim() ?? '',
      metadata.shutterSpeed?.trim() ?? '',
    ]
      .filter(Boolean)
      .join('  ·  ')
      .toUpperCase();

    const rightSecondary = metadata.iso.trim()
      ? `ISO: ${metadata.iso.trim()}`
      : '';

    return {
      leftPrimary,
      leftSecondary,
      leftTertiary,
      rightPrimary,
      rightSecondary,
      captionLine,
    };
  }

  const leftTertiary = [
    scanner ? `SCANNER: ${scanner}` : '',
    artist ? `ARTIST: ${artist}` : '',
  ]
    .filter(Boolean)
    .join('  ·  ');

  const rightPrimary = metadata.filmStock.trim()
    ? `FILM: ${metadata.filmStock.trim().toUpperCase()}`
    : '';
  const rightSecondary = formatFilmExposureDisplay({
    boxIso: metadata.boxIso,
    iso: metadata.iso,
    pushPull: metadata.pushPull,
    devProcess: metadata.devProcess,
  }).footerText;

  return {
    leftPrimary,
    leftSecondary,
    leftTertiary,
    rightPrimary,
    rightSecondary,
    captionLine,
  };
}

function drawFittedAlignedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  align: CanvasTextAlign,
  fontTemplate: (size: number) => string,
  baseSize: number,
  minSize: number,
): void {
  let size = baseSize;
  ctx.textAlign = align;
  ctx.font = fontTemplate(size);
  while (size > minSize && ctx.measureText(text).width > maxWidth) {
    size -= 1.5;
    ctx.font = fontTemplate(size);
  }
  ctx.fillText(text, x, y, maxWidth);
}

export function drawOuterTypography(
  ctx: CanvasRenderingContext2D,
  footer: Rect,
  metadata: PhotoMetadata,
  visibility: MetadataVisibility,
  palette: MattePalette,
  scale: number,
): void {
  const {
    leftPrimary,
    leftSecondary,
    leftTertiary,
    rightPrimary,
    rightSecondary,
    captionLine,
  } = formatSplitFooterLines(metadata, visibility);

  const hasLeft = Boolean(leftPrimary || leftSecondary || leftTertiary);
  const hasRight = Boolean(rightPrimary || rightSecondary);

  if (!hasLeft && !hasRight && !captionLine) {
    return;
  }

  ctx.save();
  ctx.textBaseline = 'middle';

  const hasPrimaryRow = Boolean(leftPrimary || rightPrimary);
  const hasTertiaryRow = Boolean(leftTertiary);
  const hasSecondaryRow = Boolean(
    leftSecondary || (!hasTertiaryRow && rightSecondary),
  );
  const splitRowHeight =
    (hasPrimaryRow ? 66 * scale : 0) +
    (hasSecondaryRow ? 56 * scale : 0) +
    (hasTertiaryRow ? 46 * scale : 0);
  const captionHeight = captionLine ? 52 * scale : 0;
  const totalHeight = splitRowHeight + captionHeight;

  let cursorY = footer.y + Math.max(12 * scale, (footer.height - totalHeight) / 2);

  const leftX = footer.x;
  const leftMaxW = footer.width * 0.56;
  const rightX = footer.x + footer.width;
  const rightMaxW = footer.width * 0.40;

  if (hasPrimaryRow) {
    const primaryY = cursorY + 32 * scale;
    if (leftPrimary) {
      ctx.fillStyle = palette.primaryText;
      drawFittedAlignedText(
        ctx,
        leftPrimary,
        leftX,
        primaryY,
        leftMaxW,
        'left',
        (s) => `700 ${s}px "Space Grotesk", -apple-system, BlinkMacSystemFont, sans-serif`,
        58 * scale,
        30 * scale,
      );
    }
    if (rightPrimary) {
      ctx.fillStyle = palette.primaryText;
      drawFittedAlignedText(
        ctx,
        rightPrimary,
        rightX,
        primaryY,
        rightMaxW,
        'right',
        (s) => `600 ${s}px "Space Grotesk", -apple-system, BlinkMacSystemFont, sans-serif`,
        52 * scale,
        26 * scale,
      );
    }
    cursorY += 66 * scale;
  }

  if (hasSecondaryRow) {
    const secondaryY = cursorY + 28 * scale;
    if (leftSecondary) {
      ctx.fillStyle = palette.primaryText;
      drawFittedAlignedText(
        ctx,
        leftSecondary,
        leftX,
        secondaryY,
        leftMaxW,
        'left',
        (s) => `600 ${s}px "Space Grotesk", -apple-system, BlinkMacSystemFont, sans-serif`,
        46 * scale,
        24 * scale,
      );
    }
    if (!hasTertiaryRow && rightSecondary) {
      ctx.fillStyle = palette.secondaryText;
      drawFittedAlignedText(
        ctx,
        rightSecondary,
        rightX,
        secondaryY,
        rightMaxW,
        'right',
        (s) => `500 ${s}px "JetBrains Mono", ui-monospace, monospace`,
        34 * scale,
        20 * scale,
      );
    }
    cursorY += 56 * scale;
  }

  if (hasTertiaryRow) {
    const tertiaryY = cursorY + 22 * scale;
    if (leftTertiary) {
      ctx.fillStyle = palette.secondaryText;
      drawFittedAlignedText(
        ctx,
        leftTertiary,
        leftX,
        tertiaryY,
        leftMaxW,
        'left',
        (s) => `500 ${s}px "JetBrains Mono", ui-monospace, monospace`,
        34 * scale,
        20 * scale,
      );
    }
    if (rightSecondary) {
      ctx.fillStyle = palette.secondaryText;
      drawFittedAlignedText(
        ctx,
        rightSecondary,
        rightX,
        tertiaryY,
        rightMaxW,
        'right',
        (s) => `500 ${s}px "JetBrains Mono", ui-monospace, monospace`,
        34 * scale,
        20 * scale,
      );
    }
    cursorY += 46 * scale;
  }

  if (captionLine) {
    const captionY = cursorY + 28 * scale;
    ctx.fillStyle = palette.secondaryText;
    drawFittedAlignedText(
      ctx,
      `“${captionLine}”`,
      footer.x + footer.width / 2,
      captionY,
      footer.width * 0.92,
      'center',
      (s) => `italic 400 ${s}px "Newsreader", Georgia, serif`,
      38 * scale,
      22 * scale,
    );
  }

  ctx.restore();
}

export function drawFooterWatermark(
  ctx: CanvasRenderingContext2D,
  watermarkRegion: Rect,
  watermarkText: string,
  visible: boolean,
  palette: MattePalette,
  scale: number,
): void {
  const clean = watermarkText.trim();
  if (!visible || !clean) return;

  const label = clean.toUpperCase();
  const fontSize = Math.max(9, 22 * scale);
  const tracking = 4 * scale;

  ctx.save();
  ctx.fillStyle = palette.secondaryText;
  ctx.globalAlpha = 0.45;
  ctx.font = `500 ${fontSize}px "JetBrains Mono", ui-monospace, monospace`;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';

  const chars = Array.from(label);
  const widths = chars.map((ch) => ctx.measureText(ch).width);
  const totalWidth =
    widths.reduce((acc, w) => acc + w, 0) +
    Math.max(0, chars.length - 1) * tracking;

  const maxWidth = watermarkRegion.width * 0.9;
  const centerY = watermarkRegion.y + watermarkRegion.height / 2;

  if (totalWidth > maxWidth) {
    ctx.textAlign = 'center';
    ctx.fillText(label, watermarkRegion.x + watermarkRegion.width / 2, centerY, maxWidth);
    ctx.restore();
    return;
  }

  let cursorX = watermarkRegion.x + (watermarkRegion.width - totalWidth) / 2;
  for (let i = 0; i < chars.length; i++) {
    ctx.fillText(chars[i], cursorX, centerY);
    cursorX += widths[i] + tracking;
  }

  ctx.restore();
}
