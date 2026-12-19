// Exercise every mode + menus. node cdp.js modes.js
const path = require('path');
const ws = path.resolve(__dirname, '..');
module.exports = async function (page, args) {
  const shot = (n) => page.screenshot(path.join(ws, 'shots', 'g_' + n + '.png'));
  const wait = async (expr, ms) => { for (let i = 0; i < ms / 250; i++) { if (await page.eval('!!(' + expr + ')')) return true; await page.sleep(250); } return false; };
  await page.setSize(1280, 720);
  await page.eval('1');
  await page.goto('file:///' + path.join(ws, 'build', 'game.html').replace(/\\/g, '/'));
  await wait("window.G && G.app && G.app.state === 'menu'", 60000);
  await page.eval("window.__raf = 0; (function c(){ window.__raf++; requestAnimationFrame(c); })()");
  await page.eval("localStorage.clear()");
  // 车库 / 设置
  await page.eval("G.app.ui.goto('garage')"); await page.sleep(2200); await shot('garage');
  await page.eval("G.app.ui.act('car-step', 1); G.app.ui.goto('settings')"); await page.sleep(500); await shot('settings');
  await page.eval("G.app.ui.backFromSettings(); G.app.ui.goto('garage')"); await page.sleep(600); await shot('garage2');
  const modes = (args[0] || 'time,drift,rush,pursuit,elim').split(',');
  for (const m of modes) {
    const track = { time: 'snow', drift: 'city', rush: 'coast', pursuit: 'canyon', elim: 'volcano' }[m] || 'stadium';
    await page.eval("G.app.ui.setup.mode='" + m + "'; G.app.ui.setup.track='" + track + "'; G.app.ui.start();");
    const ok = await wait("G.app.state === 'race' && G.app.race && G.app.race.mode === '" + m + "'", 60000);
    await wait("G.app.race && G.app.race.phase === 'run'", 12000);
    const r0 = await page.eval('window.__raf'); const run = await wait("G.app.race.phase === 'run'", 12000);
    await page.keyDown('KeyW'); await page.sleep(m === 'pursuit' ? 6500 : 4500); const r1 = await page.eval('window.__raf'); await shot('m_' + m); await page.keyUp('KeyW');
    console.log('  run-wait', run, 'frames in', (m === 'pursuit' ? 6.5 : 4.5), 's =', r1 - r0);
    console.log(m, ok, await page.eval("JSON.stringify({kmh: Math.round(G.app.race.player.speed*3.6), rank: G.app.race.player.rank, cars: G.app.race.cars.length, timer: +(G.app.race.timer||0).toFixed(1), t: Math.round(G.app.race.time), busted: +G.app.race.busted.toFixed(2), chain: Math.round(G.app.race.chain)})"));
    // 快进 12 秒验证规则不报错
    await page.eval("(() => { const r = G.app.race, I = { throttle: 0.6, brake: 0, steer: 0, hand: 0, nitro: 0 }; for (let k = 0; k < 720; k++) r.update(1 / 60, I); })()");
    console.log('  fast', await page.eval("JSON.stringify({over: G.app.race.over, res: G.app.race.result && G.app.race.result.title, cars: G.app.race.cars.length, out: G.app.race.cars.filter((c) => c.t.out).length})"));
    await page.sleep(1800); await shot('r_' + m);
    await page.eval("G.app.ui.goto('menu')"); await wait("G.app.state === 'menu'", 20000);
  }
  const errs = page.logs.filter((l) => l.type === 'exception' || /error/i.test(l.type));
  console.log('errors:', JSON.stringify(errs.map((l) => l.text.slice(0, 300))));
};
