const path = require('path');
const ws = path.resolve(__dirname, '..');
module.exports = async function (page) {
  const wait = async (expr, ms) => { for (let i = 0; i < ms / 250; i++) { if (await page.eval('!!(' + expr + ')')) return true; await page.sleep(250); } return false; };
  await page.setSize(1280, 720);
  await page.goto('file:///' + path.join(ws, 'web', 'index.html').replace(/\\/g, '/'));
  console.log('menu', await wait("window.G && G.app && G.app.state === 'menu'", 120000));
  await page.eval("document.getElementById('gate').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))");
  await page.sleep(200);
  await page.eval("G.app.ui.goto('menu'); G.app.ui.setup.mode='quick'; G.app.ui.setup.track='coast'; G.app.ui.setup.rivals=3; G.app.ui.start()");
  for (let i = 0; i < 8; i++) { await page.sleep(1000); console.log('t', i, await page.eval("JSON.stringify({ st: G.app.state, locked: G.app.ui.locked, race: !!G.app.race, phase: G.app.race && G.app.race.phase, world: G.app.worldTrack })")); if (await page.eval("!!(G.app.race)")) break; }
  console.log('EXC', JSON.stringify(page.logs.filter((l) => /exception|error/i.test(l.type)).map((l) => l.text.slice(0, 220)).slice(0, 5)));
};
