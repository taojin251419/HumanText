import type {
  InlineDiffToken,
  ParagraphDecision,
  ParagraphDiffBlock,
  ParagraphReason,
} from './types';
import { splitIntoParagraphs } from './text-utils';

/**
 * Tokenizes mixed Chinese / English text into natural comparison units:
 * - Individual CJK characters
 * - Whole Latin/numeric words
 * - Punctuation and whitespace tokens
 */
export function tokenizeForDiff(text: string): string[] {
  const matches = text.match(
    /[\u4e00-\u9fff\u3400-\u4dbf\uf900-\ufaff]|[A-Za-z0-9]+(?:['’-][A-Za-z0-9]+)*|\s+|[^\s\u4e00-\u9fffA-Za-z0-9]/g
  );
  return matches ?? [];
}

/**
 * Computes a compact inline diff using LCS with bounded DP fallback for very long paragraphs.
 */
export function computeInlineDiff(oldText: string, newText: string): InlineDiffToken[] {
  if (oldText === newText) {
    return oldText ? [{ type: 'equal', value: oldText }] : [];
  }
  if (!oldText) {
    return newText ? [{ type: 'insert', value: newText }] : [];
  }
  if (!newText) {
    return [{ type: 'delete', value: oldText }];
  }

  const a = tokenizeForDiff(oldText);
  const b = tokenizeForDiff(newText);

  // Trim shared prefix and suffix to keep DP matrix tiny and fast
  let prefix = 0;
  while (prefix < a.length && prefix < b.length && a[prefix] === b[prefix]) {
    prefix++;
  }

  let suffix = 0;
  while (
    suffix < a.length - prefix &&
    suffix < b.length - prefix &&
    a[a.length - 1 - suffix] === b[b.length - 1 - suffix]
  ) {
    suffix++;
  }

  const midA = a.slice(prefix, a.length - suffix);
  const midB = b.slice(prefix, b.length - suffix);

  const tokens: InlineDiffToken[] = [];

  if (prefix > 0) {
    tokens.push({ type: 'equal', value: a.slice(0, prefix).join('') });
  }

  // Bound DP matrix size to prevent quadratic slowdown on giant unsplit paragraphs
  if (midA.length * midB.length > 220_000) {
    if (midA.length > 0) tokens.push({ type: 'delete', value: midA.join('') });
    if (midB.length > 0) tokens.push({ type: 'insert', value: midB.join('') });
  } else if (midA.length > 0 || midB.length > 0) {
    const m = midA.length;
    const n = midB.length;
    const dp: Uint32Array[] = Array.from({ length: m + 1 }, () => new Uint32Array(n + 1));

    for (let i = m - 1; i >= 0; i--) {
      for (let j = n - 1; j >= 0; j--) {
        if (midA[i] === midB[j]) {
          dp[i][j] = dp[i + 1][j + 1] + 1;
        } else {
          dp[i][j] = dp[i + 1][j] >= dp[i][j + 1] ? dp[i + 1][j] : dp[i][j + 1];
        }
      }
    }

    let i = 0;
    let j = 0;
    while (i < m && j < n) {
      if (midA[i] === midB[j]) {
        pushToken(tokens, 'equal', midA[i]);
        i++;
        j++;
      } else if (dp[i + 1][j] >= dp[i][j + 1]) {
        pushToken(tokens, 'delete', midA[i]);
        i++;
      } else {
        pushToken(tokens, 'insert', midB[j]);
        j++;
      }
    }
    while (i < m) {
      pushToken(tokens, 'delete', midA[i++]);
    }
    while (j < n) {
      pushToken(tokens, 'insert', midB[j++]);
    }
  }

  if (suffix > 0) {
    pushToken(tokens, 'equal', a.slice(a.length - suffix).join(''));
  }

  return tokens;
}

function pushToken(
  tokens: InlineDiffToken[],
  type: InlineDiffToken['type'],
  value: string
) {
  if (!value) return;
  const last = tokens[tokens.length - 1];
  if (last && last.type === type) {
    last.value += value;
  } else {
    tokens.push({ type, value });
  }
}

export function computeParagraphDiffs(
  originalText: string,
  optimizedText: string,
  reasons: ParagraphReason[] = []
): ParagraphDiffBlock[] {
  const origParas = splitIntoParagraphs(originalText);
  const optParas = splitIntoParagraphs(optimizedText);
  const reasonMap = new Map<number, string>();

  // Models occasionally return 1-based paragraph indices (1..N) instead of 0..N-1.
  const hasZero = reasons.some((r) => r.paragraphIndex === 0);
  const isOneBased = !hasZero && reasons.length > 0 && reasons.every((r) => r.paragraphIndex >= 1);

  for (const item of reasons) {
    const normalizedIdx = isOneBased ? item.paragraphIndex - 1 : item.paragraphIndex;
    if (normalizedIdx >= 0 && !reasonMap.has(normalizedIdx)) {
      reasonMap.set(normalizedIdx, item.reason);
    }
  }

  const maxLen = Math.max(origParas.length, optParas.length);
  const blocks: ParagraphDiffBlock[] = [];

  for (let i = 0; i < maxLen; i++) {
    const orig = origParas[i] ?? '';
    const opt = optParas[i] ?? '';
    const changed = orig !== opt;
    blocks.push({
      index: i,
      original: orig,
      optimized: opt,
      changed,
      tokens: computeInlineDiff(orig, opt),
      reason: reasonMap.get(i),
    });
  }

  return blocks;
}

export function applyParagraphDecisions(
  blocks: ParagraphDiffBlock[],
  decisions: Record<number, ParagraphDecision>,
  blankLinesBetweenParagraphs = true
): string {
  const separator = blankLinesBetweenParagraphs ? '\n\n' : '\n';
  const lines: string[] = [];

  for (const block of blocks) {
    const decision = decisions[block.index] ?? 'accepted';
    const chosen = decision === 'accepted' ? block.optimized : block.original;
    if (chosen.trim().length > 0) {
      lines.push(chosen.trim());
    }
  }

  return lines.join(separator);
}
