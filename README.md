# SB Southport

> **Other towns:** this repo is a template. Everything specific to Southport is in `site.config.json`. See [LAUNCH-A-NEW-TOWN.md](LAUNCH-A-NEW-TOWN.md) to start SB Liverpool or any other town.

The Southport small business directory (sbsouthport.com), built with [Astro](https://astro.build) and edited through [Keystatic](https://keystatic.com).

## New owner? Start at /setup/

Open **yoursite/setup/** once the site is live. It lists every key and service the site needs (admin sign-in, form delivery, Companies House key, optional email checking), shows which are done, and links straight to where each one goes. Town name, colours and your business details are under **Site settings** in the admin, so no code needs editing.

## For the site owner: everyday editing

Go to **sbsouthport.com/keystatic** and sign in with GitHub.

- **Businesses**: add, edit or hide a listing. Set *Status* to Hidden or Closed instead of deleting.
- **Categories**: rename a category or add intro text for its page.
- **Many businesses at once**: open `/admin/businesses/` (or the **Edit many at once** button in the admin), filter, tick, then pick the change in the bar at the bottom. Each save is one commit per 100 businesses, so it can be undone in GitHub.
- **News posts**: write your own post. Tick *Draft* to keep it off the site. Your posts appear in the news alongside the town headlines.
- **Pages → About page**: the words on /about/.
- **Site settings → Owner details**: the company name, number, address and email shown in the footer, contact page, privacy policy and terms.

Every save goes live automatically in about 3 minutes.

**Monthly refresh.** On the 1st of each month an automatic job checks Companies House. It marks dissolved companies as Closed and adds new Southport companies as Hidden listings. It then opens a pull request on GitHub. Review the new listings in the admin, then merge the pull request to publish.

**Monthly enrichment.** On the 8th of each month a second job checks up to 800 listings, the ones checked longest ago first. For each it checks the website still works, finds a contact email and social profiles on the business's own website, matches it to Companies House to record its organisation type, and checks the email's domain accepts mail. It opens a pull request listing anything that needs a look (dead websites, dissolved companies). It also produces `outreach.csv` (under the job's Artifacts) for import into Martin's Leads:
- `full-campaign`: incorporated businesses (company, LLP, CIC, co-op, charitable company). These can receive the full email campaign.
- `listing-check`: sole traders, partnerships and businesses not found at Companies House. These get one email asking them to check their free listing: no offers, with an opt-out.

To run it now: GitHub → Actions → Enrich listings → Run workflow.

**What's On.** `/whats-on/` lists events from `src/content/events` (one-off or repeating weekly, fortnightly or monthly) and `/community-groups/` lists groups from `src/content/groups`. Only entries with status Live are shown. Anyone can send one in at `/whats-on/submit/` or `/community-groups/add/`; it arrives as "Waiting for approval". Each event page has an "Add to my calendar" (.ics) file. The optional `Nightly rebuild` workflow keeps the three-month window current.

**Town news.** The home page and `/news/` show the latest headlines from the RSS feed in `NEWS_FEED_URL` (Martin's FreshRSS "SB Southport site feed" user query, which gathers the Southport news sites). Each headline shows its source and date and links to the story on the source's own site; no article text is copied. A picture is shown only when the source's own feed supplies one for that story, loaded from the source's address (not copied here) and credited. Otherwise a plain placeholder with the source's name is shown. Headlines refresh on every build, so the nightly rebuild keeps them current. Source names and sources to leave out are under **Site settings → Town news headlines**. Without `NEWS_FEED_URL` the build uses the saved copy in `src/data/news-snapshot.json`.

**Business accounts.** Owners sign in at `/account/` with an emailed 6-digit code (no password) and update their own listing. Their changes wait at `/admin/updates/` until you approve them. Accounts, waiting changes and photos are kept in the private KV store (`CLAIMS` or `MESSAGE_LIMITS`), never in this repository. The offers box is optional and starts unticked; its wording is under **Site settings**, and each choice is sent to the lead webhook as `account` or `account-offers` with the wording and date. Anything that sends offers must stop when it gets `marketing_consent: no`.

**Announcements.** Featured businesses can send answers and photos from their account to YEUK, the marketing planner, which drafts social posts for you to approve there. Set `YEUK_URL`, `YEUK_KEY` and `YEUK_BRAND` in Cloudflare to switch it on. One set of posts for each paid year.

**Forms.** The Add your business, Claim and Contact forms send each submission to the webhook in `LEAD_WEBHOOK_URL`, for example an n8n or Zapier webhook that emails you and adds a row to a sheet.

## How it's built

| Part | Where |
|---|---|
| Listings (one JSON file each) | `src/content/listings/` |
| Categories | `src/content/categories/` |
| News posts (Markdoc) | `src/content/posts/` |
| Page templates | `src/pages/` |
| Styles | `src/styles/global.css` |
| Town settings (name, domain, postcodes, colours, map) | `site.config.json` |
| Admin panel setup | `keystatic.config.ts` |
| Old WordPress URL redirects | `public/_redirects` |
| Monthly enrichment and outreach export | `scripts/enrich_listings.mjs`, `scripts/export_outreach.mjs`, `.github/workflows/enrich-listings.yml` |
| Monthly Companies House refresh | `scripts/refresh_companies_house.mjs`, `.github/workflows/refresh-listings.yml` |

Search uses [Pagefind](https://pagefind.app) (built at deploy time). Maps use Leaflet and OpenStreetMap tiles.

## Running locally

```sh
npm install
npm run dev        # http://localhost:4321, admin at /keystatic (edits local files)
npm run build      # static site + search index in dist/
```

## Hosting (Cloudflare Pages)

1. In Cloudflare: Workers & Pages → Create → Pages → Connect to Git → pick this repo.
2. Build command `npm run build`, output directory `dist`.
3. Environment variables:
   - `LEAD_WEBHOOK_URL`: where form submissions go.
   - `RAIL_INCIDENTS_URL` and `RAIL_INCIDENTS_KEY` (secret): live train delays in the day planner, from the free "Incidents" product on the Rail Data Marketplace (raildata.org.uk). Optional. The weather forecast needs no key.
   - `NEWS_FEED_URL`: an RSS feed of the town's news headlines (for Southport, the FreshRSS user query URL ending `&f=rss`). Read at build time only.
   - `LEAD_WEBHOOK_SECRET`: sent in the `X-Webhook-Secret` header with every submission; make the webhook refuse requests without it (in n8n: Webhook node, Authentication: Header Auth).
   - `MAIL_WEBHOOK_URL`: the n8n webhook that sends the site's emails (visitor messages, claim codes) from a dedicated mailbox. Import `n8n/send-emails.json`. Uses `LEAD_WEBHOOK_SECRET` as its password, or `MAIL_WEBHOOK_SECRET` if you set one.
   - `GITHUB_CONTENT_TOKEN` (optional): fine-grained token with Contents read/write on this repo. What's On events and community groups sent in through the site are then saved as "Waiting for approval" in Keystatic. Without it they only go to the webhook.
   - Keystatic GitHub sign-in: `KEYSTATIC_GITHUB_CLIENT_ID`, `KEYSTATIC_GITHUB_CLIENT_SECRET`, `KEYSTATIC_SECRET`, `PUBLIC_KEYSTATIC_GITHUB_APP_SLUG`. Run `npm run dev`, open `/keystatic` and follow the "Connect GitHub" wizard once to create the GitHub App and get these values. Then add them in Cloudflare.
4. Point the sbsouthport.com DNS at the Pages project.

For the monthly refresh and enrichment, add a free Companies House API key as the repository secret `COMPANIES_HOUSE_API_KEY`. Optionally add `REOON_API_KEY` or `ZEROBOUNCE_API_KEY` to check each email mailbox, not just its domain. For the monthly official register check (`scripts/check_registers.mjs`, results in `src/data/registers.json`), optionally add free keys `CQC_API_KEY`, `CHARITY_COMMISSION_API_KEY`, `FCA_API_EMAIL` and `FCA_API_KEY`; Ofsted and wards need none. Then, under Settings → Actions → General, tick "Allow GitHub Actions to create and approve pull requests".

## Data notes

- Listings were imported from the old WordPress site in December 2026. That data came from a 2024 Google Maps scrape, so the import did **not** carry over the Google photos or reviews. Only photos supplied by business owners should be added.
- The old site's listing photos (4,238, also from that scrape) are kept as 800px WebP in `photos/imported/`, outside `public/`, so none of them is published by default. Each listing records its file as `importedPhoto`. A photo goes live only when the listing is **claimed** and **Owner OK'd the old photo** is ticked in the admin (the claim form has an optional box for that consent, sent with the lead as `photo_consent`). `scripts/publish_photos.mjs` copies just those photos into the site before each build. A photo uploaded in the Photo field always replaces the old one. `scripts/import_wp_photos.py` was the one-off import (the old site was only read).
- News posts were imported from WordPress, where they had been pulled automatically from other local news sites' RSS feeds (copied in full, a copyright risk). In December 2026 all 369 were set to *Draft* so they are no longer published, and their old addresses redirect to `/news/`. Town news now comes from headlines that link to the source (see **Town news** above).
- Food hygiene ratings come from the Food Standards Agency's FHRS API under the Open Government Licence v3.0. The **Food hygiene ratings** workflow runs every Monday: it matches live listings to FSA records (same postcode and a matching name, or a near-identical name close by), commits `src/data/food-hygiene.json` straight to `main`, and opens a pull request adding any FSA-registered restaurants, cafés, takeaways, pubs and hotels that have no listing as **hidden** listings. The FSA terms require the current rating or the date the data was checked, so listing pages show "checked <date>" and hide ratings if the data is over 45 days old. The FSA's rating badges and logo are trademarks and are not used. To fix a wrong match, add `"listing-slug": <FSA id>` (or `null` to hide it) to `src/data/food-hygiene-overrides.json`. The council is set in `site.config.json` under `foodHygiene`.
