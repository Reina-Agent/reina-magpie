#!/bin/sh
# Runs magpie against a throwaway HOME in .sandbox/, so trying the plugin never
# touches your real agents, keys or the magpie you have running.
#   scripts/sandbox.sh plugin add "$PWD"
#   scripts/sandbox.sh serve            # its own gateway, on MAGPIE_SANDBOX_ADDR
#   scripts/sandbox.sh reina <provider/model>
set -e
root=$(cd "$(dirname "$0")/.." && pwd)
box="$root/.sandbox/home"
mkdir -p "$box/.config" "$box/.cache"
magpie=$(command -v "${MAGPIE:-magpie}")
# A clean environment: variables such as CLAUDE_CONFIG_DIR or CODEX_HOME would
# point magpie at a real agent's files outside the sandbox. MAGPIE_NO_ACCOUNTS
# keeps it from reading this computer's agent sign-ins.
exec env -i \
  PATH="$PATH" TERM="${TERM:-dumb}" LANG="${LANG:-en_US.UTF-8}" \
  HOME="$box" XDG_CONFIG_HOME="$box/.config" XDG_CACHE_HOME="$box/.cache" \
  MAGPIE_ADDR="${MAGPIE_SANDBOX_ADDR:-127.0.0.1:7399}" MAGPIE_NO_ACCOUNTS=1 \
  "$magpie" "$@"
