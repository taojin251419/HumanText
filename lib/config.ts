import type { DeepSeekModelId, ModelRoutingPolicy, OptimizationMode, ServerConfigInfo } from './types';

export const DEEPSEEK_OFFICIAL_BASE_URL = 'https://api.deepseek.com';

export const ALLOWED_DEEPSEEK_MODELS: ReadonlySet<DeepSeekModelId> = new Set([
  'deepseek-v4-pro',
  'deepseek-flash',
]);

function parsePositiveInt(raw: string | undefined, fallback: number, min = 1, max = 100_000): number {
  if (!raw) return fallback;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(max, Math.max(min, Math.floor(parsed)));
}

function parsePositiveFloat(raw: string | undefined, fallback: number): number {
  if (!raw) return fallback;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed < 0) return fallback;
  return parsed;
}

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
  RATE_LIMIT_MAX_REQUESTS: parsePositiveInt(process.env.DEEPSEEK_RATE_LIMIT_PER_MIN, 18, 1, 300),
  DAILY_CALL_LIMIT: parsePositiveInt(process.env.DEEPSEEK_DAILY_CALL_LIMIT, 300, 1, 50_000),
  REQUEST_TIMEOUT_MS: 75_000,
} as const;

export const DEFAULT_MODEL_ROUTING_POLICY: ModelRoutingPolicy = {
  diagnose: 'deepseek-flash',
  standardOptimize: 'deepseek-flash',
  deepOptimize: 'deepseek-v4-pro',
  styleExtract: 'deepseek-v4-pro',
  enableThinkingOnDeep: false,
};

/**
 * Runtime mutable admin routing policy (server-side in-memory, validated strictly against
 * ALLOWED_DEEPSEEK_MODELS so only official DeepSeek models can be assigned).
 */
let activeRoutingPolicy: ModelRoutingPolicy = { ...DEFAULT_MODEL_ROUTING_POLICY };

export function getActiveRoutingPolicy(): ModelRoutingPolicy {
  return { ...activeRoutingPolicy };
}

export function isValidDeepSeekModel(val: unknown): val is DeepSeekModelId {
  return typeof val === 'string' && ALLOWED_DEEPSEEK_MODELS.has(val as DeepSeekModelId);
}

export function updateRoutingPolicy(partial: Partial<ModelRoutingPolicy>): ModelRoutingPolicy {
  const next: ModelRoutingPolicy = { ...activeRoutingPolicy };
  if (isValidDeepSeekModel(partial.diagnose)) next.diagnose = partial.diagnose;
  if (isValidDeepSeekModel(partial.standardOptimize)) next.standardOptimize = partial.standardOptimize;
  if (isValidDeepSeekModel(partial.deepOptimize)) next.deepOptimize = partial.deepOptimize;
  if (isValidDeepSeekModel(partial.styleExtract)) next.styleExtract = partial.styleExtract;
  if (typeof partial.enableThinkingOnDeep === 'boolean') {
    next.enableThinkingOnDeep = partial.enableThinkingOnDeep;
  }
  activeRoutingPolicy = next;
  return { ...activeRoutingPolicy };
}

export function resetRoutingPolicy(): ModelRoutingPolicy {
  activeRoutingPolicy = { ...DEFAULT_MODEL_ROUTING_POLICY };
  return { ...activeRoutingPolicy };
}

export function getDeepSeekConfig() {
  const envPro = process.env.DEEPSEEK_PRO_MODEL?.trim();
  const envFlash = process.env.DEEPSEEK_FLASH_MODEL?.trim();

  const proModel: DeepSeekModelId = isValidDeepSeekModel(envPro)
    ? envPro
    : 'deepseek-v4-pro';

  const flashModel: DeepSeekModelId = isValidDeepSeekModel(envFlash)
    ? envFlash
    : 'deepseek-flash';

  // Enforce official DeepSeek API endpoint only; ignore any non-official base URL override
  const envBase = process.env.DEEPSEEK_BASE_URL?.trim();
  const baseUrl =
    envBase && /^https:\/\/api\.deepseek\.com(\/v1)?\/?$/.test(envBase)
      ? envBase.replace(/\/$/, '')
      : DEEPSEEK_OFFICIAL_BASE_URL;

  return {
    baseUrl,
    proModel,
    flashModel,
  };
}

/**
 * Determines which DeepSeek model handles a given optimization mode under the current admin policy.
 * - Deep / Editorial / Commercial / Custom modes use deepOptimize (default: deepseek-v4-pro)
 * - Light / Conversational modes use standardOptimize (default: deepseek-flash)
 */
export function resolveOptimizationModel(
  mode: OptimizationMode,
  policy: ModelRoutingPolicy = activeRoutingPolicy
): { rewriteModel: DeepSeekModelId; auditModel: DeepSeekModelId; enableThinking: boolean } {
  const isDeepTask = mode === 'deep' || mode === 'editorial' || mode === 'commercial' || mode === 'custom';
  const rewriteModel = isDeepTask ? policy.deepOptimize : policy.standardOptimize;
  const auditModel = policy.diagnose; // Fast structured extraction & review (default: deepseek-flash)
  // Thinking mode is OFF by default for standard writing tasks to reduce latency and cost.
  const enableThinking = isDeepTask && policy.enableThinkingOnDeep;
  return { rewriteModel, auditModel, enableThinking };
}

const USD_TO_CNY_REF = 7.25;

export function estimateDeepSeekCost(
  model: string,
  inputTokens: number,
  outputTokens: number
): { estimatedCostUsd: number; estimatedCostCny: number; costNote: string } {
  const isPro = model.includes('pro');

  const inputRateUsd = isPro
    ? parsePositiveFloat(process.env.DEEPSEEK_PRO_INPUT_USD_PER_1M, 0.55)
    : parsePositiveFloat(process.env.DEEPSEEK_FLASH_INPUT_USD_PER_1M, 0.14);

  const outputRateUsd = isPro
    ? parsePositiveFloat(process.env.DEEPSEEK_PRO_OUTPUT_USD_PER_1M, 2.19)
    : parsePositiveFloat(process.env.DEEPSEEK_FLASH_OUTPUT_USD_PER_1M, 0.28);

  const usd =
    (inputTokens / 1_000_000) * inputRateUsd +
    (outputTokens / 1_000_000) * outputRateUsd;
  const estimatedCostUsd = Number(usd.toFixed(6));
  const estimatedCostCny = Number((usd * USD_TO_CNY_REF).toFixed(5));

  return {
    estimatedCostUsd,
    estimatedCostCny,
    costNote: `Token 数为 DeepSeek API 实测返回值；费用按参考单价估算（${isPro ? 'Pro' : 'Flash'} 输入 $${inputRateUsd}/1M，输出 $${outputRateUsd}/1M），实际以官方账单为准`,
  };
}

export function buildPublicServerConfig(dailyStats: {
  used: number;
  limit: number;
  dateKey: string;
}): ServerConfigInfo {
  const { baseUrl, proModel, flashModel } = getDeepSeekConfig();
  return {
    provider: 'DeepSeek Official API',
    baseUrl,
    proModel,
    flashModel,
    routingPolicy: getActiveRoutingPolicy(),
    maxInputChars: APP_LIMITS.MAX_INPUT_CHARS,
    longArticleThreshold: APP_LIMITS.LONG_ARTICLE_THRESHOLD,
    rateLimitPerMinute: APP_LIMITS.RATE_LIMIT_MAX_REQUESTS,
    dailyCallLimit: dailyStats.limit,
    dailyCallsUsed: dailyStats.used,
    dailyDateKey: dailyStats.dateKey,
    pricingReferenceNote:
      'Token 用量直接来自 DeepSeek 官方 API 返回的 usage 字段，费用按配置单价实时估算；所有请求均仅发往官方接口 https://api.deepseek.com，不回退至任何其他供应商。',
    apiKeyConfigured: Boolean(
      process.env.DEEPSEEK_API_KEY && process.env.DEEPSEEK_API_KEY.trim().length > 0
    ),
  };
}
