import { NextRequest, NextResponse } from 'next/server';
import {
  buildPublicServerConfig,
  isValidDeepSeekModel,
  resetRoutingPolicy,
  updateRoutingPolicy,
} from '@/lib/config';
import { extractClientKey, globalApiRateLimiter, globalDailyQuotaGuard } from '@/lib/rate-limit';
import type { ModelRoutingPolicy } from '@/lib/types';

export const dynamic = 'force-dynamic';

export async function GET() {
  return NextResponse.json(
    buildPublicServerConfig(globalDailyQuotaGuard.getStats())
  );
}

export async function PATCH(req: NextRequest) {
  const clientKey = extractClientKey(req.headers);
  const rate = globalApiRateLimiter.check(clientKey);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: `请求过于频繁，请在 ${rate.retryAfterSeconds} 秒后再试。` },
      { status: 429 }
    );
  }

  let body: {
    reset?: unknown;
    routingPolicy?: Partial<ModelRoutingPolicy>;
  };

  try {
    body = (await req.json()) as {
      reset?: unknown;
      routingPolicy?: Partial<ModelRoutingPolicy>;
    };
  } catch {
    return NextResponse.json({ error: '请求体 JSON 格式无效。' }, { status: 400 });
  }

  if (body.reset === true) {
    resetRoutingPolicy();
    return NextResponse.json(
      buildPublicServerConfig(globalDailyQuotaGuard.getStats())
    );
  }

  const candidate = body.routingPolicy;
  if (!candidate || typeof candidate !== 'object') {
    return NextResponse.json({ error: '请提供有效的模型路由配置。' }, { status: 400 });
  }

  const fields: Array<keyof Pick<ModelRoutingPolicy, 'diagnose' | 'standardOptimize' | 'deepOptimize' | 'styleExtract'>> = [
    'diagnose',
    'standardOptimize',
    'deepOptimize',
    'styleExtract',
  ];

  for (const field of fields) {
    if (candidate[field] !== undefined && !isValidDeepSeekModel(candidate[field])) {
      return NextResponse.json(
        { error: `仅允许配置 DeepSeek 官方模型（deepseek-v4-pro 或 deepseek-flash），拒绝无效值：${String(candidate[field])}` },
        { status: 400 }
      );
    }
  }

  updateRoutingPolicy(candidate);
  return NextResponse.json(
    buildPublicServerConfig(globalDailyQuotaGuard.getStats())
  );
}
