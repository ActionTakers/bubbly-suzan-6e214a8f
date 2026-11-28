"""Ververst tools/drive-recepten.json vanuit Google Drive (alleen lezen, alleen namen).
Draait alleen als GDRIVE_SA_JSON (service-account, alleen-lezen gedeeld op de map Recepten) is gezet; anders blijft de momentopname staan.
Namen worden alleen toegevoegd, nooit weggehaald (liever een recept te veel in 'Alles wat je al hebt' dan een dubbel)."""
import json, os, re, sys
from datetime import date
from pathlib import Path
ROOT = Path(__file__).resolve().parents[1]
MAPPEN = [m.strip() for m in os.environ.get('DRIVE_MAPPEN', '1uTIyhqiBojduPcL3es0RSV9h60smTGjZ').split(',') if m.strip()]
sa = os.environ.get('GDRIVE_SA_JSON', '').strip()
if not sa:
    print('Geen Drive-sleutel: Drive-momentopname blijft zoals hij is'); sys.exit(0)
from google.oauth2 import service_account
from google.auth.transport.requests import AuthorizedSession
cred = service_account.Credentials.from_service_account_info(json.loads(sa), scopes=['https://www.googleapis.com/auth/drive.metadata.readonly'])
s = AuthorizedSession(cred)
OK_MIME = ('application/vnd.google-apps.folder', 'application/vnd.google-apps.document', 'application/zip', 'application/pdf',
           'application/vnd.openxmlformats-officedocument.wordprocessingml.document')
def kinderen(mid):
    tok = None
    while True:
        r = s.get('https://www.googleapis.com/drive/v3/files', params={'q': "'%s' in parents and trashed = false" % mid, 'fields': 'nextPageToken, files(name, mimeType)', 'pageSize': 1000, **({'pageToken': tok} if tok else {})}, timeout=30)
        r.raise_for_status(); j = r.json()
        yield from j.get('files', [])
        tok = j.get('nextPageToken')
        if not tok: return
def schoon(n):
    n = re.sub(r'\.(zip|pdf|docx?)$', '', n, flags=re.I)
    n = re.sub(r'[\s_-]*\(?\d{1,4}[-_.]\d{1,2}([-_.]\d{2,4})?\)?$', '', n)  # datum aan het eind
    n = re.sub(r'^(recept(kaart)?|fien)[\s:_-]+', '', n, flags=re.I)
    return n.strip(' -_')
p = ROOT / 'tools/drive-recepten.json'; d = json.loads(p.read_text())
bekend = {x.lower() for x in d['namen']}; nieuw = []
for m in MAPPEN:
    for f in kinderen(m):
        if f.get('mimeType') not in OK_MIME: continue
        n = schoon(f.get('name', ''))
        if len(n) < 3 or re.match(r'^(img|dsc|scan|kopie|copy|untitled|naamloos)\b', n, re.I) or n.lower() in bekend: continue
        bekend.add(n.lower()); nieuw.append(n)
d['namen'] += nieuw; d['gecheckt'] = date.today().isoformat()
p.write_text(json.dumps(d, ensure_ascii=False, indent=1) + '\n')
print('Drive: %d nieuwe naam/namen' % len(nieuw))
