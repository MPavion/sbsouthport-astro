# Launching a directory for a new town

This repo is a template: everything specific to one town lives in **`site.config.json`**. A new town (for example SB Liverpool) is a fresh copy of the repo with that file changed and its own listings.

## 1. Copy the repo (5 minutes)

1. On GitHub, create a new **private** repository, for example `sbliverpool-astro`, and leave it empty.
2. Copy this repo into it **without the Southport listings**. Either ask Claude to do it, or on a computer with git:
   ```sh
   git clone https://github.com/MPavion/sbsouthport-astro sbliverpool-astro
   cd sbliverpool-astro
   rm -rf .git src/content/listings/* src/content/categories/* src/content/posts/* public/images/listings/* photos/imported/* public/brand public/favicon.ico
   touch src/content/listings/.gitkeep src/content/categories/.gitkeep src/content/posts/.gitkeep
   echo "" > public/_redirects
   git init && git add -A && git commit -m "New town from SB template"
   git remote add origin https://github.com/MPavion/sbliverpool-astro && git push -u origin main
   ```

## 2. Edit `site.config.json`

Once the admin sign-in works you can change all of these under **Site settings** in the admin instead, and **/setup/** shows what is still to do.

| Setting | What to put | Liverpool example |
|---|---|---|
| `siteName` | Full name of the site | `SB Liverpool` |
| `logoFirst`, `logoSecond` | The two halves of the logo | `SB`, `Liverpool` |
| `brand`, `shareImage` | The town's own logo files. Remove both to start with a text logo and a share picture made from the banner photo | *(removed)* |
| `town` | Town name used in page titles and text | `Liverpool` |
| `siteUrl` | The domain, with https:// and no slash at the end | `https://sbliverpool.com` |
| `githubRepo` | The new repo, owner/name | `MPavion/sbliverpool-astro` |
| `googleAnalyticsId` | The new town's own GA4 measurement ID (make a new property in Google Analytics, account Martin Pavion). Leave empty to turn analytics off | `G-XXXXXXXXXX` |
| `postcodeDistricts` | Postcode districts that count as local | `["L1","L2","L3",...]` |
| `companiesHouseLocations` | Town words Companies House search should use | `["liverpool"]` |
| `foodHygiene.localAuthorities` | Council(s) whose Food Standards Agency hygiene ratings are matched to listings. Find the id in https://api.ratings.food.gov.uk/Authorities/basic (send header `x-api-version: 2`) | `[{"id":179,"name":"Liverpool"}]` |
| `map` | Centre of the town and the zoom level | `{"lat":53.4084,"lng":-2.9916,"zoom":12}` |
| `colours` | Brand colours | any hex colours |
| `featuredCategories` | Up to 6 visitor favourites shown as big tiles over the bottom of the home page banner. `art` picks a drawing by name (see `src/lib/categoryArt.ts`), or leave it out to use the category's own drawing | `[{"id":"hotels","label":"Hotels","art":"hotel"}, ...]` |
| `operator` | Who runs the site (name, company number, address, email), for the footer and legal pages | the company that owns it |
| `news` | Names of the town's news websites, and any sources to leave out | `{"sources":[{"host":"liverpoolecho.co.uk","name":"Liverpool Echo"}]}` |
| `marketingOptInText` | Wording of the optional marketing box on forms | as is, or your own |

Also change `name` in `wrangler.toml` to the new site name and the `MESSAGE_LIMITS` id to a new KV namespace in the new town's Cloudflare account, empty `turnstileSiteKey` in `site.config.json` until the new town has its own Turnstile widget (each widget only works on its own domain), and rewrite the About page (`src/content/pages/about.mdoc`, or **Pages → About page** in the admin), which names the town. Replace `src/data/news-snapshot.json` with `[]` so the new town doesn't show Southport headlines before its feed is set.

## 3. Add the Companies House key and seed listings

1. In the new repo: Settings → Secrets and variables → Actions → New secret `COMPANIES_HOUSE_API_KEY`.
2. Settings → Actions → General → tick "Allow GitHub Actions to create and approve pull requests".
3. Actions → **Seed a new town** → Run workflow. It adds every active local company as a hidden listing and opens a pull request. Merge it.
4. Actions → **Enrich listings** → Run workflow. This finds websites' emails and confirms which are incorporated (run it a few times for a big town; it does 800 per run).
5. Optional: add the free register keys (`CQC_API_KEY`, `CHARITY_COMMISSION_API_KEY`, `FCA_API_EMAIL`, `FCA_API_KEY`), then Actions → **Check official registers** → Run workflow. It adds care ratings, Ofsted grades, FCA and charity details to listings, and proposes care services and nurseries as hidden listings. Merge its pull request.

Companies House only lists registered companies. Shops, trades and sole traders also come from the "Add your business" form, the claim campaign in Martin's Leads, and adding them by hand in the admin.

## 4. Put it live

Follow "Hosting (Cloudflare Pages)" in the README with the new repo. Use the new domain, and set up the Keystatic GitHub sign-in for the new repo. Set `LEAD_WEBHOOK_URL` so the new town's forms reach you, and tag them with the town in n8n. To send visitor messages and claim codes, create a mailbox for the new town, copy the n8n workflow in `n8n/send-emails.json` with that town's sender address, and set `MAIL_WEBHOOK_URL`. Set `NEWS_FEED_URL` to an RSS feed of the town's news (for example a FreshRSS user query for a category of local news feeds; see the README) so the home page and /news/ show local headlines.

## Keeping towns in step

Each town is its own repo, so one can be sold without the others. To bring a fix from Southport into another town, copy the changed files across (everything except `site.config.json`, `wrangler.toml`, `public/_redirects`, `src/content/` and `src/data/food-hygiene*.json`), or ask Claude to do it.

## Mental health support page

`/mental-health-support/` lists urgent help first, then local services, then directory listings. Its words and services live in `src/data/mental-health.json` (admin: Pages → Mental health support page). For a new town, keep the national lines (999, NHS 111 mental health option, Samaritans 116 123, Shout 85258), then replace the local services with ones you have checked on each service's own official page or the council's. Set the "Details last checked on" date, and untick "Show the link" until the list is ready.
