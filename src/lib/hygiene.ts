// Food Standards Agency food hygiene ratings for listings, from src/data/food-hygiene.json
// (written each week by scripts/refresh_food_hygiene.mjs).
import data from '../data/food-hygiene.json';
import { ratingLabel } from '../../scripts/lib/hygiene-match.mjs';

export type HygieneRating = {
  fhrsId: number;
  name: string;
  rating: string;
  ratingDate: string | null;
  businessType: string;
  newRatingPending: boolean;
  how: string;
};

// FSA terms: show the current rating or the date the data was updated. If the weekly refresh
// has stopped working for over this long, hide ratings rather than show ones that may be out of date.
const MAX_AGE_DAYS = 45;

const fetched = (data as { fetched: string | null }).fetched;
const fresh = !!fetched && (Date.now() - new Date(fetched).getTime()) / 86400000 <= MAX_AGE_DAYS;
const ratings = (data as { ratings: Record<string, HygieneRating> }).ratings;

export function hygieneFor(slug: string) {
  if (!fresh) return null;
  const r = ratings[slug];
  if (!r) return null;
  return { ...r, label: ratingLabel(r.rating), numeric: /^[0-5]$/.test(r.rating), checked: fetched!, url: `https://ratings.food.gov.uk/business/${r.fhrsId}` };
}
