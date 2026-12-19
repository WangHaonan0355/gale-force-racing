const path = require('path');
const ws = path.resolve(__dirname, '..');
module.exports = async function (page) {
  const wait = async (expr, ms) => { for (let i = 0; i < ms / 250; i++) { if (await page.eval('!!(' + expr + ')')) return true; await page.sleep(250); } return false; };
  await page.setSize(1280, 720);
  await page.goto('file:///' + path.join(ws, 'build', 'game.html').replace(/\\/g, '/'));
  console.log('menu', await wait("window.G && G.app && G.app.state === 'menu'", 120000));
  await page.eval("localStorage.clear(); G.save.car='night'; G.save.owned.night=true; G.save.skin={night:'blackgold'}; G.app.ui.goto('garage'); G.app.ui.gIdx = G.CARS.findIndex(c=>c.id==='night'); G.app.ui.renderGarage(true);");
  await page.sleep(2500); await page.screenshot(path.join(ws, 'shots', 'gt_garage.png'));
  await page.eval("G.app.ui.goto('menu'); G.app.ui.setup.mode='quick'; G.app.ui.setup.track='coast'; G.app.ui.setup.rivals=3; G.app.ui.start();");
  console.log('race', await wait("G.app.race && G.app.race.phase === 'run'", 90000));
  await page.keyDown('KeyW'); await page.sleep(3000); await page.screenshot(path.join(ws, 'shots', 'gt_race.png')); await page.keyUp('KeyW');
  console.log('state', await page.eval("JSON.stringify({ models: Object.keys(G.CAR_MODELS || {}), playerModel: G.app.race.player.vis.wheels.length, fps: Math.round(G.app.fpsN / Math.max(G.app.fpsAcc, .01)) })"));
  console.log('ERR', JSON.stringify(page.logs.filter((l) => /exception/i.test(l.type)).map((l) => l.text.slice(0, 200))));
};
