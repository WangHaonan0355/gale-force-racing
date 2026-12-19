const path = require('path');
const ws = path.resolve(__dirname, '..');
module.exports = async function (page) {
  const wait = async (expr, ms) => { for (let i = 0; i < ms / 200; i++) { if (await page.eval('!!(' + expr + ')')) return true; await page.sleep(200); } return false; };
  await page.setSize(1280, 720);
  await page.goto('file:///' + path.join(ws, 'build', 'game.html').replace(/\\/g, '/'));
  console.log('menu', await wait("window.G && G.app && G.app.state === 'menu'", 120000));
  await page.eval("document.getElementById('gate').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); localStorage.clear(); G.save.car='gale'; G.app.ui.goto('garage');");
  await page.sleep(2200); await page.screenshot(path.join(ws, 'shots', 'concept_garage.png'));
  console.log('state', await page.eval("JSON.stringify({ tpls: Object.keys(G.CAR_MODELS || {}), wheels: G.app.preview && G.app.preview.vis.wheels.length, dims: G.app.preview && G.app.preview.vis.dims, hidden: G.app.preview && !G.app.preview.vis.root.visible })"));
  await page.eval("G.app.ui.gIdx = G.CARS.findIndex((c) => c.id === 'blaze'); G.app.ui.renderGarage(true);"); await page.sleep(1800);
  await page.screenshot(path.join(ws, 'shots', 'concept_blaze.png'));
  await page.eval("G.app.ui.gIdx = G.CARS.findIndex((c) => c.id === 'night'); G.app.ui.renderGarage(true);"); await page.sleep(1800);
  await page.screenshot(path.join(ws, 'shots', 'ferrari_check.png'));
  console.log('ERR', JSON.stringify(page.logs.filter((l) => /exception|error/i.test(l.type)).map((l) => l.text.slice(0, 160)).slice(0, 5)));
};
