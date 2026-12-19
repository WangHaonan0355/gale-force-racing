// mods: 02_core.js, 00b_assets.js, 05_trackgen.js, 05b_textures.js, 05c_pbr.js, 06_world.js, 06b_scenery.js
// Temporary bootstrap: build a world and render it from a camera placed on the track (for visual QA).
(async () => {
  const params = new URLSearchParams(location.search);
  const num = (k, d) => (params.has(k) ? parseFloat(params.get(k)) : d);
  const def = G.trackById(params.get('track') || 'coast');
  const canvas = document.getElementById('gl');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setSize(innerWidth, innerHeight, false);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const world = new G.World(def, { quality: params.get('q') || 'high', renderer, time: params.get('time') || undefined, weather: params.get('weather') || undefined });
  const t0 = performance.now();
  await world.build();
  window.__buildMs = performance.now() - t0;
  const cam = new THREE.PerspectiveCamera(num('fov', 62), innerWidth / innerHeight, 0.4, 8000);
  const tr = world.track, a = {}, b = {};
  const s = num('s', 0), look = num('look', 30);
  tr.posAt(s, num('lat', 0), a); tr.posAt(s + look, num('side', 0), b);
  cam.position.set(a.x, a.y + num('h', 3), a.z); cam.lookAt(b.x, b.y + num('lh', 1), b.z);
  if (params.has('top')) { cam.position.set(world.fx0 + world.fw / 2, num('top', 1500), world.fz0 + world.fh / 2); cam.lookAt(world.fx0 + world.fw / 2, 0, world.fz0 + world.fh / 2); }
  window.__cam = cam; window.__world = world; window.__renderer = renderer;
  const focus = new THREE.Vector3(a.x, a.y, a.z);
  function frame() {
    world.update(0.016, cam, focus); renderer.render(world.scene, cam);
    window.__frames = (window.__frames || 0) + 1; requestAnimationFrame(frame);
  }
  frame();
  window.__info = () => ({ ms: Math.round(window.__buildMs), tris: renderer.info.render.triangles, calls: renderer.info.render.calls, frames: window.__frames, len: Math.round(tr.length) });
})().catch((e) => { console.error('BOOT FAIL ' + (e && e.stack || e)); });
