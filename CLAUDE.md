# SB Southport (Astro)

## Graphify setup

Graphify (PyPI package `graphifyy`, pinned to 0.9.129) builds a code graph of this repo so Claude can find code without reading every file.
- Cloud sessions: `.claude/hooks/graphify-setup.sh` installs it at session start and rebuilds `graphify-out/` (about 2 seconds, code only, no API key, no network after install).
- Your own computer: install once with `pipx install graphifyy==0.9.129`; the same hook then keeps the graph current. Without it the hooks do nothing.
- `graphify-out/` is not committed; `.graphifyignore` keeps listing data, photos and `public/` out of the graph.
- To upgrade: vet the new version first (brain skill systems-check-skill-safety), then change the pin in `.claude/hooks/graphify-setup.sh` and here.

## graphify

This project has a knowledge graph at graphify-out/ with god nodes, community structure, and cross-file relationships.

Rules:
- When graphify-out/graph.json exists, use the graph before your first grep, search or source-file read for a codebase question, and put this rule in every subagent prompt that explores code. For a precise structural lookup, run a terse `file:line` command — `graphify def NAME`, `graphify callers NAME` / `graphify callees NAME` (add `--depth 3` for callers of callers), `graphify chain FROM TO`, `graphify importers FILE`, `graphify tests NAME`, or `graphify outline FILE`; `callers` already cross-checks with rg, so do not grep again to confirm. Use `graphify query "<question>"` for a broad question about how a feature spans files. Read raw files only for the lines these commands point to. Use `graphify path "<A>" "<B>"` for relationships and `graphify explain "<concept>"` for focused concepts. When the answer is under a Markdown heading, `graphify section "<heading>"` prints that section's text, so the .md need not be opened. These return a scoped subgraph, usually much smaller than GRAPH_REPORT.md or raw grep output.
- If graphify-out/wiki/index.md exists, use it for broad navigation instead of raw source browsing.
- Read graphify-out/GRAPH_REPORT.md only for broad architecture review or when query/path/explain do not surface enough context.
- After modifying code, run `graphify update .` to keep the graph current (AST-only, no API cost).
- A committed graphify-out/graph.json is rewritten whole on every build, so a large diff to it in a pull request is expected. Do not flag it as churn or suggest skipping the graph rebuild or its hooks.

## Spec

SPEC.md is the project's spec. Update it, and its Last updated date, in the same pull request as any change to what the project does, how it runs, its limits or what's next.
