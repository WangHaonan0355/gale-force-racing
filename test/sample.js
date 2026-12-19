const path = require('path');
const ws = path.resolve(__dirname, '..');
module.exports = async function (page, args) {
  const shot = (n) => page.screenshot(path.join(ws, 'shots', n + '.png'));
  const wait = async (expr, ms) => { for (let i = 0; i < ms / 250; i++) { if (await page.eval('!!(' + expr + ')')) return true; await page.sleep(250); } return false; };
  const fps = () => page.eval("new Promise((res) => { let n = 0; const t0 = performance.now(); (function f(){ n++; if (performance.now() - t0 < 2000) requestAnimationFrame(f); else res(+(n / 2).toFixed(1)); })(); })");
  await page.setSize(1280, 720);
  await page.goto('file:///' + path.join(ws, 'build', 'game.html').replace(/\\/g, '/'));
  console.log('menu', await wait("window.G && G.app && G.app.state === 'menu'", 90000));
  await page.eval("G.app.resScale = 1; G.app.resize(); G.app.post.setQuality(2)"); await page.sleep(2500);
  await shot('s_menu');
  const list = [['coast', 'quick', 's_coast'], ['forest', 'quick', 's_forest'], ['city', 'quick', 's_city'], ['snow', 'quick', 's_snow']];
  for (const [tr, mode, name] of list) {
    await page.eval("G.app.ui.goto('menu')"); await wait("G.app.state === 'menu'", 30000);
    await page.eval("G.app.ui.setup.mode='" + mode + "'; G.app.ui.setup.track='" + tr + "'; G.app.ui.setup.rivals=5; G.app.ui.start();");
    await wait("G.app.race && G.app.race.phase === 'run'", 60000);
    await page.eval("G.app.resScale = 1; G.app.resize(); G.app.post.setQuality(2)");
    await page.keyDown('KeyW'); await page.sleep(tr === 'city' ? 3200 : 3800);
    console.log(tr, 'fps', await fps()); await shot(name); await page.keyUp('KeyW');
  }
  console.log('ERR', JSON.stringify(page.logs.filter((l) => /exception/i.test(l.type)).map((l) => l.text.slice(0, 200))));
};
