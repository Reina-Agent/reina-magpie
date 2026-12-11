# reina-magpie

[English](README.md)

把 [Reina](https://github.com/Reina-Agent/Reina) 接入 [Magpie](https://usemagpie.ai)。装上后，Reina 会和 Claude Code、Codex 一起出现在
Magpie 的 Agents 页面：在那里给它选模型（也可以用 `magpie reina <provider/model>`），Magpie 的
Library 会把共享指令和 MCP 服务器交给它。断开连接后，Reina 原来的设置会还原。

## 安装

```bash
magpie plugin add npm:reina-magpie
```

只要 `~/.reina` 存在（Reina 运行过一次），或者 `reina` 在 PATH 上，Magpie 就会列出 Reina。
Reina 本身在它的[发行页](https://github.com/Reina-Agent/Reina/releases/latest)下载。

## 使用

```bash
magpie reina deepseek/deepseek-v4-pro   # 选模型
magpie reina                            # 查看当前模型
magpie reina disconnect                 # 换回 Reina 自己的模型
```

新开的 Reina 会话使用选中的模型，已打开的会话保持原模型。

## 写入的内容

只写 `~/.reina/config.json` 里 `model` 下的几个键。Magpie 会记下每个键原来的值，断开时逐个还原；
原来没有的键会删掉。

| 键 | 值 |
| --- | --- |
| `model.model` | 在 Magpie 里选的模型 |
| `model.provider` | `openai-chat` |
| `model.baseUrl` | Magpie 网关地址，`…/v1` |
| `model.apiKey` | Reina 在 Magpie 的专属 key，用量记在 Reina 名下 |
| `model.contextWindowTokens` | 模型的上下文窗口（Magpie 知道时才写） |
| `model.maxOutputTokens` | 模型单次回复的上限（Magpie 知道时才写）：Reina 会把它作为 `max_tokens` 发出 |
| `model.reasoningDialect` | `openai`：网关讲 OpenAI 的写法 |
| `model.headers` | `{}`：上一个 provider 的自定义请求头可能带着它的凭据 |

其他设置（包括 `reasoningEffort`）保持不变。

## Library

| Library 内容 | Reina 从哪里拿到 |
| --- | --- |
| 指令 | `~/.reina/rules.md` 里 `magpie:begin` / `magpie:end` 标记之间。你自己写的规则保留在标记外。 |
| MCP 服务器 | `~/.reina/mcp.json` 的 `mcpServers`（Claude 格式），和你自己的 `servers` 并存。 |
| 技能 | 暂不提供（见下文）。 |

## 限制

- **技能。** Reina 从 `~/.agents/skills` 和 `~/.claude/skills` 读技能，这两个目录都和其他 agent
  共用。如果让 Magpie 管这里，给 Reina 取消勾选某个技能时，其他 agent 也会一起失去它。等 Reina 有了
  自己的技能目录（`~/.reina/skills`）再接上。在那之前，Magpie 给 Claude Code 的技能 Reina 仍然看得到。
- **项目配置。** 某个项目自己的 `.reina/config.json` 如果写了 `model`，在那个项目里仍以它为准。
- **标题和压缩模型。** `titleModel`、`compactionModel` 是叠加在会话模型上的。如果只写了 `model`，
  请求会发给 Magpie 网关，所以必须是 Magpie 提供的模型，或者给它们单独写 `baseUrl` 和 `apiKey`。
- **接口。** 所有模型都走网关的 OpenAI Chat 接口，Claude 模型也不例外（Reina 本可以用
  `anthropic-messages`）。
- **Magpie 不知道的窗口和回复上限。** Magpie 只能写入键，不能删除键。所以 Magpie 不知道新模型的数值时，
  上一个模型的 `contextWindowTokens` 和 `maxOutputTokens` 会留下。回复上限比新模型允许的大，每个请求
  都会被拒。可以把数值告诉 Magpie（`magpie model spec <provider/model> --context <n> --output <n>`）
  再选一次模型，或者手动从 `~/.reina/config.json` 里删掉这两个键。
- **推理强度。** 暂不从 Magpie 设置，保留 Reina 自己的设置。
- **`REINA_CONFIG_HOME`。** 插件固定使用 `~/.reina`。

## 开发

```bash
magpie plugin add .    # 用本目录代替 npm 上的版本
npm test               # 单元测试，不需要 magpie
npm run e2e            # 把本目录装进一次性的 magpie 沙箱，逐步检查
scripts/sandbox.sh …   # 在同一个沙箱里跑任意 magpie 命令
npm run build:icon     # 改了 assets/icon.png 之后
```

`scripts/sandbox.sh` 会给 magpie 一个位于 `.sandbox/` 的独立 `HOME` 和干净的环境变量，试插件时不会碰到
你真实的 agent、密钥或正在运行的 magpie。e2e 不会向本机以外发送任何请求。

agent 模块跑在 Magpie 的 moejs 引擎里：没有 Node API、没有定时器、只能 import 本包内的文件，加载和
connect 各有 1 秒上限。所以图标是内联在 `icon.js` 里的。

## 许可证

AGPL-3.0-only，与 Reina 相同。
