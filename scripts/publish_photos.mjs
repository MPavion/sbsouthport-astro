// Runs before every build and dev server. Copies only the allowed imported
// photos (claimed listing + owner OK ticked) from photos/imported/ into
// public/images/imported/, which is not committed. Everything else in
// photos/imported/ stays out of the site.
import { readdirSync, readFileSync, rmSync, mkdirSync, copyFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { IMPORTED_DIR, PUBLIC_DIR, importedPhotoAllowed } from './lib/photos.mjs';

const LISTINGS = 'src/content/listings';
rmSync(PUBLIC_DIR, { recursive: true, force: true });
mkdirSync(PUBLIC_DIR, { recursive: true });
let copied = 0, missing = 0;
for (const f of readdirSync(LISTINGS)) {
  if (!f.endsWith('.json')) continue;
  const d = JSON.parse(readFileSync(join(LISTINGS, f), 'utf8'));
  if (!importedPhotoAllowed(d)) continue;
  const src = join(IMPORTED_DIR, d.importedPhoto);
  if (!existsSync(src)) { missing++; console.warn(`publish_photos: ${f} approved but ${src} is missing`); continue; }
  copyFileSync(src, join(PUBLIC_DIR, d.importedPhoto));
  copied++;
}
console.log(`publish_photos: ${copied} approved imported photo(s) published${missing ? `, ${missing} missing` : ''}`);
