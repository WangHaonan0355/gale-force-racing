const path = require('path');
const ws = path.resolve(__dirname, '..');
module.exports = async function (page) {
  const wait = async (expr, ms) => { for (let i = 0; i < ms / 200; i++) { if (await page.eval('!!(' + expr + ')')) return true; await page.sleep(200); } return false; };
  await page.setSize(1280, 720);
  await page.goto('file:///' + path.join(ws, 'web', 'index.html').replace(/\\/g, '/'));
  await wait("window.G && G.app && G.app.state === 'menu' && !document.getElementById('gate').classList.contains('hidden')", 120000);
  await page.eval("document.getElementById('gate').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))");
  for (const tr of ['forest', 'coast', 'snow']) {
    await page.eval("G.app.ui.goto('menu'); G.app.ui.setup.mode='quick'; G.app.ui.setup.track='" + tr + "'; G.app.ui.setup.rivals=2; G.app.ui.setup.laps=1; G.app.ui.setup.diff=1; G.save.tut=1; G.app.ui.start()");
    await wait("G.app.race && G.app.race.phase === 'run'", 120000);
    await page.eval("G.app.resScale = 1; G.app.resize(); G.app.post.setQuality(2); if (G.app.paused) G.app.pause(false);");
    await page.keyDown('KeyW'); await page.sleep(2800); await page.screenshot(path.join(ws, 'shots', 'atm_' + tr + '.png')); await page.keyUp('KeyW');
    console.log(tr, await page.eval("JSON.stringify({ fps: Math.round(G.app.fpsN / Math.max(G.app.fpsAcc, .01)), fog: G.app.world.weather.name || '' })"));
  }
  console.log('ERR', JSON.stringify(page.logs.filter((l) => /exception|error/i.test(l.type)).map((l) => l.text.slice(0, 160)).slice(0, 5)));
};
