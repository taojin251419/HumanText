import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyParagraphDecisions,
  computeInlineDiff,
  computeParagraphDiffs,
} from './diff';

test('computeInlineDiff accurately separates equal, deleted, and inserted tokens', () => {
  const oldStr = '在当今快速发展的时代，AI 赋能创作。';
  const newStr = '现在，AI 正在改变日常创作方式。';
  const tokens = computeInlineDiff(oldStr, newStr);

  const reconstructedOld = tokens
    .filter((t) => t.type !== 'insert')
    .map((t) => t.value)
    .join('');
  const reconstructedNew = tokens
    .filter((t) => t.type !== 'delete')
    .map((t) => t.value)
    .join('');

  assert.equal(reconstructedOld, oldStr);
  assert.equal(reconstructedNew, newStr);
  assert.ok(tokens.some((t) => t.type === 'delete'));
  assert.ok(tokens.some((t) => t.type === 'insert'));
});

test('computeParagraphDiffs and applyParagraphDecisions support per-paragraph accept and reject', () => {
  const original = '第一段原文内容。\n\n第二段原文内容。';
  const optimized = '第一段润色结果。\n\n第二段润色结果。';

  const blocks = computeParagraphDiffs(original, optimized, [
    { paragraphIndex: 0, reason: '精简套话' },
    { paragraphIndex: 1, reason: '优化节奏' },
  ]);

  assert.equal(blocks.length, 2);
  assert.equal(blocks[0].reason, '精简套话');
  assert.equal(blocks[0].changed, true);

  // Accept paragraph 0, reject paragraph 1
  const mixed = applyParagraphDecisions(blocks, { 0: 'accepted', 1: 'rejected' });
  assert.equal(mixed, '第一段润色结果。\n\n第二段原文内容。');

  // Restore original completely
  const restored = applyParagraphDecisions(blocks, { 0: 'rejected', 1: 'rejected' });
  assert.equal(restored, original);
});

test('computeParagraphDiffs normalizes 1-based paragraph reasons without shifting or duplicating', () => {
  const original = '第一段。\n\n第二段。\n\n第三段。';
  const optimized = '第一段改。\n\n第二段改。\n\n第三段改。';

  const blocks = computeParagraphDiffs(original, optimized, [
    { paragraphIndex: 1, reason: '理由一' },
    { paragraphIndex: 2, reason: '理由二' },
    { paragraphIndex: 3, reason: '理由三' },
  ]);

  assert.equal(blocks[0].reason, '理由一');
  assert.equal(blocks[1].reason, '理由二');
  assert.equal(blocks[2].reason, '理由三');
});
