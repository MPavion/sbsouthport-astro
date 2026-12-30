# Agent rules: SB Southport

Read CLAUDE.md and README.md first. They hold the Graphify setup and the site rules.

## Stack
Astro 7 static site on Cloudflare Pages (through the small adapter in `adapter/`), React islands, Keystatic admin at /keystatic, Pagefind search. Node version is in `.nvmrc`.

## Commands
- `npm install`
- `npm run dev` (local site)
- `npm run build` (full build, runs the data scripts first)
- `npm test` (node test runner, files in `tests/`)

## Where things live
- Town settings: `site.config.json`
- Editing model: `keystatic.config.ts`
- Pages and components: `src/`
- Build and data scripts: `scripts/`
- Cloudflare Pages adapter: `adapter/` (the official `@astrojs/cloudflare` one no longer supports Pages)
- Redirects: `public/_redirects`
- Monthly jobs: `.github/workflows/`

## Rules
- Work on a branch per issue and open a pull request. Never push to `main`.
- Record decisions and open questions in the pull request description.
- No secrets, keys or tokens in the repo, issues or pull requests. This repo is public.
- Never remove or bypass the analytics consent code or the Graphify hooks in `.claude/hooks/`.
- Keep the photo-consent and news-draft rules from the README. Do not republish old imported photos or news.
- Do not change workflow schedules, redirects or live listing data without asking Martin.
- No new dependencies without a note in the pull request.
- British English. Plain human writing, no AI-sounding filler.
- One call to action per page. Never use the same image twice on a page.
- Colours and type come from the existing tokens. Do not hard-code colour values.
