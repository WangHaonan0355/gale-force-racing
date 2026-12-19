const path = require('path');
const fs = require('fs');
const ws = path.resolve(__dirname, '..');
const jobs = [
  ['lowpoly/potted_plant_01.glb', 384, 512, 20, 10, 'potted_plant.png', ''],
  ['lowpoly/bronze_shark_statue.glb', 512, 448, 30, 16, 'shark.png', ''],
  ['lowpoly/horse_statue_01.glb', 512, 512, 25, 10, 'horse.png', ''],
  ['lowpoly/large_iron_gate.glb', 640, 384, 15, 6, 'gate.png', ''],
  ['lowpoly/modular_chainlink_fence.glb', 640, 320, 15, 6, 'chainfence.png', ''],
  ['lowpoly/planter_box_02.glb', 384, 256, 20, 14, 'planter2.png', '']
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
