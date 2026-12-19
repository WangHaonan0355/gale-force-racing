// mods: 02_core.js, 00b_assets.js, 03_audio.js, 04_input.js, 05_trackgen.js, 05b_textures.js, 05c_pbr.js, 06_world.js, 06b_scenery.js, 07_cars.js, 08_physics.js, 09_fx.js, 10_race.js, 11_hud.js, 12_ui.js
// PBR QA page: coast terrain with G.PBR.ground, 8 spheres with G.PBR.surface, an asphalt slab,
// plus a mound-and-pit patch that shows the grass / rock / sand blending.
(async () => {
  const params = new URLSearchParams(location.search);
  const num = (k, d) => (params.has(k) ? parseFloat(params.get(k)) : d);
  const canvas = document.getElementById('gl');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setSize(innerWidth, innerHeight, false);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const world = new G.World(G.trackById(params.get('track') || 'coast'), { quality: 'high', renderer });
  await world.build();
  world.scene.environment = world.envMap;

  // ---- 地形：顶点色改成 0.9–1.1 的灰度明暗，换上写实地面材质
  const terrain = world.scene.getObjectByName('terrain');
  const tc = terrain.geometry.attributes.color;
  for (let i = 0; i < tc.count; i++) { const v = 0.9 + 0.2 * hash2(i, 7, 5); tc.setXYZ(i, v, v, v); }
  tc.needsUpdate = true;
  terrain.material = G.PBR.ground({ base: 'grass', rock: 'rock', low: 'sand', lowY: -2, lowRange: 3 });

  // ---- 位置：赛道一侧
  const tr = world.track, a = {}; tr.posAt(num('s', 60), 0, a);
  const tx = tr.tx[a.i], tz = tr.tz[a.i], rx = tr.rx[a.i], rz = tr.rz[a.i];   // 沿程 / 横向单位向量
  const L = num('lat', 12.5);
  const at = (along, lat) => ({ x: a.x + tx * along + rx * lat, z: a.z + tz * along + rz * lat });
  const groundY = (p) => world.heightAt(p.x, p.z);

  // ---- 8 个球：8 种 surface 材质
  const names = ['grass', 'rock', 'sand', 'snow', 'asphalt', 'dirt', 'concrete', 'lavarock'];
  const SG = new THREE.SphereGeometry(0.62, 48, 32);
  const centres = [];
  names.forEach((n, k) => {
    const p = at((k - 3.5) * 1.7, 0), y = groundY(p);
    const m = G.PBR.surface(n, { repeat: [2, 2], nscale: 1, roughness: n === 'asphalt' ? 0.8 : 0.92 });
    const s = new THREE.Mesh(SG, m);
    s.position.set(p.x + rx * L, y + 0.42, p.z + rz * L); s.castShadow = s.receiveShadow = true; s.name = 'ball_' + n;
    world.scene.add(s); centres.push(s.position);
    const c = document.createElement('canvas'); c.width = 256; c.height = 64; const g = c.getContext('2d');
    g.fillStyle = 'rgba(0,0,0,0.55)'; g.fillRect(0, 0, 256, 64); g.fillStyle = '#fff'; g.font = '700 34px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(n, 128, 32);
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthTest: false }));
    sp.scale.set(1.5, 0.375, 1); sp.position.set(s.position.x, s.position.y + 1.15, s.position.z); sp.renderOrder = 9;
    world.scene.add(sp);
  });

  // ---- 沥青板
  const pp = at(-3.6, 0), py = groundY(pp);
  const slab = new THREE.Mesh(new THREE.PlaneGeometry(9, 3.4), G.PBR.surface('asphalt', { repeat: [3, 1.2], nscale: 1, roughness: 0.78 }));
  slab.rotation.x = -Math.PI / 2; slab.rotation.z = -a.h + Math.PI / 2;
  slab.position.set(pp.x + rx * L, py + 0.06, pp.z + rz * L); slab.receiveShadow = true; slab.name = 'asphalt_slab';
  world.scene.add(slab);

  // ---- 土丘 + 水坑测试片：同一材质下看 草地 → 陡坡岩石 → 低洼沙 的过渡
  if (!params.has('nopatch')) {
    const c0 = at(0, 16), gy = groundY(c0);
    const pg = new THREE.PlaneGeometry(46, 46, 92, 92); pg.rotateX(-Math.PI / 2);
    const pos = pg.attributes.position, pc = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      const lx = pos.getX(i), lz = pos.getZ(i);
      const d1 = Math.hypot(lx + 7, lz + 6), d2 = Math.hypot(lx - 8, lz - 9);
      let y = world.heightAt(c0.x + lx, c0.z + lz) + 9.5 * Math.exp(-(d1 * d1) / 62);
      y = lerp(y, -4.2, Math.exp(-(d2 * d2) / 40) * 0.97);
      pos.setY(i, y);
      const v = 0.9 + 0.2 * hash2(i, 11, 9); pc[i * 3] = pc[i * 3 + 1] = pc[i * 3 + 2] = v;
    }
    pg.setAttribute('color', new THREE.BufferAttribute(pc, 3)); pg.computeVertexNormals();
    const patch = new THREE.Mesh(pg, terrain.material);
    patch.position.set(c0.x + rx * L, 0, c0.z + rz * L); patch.receiveShadow = true; patch.name = 'patch';
    patch.material.polygonOffset = true; patch.material.polygonOffsetFactor = -1; patch.material.polygonOffsetUnits = -1;
    world.scene.add(patch);
  }

  // ---- 相机：低处近看
  const camPos = at(num('back', 7.5), 0);
  const cam = new THREE.PerspectiveCamera(num('fov', 58), innerWidth / innerHeight, 0.2, 8000);
  const cy = params.has('h') ? groundY(camPos) + num('h', 2.2) : groundY(camPos) + num('h', 2.2);
  cam.position.set(camPos.x + rx * L, cy, camPos.z + rz * L);
  const mid = centres[3.5 | 0];
  const look = at(num('look', -2), num('looklat', 5));
  cam.lookAt(look.x + rx * L, params.has('ly') ? num('ly', 0) : mid.y + num('dy', 0.3), look.z + rz * L);
  window.__cam = cam; window.__world = world; window.__terrain = terrain;

  function frame() {
    world.update(0.016, cam, new THREE.Vector3(a.x, a.y, a.z));
    renderer.render(world.scene, cam);
    window.__frames = (window.__frames || 0) + 1; requestAnimationFrame(frame);
  }
  frame();
  window.__info = () => ({ tris: renderer.info.render.triangles, calls: renderer.info.render.calls, tex: G.PBR.timings, cam: [cam.position.x, cam.position.y, cam.position.z].map(Math.round) });
})().catch((e) => { console.error('BOOT FAIL ' + (e && e.stack || e)); });
