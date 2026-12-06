import type { ServerConfigInfo } from './types';

export const APP_LIMITS = {
  MIN_INPUT_CHARS: 10,
  MAX_INPUT_CHARS: 25_000,
  LONG_ARTICLE_THRESHOLD: 1_800,
  CHUNK_TARGET_CHARS: 1_550,
  MAX_CHUNKS: 12,
  MAX_STYLE_SAMPLES: 5,
  MAX_STYLE_SAMPLE_CHARS: 12_000,
  MAX_CUSTOM_INSTRUCTION_CHARS: 600,
  RATE_LIMIT_WINDOW_MS: 60_000,
  RATE_LIMIT_MAX_REQUESTS: 18,
  REQUEST_TIMEOUT_MS: 75_000,
} as const;

export const ALLOWED_MODELS = new Set([
  'gemini-4-hydrogen',
  'gemini-3.1-flash-lite',
]);

export function getServerModelConfig() {
  const envPrimary = process.env.HUMANTEXT_MODEL_ID?.trim();
  const envFast = process.env.HUMANTEXT_FAST_MODEL_ID?.trim();

  const primaryModel =
    envPrimary && ALLOWED_MODELS.has(envPrimary)
      ? envPrimary
      : 'gemini-4-hydrogen';

  const fastModel =
    envFast && ALLOWED_MODELS.has(envFast)
      ? envFast
      : 'gemini-3.1-flash-lite';

  return {
    primaryModel,
    fastModel,
  };
}

/**
 * Gemini API returns exact token counts in usageMetadata, not billed currency.
 * When a known reference rate is configured via server env vars (optional), we compute an estimate;
 * otherwise we explicitly mark cost as null/unavailable rather than inventing fake billing numbers.
 */
export function estimateCostUsd(
  inputTokens: number,
  outputTokens: number
): { estimatedCostUsd: number | null; costNote: string } {
  const inputRateRaw = process.env.HUMANTEXT_INPUT_USD_PER_1M;
  const outputRateRaw = process.env.HUMANTEXT_OUTPUT_USD_PER_1M;

  if (inputRateRaw && outputRateRaw) {
    const inputRate = Number(inputRateRaw);
    const outputRate = Number(outputRateRaw);
    if (Number.isFinite(inputRate) && Number.isFinite(outputRate) && inputRate >= 0 && outputRate >= 0) {
      const cost =
        (inputTokens / 1_000_000) * inputRate +
        (outputTokens / 1_000_000) * outputRate;
      return {
        estimatedCostUsd: Number(cost.toFixed(6)),
        costNote: `按服务端配置单价估算（输入 $${inputRate}/1M，输出 $${outputRate}/1M）`,
      };
    }
  }

  return {
    estimatedCostUsd: null,
    costNote: 'Token 数为 Gemini API 实测返回值；实际计费以 Google AI Studio / Cloud 账单为准',
  };
}

export function getPublicServerConfig(): ServerConfigInfo {
  const { primaryModel, fastModel } = getServerModelConfig();
  return {
    primaryModel,
    fastModel,
    maxInputChars: APP_LIMITS.MAX_INPUT_CHARS,
    longArticleThreshold: APP_LIMITS.LONG_ARTICLE_THRESHOLD,
    rateLimitPerMinute: APP_LIMITS.RATE_LIMIT_MAX_REQUESTS,
    pricingReferenceNote:
      '所有调用次数与 Token 用量均来自 Gemini API 实际返回的 usageMetadata；未配置自定义单价时不虚构账单金额。',
    apiKeyConfigured: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim().length > 0),
  };
}
