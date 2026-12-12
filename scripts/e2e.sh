#!/bin/sh
# End-to-end check in a throwaway sandbox: install this folder into magpie,
# connect Reina, check what was written, give it the Library's instructions and
# an MCP server, then disconnect and check Reina's config is back as it was.
# Needs nothing but magpie and node; it sends no request off this computer.
set -eu
root=$(cd "$(dirname "$0")/.." && pwd)
mp="$root/scripts/sandbox.sh"
rm -rf "$root/.sandbox"
reina="$root/.sandbox/home/.reina"
mkdir -p "$reina"

cat > "$reina/config.json" <<'EOF'
{
  "agent": "build",
  "model": {
    "provider": "anthropic-messages",
    "model": "claude-original",
    "baseUrl": "https://original.example",
    "apiKey": "sk-original",
    "headers": { "x-original": "1" },
    "reasoningDialect": "deepseek",
    "reasoningEffort": "high",
    "contextWindowTokens": 1000000,
    "maxOutputTokens": 128000
  }
}
EOF
printf '# My own rules\n\nKeep answers short.\n' > "$reina/rules.md"
printf '{ "servers": { "mine": { "command": "echo", "args": ["hi"] } } }\n' > "$reina/mcp.json"
cp "$reina/config.json" "$root/.sandbox/config.before.json"

check() { node --input-type=module -e "$1" "$reina"; }

"$mp" plugin add "$root" >/dev/null
"$mp" ls | grep -q 'Reina *claude-original' || { echo 'magpie does not list Reina'; exit 1; }
echo 'ok  magpie lists Reina with its own model'

# A local vendor on a closed port: no model list to fetch, nothing sent out.
"$mp" provider add sandboxvendor url=http://127.0.0.1:9/v1 key=sk-sandbox models=sandbox-model,unknown-limits >/dev/null 2>&1
# Its window and reply limit, so Magpie hands connect() both.
"$mp" model spec sandboxvendor/sandbox-model --context 64000 --output 8192 >/dev/null
"$mp" reina sandboxvendor/sandbox-model >/dev/null
"$mp" reina effort high >/dev/null
check '
  import { readFileSync } from "node:fs";
  const m = JSON.parse(readFileSync(process.argv[1] + "/config.json", "utf8")).model;
  const want = { provider: "openai-chat", model: "sandboxvendor/sandbox-model", reasoningDialect: "openai",
    contextWindowTokens: 64000, maxOutputTokens: 8192 };
  for (const [k, v] of Object.entries(want)) if (m[k] !== v) throw new Error(`model.${k} is ${m[k]}, want ${v}`);
  if (!/^http:\/\/127\.0\.0\.1:\d+\/v1$/.test(m.baseUrl)) throw new Error(`baseUrl ${m.baseUrl}`);
  if (!m.apiKey || m.apiKey === "sk-original") throw new Error("apiKey is not the gateway key");
  if (JSON.stringify(m.headers) !== "{}") throw new Error("old headers still sent");
  if (m.reasoningEffort !== "high") throw new Error("reasoningEffort was not kept");
'
echo 'ok  connect points Reina at the gateway, gives it the new model'"'"'s limits and supports effort'

# Switching to a model with unknown limits clears stale values with null.
"$mp" reina sandboxvendor/unknown-limits >/dev/null
check '
  import { readFileSync } from "node:fs";
  const m = JSON.parse(readFileSync(process.argv[1] + "/config.json", "utf8")).model;
  if (m.contextWindowTokens !== null) throw new Error(`expected null contextWindowTokens, got ${m.contextWindowTokens}`);
  if (m.maxOutputTokens !== null) throw new Error(`expected null maxOutputTokens, got ${m.maxOutputTokens}`);
'
echo 'ok  switching to a model with unknown limits clears stale limits with null'

printf 'Shared rule from magpie.\n' | "$mp" library instructions set - >/dev/null
"$mp" library instructions agents reina >/dev/null
"$mp" library mcp add probe http://127.0.0.1:9/mcp agents=reina >/dev/null
plug="$root/.sandbox/demo-plugin"
mkdir -p "$plug/.claude-plugin" "$plug/skills/demo-skill"
printf '{"name":"demo-plug","version":"0.1.0","description":"sandbox skill test"}\n' > "$plug/.claude-plugin/plugin.json"
printf -- '---\nname: demo-skill\ndescription: synced from magpie library\n---\n\n# Demo\n' > "$plug/skills/demo-skill/SKILL.md"
"$mp" library plugin import "$plug" agents=reina >/dev/null
"$mp" library sync >/dev/null
check '
  import { existsSync, readFileSync } from "node:fs";
  const rules = readFileSync(process.argv[1] + "/rules.md", "utf8");
  if (!rules.includes("Keep answers short.")) throw new Error("the user rules were lost");
  if (!/magpie:begin[\s\S]*Shared rule from magpie\.[\s\S]*magpie:end/.test(rules)) throw new Error("no magpie block");
  const mcp = JSON.parse(readFileSync(process.argv[1] + "/mcp.json", "utf8"));
  if (!mcp.servers?.mine) throw new Error("the user MCP server was lost");
  if (mcp.mcpServers?.probe?.url !== "http://127.0.0.1:9/mcp") throw new Error("no Library MCP server");
  const skill = readFileSync(process.argv[1] + "/skills/demo-skill/SKILL.md", "utf8");
  if (!skill.includes("synced from magpie library")) throw new Error("Library skill did not land in ~/.reina/skills");
  const home = process.argv[1].replace(/\/\.reina$/, "");
  if (existsSync(home + "/.claude/skills/demo-skill") || existsSync(home + "/.agents/skills/demo-skill")) {
    throw new Error("Reina Library skill leaked into shared skill folders");
  }
'
echo 'ok  Library instructions, MCP servers and skills land in Reina'"'"'s own folders'

"$mp" reina disconnect >/dev/null 2>&1
node --input-type=module -e '
  import { readFileSync } from "node:fs";
  const [before, after] = process.argv.slice(1).map((f) => JSON.parse(readFileSync(f, "utf8")));
  if (JSON.stringify(before) !== JSON.stringify(after)) throw new Error("config.json differs after disconnect:\n" + JSON.stringify(after, null, 2));
' "$root/.sandbox/config.before.json" "$reina/config.json"
echo 'ok  disconnect puts config.json back as it was'
