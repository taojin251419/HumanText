import test from 'node:test';
import assert from 'node:assert/strict';
import {
  chunkLongArticle,
  computeTextHighlights,
  countWordsAndChars,
  formatAsMarkdown,
  formatAsTxt,
  splitIntoParagraphs,
} from './text-utils';
import { SAMPLE_ARTICLES } from './samples';
import type { DiagnosticIssue } from './types';

test('countWordsAndChars counts Chinese characters and English words accurately', () => {
  const mixed = '你好世界 Hello world 2026。\n\n第二段测试 text。';
  const metrics = countWordsAndChars(mixed);
  assert.equal(metrics.cjkChars, 9);
  assert.equal(metrics.latinWords, 4); // Hello, world, 2026, text
  assert.equal(metrics.effectiveWordCount, 13);
  assert.equal(metrics.paragraphCount, 2);
});

test('countWordsAndChars handles empty input cleanly', () => {
  const metrics = countWordsAndChars('   \n\n  ');
  assert.equal(metrics.effectiveWordCount, 0);
  assert.equal(metrics.paragraphCount, 0);
});

test('chunkLongArticle splits 3000+ char sample into multiple chunks without losing any paragraph', () => {
  const longSample = SAMPLE_ARTICLES.find((s) => s.id === 'long_article')!;
  const origParas = splitIntoParagraphs(longSample.content);
  assert.ok(longSample.content.length >= 2500, 'Long sample should be a substantial long-form article');

  const chunks = chunkLongArticle(longSample.content, 1100);
  assert.ok(chunks.length >= 3, 'Should produce at least 3 chunks for long article');

  const reconstructed = chunks.flatMap((c) => splitIntoParagraphs(c.text));
  assert.deepEqual(reconstructed, origParas);
});

test('computeTextHighlights maps non-overlapping issues safely to text segments', () => {
  const text = '在当今快速发展的时代，人工智能赋能各行各业。综上所述，未来可期。';
  const issues: DiagnosticIssue[] = [
    {
      id: '1',
      category: 'templated_opening',
      categoryLabel: '模板化开头',
      severity: 'high',
      excerpt: '在当今快速发展的时代',
      reason: '套话开头',
      suggestion: '直接切入主题',
    },
    {
      id: '2',
      category: 'unnecessary_summary',
      categoryLabel: '不必要的总结',
      severity: 'medium',
      excerpt: '综上所述，未来可期。',
      reason: '空洞结尾',
      suggestion: '删去机械总结',
    },
  ];

  const segments = computeTextHighlights(text, issues);
  assert.equal(segments.map((s) => s.text).join(''), text);
  const highlighted = segments.filter((s) => s.issueId);
  assert.equal(highlighted.length, 2);
  assert.equal(highlighted[0].issueId, '1');
  assert.equal(highlighted[1].issueId, '2');
});

test('formatAsTxt and formatAsMarkdown preserve final text body cleanly', () => {
  const body = '这是润色后的正文内容。';
  assert.ok(formatAsTxt(body, null).includes(body));
  assert.ok(formatAsMarkdown(body, null).includes(body));
});
