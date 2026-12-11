"""One-off import of listing photos from the old WordPress site.

Usage: python3 scripts/import_wp_photos.py https://sbsouthport.com
Needs Pillow (pip install pillow).

For each listing with a featured image on the old site, downloads the
original once, resizes it to fit 800x800, saves it as WebP in
photos/imported/<slug>.webp and records it on the listing as
"importedPhoto", with "importedPhotoApproved": false.

These photos came from the 2024 Google Maps scrape, so they live outside
public/ and are never published as they are. scripts/publish_photos.mjs
copies a photo into the site only once the listing is claimed and the
owner has said it may be used (importedPhotoApproved ticked in the admin).
The WordPress site is only read, never changed.
"""
import io, json, os, sys, urllib.request
from concurrent.futures import ThreadPoolExecutor
from PIL import Image

BASE = sys.argv[1].rstrip('/')
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LISTINGS = os.path.join(ROOT, 'src/content/listings')
OUT = os.path.join(ROOT, 'photos/imported')
MAX, QUALITY = 800, 75
os.makedirs(OUT, exist_ok=True)

def get(url):
    req = urllib.request.Request(url, headers={'User-Agent': 'sbsouthport-photo-import'})
    for attempt in range(4):
        try:
            with urllib.request.urlopen(req, timeout=60) as r:
                return r.read(), r.headers
        except Exception:
            if attempt == 3: raise

def pages(path):
    page, total = 1, 1
    while page <= total:
        body, headers = get(f'{BASE}/wp-json/wp/v2/{path}&per_page=100&page={page}')
        total = int(headers.get('X-WP-TotalPages', 1))
        yield from json.loads(body)
        page += 1

media = {m['id']: m['source_url'] for m in pages('media?_fields=id,source_url')}
listings = [l for l in pages('listing?_fields=slug,featured_media') if l['featured_media'] in media]
print(f'{len(listings)} listings with a photo')

def one(l):
    slug = l['slug']
    path = os.path.join(LISTINGS, slug + '.json')
    if not os.path.exists(path): return 'no listing'
    out = os.path.join(OUT, slug + '.webp')
    if not os.path.exists(out):
        try:
            data, _ = get(media[l['featured_media']])
            im = Image.open(io.BytesIO(data))
            im = im.convert('RGBA' if im.mode in ('RGBA', 'LA', 'P') else 'RGB')
            im.thumbnail((MAX, MAX))
            im.save(out, 'WEBP', quality=QUALITY, method=6)
        except Exception as e:
            return f'failed {slug}: {e}'
    rec = json.load(open(path))
    rec['importedPhoto'] = slug + '.webp'
    rec.setdefault('importedPhotoApproved', False)
    with open(path, 'w') as f:
        json.dump(rec, f, indent=2, ensure_ascii=False); f.write('\n')
    return 'ok'

with ThreadPoolExecutor(8) as ex:
    results = list(ex.map(one, listings))
ok = results.count('ok')
print(f'{ok} photos saved')
for r in results:
    if r != 'ok': print(r)
