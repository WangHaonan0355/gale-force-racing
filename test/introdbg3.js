const path = require('path');
const ws = path.resolve(__dirname, '..');
module.exports = async function (page) {
  const wait = async (expr, ms) => { for (let i = 0; i < ms / 200; i++) { if (await page.eval('!!(' + expr + ')')) return true; await page.sleep(200); } return false; };
  await page.setSize(1280, 720);
  await page.goto('file:///' + path.join(ws, 'web', 'index.html').replace(/\\/g, '/'));
  await wait("window.G && G.app && G.app.state === 'menu' && !document.getElementById('gate').classList.contains('hidden')", 120000);
  await page.eval("document.getElementById('gate').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))");
  await page.eval("(() => { const ib = document.getElementById('intro'); window.__mo = []; new MutationObserver((ms) => { for (const m of ms) window.__mo.push(m.attributeName + '=' + m.target.className + '@' + Math.round(performance.now())); }).observe(ib, { attributes: true }); window.__origAdd = () => {}; })()");
  await page.eval("G.app.ui.setup.mode='quick'; G.app.ui.setup.track='stadium'; G.app.ui.setup.rivals=2; G.save.tut=1; G.app.ui.start()");
  await wait("G.app.race", 60000);
  await page.sleep(900);
  console.log(await page.eval("JSON.stringify({ mo: window.__mo, cls: document.getElementById('intro').className, op: getComputedStyle(document.getElementById('intro')).opacity, style: document.getElementById('intro').getAttribute('style') })"));
};
