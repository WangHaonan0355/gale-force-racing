const path = require('path');
const ws = path.resolve(__dirname, '..');
module.exports = async function (page) {
  const wait = async (expr, ms) => { for (let i = 0; i < ms / 200; i++) { if (await page.eval('!!(' + expr + ')')) return true; await page.sleep(200); } return false; };
  await page.setSize(1280, 720);
  await page.goto('file:///' + path.join(ws, 'web', 'index.html').replace(/\\/g, '/'));
  await wait("window.G && G.app && G.app.state === 'menu' && !document.getElementById('gate').classList.contains('hidden')", 120000);
  await page.eval("document.getElementById('gate').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); G.app.ui.setup.mode='quick'; G.app.ui.setup.track='stadium'; G.app.ui.setup.rivals=2; G.save.tut=1; G.app.ui.start()");
  await wait("G.app.race", 60000);
  await page.sleep(700);
  console.log(await page.eval("JSON.stringify({ cls: document.getElementById('intro').className, op: getComputedStyle(document.getElementById('intro')).opacity, trOp: getComputedStyle(document.getElementById('intro-title')).opacity, trCol: getComputedStyle(document.getElementById('intro-title')).color, trFs: getComputedStyle(document.getElementById('intro-title')).fontSize, trText: document.getElementById('intro-title').textContent, z: getComputedStyle(document.getElementById('intro')).zIndex, pos: getComputedStyle(document.getElementById('intro')).position, vis: getComputedStyle(document.getElementById('intro')).visibility, ov: getComputedStyle(document.getElementById('hud')).overflow })"));
  await page.eval("const i = document.getElementById('intro'); i.style.opacity = '1'; i.style.transform = 'none'; i.style.zIndex = 9;");
  await page.sleep(300); await page.screenshot(path.join(ws, 'shots', 'intro_force.png'));
};
