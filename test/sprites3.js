const path = require('path');
const fs = require('fs');
const ws = path.resolve(__dirname, '..');
const jobs = [
  ['lowpoly/coastal_cliff_01.glb', 1024, 640, 12, 6, 'cliff_coast.png', ''],
  ['lowpoly/coastal_cliff_02.glb', 1024, 640, -18, 5, 'cliff_coast2.png', ''],
  ['lowpoly/namaqualand_cliff_02.glb', 1024, 640, 14, 6, 'cliff_desert.png', ''],
  ['lowpoly/rock_face_01.glb', 768, 512, 10, 6, 'rockface.png', ''],
  ['lowpoly/boulder_01.glb', 512, 384, 25, 16, 'boulder1.png', ''],
  ['lowpoly/namaqualand_boulders_01.glb', 640, 384, 25, 14, 'boulders_desert.png', ''],
  ['lowpoly/sand_rocks_small_01.glb', 512, 320, 20, 18, 'rocks_small.png', ''],
  ['lowpoly/modular_street_seating.glb', 512, 320, 20, 14, 'bench.png', ''],
  ['lowpoly/painted_wooden_bench.glb', 384, 256, 20, 14, 'bench_wood.png', ''],
  ['lowpoly/fire_hydrant.glb', 192, 320, 20, 8, 'hydrant.png', ''],
  ['lowpoly/planter_box_01.glb', 384, 256, 20, 14, 'planter.png', ''],
  ['lowpoly/wooden_barrels_01.glb', 384, 320, 20, 14, 'barrels.png', ''],
  ['lowpoly/modular_electricity_poles.glb', 512, 512, 15, 6, 'poles.png', ''],
  ['lowpoly/street_lamp_02.glb', 256, 512, 10, 5, 'lamp2.png', ''],
  ['lowpoly/modular_wooden_pier.glb', 1024, 384, 15, 10, 'pier.png', ''],
  ['lowpoly/bronze_whale_statue.glb', 640, 448, 25, 10, 'whale.png', ''],
  ['lowpoly/fern_02.glb', 384, 384, 16, 14, 'fern.png', ''],
  ['lowpoly/grass_bermuda_01.glb', 384, 256, 16, 16, 'grassb.png', ''],
  ['lowpoly/flower_empodium.glb', 256, 256, 15, 10, 'flower1.png', ''],
  ['lowpoly/flower_gazania.glb', 256, 256, 15, 10, 'flower2.png', ''],
  ['lowpoly/shrub_02.glb', 512, 384, 18, 12, 'shrub2.png', ''],
  ['lowpoly/tree_stump_01.glb', 320, 256, 15, 12, 'stump.png', '']
];
module.exports = async function (page) {
  await page.goto('file:///' + path.join(ws, 'build', 'test_sprite.html').replace(/\\/g, '/'));
  for (let i = 0; i < 300 && !(await page.eval('!!window.__spriteReady')); i++) await page.sleep(250);
  for (const [glb, w, h, yaw, pitch, out, pick] of jobs) {
    try {
      const d = JSON.parse(await page.eval(`window.__sprite(${JSON.stringify(glb)}, ${w}, ${h}, ${yaw}, ${pitch}, ${JSON.stringify(pick)})`, 180000));
      fs.writeFileSync(path.join(ws, 'assets', 'sprites', out), Buffer.from(d.url.split(',')[1], 'base64'));
      console.log('sprite', out, Math.round(d.url.length / 1024) + 'KB');
    } catch (e) { console.log('FAIL', out, String(e).slice(0, 80)); }
  }
};
