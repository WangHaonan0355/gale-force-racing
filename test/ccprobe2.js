const path = require('path');
const ws = path.resolve(__dirname, '..');
module.exports = async function (page) {
  await page.setSize(640, 360);
  await page.goto('file:///' + path.join(ws, 'build', 'game.html').replace(/\\/g, '/'));
  for (let i = 0; i < 300; i++) { if (await page.eval("window.G && G.app && G.app.state === 'menu'")) break; await page.sleep(300); }
  console.log(await page.eval(`(async () => {
    const g = await G.A.loadGLB('cars/carconcept.glb'); g.scene.updateMatrixWorld(true);
    const mats = {};
    g.scene.traverse((o) => { if (o.isMesh) { const n = o.geometry.index ? o.geometry.index.count / 3 : o.geometry.attributes.position.count / 3; const mn = o.material && o.material.name || '?'; mats[mn] = (mats[mn] || 0) + n; } });
    const top = Object.entries(mats).sort((a, b) => b[1] - a[1]).slice(0, 12).map((e) => e[0] + ':' + Math.round(e[1]));
    const wh = [];
    g.scene.traverse((o) => { if (/wheel|tire|tyre|rim/i.test(o.name) && !o.isMesh) { const p = new THREE.Vector3(); o.getWorldPosition(p); const bb = new THREE.Box3().setFromObject(o), s = bb.getSize(new THREE.Vector3()); wh.push(o.name + ':' + (o.isMesh ? 'm' : 'g') + ':' + p.toArray().map((v) => +v.toFixed(1)) + ':sz' + s.toArray().map((v) => +v.toFixed(1))); } });
    const rootKids = g.scene.children.map((c) => c.name);
    return JSON.stringify({ top, wh: wh.slice(0, 16), root: rootKids.slice(0, 10) });
  })()`, 180000));
};
