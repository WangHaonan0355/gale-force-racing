const path = require('path');
const fs = require('fs');
const ws = path.resolve(__dirname, '..');
const jobs = [
  ['lowpoly/quiver_tree_01.glb', 512, 640, 20, 8, 'quiver.png', ''],
  ['lowpoly/dead_tree_trunk_02.glb', 512, 448, 20, 8, 'deadtree.png', ''],
  ['lowpoly/rock_moss_set_01.glb', 512, 384, 25, 16, 'mossrock.png', ''],
  ['lowpoly/wild_rooibos_bush.glb', 384, 320, 20, 14, 'rooibos.png', ''],
  ['lowpoly/coast_land_rocks_02.glb', 768, 448, 20, 12, 'coastrocks.png', ''],
  ['lowpoly/namaqualand_rocks_01.glb', 640, 384, 25, 14, 'namarocks.png', '']
];
module.exports = async function (page) {
  await page.goto('file:///' + path.join(ws, 'build', 'test_sprite.html').replace(/\\/g, '/'));
  for (let i = 0; i < 300 && !(await page.eval('!!window.__spriteReady')); i++) await page.sleep(250);
  for (const [glb, w, h, yaw, pitch, out, pick] of jobs) {
    try {
      const d = JSON.parse(await page.eval(`window.__sprite(${JSON.stringify(glb)}, ${w}, ${h}, ${yaw}, ${pitch}, ${JSON.stringify(pick)})`, 180000));
      fs.writeFileSync(path.join(ws, 'assets', 'sprites', out), Buffer.from(d.url.split(',')[1], 'base64'));
      console.log('sprite', out);
    } catch (e) { console.log('FAIL', out, String(e).slice(0, 80)); }
  }
};
