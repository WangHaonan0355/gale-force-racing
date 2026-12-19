const path = require('path');
const ws = path.resolve(__dirname, '..');
module.exports = async function (page) {
  const wait = async (expr, ms) => { for (let i = 0; i < ms / 200; i++) { if (await page.eval('!!(' + expr + ')')) return true; await page.sleep(200); } return false; };
  await page.setSize(1280, 720);
  await page.goto('file:///' + path.join(ws, 'web', 'index.html').replace(/\\/g, '/'));
  await wait("window.G && G.app && G.app.state === 'menu' && !document.getElementById('gate').classList.contains('hidden')", 120000);
  await page.eval("document.getElementById('gate').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))");
  await page.eval("G.app.ui.goto('menu'); G.app.ui.setup.mode='quick'; G.app.ui.setup.track='city'; G.app.ui.setup.rivals=5; G.save.tut=1; G.app.ui.start()");
  console.log('count', await wait("G.app.race && G.app.race.phase === 'run'", 120000));
  await page.eval("G.app.resScale = 1; G.app.resize(); G.app.post.setQuality(2)");
  await page.keyDown('KeyW'); await page.sleep(1400); await page.screenshot(path.join(ws, 'shots', 'dcity1.png')); await page.sleep(2200); await page.screenshot(path.join(ws, 'shots', 'dcity2.png')); await page.sleep(2500); await page.screenshot(path.join(ws, 'shots', 'dcity3.png')); await page.keyUp('KeyW');
  console.log('state', await page.eval("JSON.stringify({ time: G.app.world.time.name, hdr: G.app.world.time.hdr, fps: Math.round(G.app.fpsN / Math.max(G.app.fpsAcc, .01)) })"));
  console.log('ERR', JSON.stringify(page.logs.filter((l) => /exception|error/i.test(l.type)).map((l) => l.text.slice(0, 160)).slice(0, 6)));
};

