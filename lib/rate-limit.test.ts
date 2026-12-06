import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DailyCallQuotaGuard,
  SlidingWindowRateLimiter,
  validateArticleInput,
} from './rate-limit';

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

test('DailyCallQuotaGuard enforces daily call cap and rolls over on the next UTC day', () => {
  const guard = new DailyCallQuotaGuard(2);
  const day1 = new Date('2026-12-06T10:00:00.000Z');
  const day2 = new Date('2026-12-07T00:05:00.000Z');

  const r1 = guard.consume(1, day1);
  assert.equal(r1.allowed, true);
  assert.equal(r1.used, 1);
  assert.equal(r1.remaining, 1);

  const r2 = guard.consume(1, day1);
  assert.equal(r2.allowed, true);
  assert.equal(r2.used, 2);
  assert.equal(r2.remaining, 0);

  const r3 = guard.consume(1, day1);
  assert.equal(r3.allowed, false);
  assert.equal(r3.used, 2);

  // Rolls over on next day
  const r4 = guard.consume(1, day2);
  assert.equal(r4.allowed, true);
  assert.equal(r4.used, 1);
  assert.equal(r4.dateKey, '2026-12-07');
});

test('validateArticleInput rejects empty, too-short, and over-limit inputs', () => {
  assert.equal(validateArticleInput('').valid, false);
  assert.equal(validateArticleInput('   ').valid, false);
  assert.equal(validateArticleInput('短句').valid, false);
  assert.equal(validateArticleInput('这是一段完全合法的测试文章内容，长度超过了最小限制。').valid, true);
  assert.equal(validateArticleInput('字'.repeat(26_000)).valid, false);
});
