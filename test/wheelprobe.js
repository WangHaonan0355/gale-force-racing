const path = require('path');
const ws = path.resolve(__dirname, '..');
module.exports = async function (page) {
  await page.setSize(640, 360);
  await page.goto('file:///' + path.join(ws, 'web', 'index.html').replace(/\\/g, '/'));
  for (let i = 0; i < 240; i++) { if (await page.eval('!!(window.G && G.app && G.app.state === "menu")')) break; await page.sleep(250); }
  console.log(await page.eval(`(async () => {
    const g = await G.A.loadGLB('cars/ferrari_lod.glb'); const rows = [];
    g.scene.traverse((o) => { if (/wheel|tire|rim|brake|centre|nuts/i.test(o.name)) rows.push((o.parent ? o.parent.name : '-') + '>' + o.name + ':' + (o.isMesh ? 'mesh' : 'grp') + ':' + o.position.toArray().map((v) => +v.toFixed(2))); });
    return rows.join(' | ').slice(0, 1500);
  })()`, 120000));
};
