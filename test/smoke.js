// Smoke test: verifies headless Edge + WebGL(three.js) + screenshot pipeline.
const path = require('path');
const fs = require('fs');
module.exports = async function (page) {
  const ws = path.resolve(__dirname, '..');
  const three = fs.readFileSync(path.join(ws, 'vendor', 'three.min.js'), 'utf8');
  const html = `<!DOCTYPE html><html><body style="margin:0;background:#000">
<canvas id="c" width="1280" height="720"></canvas>
<script>${three}</script>
<script>
const r = new THREE.WebGLRenderer({canvas: document.getElementById('c'), antialias:true});
r.setSize(1280,720,false);
const s = new THREE.Scene(); s.background = new THREE.Color(0x224466);
const cam = new THREE.PerspectiveCamera(60,1280/720,0.1,100); cam.position.set(3,3,5); cam.lookAt(0,0,0);
s.add(new THREE.HemisphereLight(0xffffff,0x333344,1.2));
const d = new THREE.DirectionalLight(0xffffff,2); d.position.set(3,5,2); s.add(d);
const m = new THREE.Mesh(new THREE.BoxGeometry(2,2,2), new THREE.MeshStandardMaterial({color:0xff5500}));
s.add(m);
let n=0; const t0=performance.now();
function f(){ m.rotation.y+=0.01; r.render(s,cam); n++; requestAnimationFrame(f);} f();
window.__info = () => ({rev: THREE.REVISION, gl: r.getContext().getParameter(r.getContext().VERSION), renderer: (()=>{const g=r.getContext(); const e=g.getExtension('WEBGL_debug_renderer_info'); return e?g.getParameter(e.UNMASKED_RENDERER_WEBGL):'n/a'})(), fps: n/((performance.now()-t0)/1000), maxAniso: r.capabilities.getMaxAnisotropy()});
</script></body></html>`;
  const file = path.join(ws, 'build', 'smoke.html');
  fs.writeFileSync(file, html);
  await page.goto('file:///' + file.replace(/\\/g, '/'));
  await page.sleep(2500);
  console.log('INFO', JSON.stringify(await page.eval('window.__info()')));
  await page.screenshot(path.join(ws, 'shots', 'smoke.png'));
};
