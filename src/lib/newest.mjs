// The "Newest listings" row on the home page: businesses that asked to be listed (source "owner"),
// newest first. Listings from the 2024 import and from official registers are left out, because
// setting a batch of those live would push out the businesses that came to us.

export const NEWEST_MIN = 3; // fewer than this looks empty, so the row stays off the page
export const NEWEST_MAX = 5;

/** Listings to show, from [{ id, data }]. Empty until there are at least NEWEST_MIN. */
export function newestListings(listings) {
  // Older owner listings have no "Went live on" date, so use the day they were claimed.
  const day = (l) => l.data.addedAt || l.data.claimedAt || '';
  const own = listings
    .filter((l) => l.data.source === 'owner' && l.data.status === 'live')
    .sort((a, b) => day(b).localeCompare(day(a)) || a.data.name.localeCompare(b.data.name));
  return own.length < NEWEST_MIN ? [] : own.slice(0, NEWEST_MAX);
}
