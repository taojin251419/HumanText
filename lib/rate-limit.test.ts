import test from 'node:test';
import assert from 'node:assert/strict';
import { SlidingWindowRateLimiter, validateArticleInput } from './rate-limit';

test('SlidingWindowRateLimiter enforces request limit within window and resets after window passes', () => {
  const limiter = new SlidingWindowRateLimiter(10_000, 2);
  const t0 = 100_000;

  assert.equal(limiter.check('ip-1', t0).allowed, true);
  assert.equal(limiter.check('ip-1', t0 + 1000).allowed, true);

  const blocked = limiter.check('ip-1', t0 + 2000);
  assert.equal(blocked.allowed, false);
  assert.ok(blocked.retryAfterSeconds >= 8);

  // Different IP still allowed
  assert.equal(limiter.check('ip-2', t0 + 2000).allowed, true);

  // After window elapses, ip-1 allowed again
  assert.equal(limiter.check('ip-1', t0 + 11_000).allowed, true);
});

test('validateArticleInput rejects empty, too-short, and over-limit inputs', () => {
  assert.equal(validateArticleInput('').valid, false);
  assert.equal(validateArticleInput('   ').valid, false);
  assert.equal(validateArticleInput('短句').valid, false);
  assert.equal(validateArticleInput('这是一段完全合法的测试文章内容，长度超过了最小限制。').valid, true);
  assert.equal(validateArticleInput('字'.repeat(26_000)).valid, false);
});
