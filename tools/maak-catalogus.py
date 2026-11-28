#!/usr/bin/env python3
"""Maakt fien/catalogus.json: alle recepten en blogs die Suzan al heeft (site + app + Drive).
Bronnen: https://bubblybakery.nl/sitemap.xml (+ titel van elke pagina), fien/ai-results/*.json, tools/drive-recepten.json.
Geen codes in de namen; FA-id's staan alleen in 'app' zodat de app het juiste bericht kan openen."""
import json, re, unicodedata, urllib.request, html, sys
from pathlib import Path
from datetime import datetime, timezone
ROOT = Path(__file__).resolve().parent.parent
UA = {'User-Agent': 'Mozilla/5.0 (fien-catalogus)'}
def get(u):
    return urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=30).read().decode('utf-8', 'replace')
def sleutel(s):
    s = unicodedata.normalize('NFKD', s.lower().replace('’', '').replace("'", '')).encode('ascii', 'ignore').decode()
    s = re.sub(r'[^a-z0-9]+', ' ', s).strip()
    return ' '.join(w for w in s.split() if w not in {'de', 'het', 'een', 'met', 'van', 'en', 'recept', 'classic'})
def titel(u, slug):
    try:
        h = get(u)
        m = re.search(r'<h1[^>]*>(.*?)</h1>', h, re.S) or re.search(r'<title>(.*?)</title>', h, re.S)
        t = html.unescape(re.sub(r'<[^>]+>', '', m.group(1))).strip() if m else ''
        t = re.split(r'\s[|–-]\s(?:The )?Bubbly', t)[0].strip()
        if t: return t
    except Exception as e:
        print('titel mislukt', u, e, file=sys.stderr)
    return slug.replace('-', ' ').capitalize()
recepten, blogs = {}, {}
def voeg(bak, naam, waar, **kw):
    k = sleutel(naam)
    if not k: return
    x = bak.setdefault(k, {'naam': naam, 'waar': []})
    if waar not in x['waar']: x['waar'].append(waar)
    for a, b in kw.items():
        if b and not x.get(a): x[a] = b
sm = get('https://bubblybakery.nl/sitemap.xml')
for u in re.findall(r'<loc>([^<]+)</loc>', sm):
    m = re.match(r'https://bubblybakery\.nl/(recepten|blog)/([^/]+)/?$', u)
    if not m: continue
    soort, slug = m.groups()
    voeg(recepten if soort == 'recepten' else blogs, titel(u, slug), 'site', site=u if u.endswith('/') else u + '/')
for p in sorted((ROOT / 'fien/ai-results').glob('FA-*.json')):
    try: j = json.loads(p.read_text())
    except Exception: continue
    t = str(j.get('titel') or '').strip()
    if not t: continue
    if j.get('fienrecept'):
        voeg(recepten, t, 'app', app=p.stem)
    elif j.get('type') == 'blog' or j.get('blog'):
        t = re.sub(r'\s*[–-]\s*Monday Problem Solver\s*$', '', t)
        t = re.sub(r'^Maandag:\s*', '', t)
        voeg(blogs, t, 'app', app=p.stem)
d = json.loads((ROOT / 'tools/drive-recepten.json').read_text())
for n in d['namen']:
    voeg(recepten, d.get('zelfde_als_site', {}).get(n, n), 'drive')
orde = {'site': 0, 'app': 1, 'drive': 2}
def lijst(b):
    out = sorted(b.values(), key=lambda x: sleutel(x['naam']))
    for x in out: x['waar'].sort(key=orde.get)
    return out
cat = {'gemaakt': datetime.now(timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ'), 'recepten': lijst(recepten), 'blogs': lijst(blogs)}
uit = ROOT / 'fien/catalogus.json'
try: oud = json.loads(uit.read_text())
except Exception: oud = None
if oud:
    # Veiligheid: als de site (even) half antwoordt, niet de lijst leeghalen.
    if len(cat['recepten']) < 0.7 * len(oud.get('recepten', [])) or len(cat['blogs']) < 0.7 * len(oud.get('blogs', [])):
        sys.exit('Veel minder recepten/blogs dan gisteren: niets overschreven (%d/%d)' % (len(cat['recepten']), len(cat['blogs'])))
    # Niets veranderd: datum laten staan, zodat er 's nachts geen lege commit komt.
    if oud.get('recepten') == cat['recepten'] and oud.get('blogs') == cat['blogs']: cat['gemaakt'] = oud.get('gemaakt', cat['gemaakt'])
uit.write_text(json.dumps(cat, ensure_ascii=False, indent=1) + '\n')
print('recepten', len(cat['recepten']), 'blogs', len(cat['blogs']))
