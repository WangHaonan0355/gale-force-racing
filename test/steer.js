const path = require('path');
const ws = path.resolve(__dirname, '..');
module.exports = async function (page, args) {
  await page.goto('file:///' + path.join(ws, 'build', 'test_race.html').replace(/\\/g, '/') + '?track=stadium&diag=1');
  for (let i = 0; i < 100 && !(await page.eval('!!window.__diag')); i++) await page.sleep(200);
  console.log(await page.eval(`(() => {
    const G = window.__G, w = window.__world, out = {};
    for (const [name, st] of [['D', 1], ['A', -1]]) {
      const r = new G.Race(w, { mode: 'time', skipCount: true }); const P = r.player; P.place(40, 0);
      for (let k = 0; k < 90; k++) r.update(1 / 60, { throttle: 0.8, brake: 0, steer: 0, hand: 0, nitro: 0 });
      for (let k = 0; k < 50; k++) r.update(1 / 60, { throttle: 0.5, brake: 0, steer: st, hand: 0, nitro: 0 });
      out[name] = { lat: +P.lat.toFixed(1), wheelYaw: +P.vis.wheels[0].pivot.rotation.y.toFixed(2) };
    }
    // AI 车手仍能正常跑
    const r2 = new G.Race(w, { mode: 'quick', rivals: 3, diff: 1, laps: 2, skipCount: true }); const P2 = r2.player;
    for (let k = 0; k < 60 * 100; k++) { r2.update(1 / 60, r2.aiThink(P2, 1 / 60)); if (P2.t.finished) break; }
    out.aiLap = +P2.t.bestLap.toFixed(0); out.aiLaps = P2.t.lap;
    return JSON.stringify(out);
  })()`, 150000));
};
