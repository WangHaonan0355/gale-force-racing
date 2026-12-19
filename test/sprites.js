const path = require('path');
const fs = require('fs');
const ws = path.resolve(__dirname, '..');
module.exports = async function (page) {
  await page.goto('file:///' + path.join(ws, 'build', 'test_sprite.html').replace(/\\/g, '/'));
  for (let i = 0; i < 240 && !(await page.eval('!!window.__spriteReady')); i++) await page.sleep(250);
  const jobs = [
    ['lowpoly/tree_small_02.glb', 640, 768, 20, 8, 'tree_small.png', ''],
    ['lowpoly/island_tree_02.glb', 768, 768, 25, 8, 'tree_island2.png', ''],
    ['lowpoly/jacaranda_tree.glb', 768, 768, 25, 8, 'tree_jacaranda.png', ''],
    ['lowpoly/shrub_01.glb', 512, 384, 20, 16, 'shrub.png', ''],
    ['lowpoly/street_lamp_01.glb', 256, 512, 10, 6, 'lamp_street.png', ''],
    ['lowpoly/fir_tree_01.glb', 384, 768, 15, 6, 'tree_fir.png', '_a_']
  ];
  for (const [glb, w, h, yaw, pitch, out, pick] of jobs) {
    const d = JSON.parse(await page.eval(`window.__sprite(${JSON.stringify(glb)}, ${w}, ${h}, ${yaw}, ${pitch}, ${JSON.stringify(pick)})`, 180000));
    fs.writeFileSync(path.join(ws, 'assets', 'sprites', out), Buffer.from(d.url.split(',')[1], 'base64'));
    console.log('sprite', out, Math.round(d.url.length / 1024) + 'KB', (d.names || []).slice(0, 4).join(','));
  }
};
