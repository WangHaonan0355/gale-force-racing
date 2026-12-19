const path = require('path');
const fs = require('fs');
const ws = path.resolve(__dirname, '..');
const jobs = [
  ['lowpoly/namaqualand_cliff_01.glb', 640, 448, 18, 8, 'cliff_desert2.png', ''],
  ['lowpoly/rock_07.glb', 512, 384, 25, 16, 'rock07.png', ''],
  ['lowpoly/rock_09.glb', 512, 384, 25, 16, 'rock09.png', ''],
  ['lowpoly/coast_land_rocks_04.glb', 768, 448, 20, 12, 'coastrocks4.png', ''],
  ['lowpoly/namaqualand_boulder_02.glb', 512, 320, 25, 14, 'narock2.png', ''],
  ['lowpoly/namaqualand_boulder_03.glb', 512, 320, 25, 14, 'narock3.png', ''],
  ['lowpoly/planter_box_03.glb', 384, 256, 20, 14, 'planter3.png', ''],
  ['lowpoly/potted_plant_04.glb', 384, 512, 20, 10, 'potted3.png', '']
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
