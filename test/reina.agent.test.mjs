import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { agent, connect } from '../reina.agent.js';

// From Reina's packages/protocol/src/index.ts (`modelProviders`,
// `reasoningDialects`, `reasoningEfforts`). Keep in step when Reina changes.
const REINA_PROVIDERS = ['deterministic', 'openai-responses', 'openai-chat', 'anthropic-messages'];
const REINA_DIALECTS = ['openai', 'deepseek', 'kimi', 'qwen', 'openrouter'];
const REINA_EFFORTS = ['off', 'low', 'medium', 'high', 'xhigh', 'max'];
// The User-Agent Reina's providers send (packages/providers/src/index.ts).
const REINA_USER_AGENT = 'reina/0.1.0';

// Magpie's MCP file shapes, from its plugin docs.
const MCP_FORMATS = ['alma', 'antigravity', 'claude', 'cline', 'codex', 'commandcode', 'copilot', 'crush', 'cursor',
  'devin', 'freehand', 'gemini', 'goose', 'grok', 'hermes', 'kimi', 'omp', 'opencode', 'zed'];

const gateway = { url: 'http://127.0.0.1:7272', v1: 'http://127.0.0.1:7272/v1', key: 'mg-test-key' };

test('agent points at Reina\'s global config, model key, effort and WSL support', () => {
  assert.match(agent.id, /^[a-z0-9._-]+$/);
  assert.equal(agent.config, '~/.reina/config.json');
  assert.equal(agent.format, 'json');
  assert.equal(agent.model, 'model.model');
  assert.equal(agent.dir, '~/.reina');
  assert.equal(agent.effort, true);
  assert.equal(agent.wsl, true);
});

test('agent is told apart by Reina\'s User-Agent', () => {
  assert.ok(agent.ua.some((word) => REINA_USER_AGENT.includes(word)));
});

test('library writes where Reina reads, using Reina\'s own skill folder', () => {
  assert.equal(agent.library.instructions, '~/.reina/rules.md');
  assert.equal(agent.library.mcp, '~/.reina/mcp.json');
  assert.ok(MCP_FORMATS.includes(agent.library.mcpFormat));
  assert.equal(agent.library.mcpFormat, 'claude');
  assert.equal(agent.library.skills, '~/.reina/skills');
  assert.ok(!['~/.agents/skills', '~/.claude/skills'].includes(agent.library.skills));
});

test('icon is an inline PNG', () => {
  assert.match(agent.icon, /^data:image\/png;base64,[A-Za-z0-9+/]+=*$/);
});

test('connect picks the native wire protocol from model.native_endpoints', () => {
  const chat = connect({ gateway, model: { id: 'deepseek/deepseek-chat', native_endpoints: ['/v1/chat/completions'] } });
  assert.equal(chat['model.provider'], 'openai-chat');
  assert.equal(chat['model.baseUrl'], gateway.v1);
  assert.equal(chat['model.reasoningDialect'], 'openai');
  assert.equal(chat['model.apiKey'], gateway.key);

  const claude = connect({ gateway, model: { id: 'claude/claude-sonnet-4-6', native_endpoints: ['/v1/messages', '/v1/chat/completions'] } });
  assert.equal(claude['model.provider'], 'anthropic-messages');
  assert.equal(claude['model.baseUrl'], gateway.url);
  assert.equal(claude['model.reasoningDialect'], null);

  const responses = connect({ gateway, model: { id: 'codex/gpt-5.5', native_endpoints: ['/v1/responses'] } });
  assert.equal(responses['model.provider'], 'openai-responses');
  assert.equal(responses['model.baseUrl'], gateway.v1);
  assert.equal(responses['model.reasoningDialect'], null);

  const fallback = connect({ gateway, model: { id: 'custom/m1' } });
  assert.equal(fallback['model.provider'], 'openai-chat');
  assert.equal(fallback['model.baseUrl'], gateway.v1);
});

test('connect writes only values Reina\'s schema accepts', () => {
  const out = connect({ gateway, model: { context: 200000, efforts: ['none', 'low', 'high', 'extra-high', 'ultra'] } });
  assert.ok(REINA_PROVIDERS.includes(out['model.provider']));
  assert.ok(out['model.reasoningDialect'] === null || REINA_DIALECTS.includes(out['model.reasoningDialect']));
  assert.deepEqual(out['model.headers'], {});
  assert.equal(out['model.authMode'], null);
  assert.deepEqual(out['model.reasoningLevels'], ['off', 'low', 'high', 'xhigh']);
  for (const level of out['model.reasoningLevels']) assert.ok(REINA_EFFORTS.includes(level));
});

test('connect stays inside the model section', () => {
  const out = connect({ gateway, model: { context: 128000 } });
  for (const key of Object.keys(out)) assert.match(key, /^model\.[A-Za-z]+$/);
});

test('connect writes limits when known and clears stale limits with null when unknown', () => {
  const known = connect({ gateway, model: { context: 128000, output: 8192 } });
  assert.equal(known['model.contextWindowTokens'], 128000);
  assert.equal(known['model.maxOutputTokens'], 8192);
  // Magpie passes 0 for a figure it doesn't know; returning null clears stale
  // keys from the previous model and restores cleanly on disconnect.
  const unknown = [undefined, {}, ...[0, -1, 1.5, '8192'].map((n) => ({ context: n, output: n }))];
  for (const model of unknown) {
    const out = connect({ gateway, model });
    assert.equal(out['model.contextWindowTokens'], null, JSON.stringify(model));
    assert.equal(out['model.maxOutputTokens'], null, JSON.stringify(model));
    assert.equal(out['model.reasoningLevels'], null, JSON.stringify(model));
  }
});

test('modules stay within what Magpie\'s moejs engine allows', async () => {
  for (const file of ['reina.agent.js', 'icon.js']) {
    const source = await readFile(new URL(`../${file}`, import.meta.url), 'utf8');
    for (const [, specifier] of source.matchAll(/\bfrom\s+['"]([^'"]+)['"]/g)) {
      assert.ok(specifier.startsWith('./'), `${file} imports ${specifier}`);
    }
    assert.doesNotMatch(source, /\b(require|process|setTimeout|setInterval|fetch)\s*[.(]/, file);
  }
});
