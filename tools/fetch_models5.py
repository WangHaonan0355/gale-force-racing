import os, json, urllib.request, time, concurrent.futures
ROOT = r'D:\deepseek\galeforce\assets\models'
UA = {'User-Agent': 'dsh-galeforce'}
def get(url, timeout=150):
    req = urllib.request.Request(url, headers=UA)
    for k in range(3):
        try:
            with urllib.request.urlopen(req, timeout=timeout) as r: return r.read()
        except Exception:
            if k == 2: raise
            time.sleep(1.5)
MODELS = ['potted_plant_01', 'bronze_shark_statue', 'horse_statue_01', 'large_iron_gate', 'modular_chainlink_fence', 'planter_box_02']
jobs = []
for m in MODELS:
    base = os.path.join(ROOT, m)
    if os.path.isdir(base) and any(f.endswith('.gltf') for f in os.listdir(base)): continue
    try:
        f = json.loads(get('https://api.polyhaven.com/files/' + m))
        g = f.get('gltf', {}).get('1k', {}).get('gltf')
        if not g: print('no gltf', m, flush=True); continue
        jobs.append((g['url'], os.path.join(base, m + '.gltf')))
        for rel, node in (g.get('include') or {}).items(): jobs.append((node['url'], os.path.join(base, rel.replace('/', os.sep))))
        print('model', m, flush=True)
    except Exception as e: print('fail', m, str(e)[:60], flush=True)
def dl(j):
    os.makedirs(os.path.dirname(j[1]), exist_ok=True)
    if not os.path.exists(j[1]): open(j[1], 'wb').write(get(j[0]))
with concurrent.futures.ThreadPoolExecutor(8) as ex: list(ex.map(dl, jobs))
tot = 0
for m in MODELS:
    gl = os.path.join(ROOT, m, m + '.gltf')
    if not os.path.exists(gl): continue
    j = json.load(open(gl, encoding='utf-8')); tris = 0
    for me in j.get('meshes', []):
        for p in me.get('primitives', []):
            tris += (j['accessors'][p['indices']]['count'] if 'indices' in p else j['accessors'][p['attributes']['POSITION']]['count']) // 3
    print(m, 'tris', tris); tot += tris
print('done files', len(jobs), 'total tris', tot)
