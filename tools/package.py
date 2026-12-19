import os, shutil, base64, glob, json
os.chdir(r'D:\deepseek\galeforce')
TEX = ['grass', 'forest', 'sand', 'snow', 'rock', 'volcano', 'asphalt', 'concrete', 'red_sandstone_wall', 'cliff_side', 'facade_concrete', 'facade_brick', 'facade_glass', 'facade_stone', 'facade_shop', 'white_stucco', 'weathered_brown_planks', 'roof_terra', 'grey_roof_tiles', 'thatch_roof_angled', 'house_a', 'house_b', 'house_c']
SPR = sorted(f for f in os.listdir('assets/sprites') if f.endswith('.png'))
AUD = ['engine_0.wav', 'engine_1.wav', 'engine_2.wav', 'engine_3.wav', 'engine_4.wav', 'engine_5.wav', 'crash.ogg', 'music_cool_highway.ogg', 'music_cool_climax.ogg', 'music_pure_raceway.ogg', 'music_pure_climax.ogg', 'music_virtual_rush.mp3']
HDR = ['day', 'dusk', 'night']

def build_assets(dst):
    for sub in ['tex', 'hdri', 'sprites', 'cars', 'audio', 'draco']:
        os.makedirs(os.path.join(dst, 'assets', sub), exist_ok=True)
    os.makedirs(os.path.join(dst, 'assets', 'tex1k'), exist_ok=True)
    for t in TEX:
        for k in ['d', 'n', 'r']:
            if os.path.exists(f'assets/tex/{t}_{k}.jpg'): shutil.copyfile(f'assets/tex/{t}_{k}.jpg', f'{dst}/assets/tex/{t}_{k}.jpg')
        if os.path.exists(f'assets/tex1k/{t}_d.jpg'): shutil.copyfile(f'assets/tex1k/{t}_d.jpg', f'{dst}/assets/tex1k/{t}_d.jpg')
    for s in SPR: shutil.copyfile(f'assets/sprites/{s}', f'{dst}/assets/sprites/{s}')
    for h in HDR: shutil.copyfile(f'assets/hdri/{h}.hdr', f'{dst}/assets/hdri/{h}.hdr')
    for a in AUD: shutil.copyfile(f'assets/audio/{a}', f'{dst}/assets/audio/{a}')
    shutil.copyfile('assets/cars/ferrari_lod.glb', f'{dst}/assets/cars/ferrari_lod.glb')
    shutil.copyfile('assets/cars/carconcept_lod.glb', f'{dst}/assets/cars/carconcept_lod.glb')
    os.makedirs(f'{dst}/assets/lowpoly', exist_ok=True)
    shutil.copyfile('assets/lowpoly/namaqualand_boulder_03.glb', f'{dst}/assets/lowpoly/namaqualand_boulder_03.glb')
    shutil.copyfile('assets/lowpoly/boulder_01.glb', f'{dst}/assets/lowpoly/boulder_01.glb')
    shutil.copyfile('assets/splash.jpg', f'{dst}/assets/splash.jpg')

# ---------- web 版
web = 'web'
if os.path.isdir(web): shutil.rmtree(web)
os.makedirs(web)
html = open('build/game.html', encoding='utf-8').read()
html = html.replace('<body>', '<body>\n<script src="assets-data.js"></script>', 1)
open(web + '/index.html', 'w', encoding='utf-8').write(html)
build_assets(web)
bins = {}
for h in HDR: bins['hdri/' + h + '.hdr'] = base64.b64encode(open(f'assets/hdri/{h}.hdr', 'rb').read()).decode()
bins['cars/ferrari_lod.glb'] = base64.b64encode(open('assets/cars/ferrari_lod.glb', 'rb').read()).decode()
bins['cars/carconcept_lod.glb'] = base64.b64encode(open('assets/cars/carconcept_lod.glb', 'rb').read()).decode()
bins['lowpoly/namaqualand_boulder_03.glb'] = base64.b64encode(open('assets/lowpoly/namaqualand_boulder_03.glb', 'rb').read()).decode()
bins['lowpoly/boulder_01.glb'] = base64.b64encode(open('assets/lowpoly/boulder_01.glb', 'rb').read()).decode()
open(web + '/assets-data.js', 'w', encoding='utf-8').write('window.__ASSETS_BIN=' + json.dumps(bins) + ';')
print('web MB', round(sum(os.path.getsize(os.path.join(dp, f)) for dp, dn, fn in os.walk(web) for f in fn) / 1e6, 1))

# ---------- 安卓 assets
a = 'android/assets'
for name in ['assets', 'assets-data.js']:
    p = os.path.join(a, name)
    if os.path.isdir(p): shutil.rmtree(p)
    elif os.path.exists(p): os.remove(p)
build_assets(a)
shutil.copyfile('build/game.html', a + '/game.html')
print('apk assets MB', round(sum(os.path.getsize(os.path.join(dp, f)) for dp, dn, fn in os.walk(a) for f in fn) / 1e6, 1))
