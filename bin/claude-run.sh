#!/usr/bin/env bash
# Headless Claude Code run that records the latest rate-limit reading for the Agent City top bar.
#   bin/claude-run.sh -p "your prompt" [more claude args]
# Runs `claude ... --output-format stream-json --verbose`, passes the stream through unchanged, and saves the newest
# rate_limit_event (seven_day / five_hour utilisation + reset) to data/claude_ratelimit.json.
# It adds no model calls of its own; uses whatever auth `claude` already has (never touches credentials).
# v1.1: the publisher's watcher runs without a login shell, so `claude` may not be on PATH there; fall back to ~/.local/bin/claude.
set -o pipefail
DIR="$(cd "$(dirname "$0")" && pwd)"
CLAUDE_BIN=$(command -v claude 2>/dev/null || true)
[ -n "$CLAUDE_BIN" ] || CLAUDE_BIN="$HOME/.local/bin/claude"
[ -x "$CLAUDE_BIN" ] || { echo "claude CLI not found (PATH or ~/.local/bin/claude)" >&2; exit 127; }
"$CLAUDE_BIN" "$@" --output-format stream-json --verbose | node "$DIR/claude-rl-filter.js"
