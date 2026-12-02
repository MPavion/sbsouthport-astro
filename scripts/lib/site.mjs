import fs from 'node:fs';
export const site = JSON.parse(fs.readFileSync(new URL('../../site.config.json', import.meta.url), 'utf8'));
/** Matches a UK postcode in one of the site's postcode districts, e.g. "PR8 6RP" for PR8/PR9. */
export const localPostcode = new RegExp(`^(${site.postcodeDistricts.join('|')})\\s*\\d[A-Z]{2}$`, 'i');
