// mods: 02_core.js, 00b_assets.js
// Render GLB models into transparent PNG billboards for in-game vegetation.
(async () => {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setClearColor(0x000000, 0); renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
  const scene = new THREE.Scene();
  try { const hdr = await G.A.loadHDR('day'); const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromEquirectangular(hdr).texture; } catch (e) {}
  scene.add(new THREE.HemisphereLight(0xffffff, 0x778866, 0.35));
  const sun = new THREE.DirectionalLight(0xfff2dc, 2.4); sun.position.set(4, 8, 5); scene.add(sun);
  const cache = {};
  async function load(glb) { if (cache[glb]) return cache[glb]; const g = await G.A.loadGLB(glb); return (cache[glb] = g.scene); }
  window.__sprite = async function (glb, W, H, yaw, pitch, pick) {
    const root = await load(glb);
    const obj = root.clone(true);
    if (pick) { const kids = obj.children.filter((c) => (c.name || '').includes(pick)); if (kids.length) { obj.children.forEach((c) => c.visible = false); kids.forEach((c) => c.visible = true); } }
    const names = obj.children.map((c) => c.name);
    obj.rotation.y = yaw * Math.PI / 180; obj.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(obj);
    const c = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3());
    const cam = new THREE.PerspectiveCamera(26, W / H, 0.01, 1000);
    const h = Math.max(size.y, 0.001);
    const distV = (h * 0.5) / Math.tan(13 * Math.PI / 180) * 1.08;
    const distH = (Math.max(size.x, 0.001) * 0.5) / Math.tan(Math.atan(Math.tan(13 * Math.PI / 180) * W / H)) * 1.1;
    const dist = Math.max(distV, distH);
    cam.position.set(c.x + dist * Math.sin(pitch * Math.PI / 180), c.y + dist * Math.sin(pitch * Math.PI / 180) * 0.35, c.z + dist * Math.cos(pitch * Math.PI / 180));
    cam.lookAt(c);
    const sc = new THREE.Scene(); sc.environment = scene.environment; sc.children = scene.children.slice(0, 2); sc.add(obj);
    renderer.setSize(W, H, false); renderer.setPixelRatio(1);
    renderer.render(sc, cam);
    return JSON.stringify({ names, url: renderer.domElement.toDataURL('image/png') });
  };
  window.__spriteReady = 1;
})().catch((e) => { console.error('sprite fail', e); });
