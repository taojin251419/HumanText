import type { DiagnosticIssue, OptimizationResult } from './types';
import { OPTIMIZATION_MODES, PLATFORM_PRESETS } from './editorial-rules';

export interface TextMetrics {
  totalChars: number;
  nonWhitespaceChars: number;
  cjkChars: number;
  latinWords: number;
  effectiveWordCount: number;
  paragraphCount: number;
  estimatedReadMinutes: number;
}

export function countWordsAndChars(text: string): TextMetrics {
  const normalized = text.replace(/\r\n/g, '\n');
  const trimmed = normalized.trim();
  if (!trimmed) {
    return {
      totalChars: 0,
      nonWhitespaceChars: 0,
      cjkChars: 0,
      latinWords: 0,
      effectiveWordCount: 0,
      paragraphCount: 0,
      estimatedReadMinutes: 0,
    };
  }

  const nonWhitespaceChars = normalized.replace(/\s+/g, '').length;
  const cjkMatches = normalized.match(/[\u4e00-\u9fff\u3400-\u4dbf\uf900-\ufaff]/g);
  const cjkChars = cjkMatches ? cjkMatches.length : 0;

  // Match Latin/numeric words separated from CJK characters
  const strippedCjk = normalized.replace(/[\u4e00-\u9fff\u3400-\u4dbf\uf900-\ufaff]/g, ' ');
  const latinMatches = strippedCjk.match(/[A-Za-z0-9]+(?:['’.-][A-Za-z0-9]+)*/g);
  const latinWords = latinMatches ? latinMatches.length : 0;

  const effectiveWordCount = cjkChars + latinWords;
  const paragraphCount = splitIntoParagraphs(normalized).length;
  const estimatedReadMinutes = Math.max(1, Math.ceil(effectiveWordCount / 360));

  return {
    totalChars: normalized.length,
    nonWhitespaceChars,
    cjkChars,
    latinWords,
    effectiveWordCount,
    paragraphCount,
    estimatedReadMinutes,
  };
}

export function splitIntoParagraphs(text: string): string[] {
  return text
    .replace(/\r\n/g, '\n')
    .split(/\n{2,}|\n/)
    .map((p) => p.trim())
    .filter((p) => p.length > 0);
}

export interface ArticleChunk {
  index: number;
  text: string;
  paragraphStartIndex: number;
  paragraphEndIndex: number;
  charCount: number;
}

/**
 * Splits a long article into paragraph-aligned chunks without breaking paragraphs mid-sentence
 * (unless a single paragraph itself exceeds maxChunkChars).
 */
export function chunkLongArticle(text: string, maxChunkChars = 1250): ArticleChunk[] {
  const paragraphs = splitIntoParagraphs(text);
  if (paragraphs.length === 0) return [];

  const chunks: ArticleChunk[] = [];
  let currentParas: string[] = [];
  let currentLen = 0;
  let startIdx = 0;

  const flush = (endIdx: number) => {
    if (currentParas.length === 0) return;
    const joined = currentParas.join('\n\n');
    chunks.push({
      index: chunks.length,
      text: joined,
      paragraphStartIndex: startIdx,
      paragraphEndIndex: endIdx,
      charCount: joined.length,
    });
    currentParas = [];
    currentLen = 0;
  };

  for (let i = 0; i < paragraphs.length; i++) {
    const para = paragraphs[i];
    const addition = currentParas.length > 0 ? para.length + 2 : para.length;

    if (currentParas.length > 0 && currentLen + addition > maxChunkChars) {
      flush(i - 1);
      startIdx = i;
    }

    currentParas.push(para);
    currentLen += currentParas.length === 1 ? para.length : para.length + 2;
  }

  flush(paragraphs.length - 1);
  return chunks;
}

export interface TextHighlightSegment {
  text: string;
  issueId?: string;
  severity?: 'high' | 'medium' | 'low';
}

/**
 * Safely splits text into plain React render segments with non-overlapping diagnostic highlights.
 * Never outputs raw HTML strings.
 */
export function computeTextHighlights(
  text: string,
  issues: DiagnosticIssue[]
): TextHighlightSegment[] {
  if (!text) return [];
  if (!issues || issues.length === 0) return [{ text }];

  interface Span {
    start: number;
    end: number;
    issueId: string;
    severity: 'high' | 'medium' | 'low';
  }

  const rawSpans: Span[] = [];
  const usedOffsets = new Set<number>();

  for (const issue of issues) {
    const excerpt = issue.excerpt?.trim();
    if (!excerpt || excerpt.length < 2) continue;

    let searchFrom = 0;
    let foundIdx = -1;
    while (searchFrom < text.length) {
      const idx = text.indexOf(excerpt, searchFrom);
      if (idx === -1) break;
      if (!usedOffsets.has(idx)) {
        foundIdx = idx;
        usedOffsets.add(idx);
        break;
      }
      searchFrom = idx + 1;
    }

    if (foundIdx !== -1) {
      rawSpans.push({
        start: foundIdx,
        end: foundIdx + excerpt.length,
        issueId: issue.id,
        severity: issue.severity,
      });
    }
  }

  if (rawSpans.length === 0) return [{ text }];

  // Sort by start offset, longer span first when tied
  rawSpans.sort((a, b) => a.start - b.start || b.end - a.end);

  // Filter out overlapping spans cleanly
  const cleanSpans: Span[] = [];
  let lastEnd = 0;
  for (const span of rawSpans) {
    if (span.start >= lastEnd) {
      cleanSpans.push(span);
      lastEnd = span.end;
    }
  }

  const segments: TextHighlightSegment[] = [];
  let cursor = 0;
  for (const span of cleanSpans) {
    if (span.start > cursor) {
      segments.push({ text: text.slice(cursor, span.start) });
    }
    segments.push({
      text: text.slice(span.start, span.end),
      issueId: span.issueId,
      severity: span.severity,
    });
    cursor = span.end;
  }

  if (cursor < text.length) {
    segments.push({ text: text.slice(cursor) });
  }

  return segments;
}

export function extractArticleTitle(text: string): string {
  const firstLine = splitIntoParagraphs(text)[0] ?? '未命名文稿';
  const cleaned = firstLine.replace(/^#+\s*/, '').trim();
  return cleaned.length > 36 ? `${cleaned.slice(0, 36)}…` : cleaned;
}

export function formatAsTxt(finalText: string, result?: OptimizationResult | null): string {
  if (!result) return finalText;
  const modeLabel =
    OPTIMIZATION_MODES.find((m) => m.id === result.mode)?.label ?? result.mode;
  const platformLabel =
    PLATFORM_PRESETS.find((p) => p.id === result.platform)?.label ?? result.platform;

  const lines = [
    finalText.trim(),
    '',
    '------------------------------------------------------------',
    `由 HumanText（人话实验室）优化导出`,
    `模式：${modeLabel} | 平台：${platformLabel}${result.styleProfileName ? ` | 风格：${result.styleProfileName}` : ''}`,
    `导出时间：${new Date(result.createdAt).toLocaleString('zh-CN')}`,
  ];

  return lines.join('\n');
}

export function formatAsMarkdown(finalText: string, result?: OptimizationResult | null): string {
  if (!result) return finalText;
  const modeLabel =
    OPTIMIZATION_MODES.find((m) => m.id === result.mode)?.label ?? result.mode;
  const platformLabel =
    PLATFORM_PRESETS.find((p) => p.id === result.platform)?.label ?? result.platform;

  const sections: string[] = [finalText.trim(), '', '---', '', '### 编辑说明'];
  sections.push(`- 优化模式：${modeLabel}`);
  sections.push(`- 适配平台：${platformLabel}`);
  if (result.styleProfileName) {
    sections.push(`- 个人风格档案：${result.styleProfileName}`);
  }
  if (result.overallSummary) {
    sections.push(`- 改写摘要：${result.overallSummary}`);
  }
  if (result.semanticFlags.length > 0) {
    sections.push('', '#### 语义边界提示');
    for (const flag of result.semanticFlags) {
      sections.push(`- [${flag.riskLevel}] ${flag.note}`);
    }
  }

  return sections.join('\n');
}
