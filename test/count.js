const path = require('path');
const ws = path.resolve(__dirname, '..');
module.exports = async function (page, args) {
  for (const t of args) {
    await page.goto('file:///' + path.join(ws, 'build', 'test_world.html').replace(/\\/g, '/') + '?track=' + t);
    for (let i = 0; i < 120 && !(await page.eval('!!(window.__world && window.__frames > 2)')); i++) await page.sleep(250);
    console.log(t, await page.eval(`(() => { const w = window.__world, m = {}; let tri = 0; const far = [0, 0];
      w.scene.traverse((o) => { if (o.isInstancedMesh) { const g = o.geometry, n = (g.index ? g.index.count : g.attributes.position.count) / 3 * o.count; tri += n; const k = (g.attributes.position.count / (g.index ? 1 : 3) > 400 ? 'hi' : 'lo') + ':' + (o.castShadow ? 's' : '-'); m[k] = (m[k] || 0) + o.count; m[k + '_tri'] = Math.round((m[k + '_tri'] || 0) + n); } });
      return JSON.stringify({ instTri: Math.round(tri), m }); })()`));
  }
};
