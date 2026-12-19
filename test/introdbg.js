const path = require('path');
const ws = path.resolve(__dirname, '..');
module.exports = async function (page) {
  const wait = async (expr, ms) => { for (let i = 0; i < ms / 250; i++) { if (await page.eval('!!(' + expr + ')')) return true; await page.sleep(250); } return false; };
  await page.setSize(1280, 720);
  await page.goto('file:///' + path.join(ws, 'web', 'index.html').replace(/\\/g, '/'));
  await wait("window.G && G.app && G.app.state === 'menu' && !document.getElementById('gate').classList.contains('hidden')", 120000);
  await page.eval("document.getElementById('gate').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); G.app.ui.setup.mode='quick'; G.app.ui.setup.track='stadium'; G.app.ui.setup.rivals=2; G.save.tut=1; G.app.ui.start()");
  await wait("G.app.race && G.app.race.phase === 'count'", 90000);
  await page.sleep(600);
  console.log(await page.eval("JSON.stringify({ cls: document.getElementById('intro').className, title: document.getElementById('intro-title').textContent, kicker: document.getElementById('intro-kicker').textContent, badge: document.getElementById('intro-badge').textContent, op: getComputedStyle(document.getElementById('intro')).opacity, disp: getComputedStyle(document.getElementById('intro')).display, hud: document.getElementById('hud').className, rect: (() => { const r = document.getElementById('intro').getBoundingClientRect(); return [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)]; })() })"));
};
