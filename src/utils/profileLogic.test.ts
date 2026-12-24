import assert from 'node:assert/strict';
import test from 'node:test';
import type { ApiProfile } from '../game/types';
import {
  deriveProfileName,
  extractHostLabel,
  isProfileDirty,
  maskApiKey,
  sanitizeProfileName,
  sortProfiles,
  validateEncryptedRecord,
  validateProfileInput,
} from './profileLogic';

test('maskApiKey never leaks raw API keys', () => {
  assert.equal(maskApiKey(''), 'No key');
  assert.equal(maskApiKey('short'), '••••');
  assert.equal(maskApiKey('sk-demo-abc123xyz9876'), '••••9876');
  assert.ok(!maskApiKey('sk-demo-abc123xyz9876').includes('abc123'));
});

test('extractHostLabel and deriveProfileName produce clean compact labels', () => {
  assert.equal(extractHostLabel('https://openrouter.ai/api/v1/'), 'openrouter.ai');
  assert.equal(deriveProfileName('https://openrouter.ai/api/v1', 'deepseek/deepseek-r1'), 'Openrouter · deepseek-r1');
  assert.equal(deriveProfileName('https://api.openai.com/v1', 'gpt-4o'), 'Openai · gpt-4o');
  assert.equal(deriveProfileName('https://api.openai.com/v1', ''), 'Openai');
});

test('validateProfileInput enforces valid URLs, required keys, and strips control chars', () => {
  const missingKey = validateProfileInput({
    name: 'Test',
    baseUrl: 'https://api.openai.com/v1',
    apiKey: '   ',
    model: 'gpt-4o',
    effort: 'medium',
  });
  assert.equal(missingKey.ok, false);

  const badUrl = validateProfileInput({
    name: 'Bad',
    baseUrl: 'javascript:alert(1)',
    apiKey: 'test-key-value-1234',
    model: 'gpt-4o',
    effort: 'auto',
  });
  assert.equal(badUrl.ok, false);

  const ok = validateProfileInput({
    name: 'My\nOpenAI\tPreset',
    baseUrl: 'https://api.openai.com/v1/',
    apiKey: 'test-key-value-5678\n',
    model: 'gpt-4o-mini',
    effort: 'high',
  });
  assert.equal(ok.ok, true);
  if (ok.ok) {
    assert.equal(ok.value.name, 'MyOpenAIPreset');
    assert.equal(ok.value.apiKey, 'test-key-value-5678');
    assert.equal(ok.value.keyHint, '••••5678');
    assert.equal(ok.value.baseUrl, 'https://api.openai.com/v1');
    assert.equal(ok.value.effort, 'high');
  }
});

test('validateEncryptedRecord rejects plaintext apiKey smuggling and corrupted rows', () => {
  assert.equal(validateEncryptedRecord(null), null);
  assert.equal(
    validateEncryptedRecord({
      id: 'p-1',
      ownerId: 'guest',
      name: 'Leaky',
      baseUrl: 'https://api.openai.com/v1',
      apiKey: 'plaintext-should-be-rejected',
      cipherKey: 'AAAAAAAAAAAAAAAAAAAAAAAA',
      iv: 'BBBBBBBBBBBBBBBB',
    }),
    null
  );
  assert.equal(
    validateEncryptedRecord({
      id: 'p-1',
      ownerId: 'guest',
      name: 'TooShort',
      baseUrl: 'https://api.openai.com/v1',
      cipherKey: 'short',
      iv: 'BBBBBBBBBBBBBBBB',
    }),
    null
  );

  const valid = validateEncryptedRecord({
    id: 'p-1',
    ownerId: 'guest',
    name: 'OpenRouter',
    baseUrl: 'https://openrouter.ai/api/v1',
    model: 'deepseek/deepseek-r1',
    effort: 'unknown_effort',
    keyHint: '••••9999',
    cipherKey: 'AAAAAAAAAAAAAAAAAAAAAAAA',
    iv: 'BBBBBBBBBBBBBBBB',
    createdAt: 100,
    updatedAt: 200,
    lastUsedAt: 300,
  });
  assert.ok(valid);
  assert.equal(valid.effort, 'auto');
  assert.equal(valid.keyHint, '••••9999');
  assert.equal(sanitizeProfileName('  My\nName  '), 'MyName');
});

test('sortProfiles orders by most recently used and isProfileDirty detects changes', () => {
  const a: ApiProfile = {
    id: 'a',
    name: 'Alpha',
    baseUrl: 'https://api.openai.com/v1',
    apiKey: 'demo-key-aaaa',
    keyHint: '••••aaaa',
    model: 'gpt-4o',
    effort: 'auto',
    createdAt: 1,
    updatedAt: 10,
    lastUsedAt: 10,
  };
  const b: ApiProfile = {
    id: 'b',
    name: 'Beta',
    baseUrl: 'https://openrouter.ai/api/v1',
    apiKey: 'demo-key-bbbb',
    keyHint: '••••bbbb',
    model: 'deepseek/deepseek-r1',
    effort: 'high',
    createdAt: 2,
    updatedAt: 20,
    lastUsedAt: 50,
  };

  const sorted = sortProfiles([a, b]);
  assert.deepEqual(
    sorted.map((p) => p.id),
    ['b', 'a']
  );

  assert.equal(
    isProfileDirty(a, {
      baseUrl: 'https://api.openai.com/v1/',
      apiKey: 'demo-key-aaaa',
      model: 'gpt-4o',
      effort: 'auto',
    }),
    false
  );
  assert.equal(
    isProfileDirty(a, {
      baseUrl: 'https://api.openai.com/v1',
      apiKey: 'demo-key-aaaa',
      model: 'gpt-4o-mini',
      effort: 'auto',
    }),
    true
  );
});
