// Reina as a Magpie agent: Magpie's Agents page picks Reina's model, and the
// Library writes its rules, MCP servers and skills where Reina reads them.
//
// This module runs inside Magpie's moejs engine: no Node APIs, no timers, only
// imports from inside this package, and one second each to load and to connect.
import { icon } from './icon.js';

// Reina's wire dialects for OpenAI Chat endpoints. Magpie's gateway speaks
// OpenAI's own, whatever model it routes to.
const GATEWAY_DIALECT = 'openai';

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
  // Reina sends `User-Agent: reina/<version>`.
  ua: ['reina/'],
  library: {
    // Magpie keeps its text between magpie:begin/end markers; the user's own
    // global rules around them stay.
    instructions: '~/.reina/rules.md',
    // Reina reads `mcpServers` beside its own `servers`, Claude's entry shape
    // included (`type: "http"` becomes a remote server).
    mcp: '~/.reina/mcp.json',
    mcpFormat: 'claude',
    // No `skills` yet. Reina reads ~/.agents/skills and ~/.claude/skills, both
    // shared with other agents: unticking a skill for Reina there would take it
    // from them too. It gets its own folder once Reina reads ~/.reina/skills.
  },
  // The model in config.json is the default for new sessions: an open session
  // keeps the model it started with.
  notice: '新开的 Reina 会话使用这个模型，已打开的会话保持原模型。 / New Reina sessions use this model; open ones keep theirs.',
};

/** Keys written into `~/.reina/config.json` beside `model.model`. Magpie keeps
 * each key's earlier value and puts it back on disconnect. */
export function connect({ gateway, model } = {}) {
  const out = {
    'model.provider': 'openai-chat',
    'model.baseUrl': gateway.v1,
    'model.apiKey': gateway.key,
    // The previous provider's wire dialect and custom headers do not apply to
    // the gateway, and its headers could carry that provider's credentials.
    'model.reasoningDialect': GATEWAY_DIALECT,
    'model.headers': {},
  };
  // Magpie passes 0 for a figure it doesn't know. It can only write keys, not
  // take them out, so an unknown figure leaves the previous model's in place.
  if (isCount(model?.context)) out['model.contextWindowTokens'] = model.context;
  // Reina sends this as `max_tokens` on OpenAI Chat, as it is. The previous
  // model's (Claude's 128000, say) is refused by a model that takes less.
  if (isCount(model?.output)) out['model.maxOutputTokens'] = model.output;
  return out;
}

function isCount(n) {
  return Number.isInteger(n) && n > 0;
}
