# Copilot instructions: SB Southport

Astro 5 static site on Cloudflare Pages with React islands and a Keystatic admin. Full rules are in AGENTS.md and CLAUDE.md; read them before changing anything.

- Install: `npm install`. Run: `npm run dev`. Build: `npm run build`. Test: `npm test`.
- Town settings are in `site.config.json`. Content models are in `keystatic.config.ts`. Scripts are in `scripts/`.
- One branch and one pull request per issue. Never push to `main`.
- In the pull request description, fill in Decisions made and Questions for Martin.
- Never add secrets. This repo is public.
- Never remove the analytics consent code or the Graphify hooks.
- Do not touch redirects, workflow schedules or live listing data unless the issue says so.
- No new dependencies without a note in the pull request.
- British English. No AI-sounding filler in any visitor-facing text.
- Accessibility: never rely on colour alone (the owner is colourblind); keep contrast at WCAG AA or better.
