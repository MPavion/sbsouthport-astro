#!/usr/bin/env bash
# SessionStart: make sure Graphify is installed (cloud sessions) and the code graph is current.
# Never blocks a session: every failure exits 0.
GRAPHIFY_VERSION="0.9.129"   # pinned; vetted 2026-12-13 (see CLAUDE.md "Graphify")
export PATH="$HOME/.local/bin:$PATH" GRAPHIFY_NO_TIPS=1
cd "${CLAUDE_PROJECT_DIR:-$(dirname "$0")/../..}" || exit 0

if ! command -v graphify >/dev/null 2>&1; then
  if [ "${CLAUDE_CODE_REMOTE:-}" = "true" ]; then
    if command -v uv >/dev/null 2>&1; then
      uv tool install -q "graphifyy==$GRAPHIFY_VERSION" >/dev/null 2>&1
    else
      python3 -m pip install -q --user "graphifyy==$GRAPHIFY_VERSION" >/dev/null 2>&1 \
        || python3 -m pip install -q --user --break-system-packages "graphifyy==$GRAPHIFY_VERSION" >/dev/null 2>&1
    fi
  else
    echo "Graphify is not installed on this computer. Install once with: pipx install graphifyy==$GRAPHIFY_VERSION"
    exit 0
  fi
fi

command -v graphify >/dev/null 2>&1 || exit 0
# AST-only rebuild of the code graph: about 2 seconds, no API key, no network.
timeout 60 graphify update . >/dev/null 2>&1 || true
[ -f graphify-out/graph.json ] && echo "Graphify code graph ready in graphify-out/ (see CLAUDE.md)."
exit 0
