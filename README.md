# SB Southport

The Southport small business directory (sbsouthport.com), built with [Astro](https://astro.build) and edited through [Keystatic](https://keystatic.com).

## For the site owner: everyday editing

Go to **sbsouthport.com/keystatic** and sign in with GitHub.

- **Businesses**: add, edit or hide a listing. Set *Status* to Hidden or Closed instead of deleting.
- **Categories**: rename a category or add intro text for its page.
- **News posts**: write a post. Tick *Draft* to keep it off the site.

Every save goes live automatically in about 3 minutes.

**Monthly refresh.** On the 1st of each month an automatic job checks Companies House. It marks dissolved companies as Closed and adds new Southport companies as Hidden listings. It then opens a pull request on GitHub. Review the new listings in the admin, then merge the pull request to publish.

**Forms.** The Add your business, Claim and Contact forms send each submission to the webhook in `LEAD_WEBHOOK_URL`, for example an n8n or Zapier webhook that emails you and adds a row to a sheet.

## How it's built

| Part | Where |
|---|---|
| Listings (one JSON file each) | `src/content/listings/` |
| Categories | `src/content/categories/` |
| News posts (Markdoc) | `src/content/posts/` |
| Page templates | `src/pages/` |
| Styles | `src/styles/global.css` |
| Admin panel setup | `keystatic.config.ts` |
| Old WordPress URL redirects | `public/_redirects` |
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
   - Keystatic GitHub sign-in: `KEYSTATIC_GITHUB_CLIENT_ID`, `KEYSTATIC_GITHUB_CLIENT_SECRET`, `KEYSTATIC_SECRET`, `PUBLIC_KEYSTATIC_GITHUB_APP_SLUG`. Run `npm run dev`, open `/keystatic` and follow the "Connect GitHub" wizard once to create the GitHub App and get these values. Then add them in Cloudflare.
4. Point the sbsouthport.com DNS at the Pages project.

For the monthly refresh, add a free Companies House API key as the repository secret `COMPANIES_HOUSE_API_KEY`. Then, under Settings → Actions → General, tick "Allow GitHub Actions to create and approve pull requests".

## Data notes

- Listings were imported from the old WordPress site in December 2026. That data came from a 2024 Google Maps scrape, so the import did **not** carry over the Google photos or reviews. Only photos supplied by business owners should be added.
- News posts were imported from WordPress, where they had been pulled automatically from other local news sites' RSS feeds. Check that you have permission to republish them in full before launch, or replace them with short summaries that link to the source.
