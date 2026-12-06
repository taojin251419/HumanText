import { NextRequest, NextResponse } from 'next/server';
import { getActiveRoutingPolicy } from '@/lib/config';
import {
  DeepSeekServiceError,
  generateDeepSeekJson,
  wrapUntrustedBlock,
} from '@/lib/deepseek-server';
import { DIAGNOSIS_DISCLAIMER, DIAGNOSTIC_CATEGORIES } from '@/lib/editorial-rules';
import {
  extractClientKey,
  globalApiRateLimiter,
  validateArticleInput,
} from '@/lib/rate-limit';
import type { DiagnosticCategoryId, DiagnosticIssue, DiagnosisResult } from '@/lib/types';

export const dynamic = 'force-dynamic';

const VALID_CATEGORIES = new Set<string>(DIAGNOSTIC_CATEGORIES.map((c) => c.id));
const CATEGORY_LABELS = new Map<string, string>(
  DIAGNOSTIC_CATEGORIES.map((c) => [c.id, c.label])
);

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
    const routing = getActiveRoutingPolicy();
    const { data, usage } = await generateDeepSeekJson<{
      summary: string;
      issues: Array<{
        category: string;
        severity: string;
        excerpt: string;
        reason: string;
        suggestion: string;
      }>;
    }>({
      model: routing.diagnose,
      enableThinking: false,
      signal: req.signal,
      systemInstruction: `你是 HumanText（人话实验室）的资深中文文字编辑，负责对文章进行【AI 文风特征诊断】。
请严格遵循以下边界：
1. 你只分析语言与结构上的表达特征，绝不评估“AI生成概率”，也绝不推断作者是人还是机器。
2. 仅从以下 13 个问题类别中选择真实存在于原文中的问题，若文章本身很自然则只列出确有依据的少量建议，不强行凑数：
${categoryGuide}
3. 每条问题的 excerpt 必须从原文中逐字复制（不可改写或添加省略号），长度 8-60 字，以便在编辑器中准确高亮。

请严格返回如下 JSON 结构：
{
  "summary": "对文章整体文风特征的简明编辑诊断总结（2-3句话），不得提及AI生成概率或作者身份",
  "issues": [
    {
      "category": "13个类别ID之一",
      "severity": "high | medium | low",
      "excerpt": "与原文逐字一致的片段",
      "reason": "指出表达为何显得机械、空洞或不自然",
      "suggestion": "简洁具体的修改方向建议"
    }
  ]
}`,
      contents: `请对以下文章进行 13 维文风特征诊断，指出最值得优先修改的问题（通常 3-12 条，视篇幅而定）：

${wrapUntrustedBlock('user_article', validation.cleaned)}`,
    });

    const normalizedIssues: DiagnosticIssue[] = (data.issues ?? [])
      .filter((item) => item && typeof item.excerpt === 'string' && item.excerpt.trim().length >= 2)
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
      err instanceof DeepSeekServiceError
        ? err
        : new DeepSeekServiceError('文章诊断失败，请稍后重试。', 502, 'DIAGNOSE_FAILED');
    return NextResponse.json(
      { error: serviceErr.message, code: serviceErr.code },
      { status: serviceErr.statusCode }
    );
  }
}
