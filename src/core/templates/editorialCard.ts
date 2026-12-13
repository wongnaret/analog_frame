import { drawRotatedImage, fitRectInBox, getRotatedDimensions } from '../renderer/layout';
import {
  formatFilmExposureDisplay,
  getFilmAccentColor,
} from '../presets/filmStocks';
import type { FrameTemplate } from './types';

export const editorialCardTemplate: FrameTemplate = {
  id: 'editorial-card',
  name: 'Editorial Card',
  shortDescription: 'Archival spec sheet & bold typography',
  supportsDiptych: false,
  usesCustomFooter: true,
  render(ctx, { frameRegion, scale, primaryImage, metadata, visibility, palette }) {
    const rotDims = getRotatedDimensions(
      primaryImage.width,
      primaryImage.height,
      primaryImage.rotation,
    );

    const cardPad = Math.round(36 * scale);
    const specBlockH = Math.round(380 * scale);

    const innerPhotoBox = {
      x: frameRegion.x + cardPad,
      y: frameRegion.y + cardPad,
      width: frameRegion.width - cardPad * 2,
      height: Math.max(120, frameRegion.height - cardPad * 2 - specBlockH),
    };

    const photoRect = fitRectInBox(rotDims.width, rotDims.height, innerPhotoBox);

    // Card bounds closely wrap the fitted photo width (with minimum readable width)
    const minCardWidth = Math.min(frameRegion.width, Math.round(frameRegion.width * 0.78));
    const cardWidth = Math.max(photoRect.width + cardPad * 2, minCardWidth);
    const cardX = frameRegion.x + (frameRegion.width - cardWidth) / 2;
    const cardY = photoRect.y - cardPad;
    const cardHeight = photoRect.height + cardPad * 2 + specBlockH;

    // Archival card surface
    ctx.save();
    ctx.shadowColor =
      palette.id === 'darkroom' ? 'rgba(0, 0, 0, 0.55)' : 'rgba(0, 0, 0, 0.1)';
    ctx.shadowBlur = 32 * scale;
    ctx.shadowOffsetY = 10 * scale;
    ctx.fillStyle = palette.id === 'white' ? '#F7F4ED' : palette.cardBg;
    ctx.fillRect(cardX, cardY, cardWidth, cardHeight);
    ctx.restore();

    ctx.save();
    ctx.strokeStyle = palette.hairline;
    ctx.lineWidth = Math.max(1, 2 * scale);
    ctx.strokeRect(cardX, cardY, cardWidth, cardHeight);
    ctx.restore();

    // Draw photo
    drawRotatedImage(ctx, primaryImage.source, photoRect, primaryImage.rotation);

    // Spec typography block below photo
    const specLeft = cardX + cardPad;
    const specWidth = cardWidth - cardPad * 2;
    let cursorY = photoRect.y + photoRect.height + 42 * scale;

    const isDigital = metadata.mode === 'digital';

    // Film / Camera brand accent rule
    ctx.save();
    ctx.fillStyle = isDigital ? '#E8A838' : getFilmAccentColor(metadata.filmStock);
    ctx.fillRect(specLeft, cursorY - 20 * scale, Math.round(74 * scale), Math.round(6 * scale));

    // Title
    const headline = isDigital
      ? (metadata.camera.trim() || 'DIGITAL ARCHIVE').toUpperCase()
      : (metadata.filmStock.trim() || metadata.camera.trim() || 'ANALOG ARCHIVE').toUpperCase();
    ctx.fillStyle = palette.primaryText;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    let titleSize = 52 * scale;
    ctx.font = `700 ${titleSize}px "Space Grotesk", sans-serif`;
    while (titleSize > 24 * scale && ctx.measureText(headline).width > specWidth) {
      titleSize -= 2;
      ctx.font = `700 ${titleSize}px "Space Grotesk", sans-serif`;
    }
    ctx.fillText(headline, specLeft, cursorY, specWidth);
    cursorY += titleSize + 20 * scale;

    // 2-column spec rows (Left: film/exposure specs, Right: Camera / Lens / Scanner)
    const filmExposure = formatFilmExposureDisplay({
      boxIso: metadata.boxIso,
      iso: metadata.iso,
      pushPull: metadata.pushPull,
      devProcess: metadata.devProcess,
    });

    const leftSpecs: Array<[string, string]> = isDigital
      ? [
          ['ISO', metadata.iso.trim() || '—'],
          ...(metadata.shutterSpeed?.trim()
            ? ([['SHUTTER', metadata.shutterSpeed.trim()]] as Array<[string, string]>)
            : []),
        ]
      : [
          [filmExposure.cardPrimaryLabel, filmExposure.cardPrimaryValue],
          ...(filmExposure.cardProcessValue
            ? ([['DEV', filmExposure.cardProcessValue]] as Array<[string, string]>)
            : []),
          ...(visibility.showFrameNumber && metadata.frameNumber.trim()
            ? ([['FRAME', `#${metadata.frameNumber.trim()}`]] as Array<[string, string]>)
            : []),
        ];

    if (visibility.showDate && metadata.date.trim()) {
      leftSpecs.push(['DATE', metadata.date.trim()]);
    }
    if (visibility.showArtist && metadata.artist.trim()) {
      leftSpecs.push(['ARTIST', metadata.artist.trim()]);
    }

    const rightSpecs: Array<[string, string]> = isDigital
      ? [
          ['LENS', metadata.lens.trim() || '—'],
          ...(metadata.focalLength?.trim()
            ? ([['FOCAL', metadata.focalLength.trim()]] as Array<[string, string]>)
            : []),
          ...(metadata.aperture?.trim()
            ? ([['APERTURE', metadata.aperture.trim()]] as Array<[string, string]>)
            : []),
        ]
      : [
          ['CAMERA', metadata.camera.trim() || '—'],
          ['LENS', metadata.lens.trim() || '—'],
          ...(metadata.scanner?.trim()
            ? ([['SCANNER', metadata.scanner.trim()]] as Array<[string, string]>)
            : []),
        ];

    const rowFontSize = Math.max(13, 28 * scale);
    const labelFontSize = Math.round(rowFontSize * 0.78);
    const rowStep = rowFontSize + 18 * scale;
    const colGap = 24 * scale;
    const leftColWidth = Math.round(specWidth * 0.36);
    const rightColWidth = specWidth - leftColWidth - colGap;
    const rightColX = specLeft + leftColWidth + colGap;

    const visibleLeft = leftSpecs.slice(0, 4);
    const visibleRight = rightSpecs.slice(0, 3);
    const totalRows = Math.max(visibleLeft.length, visibleRight.length);

    const drawSpecColumn = (
      items: Array<[string, string]>,
      colX: number,
      colW: number,
    ) => {
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      items.forEach(([label, value], rowIdx) => {
        // Align label & value to the exact same alphabetic baseline across columns
        const baselineY = cursorY + rowIdx * rowStep + rowFontSize;

        ctx.fillStyle = palette.secondaryText;
        ctx.font = `600 ${labelFontSize}px "JetBrains Mono", monospace`;
        ctx.fillText(label, colX, baselineY);

        const labelW = ctx.measureText(label).width + 14 * scale;
        const maxValueW = Math.max(40, colW - labelW);

        let valueSize = rowFontSize;
        ctx.fillStyle = palette.primaryText;
        ctx.font = `500 ${valueSize}px "JetBrains Mono", monospace`;
        while (
          valueSize > Math.max(10, Math.round(rowFontSize * 0.6)) &&
          ctx.measureText(value).width > maxValueW
        ) {
          valueSize -= 1;
          ctx.font = `500 ${valueSize}px "JetBrains Mono", monospace`;
        }
        ctx.fillText(value, colX + labelW, baselineY, maxValueW);
      });
    };

    drawSpecColumn(visibleLeft, specLeft, leftColWidth);
    drawSpecColumn(visibleRight, rightColX, rightColWidth);

    if (visibility.showCaption && metadata.caption.trim()) {
      const captionY = cursorY + totalRows * rowStep + 14 * scale;
      ctx.textBaseline = 'top';
      ctx.fillStyle = palette.secondaryText;
      ctx.font = `italic 400 ${Math.round(23 * scale)}px "Newsreader", Georgia, serif`;
      ctx.fillText(`“${metadata.caption.trim()}”`, specLeft, captionY, specWidth);
    }

    ctx.restore();
  },
};
