#!/usr/bin/env bash
# PreToolUse: Graphify's nudge to check the code graph before grepping or reading files.
# Does nothing when Graphify is not installed, so it never blocks a tool call.
export PATH="$HOME/.local/bin:$PATH" GRAPHIFY_NO_TIPS=1
command -v graphify >/dev/null 2>&1 || exit 0
exec graphify hook-guard "$1"
