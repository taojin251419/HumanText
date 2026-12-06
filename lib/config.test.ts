import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ALLOWED_DEEPSEEK_MODELS,
  DEEPSEEK_OFFICIAL_BASE_URL,
  DEFAULT_MODEL_ROUTING_POLICY,
  estimateDeepSeekCost,
  getActiveRoutingPolicy,
  getDeepSeekConfig,
  isValidDeepSeekModel,
  resetRoutingPolicy,
  resolveOptimizationModel,
  updateRoutingPolicy,
} from './config';

test('getDeepSeekConfig enforces official base URL and configured DeepSeek models only', () => {
  const originalBase = process.env.DEEPSEEK_BASE_URL;
  const originalPro = process.env.DEEPSEEK_PRO_MODEL;
  const originalFlash = process.env.DEEPSEEK_FLASH_MODEL;

  try {
    process.env.DEEPSEEK_BASE_URL = 'https://evil-proxy.example.com/v1';
    process.env.DEEPSEEK_PRO_MODEL = 'gpt-4o';
    process.env.DEEPSEEK_FLASH_MODEL = 'gemini-2.5-flash';

    const cfg = getDeepSeekConfig();
    assert.equal(cfg.baseUrl, DEEPSEEK_OFFICIAL_BASE_URL);
    assert.equal(cfg.proModel, 'deepseek-v4-pro');
    assert.equal(cfg.flashModel, 'deepseek-flash');

    process.env.DEEPSEEK_BASE_URL = 'https://api.deepseek.com/v1/';
    assert.equal(getDeepSeekConfig().baseUrl, 'https://api.deepseek.com/v1');
  } finally {
    if (originalBase === undefined) delete process.env.DEEPSEEK_BASE_URL;
    else process.env.DEEPSEEK_BASE_URL = originalBase;
    if (originalPro === undefined) delete process.env.DEEPSEEK_PRO_MODEL;
    else process.env.DEEPSEEK_PRO_MODEL = originalPro;
    if (originalFlash === undefined) delete process.env.DEEPSEEK_FLASH_MODEL;
    else process.env.DEEPSEEK_FLASH_MODEL = originalFlash;
  }
});

test('resolveOptimizationModel routes light/conversational to Flash and deep/editorial/commercial/custom to Pro with thinking OFF by default', () => {
  resetRoutingPolicy();

  const light = resolveOptimizationModel('light');
  assert.equal(light.rewriteModel, 'deepseek-flash');
  assert.equal(light.auditModel, 'deepseek-flash');
  assert.equal(light.enableThinking, false);

  const conversational = resolveOptimizationModel('conversational');
  assert.equal(conversational.rewriteModel, 'deepseek-flash');
  assert.equal(conversational.enableThinking, false);

  for (const mode of ['deep', 'editorial', 'commercial', 'custom'] as const) {
    const resolved = resolveOptimizationModel(mode);
    assert.equal(resolved.rewriteModel, 'deepseek-v4-pro');
    assert.equal(resolved.enableThinking, false);
  }
});

test('updateRoutingPolicy only accepts official DeepSeek models and supports reset', () => {
  resetRoutingPolicy();
  assert.equal(ALLOWED_DEEPSEEK_MODELS.has('deepseek-v4-pro'), true);
  assert.equal(ALLOWED_DEEPSEEK_MODELS.has('deepseek-flash'), true);
  assert.equal(isValidDeepSeekModel('gemini-2.5-flash'), false);

  const updated = updateRoutingPolicy({
    diagnose: 'deepseek-v4-pro',
    standardOptimize: 'deepseek-v4-pro',
    deepOptimize: 'deepseek-flash',
    styleExtract: 'deepseek-flash',
    enableThinkingOnDeep: true,
  });

  assert.equal(updated.diagnose, 'deepseek-v4-pro');
  assert.equal(updated.standardOptimize, 'deepseek-v4-pro');
  assert.equal(updated.deepOptimize, 'deepseek-flash');
  assert.equal(updated.styleExtract, 'deepseek-flash');
  assert.equal(updated.enableThinkingOnDeep, true);

  // Thinking should activate only for deep tasks when enabled
  assert.equal(resolveOptimizationModel('light').enableThinking, false);
  assert.equal(resolveOptimizationModel('deep').enableThinking, true);

  // Invalid model values are ignored
  updateRoutingPolicy({
    diagnose: 'non-deepseek-model' as unknown as 'deepseek-flash',
  });
  assert.equal(getActiveRoutingPolicy().diagnose, 'deepseek-v4-pro');

  const reset = resetRoutingPolicy();
  assert.deepEqual(reset, DEFAULT_MODEL_ROUTING_POLICY);
});

test('estimateDeepSeekCost calculates USD and CNY estimates accurately for Pro and Flash', () => {
  const flashCost = estimateDeepSeekCost('deepseek-flash', 1_000_000, 1_000_000);
  assert.ok(flashCost.estimatedCostUsd > 0);
  assert.ok(flashCost.estimatedCostCny > flashCost.estimatedCostUsd);

  const proCost = estimateDeepSeekCost('deepseek-v4-pro', 1_000_000, 1_000_000);
  assert.ok(proCost.estimatedCostUsd > flashCost.estimatedCostUsd);
  assert.ok(proCost.costNote.includes('DeepSeek API'));
});
