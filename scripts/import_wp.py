"""One-off import of the WordPress export into content files.

Usage: python3 scripts/import_wp.py /path/to/export
Expects listings.json, listing-category.json, list-tags.json (WP REST dumps)
and details.jsonl (fields scraped from each public listing page).
"""
import html, json, os, re, sys

EXP = sys.argv[1]
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_L = os.path.join(ROOT, 'src/content/listings')
OUT_C = os.path.join(ROOT, 'src/content/categories')
os.makedirs(OUT_L, exist_ok=True); os.makedirs(OUT_C, exist_ok=True)

load = lambda n: json.load(open(os.path.join(EXP, n)))
listings = load('listings.json')
cats = load('listing-category.json')
details = {}
for line in open(os.path.join(EXP, 'details.jsonl')):
    d = json.loads(line); details[d['id']] = d

cat_by_id = {c['id']: c for c in cats}
used = set()
PC = re.compile(r'\b([A-Z]{1,2}\d[A-Z\d]?)\s*(\d[A-Z]{2})\b', re.I)
CH = re.compile(r'companieshouse\.gov\.uk/company/([A-Z0-9]+)', re.I)

def clean(s): return html.unescape(s or '').strip()

n = 0
for l in listings:
    d = details.get(l['id'], {})
    website = d.get('website') or ''
    company = ''
    m = CH.search(website)
    if m: company, website = m.group(1).upper(), ''
    address = clean(d.get('address'))
    pm = PC.search(address)
    postcode = f"{pm.group(1).upper()} {pm.group(2).upper()}" if pm else ''
    hours = {k: v for k, v in (d.get('hours') or {}).items() if v}
    catslugs = [cat_by_id[c]['slug'] for c in l.get('listing-category', []) if c in cat_by_id]
    used.update(catslugs)
    rec = {
        'name': clean(l['title']['rendered']),
        'status': 'live',
        'tagline': '',
        'description': '',
        'categories': catslugs,
        'address': address,
        'postcode': postcode,
        'lat': d.get('lat') or '',
        'lng': d.get('lng') or '',
        'phone': (d.get('phone') or '').strip(),
        'email': (d.get('email') or '').strip(),
        'website': website,
        'facebook': '', 'instagram': '', 'twitter': '', 'linkedin': '', 'youtube': '',
        'hours': {day: hours.get(day, '') for day in ['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday']},
        'image': None,
        'companyNumber': company,
        'claimed': False,
        'featured': False,
        'source': 'import-2024',
        'lastChecked': l['date'][:10],
    }
    with open(os.path.join(OUT_L, l['slug'] + '.json'), 'w') as f:
        json.dump(rec, f, indent=2, ensure_ascii=False); f.write('\n')
    n += 1

for c in cats:
    if c['slug'] not in used: continue
    with open(os.path.join(OUT_C, c['slug'] + '.json'), 'w') as f:
        json.dump({'name': clean(c['name']), 'intro': ''}, f, indent=2, ensure_ascii=False); f.write('\n')

print(f'{n} listings, {len(used)} categories; {sum(1 for l in listings if l["id"] not in details)} without page details')
