import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildRotationPlan,
  classifyGeminiError,
  clearExpiredCooldowns,
  DEFAULT_TEXT_MODELS,
  filterAndPrioritizeTextModels,
  maskApiKey,
  parseBulkApiKeys,
} from './rotationEngine';
import type { ApiKeyEntry } from '../types';

test('parseBulkApiKeys parses multiline keys, trims whitespace, and deduplicates', () => {
  const existing: ApiKeyEntry[] = [
    {
      id: 'k1',
      label: 'Key #1',
      key: 'AIzaSyExistingKey000001',
      status: 'active',
      cooldownUntil: null,
      usageCount: 0,
      lastError: null,
    },
  ];

  const added = parseBulkApiKeys(
    `
    AIzaSyExistingKey000001
    AIzaSySecondKey0000002, AIzaSyThirdKey00000003
    short
    AIzaSySecondKey0000002
    `,
    existing
  );

  assert.equal(added.length, 2);
  assert.equal(added[0].key, 'AIzaSySecondKey0000002');
  assert.equal(added[1].key, 'AIzaSyThirdKey00000003');
  assert.equal(maskApiKey('AIzaSySecondKey0000002'), 'AIza••••0002');
});

test('filterAndPrioritizeTextModels excludes deprecated and non-text models and prioritizes text Q&A', () => {
  const result = filterAndPrioritizeTextModels([
    { name: 'models/gemini-1.5-flash', supportedActions: ['generateContent'] },
    { name: 'models/gemini-2.0-flash', supportedActions: ['generateContent'] },
    { name: 'models/gemini-embedding-2', supportedActions: ['embedContent'] },
    { name: 'models/lyria-3-pro-preview', supportedActions: ['generateContent'] },
    { name: 'models/gemini-3.8-flash-tts', supportedActions: ['generateContent'] },
    { name: 'models/gemini-2.5-pro', supportedActions: ['generateContent'] },
    { name: 'models/gemini-3.1-flash-lite', supportedActions: ['generateContent'] },
    { name: 'models/gemini-4-hydrogen', supportedActions: ['generateContent'] },
  ]);

  const ids = result.map((m) => m.id);
  assert.deepEqual(ids, [
    'gemini-4-hydrogen',
    'gemini-3.1-flash-lite',
    'gemini-2.5-pro',
  ]);
});

test('buildRotationPlan rotates keys round-robin and falls back across prioritized text models', () => {
  const now = 1_700_000_000_000;
  const keys: ApiKeyEntry[] = [
    {
      id: 'k1',
      label: 'Key #1',
      key: 'AIzaSyKeyOne111111111',
      status: 'active',
      cooldownUntil: null,
      usageCount: 2,
      lastError: null,
    },
    {
      id: 'k2',
      label: 'Key #2',
      key: 'AIzaSyKeyTwo222222222',
      status: 'cooldown',
      cooldownUntil: now + 30_000,
      usageCount: 1,
      lastError: '429',
    },
    {
      id: 'k3',
      label: 'Key #3',
      key: 'AIzaSyKeyThree3333333',
      status: 'active',
      cooldownUntil: null,
      usageCount: 0,
      lastError: null,
    },
  ];

  // Cursor = 1 among 2 active keys [k1, k3] => starts with k3, then k1, then moves to next model
  const plan = buildRotationPlan({
    keys,
    roundRobinCursor: 1,
    rotationStrategy: 'round-robin',
    selectedModelId: 'gemini-4-hydrogen',
    availableModels: DEFAULT_TEXT_MODELS.slice(0, 2),
    autoFallbackModel: true,
    nowMs: now,
  });

  assert.equal(plan.nextCursor, 0);
  assert.deepEqual(
    plan.candidates.map((c) => `${c.keyId}@${c.modelId}`),
    [
      'k3@gemini-4-hydrogen',
      'k1@gemini-4-hydrogen',
      'k3@gemini-3.1-flash-lite',
      'k1@gemini-3.1-flash-lite',
    ]
  );
});

test('clearExpiredCooldowns restores keys whose cooldown has elapsed', () => {
  const now = 1_700_000_100_000;
  const refreshed = clearExpiredCooldowns(
    [
      {
        id: 'k1',
        label: 'Key #1',
        key: 'AIzaSyKeyOne111111111',
        status: 'cooldown',
        cooldownUntil: now - 1000,
        usageCount: 1,
        lastError: '429',
      },
    ],
    now
  );

  assert.equal(refreshed[0].status, 'active');
  assert.equal(refreshed[0].cooldownUntil, null);
});

test('classifyGeminiError detects 429 quota, invalid key, and 404 model errors', () => {
  assert.equal(
    classifyGeminiError(new Error('429 RESOURCE_EXHAUSTED quota exceeded')).kind,
    'quota_429'
  );
  assert.equal(
    classifyGeminiError(new Error('400 API_KEY_INVALID')).kind,
    'invalid_key'
  );
  assert.equal(
    classifyGeminiError(new Error('404 NOT_FOUND model is not found')).kind,
    'model_not_found'
  );
});
