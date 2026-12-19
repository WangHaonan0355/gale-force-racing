const path = require('path');
const ws = path.resolve(__dirname, '..');
module.exports = async function (page) {
  const wait = async (expr, ms) => { for (let i = 0; i < ms / 250; i++) { if (await page.eval('!!(' + expr + ')')) return true; await page.sleep(250); } return false; };
  await page.setSize(1280, 720);
  await page.goto('file:///' + path.join(ws, 'build', 'game.html').replace(/\\/g, '/'));
  console.log('menu', await wait("window.G && G.app && G.app.state === 'menu'", 120000));
  await page.eval("localStorage.clear(); G.save.car='night'; G.save.owned.night=true; G.app.ui.setup.mode='quick'; G.app.ui.setup.track='stadium'; G.app.ui.setup.rivals=2;");
  console.log('start eval...', Date.now());
  await page.eval("G.app.ui.start()");
  console.log('start returned', Date.now());
  console.log('race', await wait("G.app.race && G.app.race.phase === 'run'", 60000), Date.now());
  console.log('cars', await page.eval("JSON.stringify(G.app.race && G.app.race.cars.map((c) => c.def.id + ':' + (c.vis.dims ? 'ok' : 'none') + ':' + (c.vis.wheels ? c.vis.wheels.length : -1)))"), Date.now());
  console.log('ERR', JSON.stringify(page.logs.filter((l) => /exception|error/i.test(l.type)).map((l) => l.text.slice(0, 200))));
};
