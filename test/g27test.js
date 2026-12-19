const path = require('path');
const ws = path.resolve(__dirname, '..');
module.exports = async function (page) {
  const wait = async (expr, ms) => { for (let i = 0; i < ms / 200; i++) { if (await page.eval('!!(' + expr + ')')) return true; await page.sleep(200); } return false; };
  await page.setSize(1280, 720);
  await page.goto('file:///' + path.join(ws, 'web', 'index.html').replace(/\\/g, '/'));
  await wait("window.G && G.app && G.app.state === 'menu' && !document.getElementById('gate').classList.contains('hidden')", 120000);
  console.log('credit', await page.eval("!!document.querySelector('#scr-menu footer') && /Poly Haven/.test(document.querySelector('#scr-menu footer').textContent)"));
  await page.eval("document.getElementById('gate').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); G.save.settings.quality = 'low'; G.app.ui.goto('menu'); G.app.ui.setup.mode='quick'; G.app.ui.setup.track='city'; G.app.ui.setup.rivals=1; G.app.ui.setup.laps=1; G.app.ui.setup.diff=1; G.save.tut=1; G.app.ui.start()");
  console.log('lowq', await wait("G.app.race && G.app.race.phase === 'run'", 150000));
  await page.keyDown('KeyW'); await page.sleep(1200); await page.keyUp('KeyW');
  await page.eval("G.app.ui.goto('menu'); G.save.settings.quality = 'high'; G.app.ui.setup.track='coast'; G.app.ui.start()");
  console.log('highq', await wait("G.app.race && G.app.race.phase === 'run'", 150000));
  console.log('ERR', JSON.stringify(page.logs.filter((l) => /exception|error/i.test(l.type)).map((l) => l.text.slice(0, 140)).slice(0, 5)));
};
