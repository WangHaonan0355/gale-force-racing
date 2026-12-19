import os, base64, time
os.chdir(r'D:\deepseek\galeforce')
html = open('build/game.html', encoding='utf-8').read()
assert '<script src="assets-data.js">' not in html
FILES = []
for n in ['grass', 'forest', 'sand', 'snow', 'rock', 'volcano', 'asphalt', 'concrete', 'red_sandstone_wall', 'cliff_side', 'facade_concrete', 'facade_brick', 'facade_glass', 'facade_stone', 'facade_shop', 'white_stucco', 'weathered_brown_planks', 'roof_terra', 'grey_roof_tiles', 'thatch_roof_angled', 'house_a', 'house_b', 'house_c']:
    for k in ['d', 'n', 'r']:
        if os.path.exists(f'assets/tex/{n}_{k}.jpg'): FILES.append(f'tex/{n}_{k}.jpg')
    if os.path.exists(f'assets/tex1k/{n}_d.jpg'): FILES.append(f'tex1k/{n}_d.jpg')
for s in sorted(os.listdir('assets/sprites')):
    if s.endswith('.png'): FILES.append('sprites/' + s)
for h in ['day', 'dusk', 'night']: FILES.append(f'hdri/{h}.hdr')
FILES.append('cars/ferrari_lod.glb')
FILES.append('cars/carconcept_lod.glb')
FILES.append('lowpoly/namaqualand_boulder_03.glb')
FILES.append('lowpoly/boulder_01.glb')
FILES.append('splash.jpg')
for a in ['engine_0.wav', 'engine_1.wav', 'engine_2.wav', 'engine_3.wav', 'engine_4.wav', 'engine_5.wav', 'crash.ogg', 'music_cool_highway.ogg', 'music_cool_climax.ogg', 'music_pure_raceway.ogg', 'music_pure_climax.ogg', 'music_virtual_rush.mp3']:
    FILES.append('audio/' + a)
blocks = []
total = 0
for rel in FILES:
    data = open('assets/' + rel, 'rb').read(); total += len(data)
    blocks.append('<script type="application/octet-stream" id="AB|' + rel + '">' + base64.b64encode(data).decode() + '</script>')
out = html.replace('</body>', '\n'.join(blocks) + '\n</body>', 1)
open('疾风赛车.html', 'w', encoding='utf-8').write(out)
print('files', len(FILES), 'raw MB', round(total / 1e6, 1), '=> html MB', round(len(out) / 1e6, 1))
os.makedirs('_single_test', exist_ok=True)
open('_single_test/疾风赛车.html', 'w', encoding='utf-8').write(out)
