// Builds the default share picture (1200 x 630, the size Facebook, LinkedIn and X expect)
// from the town's hero photo in site.config.json. Runs before every build, so a new town
// or a new hero photo gets a matching share picture without anyone making one by hand.
// A town can set "shareImage" in site.config.json to use its own picture instead.
import sharp from 'sharp';
import { readFileSync, existsSync } from 'node:fs';
const site = JSON.parse(readFileSync(new URL('../site.config.json', import.meta.url), 'utf8'));
const out = new URL('../public/images/share.jpg', import.meta.url);
const src = site.heroImage && new URL('../public' + site.heroImage, import.meta.url);
if (site.shareImage) {
  console.log('share image: using shareImage from site.config.json');
} else if (!src || !existsSync(src)) {
  console.warn('share image: no hero photo found, skipped');
} else {
  await sharp(src.pathname).resize(1200, 630, { fit: 'cover', position: 'attention' }).jpeg({ quality: 82, mozjpeg: true }).toFile(out.pathname);
  console.log('share image: public/images/share.jpg made from', site.heroImage);
}
