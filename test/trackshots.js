const path = require('path');
const ws = path.resolve(__dirname, '..');
module.exports = async function (page) {
  const wait = async (expr, ms) => { for (let i = 0; i < ms / 250; i++) { if (await page.eval('!!(' + expr + ')')) return true; await page.sleep(250); } return false; };
  await page.setSize(1280, 720);
  await page.goto('file:///' + path.join(ws, 'web', 'index.html').replace(/\\/g, '/'));
  await wait("window.G && G.app && G.app.state === 'menu'", 120000);
  await page.eval("localStorage.clear()");
  for (const tr of ['stadium', 'forest', 'city', 'canyon', 'snow', 'volcano']) {
    await page.eval("G.app.ui.goto('menu')");
    await wait("G.app.state === 'menu'", 20000);
    await page.eval("G.app.ui.setup.mode='quick'; G.app.ui.setup.track='" + tr + "'; G.app.ui.setup.rivals=4; G.app.ui.start()");
    await wait("G.app.race && G.app.race.phase === 'run'", 90000);
    await page.eval("G.app.resScale = 1; G.app.resize(); G.app.post.setQuality(2)");
    await page.keyDown('KeyW'); await page.sleep(2600); await page.screenshot(path.join(ws, 'shots', 't_' + tr + '.png')); await page.keyUp('KeyW');
    console.log(tr, await page.eval("JSON.stringify({ fps: Math.round(G.app.fpsN / Math.max(G.app.fpsAcc, .01)), hdr: (G.app.world.time.hdr || 'day') })"));
  }
  console.log('ERR', JSON.stringify(page.logs.filter((l) => /exception/i.test(l.type)).map((l) => l.text.slice(0, 120)).slice(0, 5)));
};
