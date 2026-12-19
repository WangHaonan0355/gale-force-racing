const path = require('path');
const ws = path.resolve(__dirname, '..');
module.exports = async function (page) {
  await page.setSize(640, 360);
  await page.goto('file:///' + path.join(ws, 'build', 'game.html').replace(/\\/g, '/'));
  for (let i = 0; i < 240; i++) { if (await page.eval('!!(window.G && G.app && G.app.state === "menu")')) break; await page.sleep(250); }
  console.log(await page.eval(`(async () => {
    const g = await G.A.loadGLB('cars/ferrari_lod.glb'); const box = new THREE.Box3().setFromObject(g.scene); const sz = box.getSize(new THREE.Vector3());
    const names = []; g.scene.traverse((o) => { if (o.isMesh && /wheel|tire|rim|body|glass/i.test(o.name)) names.push(o.name + ':' + o.material.name + ':' + o.position.toArray().map((v) => +v.toFixed(2))); });
    window.__ferrari = g.scene;
    return JSON.stringify({ min: box.min.toArray().map((v) => +v.toFixed(2)), max: box.max.toArray().map((v) => +v.toFixed(2)), size: sz.toArray().map((v) => +v.toFixed(2)), names: names.slice(0, 14), rot: g.scene.rotation.toArray().slice(0,3), kids: g.scene.children.map((c) => c.name + '(' + c.children.length + ')').slice(0, 9) });
  })()`, 120000));
};
