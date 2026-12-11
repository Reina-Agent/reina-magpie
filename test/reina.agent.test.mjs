import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { agent, connect } from '../reina.agent.js';

// From Reina's packages/protocol/src/index.ts (`modelProviders`,
// `reasoningDialects`). Keep in step when Reina adds or renames one.
const REINA_PROVIDERS = ['deterministic', 'openai-responses', 'openai-chat', 'anthropic-messages'];
const REINA_DIALECTS = ['openai', 'deepseek', 'kimi', 'qwen', 'openrouter'];
// The User-Agent Reina's providers send (packages/providers/src/index.ts).
const REINA_USER_AGENT = 'reina/0.1.0';

// Magpie's MCP file shapes, from its plugin docs.
const MCP_FORMATS = ['alma', 'antigravity', 'claude', 'cline', 'codex', 'commandcode', 'copilot', 'crush', 'cursor',
  'devin', 'freehand', 'gemini', 'goose', 'grok', 'hermes', 'kimi', 'omp', 'opencode', 'zed'];

const gateway = { url: 'http://127.0.0.1:7272', v1: 'http://127.0.0.1:7272/v1', key: 'mg-test-key' };

test('agent points at Reina\'s global config and model key', () => {
  assert.match(agent.id, /^[a-z0-9._-]+$/);
  assert.equal(agent.config, '~/.reina/config.json');
  assert.equal(agent.format, 'json');
  assert.equal(agent.model, 'model.model');
  assert.equal(agent.dir, '~/.reina');
});

test('agent is told apart by Reina\'s User-Agent', () => {
  assert.ok(agent.ua.some((word) => REINA_USER_AGENT.includes(word)));
});

test('library writes where Reina reads', () => {
  assert.equal(agent.library.instructions, '~/.reina/rules.md');
  assert.equal(agent.library.mcp, '~/.reina/mcp.json');
  assert.ok(MCP_FORMATS.includes(agent.library.mcpFormat));
  assert.equal(agent.library.mcpFormat, 'claude');
});

test('library leaves the skill folders Reina shares with other agents alone', () => {
  assert.ok(!['~/.agents/skills', '~/.claude/skills'].includes(agent.library.skills));
});

test('icon is an inline PNG', () => {
  assert.match(agent.icon, /^data:image\/png;base64,[A-Za-z0-9+/]+=*$/);
});

test('connect points Reina at the gateway', () => {
  const out = connect({ gateway, model: { id: 'deepseek/deepseek-chat' } });
  assert.equal(out['model.provider'], 'openai-chat');
  assert.equal(out['model.baseUrl'], gateway.v1);
  assert.equal(out['model.apiKey'], gateway.key);
});

test('connect writes only values Reina\'s schema accepts', () => {
  const out = connect({ gateway, model: { context: 200000 } });
  assert.ok(REINA_PROVIDERS.includes(out['model.provider']));
  assert.ok(REINA_DIALECTS.includes(out['model.reasoningDialect']));
  assert.deepEqual(out['model.headers'], {});
});

test('connect stays inside the model section', () => {
  const out = connect({ gateway, model: { context: 128000 } });
  for (const key of Object.keys(out)) assert.match(key, /^model\.[A-Za-z]+$/);
});

test('connect writes the context window and reply limit only when Magpie knows them', () => {
  const out = connect({ gateway, model: { context: 128000, output: 8192 } });
  assert.equal(out['model.contextWindowTokens'], 128000);
  assert.equal(out['model.maxOutputTokens'], 8192);
  // Magpie passes 0 for a figure it doesn't know.
  const unknown = [undefined, {}, ...[0, -1, 1.5, '8192'].map((n) => ({ context: n, output: n }))];
  for (const model of unknown) {
    const out = connect({ gateway, model });
    assert.equal('model.contextWindowTokens' in out, false, JSON.stringify(model));
    assert.equal('model.maxOutputTokens' in out, false, JSON.stringify(model));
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
