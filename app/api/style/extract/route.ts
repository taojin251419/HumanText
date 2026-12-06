import { NextRequest, NextResponse } from 'next/server';
import { APP_LIMITS, getActiveRoutingPolicy } from '@/lib/config';
import {
  DeepSeekServiceError,
  generateDeepSeekJson,
  wrapUntrustedBlock,
} from '@/lib/deepseek-server';
import { extractClientKey, globalApiRateLimiter } from '@/lib/rate-limit';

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

  let body: { samples?: unknown };
  try {
    body = (await req.json()) as { samples?: unknown };
  } catch {
    return NextResponse.json({ error: '请求体 JSON 格式无效。' }, { status: 400 });
  }

  if (!Array.isArray(body.samples)) {
    return NextResponse.json({ error: '请提供至少一篇本人原创文章作为风格样本。' }, { status: 400 });
  }

  const cleanedSamples = body.samples
    .filter((s): s is string => typeof s === 'string')
    .map((s) => s.replace(/\r\n/g, '\n').trim())
    .filter((s) => s.length >= 40)
    .slice(0, APP_LIMITS.MAX_STYLE_SAMPLES);

  if (cleanedSamples.length === 0) {
    return NextResponse.json(
      { error: '请至少提供一篇不少于 40 字的本人原创文章用于风格提取。' },
      { status: 400 }
    );
  }

  const totalChars = cleanedSamples.reduce((sum, s) => sum + s.length, 0);
  if (totalChars > APP_LIMITS.MAX_STYLE_SAMPLE_CHARS) {
    return NextResponse.json(
      {
        error: `样本总字数请控制在 ${APP_LIMITS.MAX_STYLE_SAMPLE_CHARS.toLocaleString()} 字以内（当前 ${totalChars.toLocaleString()} 字）。`,
      },
      { status: 400 }
    );
  }

  const combinedSamples = cleanedSamples
    .map((sample, idx) => `--- 原创样本 ${idx + 1} ---\n${sample}`)
    .join('\n\n');

  try {
    const routing = getActiveRoutingPolicy();
    const { data, usage } = await generateDeepSeekJson<{
      suggestedName: string;
      description: string;
      vocabulary: string;
      sentenceLength: string;
      paragraphRhythm: string;
      punctuationHabits: string;
      narrativePerspective: string;
      emotionalExpression: string;
      opinionPresentation: string;
      openingAndClosing: string;
      logicalOrganization: string;
    }>({
      model: routing.styleExtract,
      enableThinking: false,
      signal: req.signal,
      systemInstruction: `你是 HumanText（人话实验室）的文风分析专家。
你的任务是从作者提供的多篇本人原创文章中，提炼出结构化、可编辑、可复用的【个人写作风格配置】。
重要要求：
1. 只提炼语言习惯、节奏、视角与逻辑规律，绝不要直接复制粘贴样本文章的段落或故事内容。
2. 描述要具体、可操作，让后续润色阶段能够真正照此模仿行文习惯，而不是空泛的“流畅自然、通俗易懂”。

请严格返回包含以下 11 个字符串键的 JSON 对象：
{
  "suggestedName": "4-12字中文风格名称",
  "description": "15-40字一句话概括整体气质",
  "vocabulary": "常用词汇特征与选词倾向",
  "sentenceLength": "句子长度与长短句搭配节奏",
  "paragraphRhythm": "段落长度分布与推进节奏",
  "punctuationHabits": "标点符号使用偏好",
  "narrativePerspective": "叙事视角与读者距离感",
  "emotionalExpression": "情绪表达浓度与克制程度",
  "opinionPresentation": "观点亮明与保留边界的方式",
  "openingAndClosing": "开头切入与结尾收束习惯",
  "logicalOrganization": "逻辑组织方式"
}`,
      contents: `请分析以下 ${cleanedSamples.length} 篇本人原创文章，提取九维个人写作风格特征：

${wrapUntrustedBlock('user_samples', combinedSamples)}`,
    });

    return NextResponse.json({
      profileDraft: {
        name: data.suggestedName?.trim() || '自定义个人风格',
        description: data.description?.trim() || '基于本人原创文章提炼的写作风格档案',
        sampleCount: cleanedSamples.length,
        vocabulary: data.vocabulary?.trim() || '',
        sentenceLength: data.sentenceLength?.trim() || '',
        paragraphRhythm: data.paragraphRhythm?.trim() || '',
        punctuationHabits: data.punctuationHabits?.trim() || '',
        narrativePerspective: data.narrativePerspective?.trim() || '',
        emotionalExpression: data.emotionalExpression?.trim() || '',
        opinionPresentation: data.opinionPresentation?.trim() || '',
        openingAndClosing: data.openingAndClosing?.trim() || '',
        logicalOrganization: data.logicalOrganization?.trim() || '',
      },
      usage,
    });
  } catch (err) {
    const serviceErr =
      err instanceof DeepSeekServiceError
        ? err
        : new DeepSeekServiceError('个人风格提取失败，请稍后重试。', 502, 'STYLE_EXTRACT_FAILED');
    return NextResponse.json(
      { error: serviceErr.message, code: serviceErr.code },
      { status: serviceErr.statusCode }
    );
  }
}
