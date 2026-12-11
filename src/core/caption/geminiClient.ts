import { loadImageElement } from '../export/exporter';
import { formatFilmExposureDisplay } from '../presets/filmStocks';
import { formatInstagramCaption } from './generator';
import { buildDefaultHashtags, extractHashtagsFromText } from './hashtags';
import type { AiTokenUsage, GenerateAiCaptionParams } from './types';

const GEMINI_ENDPOINT =
  'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent';

const AI_PREVIEW_MAX_SIDE = 1024;
const AI_PREVIEW_JPEG_QUALITY = 0.82;
const MAX_CACHED_IMAGES = 12;
const encodedImageCache = new Map<string, string>();

const SYSTEM_INSTRUCTION = `You are an editorial photography caption writer for the minimalist Instagram account @flk.analog.

Core Approach (Photo-First):
1. Look closely at the attached photograph FIRST: notice the actual subject, light, shadows, color palette, street/place details, textures, and quiet human moments.
2. Express the atmosphere and story of what is genuinely in the image. Use camera, lens, film stock, and EI/push-pull metadata ONLY as subtle supporting tonal context (e.g. tungsten warmth, night grain, monochrome contrast) — never make the camera/film the main subject of the prose because the gear block already appears below.
3. Write 4 distinct caption variations in English, each 1 to 2 concise sentences (max 25 words per variation).
4. Tone: Stoic, understated, observant, poetic without melodrama. No emojis, no exclamation marks, no conversational filler.
5. Strictly AVOID generic camera/film clichés such as: "silver halide", "vintage glass", "mechanical rhythm", "one frame at a time", "through the lens", "captured on film", "timeless", "frozen in time".

Hashtag Selection Rules (Instagram max 5 hashtags — sharp and high-signal):
1. Select AT MOST 5 hashtags total (never exceed 5).
2. Film mode mix: 2 core analog tags (e.g. #35mmfilm #analogphotography) + 2 sharp camera/format tags (e.g. #pentax17 #halfframe, #nikonf3 #nikkorlens, #prakticafx #m42lens) + 1 specific film stock tag if provided (e.g. #ilfordhp5, #kodakvision3).
3. Digital mode mix: 3 sharp photography/mood tags (e.g. #streetphotography #digitalphotography #lightandshadow) + 2 camera/brand tags (e.g. #sonya7cii #sonyalpha).

Output Format:
Return ONLY valid JSON with this exact shape:
{
  "captions": ["variation 1", "variation 2", "variation 3", "variation 4"],
  "hashtags": ["#tag1", "#tag2", "#tag3", "#tag4", "#tag5"]
}`;

async function downscalePhotoToBase64Jpeg(
  objectUrl: string,
  maxSide = AI_PREVIEW_MAX_SIDE,
): Promise<string> {
  const cached = encodedImageCache.get(objectUrl);
  if (cached) return cached;

  const img = await loadImageElement(objectUrl);
  const ratio = Math.min(1, maxSide / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
  const width = Math.max(1, Math.round((img.naturalWidth || maxSide) * ratio));
  const height = Math.max(1, Math.round((img.naturalHeight || maxSide) * ratio));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Failed to prepare image for AI analysis');
  }
  ctx.drawImage(img, 0, 0, width, height);
  const dataUrl = canvas.toDataURL('image/jpeg', AI_PREVIEW_JPEG_QUALITY);
  const base64 = dataUrl.split(',')[1] ?? '';

  if (base64) {
    if (encodedImageCache.size >= MAX_CACHED_IMAGES) {
      const oldestKey = encodedImageCache.keys().next().value;
      if (oldestKey) encodedImageCache.delete(oldestKey);
    }
    encodedImageCache.set(objectUrl, base64);
  }

  return base64;
}

export interface AiCaptionResult {
  text: string;
  openingLine: string;
  openingLines: string[];
  hashtags: string[];
  usage: AiTokenUsage | null;
}

export function parseGeminiCaptionResponse(rawText: string): {
  captions: string[];
  hashtags: string[];
} {
  const cleaned = rawText
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  try {
    const parsed = JSON.parse(cleaned) as {
      captions?: unknown;
      hashtags?: unknown;
    };
    const captions = Array.isArray(parsed.captions)
      ? parsed.captions
          .map((item) => (typeof item === 'string' ? item.trim() : ''))
          .filter(
            (line) =>
              Boolean(line) &&
              !/^(Camera|Lens|Film|Scanner|Settings):/i.test(line) &&
              !line.startsWith('#'),
          )
      : [];
    const hashtags = Array.isArray(parsed.hashtags)
      ? extractHashtagsFromText(
          parsed.hashtags
            .filter((item): item is string => typeof item === 'string')
            .join(' '),
        )
      : extractHashtagsFromText(rawText);

    if (captions.length > 0 || hashtags.length > 0) {
      return {
        captions: Array.from(new Set(captions)).slice(0, 4),
        hashtags: hashtags.slice(0, 5),
      };
    }
  } catch {
    // Fall back to plain-text parsing below
  }

  const hashtags = extractHashtagsFromText(rawText).slice(0, 5);
  const firstParagraph = rawText.split(/\n\s*\n/)[0]?.trim() ?? '';
  const captions =
    firstParagraph &&
    !/^(Camera|Lens|Film|Scanner|Settings):/i.test(firstParagraph) &&
    !firstParagraph.startsWith('#')
      ? [firstParagraph]
      : [];

  return { captions, hashtags };
}

export async function generateCaptionWithGemini({
  apiKey,
  objectUrl,
  metadata,
  templateId,
  contextNote,
  includeOpeningLine,
  includeScanner,
  previousOpeningLines,
}: GenerateAiCaptionParams): Promise<AiCaptionResult> {
  const cleanKey = apiKey.trim();
  if (!cleanKey) {
    throw new Error('Please enter your Gemini API key in AI Settings first.');
  }

  const imageBase64 = await downscalePhotoToBase64Jpeg(
    objectUrl,
    AI_PREVIEW_MAX_SIDE,
  );

  const isDigital = metadata.mode === 'digital';
  const digitalSettings = [
    metadata.focalLength?.trim() ?? '',
    metadata.aperture?.trim() ?? '',
    metadata.shutterSpeed?.trim() ?? '',
    metadata.iso.trim() ? `ISO ${metadata.iso.trim()}` : '',
  ]
    .filter(Boolean)
    .join(' · ');

  const filmExposure = formatFilmExposureDisplay({
    boxIso: metadata.boxIso,
    iso: metadata.iso,
    pushPull: metadata.pushPull,
  });
  const filmLine = metadata.filmStock.trim()
    ? `${metadata.filmStock.trim()}${filmExposure.captionFilmSuffix ? ` ${filmExposure.captionFilmSuffix}` : ''}`
    : 'Unknown';

  const avoidList = (previousOpeningLines ?? [])
    .map((line) => line.trim())
    .filter(Boolean)
    .slice(0, 6);

  const lines = [
    'Analyze the attached photo first and write 4 distinct visual storytelling caption variations (1-2 concise English sentences each, max 25 words) grounded in what is actually visible in the frame.',
    avoidList.length > 0
      ? `Avoid repeating or paraphrasing these previous captions: ${avoidList.map((l) => `"${l}"`).join('; ')}`
      : '',
    contextNote.trim() ? `Photographer Context/Note: ${contextNote.trim()}` : '',
    'Supporting Gear Context (do NOT make gear the focus of the prose):',
    isDigital ? 'Mode: Digital photography' : 'Mode: Analog film photography',
    `Camera: ${metadata.camera.trim() || 'Unknown'}`,
    metadata.lens.trim() ? `Lens: ${metadata.lens.trim()}` : '',
    isDigital
      ? digitalSettings
        ? `Settings: ${digitalSettings}`
        : ''
      : `Film Stock: ${filmLine}`,
    !isDigital && includeScanner && metadata.scanner?.trim()
      ? `Scanner: ${metadata.scanner.trim()}`
      : '',
    isDigital
      ? 'Return JSON with 4 captions and up to 5 sharp digital/street photography hashtags (no 35mm film tags).'
      : 'Return JSON with 4 captions and up to 5 sharp analog photography hashtags.',
  ].filter(Boolean);

  const response = await fetch(
    `${GEMINI_ENDPOINT}?key=${encodeURIComponent(cleanKey)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        system_instruction: {
          parts: [{ text: SYSTEM_INSTRUCTION }],
        },
        contents: [
          {
            role: 'user',
            parts: [
              {
                inline_data: {
                  mime_type: 'image/jpeg',
                  data: imageBase64,
                },
              },
              { text: lines.join('\n') },
            ],
          },
        ],
        generationConfig: {
          maxOutputTokens: 600,
          responseMimeType: 'application/json',
        },
      }),
    },
  );

  if (!response.ok) {
    if (response.status === 429) {
      throw new Error(
        'Gemini rate limit reached (HTTP 429). Wait a moment or check your AI Studio quota.',
      );
    }
    let detail = `HTTP ${response.status}`;
    try {
      const errJson = (await response.json()) as { error?: { message?: string } };
      if (errJson.error?.message) detail = errJson.error.message;
    } catch {
      // ignore json parse failure
    }
    throw new Error(`Gemini API error: ${detail}`);
  }

  const payload = (await response.json()) as {
    candidates?: Array<{
      content?: { parts?: Array<{ text?: string }> };
    }>;
    usageMetadata?: {
      promptTokenCount?: number;
      candidatesTokenCount?: number;
      totalTokenCount?: number;
    };
  };

  const usageMeta = payload.usageMetadata;
  const usage: AiTokenUsage | null = usageMeta
    ? {
        promptTokens: usageMeta.promptTokenCount ?? 0,
        outputTokens: usageMeta.candidatesTokenCount ?? 0,
        totalTokens:
          usageMeta.totalTokenCount ??
          (usageMeta.promptTokenCount ?? 0) +
            (usageMeta.candidatesTokenCount ?? 0),
      }
    : null;

  const rawText =
    payload.candidates?.[0]?.content?.parts
      ?.map((p) => p.text ?? '')
      .join('')
      .trim() ?? '';

  if (!rawText) {
    throw new Error('Gemini returned an empty response.');
  }

  const parsed = parseGeminiCaptionResponse(rawText);
  const hashtags =
    parsed.hashtags.length >= 3
      ? parsed.hashtags.slice(0, 5)
      : buildDefaultHashtags(metadata, templateId);

  const openingLines = includeOpeningLine ? parsed.captions : [];
  const openingLine = openingLines[0] ?? '';

  const normalizedText = formatInstagramCaption({
    openingLine,
    includeOpeningLine,
    includeScanner,
    metadata,
    hashtags,
  });

  return {
    text: normalizedText,
    openingLine,
    openingLines,
    hashtags,
    usage,
  };
}
