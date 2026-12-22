import { updateJson } from './githubContent';

/** Ticks "Claimed by owner" on a listing file in GitHub, with how and when it was checked. */
export const markClaimed = (g: { token: string; branch: string }, slug: string, method: string, date: string) =>
  updateJson(g, `src/content/listings/${slug}.json`,
    (d) => (d.claimed ? d : Object.assign(d, { claimed: true, claimVerifiedBy: method, claimedAt: date })),
    `Listing claimed: ${slug} (verified by ${method})`);
