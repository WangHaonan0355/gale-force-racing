import os, json, urllib.request, concurrent.futures, time, sys
ROOT = r'D:\deepseek\galeforce\assets'
UA = {'User-Agent': 'dsh-galeforce'}
def get(url, timeout=90):
    req = urllib.request.Request(url, headers=UA)
    for k in range(3):
        try:
            with urllib.request.urlopen(req, timeout=timeout) as r: return r.read()
        except Exception as e:
            if k == 2: raise
            time.sleep(2)
def jget(url): return json.loads(get(url))
def save(path, data):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    if os.path.exists(path) and os.path.getsize(path) > 1000: return 'skip'
    open(path, 'wb').write(data); return 'ok'
def dl(url, path):
    try: return save(path, get(url))
    except Exception as e: return 'FAIL ' + str(e)[:60]

h = {'User-Agent': 'dsh-galeforce'}
tex_list = set(jget('https://api.polyhaven.com/assets?t=textures'))
hdr_list = set(jget('https://api.polyhaven.com/assets?t=hdris'))
mdl_list = set(jget('https://api.polyhaven.com/assets?t=models'))
TEX = [('grass', ['aerial_grass_rock']), ('forest', ['brown_mud_leaves_01', 'forest_leaves_02', 'aerial_grass_rock']),
       ('sand', ['aerial_sand', 'coast_sand_01']), ('snow', ['snow_02', 'snow_field_aerial', 'snow_03', 'asphalt_snow']),
       ('rock', ['rock_face_03', 'rock_face_02', 'aerial_rocks_02', 'aerial_rocks_03']),
       ('volcano', ['lava_rock', 'volcanic_rock', 'rock_face_03']), ('asphalt', ['asphalt_02', 'asphalt_04', 'aerial_asphalt_01']),
       ('concrete', ['brushed_concrete', 'anti_slip_concrete', 'concrete_floor_worn_001']), ('gravel', ['bicolour_gravel', 'gravel_02']),
       ('brick', ['brick_wall_001', 'brick_wall_03'])]
jobs = []
for slug, cands in TEX:
    pick = next((c for c in cands if c in tex_list), None)
    if not pick: print('NO TEX', slug, flush=True); continue
    f = jget('https://api.polyhaven.com/files/' + pick)
    for key, out, res in [('Diffuse', 'd', '2k'), ('nor_gl', 'n', '2k'), ('arm', 'r', '2k'), ('arm', 'r1', '1k')]:
        node = f.get(key, {}).get(res, {}).get('jpg')
        if key == 'arm' and not node: node = f.get('Rough', {}).get(res, {}).get('jpg')
        if key == 'arm' and out == 'r1': continue
        if node: jobs.append((node['url'], os.path.join(ROOT, 'tex', f'{slug}_{out}.jpg')))
    print('tex', slug, pick, flush=True)
for name in ['kloofendal_48d_partly_cloudy_puresky', 'belfast_sunset_puresky', 'moonlit_golf', 'rogland_clear_night', 'kloppenheim_02_puresky', 'evening_road_01_puresky']:
    pass
HDR = [('day', ['kloofendal_48d_partly_cloudy_puresky', 'kloppenheim_06_puresky', 'autumn_field_puresky']),
       ('dusk', ['belfast_sunset_puresky', 'evening_road_01_puresky', 'kloppenheim_02_puresky', 'citrus_orchard_puresky']),
       ('night', ['moonlit_golf', 'rogland_clear_night', 'dikhololo_night', 'satara_night'])]
for slug, cands in HDR:
    pick = next((c for c in cands if c in hdr_list), None)
    if not pick: print('NO HDR', slug, flush=True); continue
    f = jget('https://api.polyhaven.com/files/' + pick)
    node = f.get('hdr', {}).get('2k', {}).get('hdr')
    if node: jobs.append((node['url'], os.path.join(ROOT, 'hdri', f'{slug}.hdr')))
    print('hdr', slug, pick, flush=True)
MODELS = ['fir_tree_01', 'island_tree_01', 'coast_rocks_02', 'concrete_road_barrier', 'grass_medium_01', 'barrel_01', 'rock_05']
for m in MODELS:
    if m not in mdl_list: print('NO MODEL', m, flush=True); continue
    f = jget('https://api.polyhaven.com/files/' + m)
    g = f.get('gltf', {}).get('1k', {}).get('gltf')
    if not g: print('NO GLTF', m, flush=True); continue
    base = os.path.join(ROOT, 'models', m)
    jobs.append((g['url'], os.path.join(base, m + '.gltf')))
    for rel, node in (g.get('include') or {}).items():
        jobs.append((node['url'], os.path.join(base, rel.replace('/', os.sep))))
    print('model', m, flush=True)
J = [('ferrari.glb', 'https://cdn.jsdelivr.net/gh/mrdoob/three.js@r159/examples/models/gltf/ferrari.glb'),
     ('toycar.glb', 'https://cdn.jsdelivr.net/gh/KhronosGroup/glTF-Sample-Assets@main/Models/ToyCar/glTF-Binary/ToyCar.glb')]
for name, url in J: jobs.append((url, os.path.join(ROOT, 'cars', name)))
t0 = time.time(); tot = [0]
def work(j):
    r = dl(j[0], j[1])
    if r == 'ok':
        try: tot[0] += os.path.getsize(j[1])
        except: pass
    return r
with concurrent.futures.ThreadPoolExecutor(8) as ex:
    res = list(ex.map(work, jobs))
fails = [ (j[0], r) for j, r in zip(jobs, res) if r.startswith('FAIL')]
print('DONE', len(jobs), 'jobs', 'fails', len(fails), 'MB', round(sum(os.path.getsize(p) for _, p in jobs if os.path.exists(p))/1e6, 1), 'in', round(time.time()-t0), 's', flush=True)
for f in fails[:10]: print('FAIL', f, flush=True)
