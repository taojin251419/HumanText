import { NextRequest, NextResponse } from 'next/server';
import { getDeepSeekConfig, isValidDeepSeekModel } from '@/lib/config';
import { DeepSeekServiceError, testDeepSeekConnection } from '@/lib/deepseek-server';
import { extractClientKey, globalApiRateLimiter } from '@/lib/rate-limit';
import type { ConnectionTestResult, DeepSeekModelId } from '@/lib/types';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const clientKey = extractClientKey(req.headers);
  const rate = globalApiRateLimiter.check(clientKey);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: `请求过于频繁，请在 ${rate.retryAfterSeconds} 秒后再试。` },
      { status: 429 }
    );
  }

  const { baseUrl, flashModel } = getDeepSeekConfig();
  let targetModel: DeepSeekModelId = flashModel;

  try {
    const body = (await req.json().catch(() => ({}))) as { model?: unknown };
    if (body.model !== undefined) {
      if (!isValidDeepSeekModel(body.model)) {
        return NextResponse.json(
          { error: '仅允许测试 DeepSeek 官方模型（deepseek-v4-pro 或 deepseek-flash）。' },
          { status: 400 }
        );
      }
      targetModel = body.model;
    }
  } catch {
    // Default to flashModel
  }

  const testedAt = new Date().toISOString();

  try {
    const probe = await testDeepSeekConnection(targetModel, req.signal);
    const result: ConnectionTestResult = {
      ok: true,
      provider: 'DeepSeek Official API',
      baseUrl,
      model: targetModel,
      latencyMs: probe.latencyMs,
      message: `连接成功（${probe.model}，耗时 ${probe.latencyMs}ms）`,
      usage: probe.usage,
      testedAt,
    };
    return NextResponse.json(result);
  } catch (err) {
    const serviceErr =
      err instanceof DeepSeekServiceError
        ? err
        : new DeepSeekServiceError('连接 DeepSeek 官方 API 失败，请检查网络与密钥配置。', 502, 'CONNECTION_FAILED');

    const result: ConnectionTestResult = {
      ok: false,
      provider: 'DeepSeek Official API',
      baseUrl,
      model: targetModel,
      latencyMs: 0,
      message: serviceErr.message,
      testedAt,
    };

    return NextResponse.json(result, { status: serviceErr.statusCode });
  }
}
