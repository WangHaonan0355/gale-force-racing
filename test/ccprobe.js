const path = require('path');
const ws = path.resolve(__dirname, '..');
module.exports = async function (page) {
  await page.setSize(640, 360);
  await page.goto('file:///' + path.join(ws, 'build', 'game.html').replace(/\\/g, '/'));
  for (let i = 0; i < 300; i++) { if (await page.eval("window.G && G.app && G.app.state === 'menu'")) break; await page.sleep(300); }
  console.log(await page.eval(`(async () => {
    try {
      const g = await G.A.loadGLB('cars/carconcept.glb'); const meshes = []; let tris = 0; const mats = new Set();
      g.scene.traverse((o) => { if (o.isMesh) { const n = o.geometry.index ? o.geometry.index.count / 3 : o.geometry.attributes.position.count / 3; tris += n; meshes.push(o.name + ':' + Math.round(n) + ':' + (o.material && o.material.name) + ':' + (o.parent && o.parent.name)); if (o.material) mats.add(o.material.name); } });
      const box = new THREE.Box3().setFromObject(g.scene), sz = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3());
      return JSON.stringify({ tris: Math.round(tris), size: [sz.x, sz.y, sz.z].map((v) => +v.toFixed(2)), center: [c.x, c.y, c.z].map((v) => +v.toFixed(2)), min: box.min.toArray().map((v) => +v.toFixed(2)), meshes: meshes.slice(0, 30), mats: [...mats].slice(0, 20) });
    } catch (e) { return 'ERR ' + (e && e.message); }
  })()`, 180000));
};

