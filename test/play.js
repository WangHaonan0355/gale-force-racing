// Full game smoke: menu -> race -> drive. node cdp.js play.js [track] [mode]
const path = require('path');
const fs = require('fs');
const ws = path.resolve(__dirname, '..');
module.exports = async function (page, args) {
  const shot = (n) => page.screenshot(path.join(ws, 'shots', 'g_' + n + '.png'));
  const wait = async (expr, ms) => { for (let i = 0; i < ms / 250; i++) { if (await page.eval('!!(' + expr + ')')) return true; await page.sleep(250); } return false; };
  await page.setSize(1280, 720);
  await page.goto('file:///' + path.join(ws, 'build', 'game.html').replace(/\\/g, '/') + (args[2] ? '?' + args[2] : ''));
  console.log('menu reached:', await wait("(window.G && G.app && G.app.state === 'menu')", 60000));
  await page.sleep(2500); await shot('menu');
  console.log('quality', await page.eval("G.app.qualityName() + ' gpu=' + G.app.gpu"), 'tris', await page.eval("JSON.stringify(window.__x||null)"));
  if (args[0]) await page.eval("G.app.ui.setup.mode = '" + args[1] + "'; G.app.ui.setup.track = '" + args[0] + "'; G.app.ui.saveSetup(); G.app.ui.renderMenu()");
  await page.eval("document.querySelector('[data-act=start]').click()");
  await page.sleep(500);
  console.log('race reached:', await wait("G.app.state === 'race' && G.app.race", 60000));
  await page.sleep(1800); await shot('count');
  await wait("G.app.race && G.app.race.phase === 'run'", 15000);
  await page.keyDown('KeyW'); await page.sleep(5000); await shot('drive');
  console.log('v', await page.eval("Math.round(G.app.race.player.speed*3.6) + 'kmh rank ' + G.app.race.player.rank + ' lap ' + G.app.race.player.t.lap"));
  await page.keyDown('KeyD'); await page.keyDown('Space'); await page.sleep(900); await shot('drift'); await page.keyUp('Space'); await page.sleep(700);
  await page.keyUp('KeyD'); await page.keyDown('ShiftLeft'); await page.sleep(1200); await shot('nitro'); await page.keyUp('ShiftLeft');
  await page.sleep(6000); await shot('drive2'); await page.keyUp('KeyW');
  console.log('v2', await page.eval("JSON.stringify({kmh: Math.round(G.app.race.player.speed*3.6), rank: G.app.race.player.rank, lap: G.app.race.player.t.lap, lat: +G.app.race.player.lat.toFixed(1), fps: G.app.fpsN})"));
  // 结算界面
  await page.eval("(() => { const r = G.app.race; r.laps = 1; r.player.t.lap = 2; r.player.t.gate = 5; r.onPlayerFinish(); })()");
  await page.sleep(2600); await shot('result');
  console.log('result view', await page.eval("G.app.ui.view + ' ' + (G.app.race.result ? G.app.race.result.title + ' +' + G.app.race.result.coins : 'none')"));
  const errs = page.logs.filter((l) => l.type === 'exception' || /error/i.test(l.type));
  console.log('errors:', JSON.stringify(errs.map((l) => l.text.slice(0, 300))));
};
