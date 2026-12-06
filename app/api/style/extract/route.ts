import { NextRequest, NextResponse } from 'next/server';
import { ThinkingLevel, Type, type Schema } from '@google/genai';
import { APP_LIMITS, getServerModelConfig } from '@/lib/config';
import {
  GeminiServiceError,
  generateStructuredJson,
  wrapUntrustedBlock,
} from '@/lib/gemini-server';
import { extractClientKey, globalApiRateLimiter } from '@/lib/rate-limit';

const STYLE_EXTRACT_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    suggestedName: {
      type: Type.STRING,
      description: '为该写作风格档案拟定一个简短准确的中文名称（4-12字）',
    },
    description: {
      type: Type.STRING,
      description: '一句话概括该作者的核心行文气质（15-40字）',
    },
    vocabulary: {
      type: Type.STRING,
      description: '常用词汇特征与选词倾向（总结规律，禁止直接整段照抄原文）',
    },
    sentenceLength: {
      type: Type.STRING,
      description: '句子长度、长短句搭配与停顿节奏特征',
    },
    paragraphRhythm: {
      type: Type.STRING,
      description: '段落长度分布与信息推进节奏',
    },
    punctuationHabits: {
      type: Type.STRING,
      description: '标点符号使用偏好（如逗号、句号、冒号、破折号、引号习惯）',
    },
    narrativePerspective: {
      type: Type.STRING,
      description: '叙事视角与与读者的距离感（如第一人称平视、第三人称克制观察等）',
    },
    emotionalExpression: {
      type: Type.STRING,
      description: '情绪表达浓度、克制程度与温度特征',
    },
    opinionPresentation: {
      type: Type.STRING,
      description: '观点亮明方式、反驳习惯与保留边界的表达方式',
    },
    openingAndClosing: {
      type: Type.STRING,
      description: '开头切入方式与结尾收束习惯',
    },
    logicalOrganization: {
      type: Type.STRING,
      description: '逻辑组织方式（如案例切入再归纳、现象拆解、因果推演等）',
    },
  },
  required: [
    'suggestedName',
    'description',
    'vocabulary',
    'sentenceLength',
    'paragraphRhythm',
    'punctuationHabits',
    'narrativePerspective',
    'emotionalExpression',
    'opinionPresentation',
    'openingAndClosing',
    'logicalOrganization',
  ],
};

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
    const { primaryModel, fastModel } = getServerModelConfig();
    const { data, usage } = await generateStructuredJson<{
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
      model: primaryModel,
      fallbackModel: fastModel,
      thinkingLevel: ThinkingLevel.LOW,
      systemInstruction: `你是 HumanText（人话实验室）的文风分析专家。
你的任务是从作者提供的多篇本人原创文章中，提炼出结构化、可编辑、可复用的【个人写作风格配置】。
重要要求：
1. 只提炼语言习惯、节奏、视角与逻辑规律，绝不要直接复制粘贴样本文章的段落或故事内容。
2. 描述要具体、可操作，让后续润色阶段能够真正照此模仿行文习惯，而不是空泛的“流畅自然、通俗易懂”。`,
      contents: `请分析以下 ${cleanedSamples.length} 篇本人原创文章，提取九维个人写作风格特征：

${wrapUntrustedBlock('user_samples', combinedSamples)}`,
      responseSchema: STYLE_EXTRACT_SCHEMA,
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
      err instanceof GeminiServiceError
        ? err
        : new GeminiServiceError('个人风格提取失败，请稍后重试。', 502, 'STYLE_EXTRACT_FAILED');
    return NextResponse.json(
      { error: serviceErr.message, code: serviceErr.code },
      { status: serviceErr.statusCode }
    );
  }
}
