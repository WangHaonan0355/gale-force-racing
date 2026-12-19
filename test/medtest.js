const path = require('path');
const ws = path.resolve(__dirname, '..');
module.exports = async function (page) {
  const wait = async (expr, ms) => { for (let i = 0; i < ms / 250; i++) { if (await page.eval('!!(' + expr + ')')) return true; await page.sleep(250); } return false; };
  await page.setSize(1280, 720);
  await page.goto('file:///' + path.join(ws, 'web', 'index.html').replace(/\\/g, '/'));
  await wait("window.G && G.app && G.app.state === 'menu'", 120000);
  await page.eval("localStorage.clear(); G.save.settings.quality='medium'; G.app.resize(); G.app.ui.setup.mode='quick'; G.app.ui.setup.track='forest'; G.app.ui.setup.rivals=5; G.app.ui.start()");
  await wait("G.app.race && G.app.race.phase === 'run'", 90000);
  await page.keyDown('KeyW'); await page.sleep(3000); await page.screenshot(path.join(ws, 'shots', 'medium_forest.png')); await page.keyUp('KeyW');
  console.log('state', await page.eval("JSON.stringify({ q: G.app.qualityName(), post: G.app.post.level, tex: Object.keys(G.A._tex).filter(k=>k.startsWith('tex1k')).length, fps: Math.round(G.app.fpsN / Math.max(G.app.fpsAcc, .01)) })"));
  console.log('ERR', JSON.stringify(page.logs.filter((l) => /exception|error/i.test(l.type)).map((l) => l.text.slice(0, 120)).slice(0, 5)));
};
