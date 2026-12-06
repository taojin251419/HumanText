import { NextRequest, NextResponse } from 'next/server';
import { OPTIMIZATION_MODES, PLATFORM_PRESETS } from '@/lib/editorial-rules';
import { GeminiServiceError } from '@/lib/gemini-server';
import { runOptimizationPipeline } from '@/lib/pipeline';
import {
  extractClientKey,
  globalApiRateLimiter,
  validateArticleInput,
} from '@/lib/rate-limit';
import type {
  EmojiLevel,
  OptimizationMode,
  PlatformId,
  PlatformOptions,
  StyleProfile,
} from '@/lib/types';

export const dynamic = 'force-dynamic';
export const maxDuration = 120;

const VALID_MODES = new Set<string>(OPTIMIZATION_MODES.map((m) => m.id));
const VALID_PLATFORMS = new Set<string>(PLATFORM_PRESETS.map((p) => p.id));
const VALID_EMOJI_LEVELS = new Set<string>(['none', 'minimal', 'moderate']);

interface OptimizeBody {
  text?: unknown;
  mode?: unknown;
  platform?: unknown;
  platformOptions?: Partial<PlatformOptions>;
  customInstruction?: unknown;
  styleProfile?: StyleProfile | null;
}

function sanitizePlatformOptions(
  platform: PlatformId,
  raw?: Partial<PlatformOptions>
): PlatformOptions {
  const preset =
    PLATFORM_PRESETS.find((p) => p.id === platform)?.defaultOptions ??
    PLATFORM_PRESETS[0].defaultOptions;

  const targetWordCount =
    typeof raw?.targetWordCount === 'number' &&
    Number.isFinite(raw.targetWordCount) &&
    raw.targetWordCount >= 50 &&
    raw.targetWordCount <= 25000
      ? Math.round(raw.targetWordCount)
      : undefined;

  const paragraphCount =
    typeof raw?.paragraphCount === 'number' &&
    Number.isFinite(raw.paragraphCount) &&
    raw.paragraphCount >= 1 &&
    raw.paragraphCount <= 80
      ? Math.round(raw.paragraphCount)
      : undefined;

  const emojiLevel: EmojiLevel =
    typeof raw?.emojiLevel === 'string' && VALID_EMOJI_LEVELS.has(raw.emojiLevel)
      ? (raw.emojiLevel as EmojiLevel)
      : preset.emojiLevel;

  return {
    targetWordCount,
    paragraphCount,
    preserveHeadings:
      typeof raw?.preserveHeadings === 'boolean'
        ? raw.preserveHeadings
        : preset.preserveHeadings,
    blankLinesBetweenParagraphs:
      typeof raw?.blankLinesBetweenParagraphs === 'boolean'
        ? raw.blankLinesBetweenParagraphs
        : preset.blankLinesBetweenParagraphs,
    emojiLevel,
  };
}

function sanitizeStyleProfile(raw: unknown): StyleProfile | null {
  if (!raw || typeof raw !== 'object') return null;
  const candidate = raw as Partial<StyleProfile>;
  if (typeof candidate.name !== 'string' || !candidate.name.trim()) return null;

  const clip = (val: unknown, max = 300) =>
    typeof val === 'string' ? val.trim().slice(0, max) : '';

  return {
    id: clip(candidate.id, 64) || 'custom-style',
    name: clip(candidate.name, 80),
    description: clip(candidate.description, 240),
    updatedAt: clip(candidate.updatedAt, 40),
    sampleCount: typeof candidate.sampleCount === 'number' ? candidate.sampleCount : 1,
    vocabulary: clip(candidate.vocabulary),
    sentenceLength: clip(candidate.sentenceLength),
    paragraphRhythm: clip(candidate.paragraphRhythm),
    punctuationHabits: clip(candidate.punctuationHabits),
    narrativePerspective: clip(candidate.narrativePerspective),
    emotionalExpression: clip(candidate.emotionalExpression),
    opinionPresentation: clip(candidate.opinionPresentation),
    openingAndClosing: clip(candidate.openingAndClosing),
    logicalOrganization: clip(candidate.logicalOrganization),
  };
}

export async function POST(req: NextRequest) {
  const clientKey = extractClientKey(req.headers);
  const rate = globalApiRateLimiter.check(clientKey);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: `请求过于频繁，请在 ${rate.retryAfterSeconds} 秒后再试。` },
      { status: 429 }
    );
  }

  let body: OptimizeBody;
  try {
    body = (await req.json()) as OptimizeBody;
  } catch {
    return NextResponse.json({ error: '请求体 JSON 格式无效。' }, { status: 400 });
  }

  const validation = validateArticleInput(body.text);
  if (!validation.valid) {
    return NextResponse.json({ error: validation.error }, { status: 400 });
  }

  const mode: OptimizationMode =
    typeof body.mode === 'string' && VALID_MODES.has(body.mode)
      ? (body.mode as OptimizationMode)
      : 'deep';

  const platform: PlatformId =
    typeof body.platform === 'string' && VALID_PLATFORMS.has(body.platform)
      ? (body.platform as PlatformId)
      : 'general';

  const platformOptions = sanitizePlatformOptions(platform, body.platformOptions);
  const customInstruction =
    typeof body.customInstruction === 'string' ? body.customInstruction.trim() : undefined;
  const styleProfile = sanitizeStyleProfile(body.styleProfile);

  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    async start(controller) {
      const sendEvent = (event: string, payload: unknown) => {
        const chunk = `event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`;
        controller.enqueue(encoder.encode(chunk));
      };

      try {
        const result = await runOptimizationPipeline(
          {
            text: validation.cleaned,
            mode,
            platform,
            platformOptions,
            customInstruction,
            styleProfile,
          },
          (progress) => {
            sendEvent('stage', progress);
          }
        );

        sendEvent('complete', result);
      } catch (err) {
        const serviceErr =
          err instanceof GeminiServiceError
            ? err
            : new GeminiServiceError('文章润色过程中发生异常，请稍后重试。', 502, 'OPTIMIZE_FAILED');
        sendEvent('error', {
          error: serviceErr.message,
          code: serviceErr.code,
          statusCode: serviceErr.statusCode,
        });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
    },
  });
}
