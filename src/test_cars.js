// mods: 02_core.js, 00b_assets.js, 05_trackgen.js, 05b_textures.js, 05c_pbr.js, 06_world.js, 06b_scenery.js, 07_cars.js
// Car showroom QA: every model lined up on the track.
(async () => {
  const params = new URLSearchParams(location.search);
  const canvas = document.getElementById('gl');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setSize(innerWidth, innerHeight, false);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const world = new G.World(G.trackById(params.get('track') || 'stadium'), { quality: 'high', renderer, time: params.get('time') || undefined });
  await world.build();
  world.scene.environment = world.envMap;
  world.scene.traverse((o) => { if (o.isMesh && o.material && o.material.isMeshStandardMaterial && !o.material.vertexColors) o.material.needsUpdate = true; });
  const tr = world.track;
  const pick = params.get('car');
  const list = pick ? G.CARS.filter((c) => c.id === pick) : G.CARS;
  list.forEach((def, k) => {
    const v = G.createCar(def, def.colors[k % def.colors.length]);
    const a = {};
    tr.posAt(14 + k * 7, pick ? 0 : -3 + (k % 2) * 6, a);
    v.root.position.set(a.x, a.y, a.z); v.root.rotation.y = a.h + (pick ? 0 : 0.5);
    world.scene.add(v.root);
  });
  const cam = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, 0.3, 8000);
  const a = {}; tr.posAt(pick ? 14 : 8, 0, a);
  if (pick) { const az = +(params.get('az') || 35), d = +(params.get('d') || 7.5), r = az * Math.PI / 180; cam.position.set(a.x + (tr.tx[0] * Math.cos(r) + tr.rx[0] * Math.sin(r)) * d, a.y + d * 0.32, a.z + (tr.tz[0] * Math.cos(r) + tr.rz[0] * Math.sin(r)) * d); cam.lookAt(a.x, a.y + (params.has('d') ? 0.45 : 0.55), a.z); }
  else { cam.position.set(a.x - tr.tx[0] * 14 + tr.rx[0] * 26, a.y + 9, a.z - tr.tz[0] * 14 + tr.rz[0] * 26); cam.lookAt(a.x + tr.tx[0] * 30, a.y, a.z + tr.tz[0] * 30); }
  window.__cam = cam;
  function frame() { world.update(0.016, cam, new THREE.Vector3(a.x, a.y, a.z)); renderer.render(world.scene, cam); window.__frames = (window.__frames || 0) + 1; requestAnimationFrame(frame); }
  frame();
  window.__info = () => ({ tris: renderer.info.render.triangles, calls: renderer.info.render.calls });
})().catch((e) => { console.error('BOOT FAIL ' + (e && e.stack || e)); });
