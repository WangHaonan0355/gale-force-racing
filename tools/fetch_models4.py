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
MODELS = ['coastal_cliff_01', 'coastal_cliff_02', 'namaqualand_cliff_02', 'rock_face_01', 'boulder_01', 'namaqualand_boulders_01', 'sand_rocks_small_01',
          'modular_street_seating', 'painted_wooden_bench', 'fire_hydrant', 'planter_box_01', 'wooden_barrels_01', 'modular_electricity_poles', 'street_lamp_02',
          'modular_wooden_pier', 'bronze_whale_statue', 'fern_02', 'grass_bermuda_01', 'flower_empodium', 'flower_gazania', 'shrub_02', 'tree_stump_01']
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
print('files', len(jobs))
