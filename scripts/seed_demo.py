import json, subprocess, os, time, urllib.request

BASE = os.environ.get('FR_BASE', 'https://first-round-mu.vercel.app')
role = json.load(open('/tmp/res.json'))['role']
role['id'] = 'demo-mortgage-marketing'
role['demo'] = True
role['rubricVersion'] = 1
role['createdAt'] = '2026-12-20T00:30:00.000Z'

def post(path, payload):
    req = urllib.request.Request(BASE + path, data=json.dumps(payload).encode(), headers={'content-type': 'application/json'})
    with urllib.request.urlopen(req, timeout=120) as r:
        return json.load(r)

candidates = []
samples = json.load(open('public/samples/index.json'))
for entry in samples:
    f = 'public/samples/' + entry['file']
    text = subprocess.run(['pdftotext', f, '-'], capture_output=True, text=True).stdout
    if len(text) < 200:
        print('skip', entry['file']); continue
    try:
        res = post('/api/assess-candidate', {'role': role, 'fileName': entry['file'], 'resumeText': text[:15000], 'blind': False})
        c = res['candidate']
        candidates.append(c)
        print(entry['file'], c['fitScore'], c['verdict'], c['identity']['name'], flush=True)
    except Exception as e:
        print('FAIL', entry['file'], str(e)[:120], flush=True)
    time.sleep(0.4)

out = {'role': role, 'candidates': candidates, 'generatedAt': time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime())}
os.makedirs('public/demo', exist_ok=True)
json.dump(out, open('public/demo/batch.json', 'w'), indent=1)
print('saved', len(candidates))
