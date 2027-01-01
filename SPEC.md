# SB Southport: spec

Last updated: 2027-01-01

## Purpose

A directory of small businesses in Southport, with local news, events and community groups. The code is also a template for the same kind of directory in other towns.

## Status

Live at sbsouthport.com. It holds about 4,700 listing files, including hidden and closed ones.

## What it does

- Lists businesses by category, with search, maps and food hygiene ratings.
- Shows the five newest businesses that asked to be listed on the home page. The section stays hidden until there are at least three.
- Puts paid (Featured) listings first on a category page, then confirmed small traders, then a gap and everyone else, each group A to Z. "Nearest first" sorts everyone by distance with no gap. The "Small trader" badge is for owners who told us they are a sole trader (`soleTrader` in the listing), never a guess. The "Claimed" badge is for listings whose owner proved it is theirs (`claimed`); a listing the owner only sent in does not get it.
- Lets owners add a business, claim a listing, and sign in with an emailed code to update it. Their changes wait for approval.
- Has a contact form. The sender has to tick a box saying they aren't using AI to look for business or selling anything, and the server refuses a message without it.
- Shows events and community groups. Visitors can send one in, and it waits for approval.
- Lists registered charities and CICs at `/charities/`, filtered by who they help, how they help and topic. It covers PR8 and PR9 registered offices, plus organisations from elsewhere that are named in `alsoInclude` in `src/data/charities.json`. Those show as "Based in X". Hand-added ones that aren't registered yet, such as a CIC still being set up, go under `manual` in the same file.
- Plans a day for visitors at `/day-out/`. They pick a date, who is coming, the weather, and walking or driving, and get a timed plan with a lunch stop from the directory, which they can swap, share, print or open in Google Maps. It shows the forecast for the day and picks indoor places if rain is due, and warns people coming by train about planned works. It runs in the browser and visitors' answers aren't stored or sent. The places, how long to allow, open months and closed days are under `planner` in `src/data/visitor-guide.json`. The logic is in `src/lib/dayPlan.mjs`.
- Lists days out for local people at `/day-out/nearby/`: the town's own attractions first (from the visitor guide, linked to their listings), then places nearby checked by hand, then more places from OpenStreetMap. Each part is grouped by kind of place, can be filtered by kind, distance and interest, and shows 16 places at a time. The nearby and OpenStreetMap places are kept in `src/data/days-out-nearby.json` (`places` and `more`). The OpenStreetMap ones were picked by hand on 1 January 2027 and don't update by themselves.
- Shows town news as headlines that link to the original source.
- Offers paid options for businesses, such as featured listings and advertising.
- Gives the site owner an editing screen at `/keystatic` and a setup checklist at `/setup/`.
- `npm test` checks that the editing screen can open every entry. A field or value missing from `keystatic.config.ts` stops that entry opening, so add new fields there as well.
- Gives the site owner a table of every business at `/admin/businesses/`, linked from the editing screen. Ticked businesses can be changed together: status, categories, featured, paid date, visitor messages, small trader badge, public place and last checked date. Details that differ for each business, and ones that need their own check (claimed, old photo, registered office), are edited one at a time.
- Says how accessible the site is, and how to report a problem, at `/accessibility/`.

## How it works

- Astro 7 site on Cloudflare Pages, edited through Keystatic. Every listing is a file in `src/content/listings/`.
- Everything specific to the town is in `site.config.json`.
- The logo is a hanging shop sign. Its files are in `public/brand/` and are named under `brand` in `site.config.json`. A town without them gets its name as text. Emails and invoices load `/brand/logo-email.png`, so don't move or rename it. On phones the logo shrinks to fit, so search and "Add business" always stay beside it.
- Accounts, waiting changes and uploaded photos are kept in private Cloudflare storage, not in this repository.
- Forms are sent to a webhook, and emails go out through n8n.
- Scheduled GitHub jobs keep the data current:
  - town headlines four times a day, and a site rebuild every night
  - listing descriptions daily
  - food hygiene ratings every Monday, and a data check every Tuesday
  - Companies House on the 1st of the month, charity types on the 2nd, listing checks on the 8th and official registers on the 15th.
- Search uses Pagefind. Maps use OpenStreetMap.
- The footer copyright year is written at build time, then moved on in the visitor's browser when the year changes in the UK (`src/layouts/Base.astro`), so nobody edits it in January.

## Updating and releasing

- Everyday edits are made at `/keystatic` and go live by themselves in about three minutes.
- Code changes go on a branch and through a pull request. Merging to `main` updates the live site.
- Some monthly jobs open a pull request instead of changing the site. Review the new listings, then merge it.
- For a new town, follow `LAUNCH-A-NEW-TOWN.md`.
- Don't change job schedules, redirects or live listing data without asking Martin.
- Accessibility: pages aim for WCAG 2.2 AA. `npm run a11y` (after `npm run build`) opens one page of each kind in Chromium and fails on any axe-core problem or sideways scrolling at 320px. It runs on every pull request. Add new kinds of page to the list in `scripts/accessibility.mjs`. It can't replace a screen reader test, which is still to do.

## Known limits

- Astro's own Cloudflare adapter stopped supporting Cloudflare Pages, so the site uses a small one of its own in `adapter/`. Check it after each big Astro upgrade. Moving the site to Cloudflare Workers would let it use the official one again.
- The scheduled jobs run on GitHub Actions, so they stop if Actions is unavailable or over its limit.
- The first listings came from older data, so some details may be out of date until checked or claimed.
- Live train delays in the planner need `RAIL_INCIDENTS_URL` and `RAIL_INCIDENTS_KEY` (free, from the Rail Data Marketplace). Without them only the notices typed under Train news in the visitor guide show. The feed reader follows National Rail's published format but hasn't been run against the live feed.
- The forecast covers about nine days. If MET Norway can't be reached, the planner assumes a dry day.
- The day planner doesn't know live opening times. It uses the months and closed days in the visitor guide, so check those each spring. Prices and opening times on the days out nearby page also need a check now and then.
- Imported photos stay unpublished until the owner claims the listing and agrees to the photo.
- The 369 imported news posts are drafts and must not be republished, because they were copied from other sites.
- An event or group sent in is only saved for approval when `GITHUB_CONTENT_TOKEN` is set. Otherwise it only goes to the webhook.

## What's next

- Other towns can be started from this template. No date is recorded.
- Anything else planned isn't recorded in the repository.
