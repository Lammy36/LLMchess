import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { matchModelLogo, SUPPORTED_MODEL_LOGO_COUNT } from './modelLogos.ts';

const PUBLIC_LOGOS_DIR = path.resolve(process.cwd(), 'public/model-logos');

test('matchModelLogo matches major proprietary and open-source models', () => {
  const cases: Array<[string, string]> = [
    ['qwen', 'qwen-color'],
    ['Qwen2.5-72B-Instruct', 'qwen-color'],
    ['qwq-32b', 'qwen-color'],
    ['deepseek-r1', 'deepseek-color'],
    ['deepseek/deepseek-chat-v3', 'deepseek-color'],
    ['claude-3.5-sonnet', 'claude-color'],
    ['claude-opus-4', 'claude-color'],
    ['gpt-4o-mini', 'openai'],
    ['o3-mini', 'openai'],
    ['gemini-2.5-pro', 'gemini-color'],
    ['gemma-3-27b-it', 'gemma-color'],
    ['meta-llama/Llama-3.3-70B-Instruct', 'meta-color'],
    ['mistral-large-latest', 'mistral-color'],
    ['grok-3', 'grok'],
    ['kimi-k2', 'kimi-color'],
    ['glm-4-plus', 'chatglm-color'],
    ['command-r-plus', 'commanda-color'],
    ['perplexity/sonar-pro', 'perplexity-color'],
    ['microsoft/phi-4', 'microsoft-color'],
    ['nvidia/llama-3.1-nemotron-70b', 'meta-color'],
    ['nvidia/nemotron-70b', 'nvidia-color'],
    ['huggingface/zephyr-7b', 'huggingface-color'],
    ['ollama', 'ollama'],
  ];

  for (const [name, expectedSlug] of cases) {
    const match = matchModelLogo(name);
    assert.ok(match, `Expected a logo match for "${name}"`);
    assert.equal(match.slug, expectedSlug, `Expected "${name}" -> "${expectedSlug}", got "${match.slug}"`);
    assert.equal(match.src, `/model-logos/${expectedSlug}.svg`);
    const svgPath = path.join(PUBLIC_LOGOS_DIR, `${expectedSlug}.svg`);
    assert.ok(fs.existsSync(svgPath), `Missing SVG asset on disk: ${svgPath}`);
  }
});

test('matchModelLogo returns null for unrelated player names', () => {
  assert.equal(matchModelLogo('RandomPlayer123'), null);
  assert.equal(matchModelLogo('Magnus'), null);
  assert.equal(matchModelLogo(''), null);
  assert.equal(matchModelLogo(null), null);
  assert.equal(matchModelLogo(undefined), null);
});

test('every slug referenced in modelLogos.ts exists in public/model-logos/', () => {
  assert.ok(SUPPORTED_MODEL_LOGO_COUNT >= 70, `Expected rich rule table, got ${SUPPORTED_MODEL_LOGO_COUNT}`);
  const src = fs.readFileSync(path.resolve(process.cwd(), 'src/utils/modelLogos.ts'), 'utf8');
  const slugs = Array.from(src.matchAll(/slug:\s*'([^']+)'/g), (m) => m[1]);
  assert.ok(slugs.length > 0);
  const uniqueSlugs = Array.from(new Set(slugs));

  for (const slug of uniqueSlugs) {
    const filePath = path.join(PUBLIC_LOGOS_DIR, `${slug}.svg`);
    assert.ok(fs.existsSync(filePath), `Referenced logo SVG missing: ${filePath}`);
    const content = fs.readFileSync(filePath, 'utf8');
    assert.ok(content.includes('<svg'), `Invalid SVG content in: ${filePath}`);
  }
});
