// Photos imported from the old site (a 2024 Google Maps scrape) are kept in
// photos/imported/ and only published once the owner has claimed the listing
// and said the photo may be used. This rule is shared by the build step and
// the listing page so the two can never disagree.
export const IMPORTED_DIR = 'photos/imported';
export const PUBLIC_DIR = 'public/images/imported';
export const PUBLIC_PATH = '/images/imported/';

const SAFE_FILE = /^[a-z0-9][a-z0-9._-]*\.webp$/i;

export function importedPhotoAllowed(d) {
  return Boolean(
    d && d.claimed === true && d.importedPhotoApproved === true &&
    d.status !== 'closed' && typeof d.importedPhoto === 'string' && SAFE_FILE.test(d.importedPhoto)
  );
}

// The photo to show on a listing: an owner-supplied photo first, otherwise
// the imported one if it is allowed.
export function listingPhoto(d) {
  if (d?.image) return d.image;
  return importedPhotoAllowed(d) ? PUBLIC_PATH + d.importedPhoto : null;
}
