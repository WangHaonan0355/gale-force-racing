// mods: 02_core.js, 00b_assets.js, 05_trackgen.js, 05b_textures.js, 05c_pbr.js, 06_world.js, 06b_scenery.js, 07_cars.js, 08_physics.js, 10_race.js
// Headless race simulation (no rendering loop): ?track=coast&rivals=5&diff=1&secs=120
(async () => {
  const params = new URLSearchParams(location.search);
  const canvas = document.getElementById('gl');
  const renderer = new THREE.WebGLRenderer({ canvas });
  renderer.setSize(640, 360, false);
  const world = new G.World(G.trackById(params.get('track') || 'coast'), { quality: 'low', renderer });
  await world.build();
  const out = { track: world.def.id };
  if (params.has('diag')) { window.__diag = (a) => eval(a); window.__world = world; window.__G = G; const rr = new G.Race(world, { mode: 'quick', rivals: 3, diff: 1, laps: 3, skipCount: true }); window.__race = rr; window.__Z = { throttle: 1, brake: 0, steer: 0, hand: 0, nitro: 0 }; window.__step = (n) => { for (let k = 0; k < n; k++) rr.update(1 / 60, window.__Z); return rr; }; return; }
  // 1) 直线加速
  const Z = { throttle: 0, brake: 0, steer: 0, hand: 0, nitro: 0 };
  const race = new G.Race(world, { mode: 'quick', rivals: +(params.get('rivals') || 5), diff: +(params.get('diff') || 1), laps: 3, skipCount: true });
  const P = race.player;
  let stuck = 0;
  const secs = +(params.get('secs') || 120), h = 1 / 60;
  for (let t = 0; t < secs; t += h) {
    race.update(h, Z);
    if (P.playerDone) break;
  }
  out.cars = race.cars.map((c) => ({ name: c.name, lap: c.t.lap, best: +c.t.bestLap.toFixed(2), last: +c.t.lastLap.toFixed(2), dist: Math.round(c.t.dist), out: c.t.out, fin: +c.t.finishTime.toFixed(1), x: Math.round(c.x), z: Math.round(c.z) }));
  out.playerRank = P.rank; out.result = race.result && { title: race.result.title, coins: race.result.coins };
  out.refLap = +race.refLap().toFixed(2);
  // 2) 玩家车性能：在直道上循环传送，避免撞墙
  const solo = new G.Race(world, { mode: 'time', skipCount: true });
  const p2 = solo.player, res = {};
  const I = (o) => Object.assign({ throttle: 0, brake: 0, steer: 0, hand: 0, nitro: 0 }, o);
  let prevV = 0, peak = 0, minA = 0;
  const run = (inp, secs2, fn) => { for (let t = 0; t < secs2; t += h) { solo.update(h, inp); if (p2._p.s > 250) { p2.x -= 235; p2.hint = -1; } if (fn) fn(t); } };
  const samples = [];
  run(I({ throttle: 1 }), 40, (t) => { const k = Math.round(t); if (samples.length <= k) samples[k] = +p2.vF.toFixed(1); peak = Math.max(peak, p2.vF); });
  res.vPerSec = samples.join(',');
  run(I({ throttle: 1, nitro: 1 }), 6);
  res.vNitro = +p2.vF.toFixed(1);
  const d0 = p2.t.dist; let tb = 0;
  for (; tb < 12; tb += h) { if (p2.vF < 0.3) break; solo.update(h, I({ brake: 1 })); }
  res.brakeDist = +(p2.t.dist - d0).toFixed(0); res.brakeTime = +tb.toFixed(2);
  // 定圆：油门 0.55 + 满舵，稳定后的速度与半径
  world.track.surfaceAt = () => 0; world.track.cw.fill(300);   // 后两项测试：放宽场地
  p2.place(30, 0); let cx = 0, cz = 0, n = 0, rr = 0;
  for (let t = 0; t < 9; t += h) { solo.update(h, I({ throttle: 0.6, steer: 1 })); if (t > 7) { cx += p2.x; cz += p2.z; n++; } }
  cx /= n; cz /= n; for (let t = 0; t < 2; t += h) { solo.update(h, I({ throttle: 0.6, steer: 1 })); rr += Math.hypot(p2.x - cx, p2.z - cz); }
  res.circle = [+p2.vF.toFixed(1), +(rr / (2 / h)).toFixed(0), Math.round(p2.surf)];
  // 入弯漂移：直道加速到 30，随后手刹 + 满舵 2 秒
  p2.place(20, 0); for (let t = 0; t < 9; t += h) { solo.update(h, I({ throttle: 1 })); if (p2._p.s > 250) { p2.x -= 235; p2.hint = -1; } }
  const v0 = p2.vF, dlog = [];
  for (let t = 0; t < 5; t += h) { solo.update(h, I({ throttle: 1, steer: 1, hand: 1 })); if (Math.abs(t * 4 - Math.round(t * 4)) < h / 2) dlog.push([+p2.vF.toFixed(0), Math.round(p2.driftAngle * 180 / Math.PI), p2.surf]); }
  res.drift = { v0: +v0.toFixed(0), log: dlog.slice(0, 8) };
  out.perf = res;
  window.__out = out;
  console.log('RESULT ' + JSON.stringify(out));
})().catch((e) => { console.error('BOOT FAIL ' + (e && e.stack || e)); });
