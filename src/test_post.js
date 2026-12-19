// mods: 02_core.js, 00b_assets.js, 03_audio.js, 04_input.js, 05_trackgen.js, 05b_textures.js, 05c_pbr.js, 06_world.js, 06b_scenery.js, 07_cars.js, 08_physics.js, 09_fx.js, 09b_post.js, 10_race.js, 11_hud.js, 12_ui.js
// Test page: render a track through G.Post. ?track=coast|city  q=0|1|2 (post quality)  s= dist  h= cam height  look= m ahead
(async () => {
  const params = new URLSearchParams(location.search);
  const num = (k, d) => (params.has(k) ? parseFloat(params.get(k)) : d);
  const canvas = document.getElementById('gl');
  // ---- renderer 设置照抄 13_main.js 的 init / resize
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.5));
  renderer.setSize(innerWidth, innerHeight, false);
  const post = new G.Post(renderer);
  post.setSize(innerWidth, innerHeight);
  post.setQuality(num('q', 2));
  if (params.has('bs')) post.bloomStrength = num('bs', 0.4);
  const def = G.trackById(params.get('track') || 'coast');
  const world = new G.World(def, { quality: params.get('wq') || 'high', renderer, time: params.get('time') || undefined, weather: params.get('weather') || undefined });
  const t0 = performance.now();
  await world.build();
  const buildMs = performance.now() - t0;
  try { world.scene.environment = world.envMap; } catch (e) { /* 环境贴图可选 */ }
  const cam = new THREE.PerspectiveCamera(num('fov', 62), innerWidth / innerHeight, 0.3, 9000);
  const tr = world.track, a = {}, b = {};
  const s = num('s', 0), look = num('look', 40);
  tr.posAt(s, num('lat', 0), a); tr.posAt(s + look, num('side', 0), b);
  cam.position.set(a.x, a.y + num('h', 2.2), a.z); cam.lookAt(b.x, b.y + num('lh', 1), b.z);
  window.__cam = cam; window.__world = world; window.__renderer = renderer; window.__post = post;
  const focus = new THREE.Vector3(a.x, a.y, a.z);
  const gpu = (() => { try { const gl = renderer.getContext(), e = gl.getExtension('WEBGL_debug_renderer_info'); return e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : ''; } catch (e) { return ''; } })();
  let avg = 0, frames = 0, last = performance.now();
  function frame() {
    const t = performance.now(), dt = Math.min(0.05, (t - last) / 1000); last = t;
    const t1 = performance.now();
    world.update(dt, cam, focus);
    post.render(world.scene, cam, dt);
    const ms = performance.now() - t1;
    frames++;
    if (frames > 6) avg = avg ? avg + (ms - avg) * 0.1 : ms;   // 滑动平均（跳过首帧的着色器编译）
    window.__frames = frames; window.__avgMs = avg;
    requestAnimationFrame(frame);
  }
  frame();
  window.__info = () => ({ ms: +avg.toFixed(1), q: post.level, mode: post.ok ? (post.level ? (post.ldr ? 'post-ldr' : 'post') : 'direct') : 'fallback', calls: renderer.info.render.calls, tris: renderer.info.render.triangles, frames, build: Math.round(buildMs), w: post.pw, h: post.ph, gpu });
})().catch((e) => { console.error('BOOT FAIL ' + (e && e.stack || e)); });
