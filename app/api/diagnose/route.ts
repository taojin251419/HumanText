import { NextRequest, NextResponse } from 'next/server';
import { ThinkingLevel, Type, type Schema } from '@google/genai';
import { getServerModelConfig } from '@/lib/config';
import { DIAGNOSIS_DISCLAIMER, DIAGNOSTIC_CATEGORIES } from '@/lib/editorial-rules';
import {
  GeminiServiceError,
  generateStructuredJson,
  wrapUntrustedBlock,
} from '@/lib/gemini-server';
import {
  extractClientKey,
  globalApiRateLimiter,
  validateArticleInput,
} from '@/lib/rate-limit';
import type { DiagnosticCategoryId, DiagnosticIssue, DiagnosisResult } from '@/lib/types';

const VALID_CATEGORIES = new Set<string>(DIAGNOSTIC_CATEGORIES.map((c) => c.id));
const CATEGORY_LABELS = new Map<string, string>(
  DIAGNOSTIC_CATEGORIES.map((c) => [c.id, c.label])
);

const DIAGNOSIS_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    summary: {
      type: Type.STRING,
      description: '对文章整体文风特征的简明编辑诊断总结（2-3句话），不得提及AI生成概率或作者身份',
    },
    issues: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          category: {
            type: Type.STRING,
            description:
              '必须是以下13个标识之一: templated_opening, hollow_grand_narrative, excessive_parallelism, mechanical_three_part, repetitive_expression, unnecessary_summary, abrupt_transition, translationese, excessive_abstraction, empty_emotion, non_chinese_punctuation, uniform_paragraph_length, generalized_author_stance',
          },
          severity: {
            type: Type.STRING,
            description: 'high, medium, 或 low',
          },
          excerpt: {
            type: Type.STRING,
            description: '必须与原文逐字完全一致的短片段（8-60字），用于在原文中精准高亮定位',
          },
          reason: {
            type: Type.STRING,
            description: '为什么此处显得机械、空洞或不自然（具体指出表达问题，不虚构概率）',
          },
          suggestion: {
            type: Type.STRING,
            description: '简洁具体的修改方向建议',
          },
        },
        required: ['category', 'severity', 'excerpt', 'reason', 'suggestion'],
      },
    },
  },
  required: ['summary', 'issues'],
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

  let body: { text?: unknown };
  try {
    body = (await req.json()) as { text?: unknown };
  } catch {
    return NextResponse.json({ error: '请求体 JSON 格式无效。' }, { status: 400 });
  }

  const validation = validateArticleInput(body.text);
  if (!validation.valid) {
    return NextResponse.json({ error: validation.error }, { status: 400 });
  }

  const categoryGuide = DIAGNOSTIC_CATEGORIES.map(
    (c) => `- ${c.id}（${c.label}）：${c.description}`
  ).join('\n');

  try {
    const { primaryModel, fastModel } = getServerModelConfig();
    const { data, usage } = await generateStructuredJson<{
      summary: string;
      issues: Array<{
        category: string;
        severity: string;
        excerpt: string;
        reason: string;
        suggestion: string;
      }>;
    }>({
      model: primaryModel,
      fallbackModel: fastModel,
      thinkingLevel: ThinkingLevel.LOW,
      systemInstruction: `你是 HumanText（人话实验室）的资深中文文字编辑，负责对文章进行【AI 文风特征诊断】。
请严格遵循以下边界：
1. 你只分析语言与结构上的表达特征，绝不评估“AI生成概率”，也绝不推断作者是人还是机器。
2. 仅从以下 13 个问题类别中选择真实存在于原文中的问题，若文章本身很自然则只列出确有依据的少量建议，不强行凑数：
${categoryGuide}
3. 每条问题的 excerpt 必须从原文中逐字复制（不可改写或添加省略号），长度 8-60 字，以便在编辑器中准确高亮。`,
      contents: `请对以下文章进行 13 维文风特征诊断，指出最值得优先修改的问题（通常 3-12 条，视篇幅而定）：

${wrapUntrustedBlock('user_article', validation.cleaned)}`,
      responseSchema: DIAGNOSIS_SCHEMA,
    });

    const normalizedIssues: DiagnosticIssue[] = (data.issues ?? [])
      .filter((item) => item && item.excerpt && item.excerpt.trim().length >= 2)
      .map((item, idx) => {
        const category: DiagnosticCategoryId = VALID_CATEGORIES.has(item.category)
          ? (item.category as DiagnosticCategoryId)
          : 'repetitive_expression';
        const severity: DiagnosticIssue['severity'] =
          item.severity === 'high' || item.severity === 'medium' || item.severity === 'low'
            ? item.severity
            : 'medium';
        return {
          id: `issue-${idx + 1}`,
          category,
          categoryLabel: CATEGORY_LABELS.get(category) ?? '表达问题',
          severity,
          excerpt: item.excerpt.trim(),
          reason: item.reason?.trim() || '表达偏模板化，建议结合上下文精简重写。',
          suggestion: item.suggestion?.trim() || '删除空泛修饰，直接呈现具体信息或观点。',
        };
      });

    const result: DiagnosisResult = {
      summary:
        data.summary?.trim() ||
        `本次共识别出 ${normalizedIssues.length} 处可优化的文风特征，点击高亮句可查看修改依据。`,
      issues: normalizedIssues,
      disclaimer: DIAGNOSIS_DISCLAIMER,
      usage,
    };

    return NextResponse.json(result);
  } catch (err) {
    const serviceErr =
      err instanceof GeminiServiceError
        ? err
        : new GeminiServiceError('文章诊断失败，请稍后重试。', 502, 'DIAGNOSE_FAILED');
    return NextResponse.json(
      { error: serviceErr.message, code: serviceErr.code },
      { status: serviceErr.statusCode }
    );
  }
}
