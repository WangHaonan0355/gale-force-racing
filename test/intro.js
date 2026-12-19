const path = require('path');
const ws = path.resolve(__dirname, '..');
module.exports = async function (page) {
  const wait = async (expr, ms) => { for (let i = 0; i < ms / 250; i++) { if (await page.eval('!!(' + expr + ')')) return true; await page.sleep(250); } return false; };
  await page.setSize(1280, 720);
  await page.goto('file:///' + path.join(ws, 'web', 'index.html').replace(/\\/g, '/'));
  await wait("window.G && G.app && G.app.state === 'menu' && !document.getElementById('gate').classList.contains('hidden')", 120000);
  await page.eval("document.getElementById('gate').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); localStorage.setItem('gf_setup_x','1');");
  await page.eval("G.app.ui.setup.mode='quick'; G.app.ui.setup.track='city'; G.app.ui.setup.rivals=5; G.save.tut=1; G.app.ui.start()");
  await wait("G.app.race && G.app.race.phase === 'count'", 90000);
  await page.sleep(1200); await page.screenshot(path.join(ws, 'shots', 'ng_intro2.png'));
  await wait("G.app.race.phase === 'run'", 60000);
  await page.keyDown('KeyW'); await page.sleep(2600); await page.screenshot(path.join(ws, 'shots', 'ng_city.png')); await page.keyUp('KeyW');
  console.log('ERR', JSON.stringify(page.logs.filter((l) => /exception|error/i.test(l.type)).map((l) => l.text.slice(0, 160)).slice(0, 4)));
};
