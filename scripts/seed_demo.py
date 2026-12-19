import json, subprocess, os, time, urllib.request

BASE = os.environ.get('FR_BASE', 'https://first-round-mu.vercel.app')
OUT = 'public/demo/batch.json'

if os.path.exists(OUT):
    batch = json.load(open(OUT))
else:
    role = json.load(open('/tmp/res.json'))['role']
    role.update({'id': 'demo-mortgage-marketing', 'demo': True, 'rubricVersion': 1, 'createdAt': '2026-12-20T00:30:00.000Z'})
    batch = {'role': role, 'candidates': []}

have = {c['fileName'] for c in batch['candidates']}
samples = json.load(open('public/samples/index.json'))

def post(path, payload):
    req = urllib.request.Request(BASE + path, data=json.dumps(payload).encode(), headers={'content-type': 'application/json'})
    with urllib.request.urlopen(req, timeout=120) as r:
        return json.load(r)

deadline = time.time() + float(os.environ.get('SEED_BUDGET', '95'))
for entry in samples:
    if entry['file'] in have:
        continue
    if time.time() > deadline:
        break
    f = 'public/samples/' + entry['file']
    text = subprocess.run(['pdftotext', f, '-'], capture_output=True, text=True).stdout
    if len(text) < 200:
        continue
    try:
        res = post('/api/assess-candidate', {'role': batch['role'], 'fileName': entry['file'], 'resumeText': text[:9000], 'blind': False})
        c = res['candidate']
        batch['candidates'].append(c)
        have.add(entry['file'])
        print(entry['file'], c['fitScore'], c['verdict'], c['identity']['name'], flush=True)
    except Exception as e:
        print('FAIL', entry['file'], str(e)[:100], flush=True)
        break
    batch['generatedAt'] = time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime())
    json.dump(batch, open(OUT, 'w'), indent=1)

batch['generatedAt'] = time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime())
json.dump(batch, open(OUT, 'w'), indent=1)
print('have', len(batch['candidates']), 'of', len(samples))
