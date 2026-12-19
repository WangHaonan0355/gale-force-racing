const path = require('path');
const fs = require('fs');
const ws = path.resolve(__dirname, '..');
const jobs = [
  ['lowpoly/shrub_03.glb', 512, 384, 20, 12, 'shrub3.png', ''],
  ['lowpoly/shrub_04.glb', 512, 384, 20, 12, 'shrub4.png', ''],
  ['lowpoly/flower_ursinia.glb', 256, 256, 15, 10, 'flower3.png', ''],
  ['lowpoly/potted_plant_02.glb', 384, 512, 20, 10, 'potted2.png', ''],
  ['lowpoly/coast_land_rocks_03.glb', 768, 448, 20, 12, 'coastrocks3.png', ''],
  ['lowpoly/dead_tree_trunk.glb', 512, 448, 20, 8, 'deadtrunk.png', '']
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
