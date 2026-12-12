// Reina as a Magpie agent: Magpie's Agents page picks Reina's model and
// effort, and the Library writes its rules, MCP servers and skills where
// Reina reads them.
//
// This module runs inside Magpie's moejs engine: no Node APIs, no timers, only
// imports from inside this package, and one second each to load and to connect.
import { icon } from './icon.js';

// Reina's wire dialects for OpenAI Chat endpoints. Magpie's gateway speaks
// OpenAI's own, whatever model it routes to.
const GATEWAY_DIALECT = 'openai';

// Valid reasoning effort tiers in Reina's modelConfigSchema
// (packages/protocol/src/index.ts).
const REINA_EFFORTS = new Set(['off', 'low', 'medium', 'high', 'xhigh', 'max']);

export const agent = {
  id: 'reina',
  name: 'Reina',
  icon,
  // Installed when either is there: the CLI on PATH, or Reina's config folder.
  bin: 'reina',
  dir: '~/.reina',
  // Reina's global config. A project's own `.reina/config.json` still wins
  // over it inside that project.
  config: '~/.reina/config.json',
  format: 'json',
  model: 'model.model',
  // Reina sends `User-Agent: reina/<version>` on all three protocols.
  ua: ['reina/'],
  // Expose the Effort field on Magpie's Agents page and in `magpie reina effort`.
  effort: true,
  // List Reina inside WSL distros as well.
  wsl: true,
  library: {
    // Magpie keeps its text between magpie:begin/end markers; the user's own
    // global rules around them stay.
    instructions: '~/.reina/rules.md',
    // Reina reads `mcpServers` beside its own `servers`, Claude's entry shape
    // included (`type: "http"` becomes a remote server).
    mcp: '~/.reina/mcp.json',
    mcpFormat: 'claude',
    // Reina's own global skill directory (loaded above ~/.claude/skills and
    // ~/.agents/skills, below workspace skills), so unticking a skill for
    // Reina never removes it from other agents.
    skills: '~/.reina/skills',
  },
  // The model in config.json is the default for new sessions: an open session
  // keeps the model it started with.
  notice: '新开的 Reina 会话使用这个模型，已打开的会话保持原模型。 / New Reina sessions use this model; open ones keep theirs.',
};

/** Pick the wire protocol matching the model's primary native endpoint so
 * Claude models stay on Anthropic Messages and Responses models stay on
 * OpenAI Responses without translation overhead. */
function pickWire(gateway, nativeEndpoints) {
  const endpoints = Array.isArray(nativeEndpoints)
    ? nativeEndpoints.map((entry) => (typeof entry === 'string' ? entry.trim().toLowerCase() : ''))
    : [];
  for (const endpoint of endpoints) {
    if (endpoint === '/v1/messages') {
      return { provider: 'anthropic-messages', baseUrl: gateway.url };
    }
    if (endpoint === '/v1/responses') {
      return { provider: 'openai-responses', baseUrl: gateway.v1 };
    }
    if (endpoint === '/v1/chat/completions') {
      return { provider: 'openai-chat', baseUrl: gateway.v1, dialect: GATEWAY_DIALECT };
    }
  }
  return { provider: 'openai-chat', baseUrl: gateway.v1, dialect: GATEWAY_DIALECT };
}

/** Map Magpie's advertised effort names (`none`, `low`, ..., `max`) to Reina's
 * `reasoningLevels` (`off`, `low`, ..., `max`), or undefined when unknown. */
function mapEfforts(efforts) {
  if (!Array.isArray(efforts)) return undefined;
  const seen = new Set();
  const out = [];
  for (const raw of efforts) {
    if (typeof raw !== 'string') continue;
    const lowered = raw.trim().toLowerCase();
    const mapped = lowered === 'none' ? 'off' : lowered === 'extra-high' ? 'xhigh' : lowered;
    if (REINA_EFFORTS.has(mapped) && !seen.has(mapped)) {
      seen.add(mapped);
      out.push(mapped);
    }
  }
  return out.length > 0 ? out : undefined;
}

/** Keys written into `~/.reina/config.json` beside `model.model`. Magpie keeps
 * each key's earlier value and puts it back on disconnect. Omit unknown
 * optional fields rather than writing `null` so older Reina releases keep
 * parsing `config.json` cleanly. */
export function connect({ gateway, model } = {}) {
  const wire = pickWire(gateway, model?.native_endpoints);
  const out = {
    'model.provider': wire.provider,
    'model.baseUrl': wire.baseUrl,
    'model.apiKey': gateway.key,
    // The previous provider's custom headers do not apply to the gateway, and
    // could carry that provider's credentials.
    'model.headers': {},
  };
  if (wire.dialect) out['model.reasoningDialect'] = wire.dialect;
  // Magpie passes 0 for a figure it doesn't know.
  if (isCount(model?.context)) out['model.contextWindowTokens'] = model.context;
  if (isCount(model?.output)) out['model.maxOutputTokens'] = model.output;
  const levels = mapEfforts(model?.efforts);
  if (levels) out['model.reasoningLevels'] = levels;
  return out;
}

function isCount(n) {
  return Number.isInteger(n) && n > 0;
}
