// TEMP (agent-1): standalone PBR dev page — timings + texture sheet / scene, without the world build.
const fs = require('fs');
const path = require('path');
const ws = path.resolve(__dirname, '..');
const three = fs.readFileSync(path.join(ws, 'vendor', 'three.min.js'), 'utf8');
const pbr = fs.readFileSync(path.join(ws, 'src', '05c_pbr.js'), 'utf8');
const core = fs.readFileSync(path.join(ws, 'src', '02_core.js'), 'utf8').replace(/^G\.save = G\.loadSave\(\);/m, '');
const BOOT = `
(async () => {
  const params = new URLSearchParams(location.search);
  const canvas = document.getElementById('gl');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setSize(innerWidth, innerHeight, false);
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const names = ['grass','rock','sand','snow','asphalt','dirt','concrete','lavarock'];
  const tms = {};
  for (const n of names) { const t0 = performance.now(); G.PBR.tex(n); tms[n] = Math.round((performance.now() - t0) * 10) / 10; }
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0x8fb6dd); scene.fog = new THREE.Fog(0x8fb6dd, 60, 300);
  const sun = new THREE.DirectionalLight(0xfff2dd, 3.0); sun.position.set(-18, 14, 9); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = sun.shadow.camera.bottom = -40; sun.shadow.camera.right = sun.shadow.camera.top = 40; scene.add(sun);
  scene.add(new THREE.HemisphereLight(0xbcd8ff, 0x6a6250, 0.9));
  const cam = new THREE.PerspectiveCamera(45, innerWidth / innerHeight, 0.1, 500);
  const mode = params.get('mode') || 'sheet';
  if (mode === 'sheet') {
    const size = +(params.get('size') || 2.2), pick = (params.get('pick') || names.join(',')).split(',');
    pick.forEach((n, k) => {
      const q = new THREE.Mesh(new THREE.PlaneGeometry(size, size), G.PBR.surface(n, { repeat: [1, 1], nscale: +(params.get('ns') || 1) }));
      q.rotation.x = -Math.PI / 2; q.position.set((k % 4) * (size + 0.25), 0, Math.floor(k / 4) * (size + 0.25)); q.receiveShadow = true; scene.add(q);
    });
    const cx = 1.5 * (size + 0.25), cz = 0.5 * (size + 0.25);
    cam.position.set(cx, +(params.get('h') || 5), cz + +(params.get('d') || 3)); cam.lookAt(cx, 0, cz);
  } else {
    const g = new THREE.PlaneGeometry(160, 160, 160, 160); g.rotateX(-Math.PI / 2);
    const p = g.attributes.position, col = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), d1 = Math.hypot(x + 7, z + 6), d2 = Math.hypot(x - 8, z - 9);
      let y = 9.5 * Math.exp(-(d1 * d1) / 62); y = y + (-4.2 - y) * Math.exp(-(d2 * d2) / 40) * 0.97; p.setY(i, y);
      const v = 0.9 + 0.2 * hash2(i, 11, 9); col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = v; }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.computeVertexNormals();
    const m = new THREE.Mesh(g, G.PBR.ground({ base: params.get('base') || 'grass', rock: params.get('rock') || 'rock', low: params.get('low') || 'sand', lowY: -2, lowRange: 3, scale: +(params.get('scale') || 0.12) }));
    m.receiveShadow = true; scene.add(m);
    const SG = new THREE.SphereGeometry(0.62, 48, 32);
    names.forEach((n, k) => { const s = new THREE.Mesh(SG, G.PBR.surface(n, { repeat: [2, 2] })); s.position.set((k - 3.5) * 1.7, 0.5, -3); s.castShadow = s.receiveShadow = true; scene.add(s); });
    cam.position.set(+(params.get('cx') || 1), +(params.get('cy') || 2.4), +(params.get('cz') || 8)); cam.lookAt(0, +(params.get('ly') || 0.6), -2);
  }
  window.__cam = cam;
  function frame() { renderer.render(scene, cam); window.__frames = (window.__frames || 0) + 1; requestAnimationFrame(frame); }
  frame();
  window.__info = () => ({ tex: tms, tris: renderer.info.render.triangles, calls: renderer.info.render.calls });
})().catch((e) => { console.error('BOOT FAIL ' + (e && e.stack || e)); });
`;
fs.mkdirSync(path.join(ws, 'tmp'), { recursive: true });
const html = '<!DOCTYPE html><html><head><meta charset="utf-8"><style>html,body{margin:0;height:100%;background:#000;overflow:hidden}canvas{width:100%;height:100%;display:block}</style></head><body><canvas id="gl"></canvas><script>' + three + '\n' + core + '\n' + pbr + '\n' + BOOT + '</script></body></html>';
fs.writeFileSync(path.join(ws, 'tmp', 'pbrdev.html'), html);
module.exports = async function (page, args) {
  const [query, out, w, h] = args;
  if (w) await page.setSize(+w, +h || 720);
  await page.goto('file:///' + path.join(ws, 'tmp', 'pbrdev.html').replace(/\\/g, '/') + '?' + (query || ''));
  for (let i = 0; i < 80; i++) { if ((await page.eval('window.__frames || 0')) >= 8) break; await page.sleep(250); }
  await page.screenshot(path.join(ws, 'shots', out));
  console.log('shot', out, JSON.stringify(await page.eval('window.__info()')));
};
