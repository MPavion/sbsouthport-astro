// Starts a NEW town's directory from open data, so a fresh copy of this repo isn't empty.
// Adds every active company registered in the town's postcode districts (site.config.json) as a HIDDEN listing.
// Review them in the admin, give each a category and set the real trading businesses to Live.
// The monthly enrichment job then finds their websites' emails and checks they are incorporated.
//
// Usage: COMPANIES_HOUSE_API_KEY=... node scripts/seed_town.mjs
// (Or run the "Seed a new town" workflow from GitHub Actions, which uses the repository secret.)
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { site } from './lib/site.mjs';

console.log(`Seeding ${site.town} from Companies House: ${site.companiesHouseLocations.join(', ')} (${site.postcodeDistricts.join(', ')})`);
// The refresh script already adds new local companies as hidden listings; widen its window to "all time".
execFileSync('node', ['scripts/refresh_companies_house.mjs'], { stdio: 'inherit', env: { ...process.env, INCORPORATED_SINCE: '1900-01-01' } });

// Register results (care ratings, Ofsted, charities...) belong to the old town's listings: start afresh.
// Run "Check official registers" once the new listings are in.
fs.writeFileSync('src/data/registers.json', JSON.stringify({ updatedAt: null, listings: {}, groups: {}, proposed: {} }, null, 2) + '\n');
