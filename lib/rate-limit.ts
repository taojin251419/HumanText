import { APP_LIMITS } from './config';

interface Bucket {
  timestamps: number[];
}

export class SlidingWindowRateLimiter {
  private buckets = new Map<string, Bucket>();
  private readonly windowMs: number;
  private readonly maxRequests: number;

  constructor(
    windowMs: number = APP_LIMITS.RATE_LIMIT_WINDOW_MS,
    maxRequests: number = APP_LIMITS.RATE_LIMIT_MAX_REQUESTS
  ) {
    this.windowMs = windowMs;
    this.maxRequests = maxRequests;
  }

  check(key: string, now = Date.now()): {
    allowed: boolean;
    remaining: number;
    retryAfterSeconds: number;
  } {
    const cutoff = now - this.windowMs;
    const bucket = this.buckets.get(key) ?? { timestamps: [] };
    bucket.timestamps = bucket.timestamps.filter((t) => t > cutoff);

    if (bucket.timestamps.length >= this.maxRequests) {
      const oldest = bucket.timestamps[0];
      const retryAfterSeconds = Math.max(1, Math.ceil((oldest + this.windowMs - now) / 1000));
      this.buckets.set(key, bucket);
      return {
        allowed: false,
        remaining: 0,
        retryAfterSeconds,
      };
    }

    bucket.timestamps.push(now);
    this.buckets.set(key, bucket);

    // Opportunistic cleanup to keep memory bounded
    if (this.buckets.size > 500) {
      for (const [k, b] of this.buckets.entries()) {
        if (b.timestamps.every((t) => t <= cutoff)) {
          this.buckets.delete(k);
        }
      }
    }

    return {
      allowed: true,
      remaining: Math.max(0, this.maxRequests - bucket.timestamps.length),
      retryAfterSeconds: 0,
    };
  }
}

export const globalApiRateLimiter = new SlidingWindowRateLimiter();

export function extractClientKey(headers: Headers): string {
  const forwarded = headers.get('x-forwarded-for');
  if (forwarded) {
    return forwarded.split(',')[0].trim() || 'unknown';
  }
  return headers.get('x-real-ip')?.trim() || 'local-client';
}

export function validateArticleInput(text: unknown): {
  valid: boolean;
  error?: string;
  cleaned: string;
} {
  if (typeof text !== 'string') {
    return { valid: false, error: '请提供有效的文章文本内容。', cleaned: '' };
  }
  const cleaned = text.replace(/\r\n/g, '\n').trim();
  if (cleaned.length === 0) {
    return { valid: false, error: '原文不能为空，请先粘贴或导入需要处理的文章。', cleaned: '' };
  }
  if (cleaned.length < APP_LIMITS.MIN_INPUT_CHARS) {
    return {
      valid: false,
      error: `文章内容过短，请至少输入 ${APP_LIMITS.MIN_INPUT_CHARS} 个字符后再进行分析或润色。`,
      cleaned,
    };
  }
  if (cleaned.length > APP_LIMITS.MAX_INPUT_CHARS) {
    return {
      valid: false,
      error: `单次处理上限为 ${APP_LIMITS.MAX_INPUT_CHARS.toLocaleString()} 字，当前为 ${cleaned.length.toLocaleString()} 字，请分批处理。`,
      cleaned,
    };
  }
  return { valid: true, cleaned };
}
