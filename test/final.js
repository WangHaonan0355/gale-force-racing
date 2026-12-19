// Final regression. node cdp.js final.js
const path = require('path');
const fs = require('fs');
const ws = path.resolve(__dirname, '..');
module.exports = async function (page, args) {
  const shot = (n) => page.screenshot(path.join(ws, 'shots', 'f_' + n + '.png'));
  const wait = async (expr, ms) => { for (let i = 0; i < ms / 250; i++) { if (await page.eval('!!(' + expr + ')')) return true; await page.sleep(250); } return false; };
  const errs = () => page.logs.filter((l) => l.type === 'exception' || /error/i.test(l.type)).map((l) => l.text.slice(0, 200));
  await page.setSize(1600, 900);
  await page.goto('file:///' + path.join(ws, 'build', 'game.html').replace(/\\/g, '/'));
  console.log('menu', await wait("window.G && G.app && G.app.state === 'menu'", 60000));
  await page.sleep(2500); await shot('menu_1600');
  // 画质切换（触发场景重建）
  await page.eval("G.app.ui.act('qc', 'low')"); await page.sleep(300);
  console.log('low', await wait("G.app.world && G.app.world.q === G.QUALITY.low && G.app.state === 'menu'", 30000), await page.eval("G.app.renderer.getPixelRatio().toFixed(2) + 'x' + innerWidth + ' track=' + G.app.worldTrack"));
  await page.eval("G.app.ui.act('qc', 'high')"); await wait("G.app.world && G.app.world.q === G.QUALITY.high && !G.app.ui.locked", 30000);
  // 车库
  await page.eval("G.app.ui.goto('garage')"); await page.sleep(2600); await shot('garage');
  // 夜间城市 + 车头视角 + 氮气
  await page.eval("G.app.ui.goto('menu'); G.app.ui.setup.mode='quick'; G.app.ui.setup.track='city'; G.app.ui.setup.rivals=7; G.app.ui.start();");
  await wait("G.app.race && G.app.race.phase === 'run'", 40000);
  await page.keyDown('KeyW'); await page.sleep(6500);
  await page.eval("G.save.settings.camera = 2"); await page.keyDown('ShiftLeft'); await page.sleep(1500); await shot('city_hood_nitro'); await page.keyUp('ShiftLeft');
  await page.eval("G.save.settings.camera = 0"); await page.sleep(800); await shot('city_chase');
  await page.keyDown('KeyA'); await page.keyDown('Space'); await page.sleep(800); await shot('city_drift'); await page.keyUp('Space'); await page.keyUp('KeyA'); await page.keyUp('KeyW');
  console.log('race', await page.eval("JSON.stringify({kmh: Math.round(G.app.race.player.speed*3.6), rank: G.app.race.player.rank, n: G.app.race.cars.length, night: G.app.world.night, fps: Math.round(G.app.fpsN / Math.max(G.app.fpsAcc, .01))})"));
  // 雪天
  await page.eval("G.app.ui.goto('menu')"); await wait("G.app.state === 'menu'", 20000);
  await page.eval("G.app.ui.setup.mode='pursuit'; G.app.ui.setup.track='snow'; G.app.ui.start();");
  await wait("G.app.race && G.app.race.phase === 'run'", 40000); await page.keyDown('KeyW'); await page.sleep(5000); await shot('snow_pursuit'); await page.keyUp('KeyW');
  console.log('pursuit', await page.eval("JSON.stringify({cops: G.app.race.cars.length - 1, busted: +G.app.race.busted.toFixed(2), timer: Math.round(G.app.race.timer), precip: !!G.app.precip})"));
  // 小窗口 + 触屏模拟
  await page.eval("G.app.ui.goto('menu')"); await wait("G.app.state === 'menu'", 20000);
  await page.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  await page.send('Emulation.setDeviceMetricsOverride', { width: 844, height: 390, deviceScaleFactor: 2, mobile: true });
  await page.eval("document.body.classList.add('touch'); G.app.resize()"); await page.sleep(1200); await shot('mobile_menu');
  await page.eval("G.app.ui.setup.mode='quick'; G.app.ui.setup.track='stadium'; G.app.ui.start();");
  await wait("G.app.race && G.app.race.phase === 'run'", 40000); await page.sleep(3500); await shot('mobile_race');
  console.log('errors:', JSON.stringify(errs()));
};
