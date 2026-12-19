const path = require('path');
const ws = path.resolve(__dirname, '..');
module.exports = async function (page) {
  const wait = async (expr, ms) => { for (let i = 0; i < ms / 250; i++) { if (await page.eval('!!(' + expr + ')')) return true; await page.sleep(250); } return false; };
  await page.setSize(1280, 720);
  await page.goto('file:///' + path.join(ws, '疾风赛车.html').replace(/\\/g, '/'));
  console.log('menu', await wait("window.G && G.app && G.app.state === 'menu'", 120000));
  await page.eval("localStorage.clear(); G.save.car='valkyrie'; G.save.owned.valkyrie=true; G.save.skin={valkyrie:'neon'}; G.app.ui.setup.mode='quick'; G.app.ui.setup.track='coast'; G.app.ui.setup.rivals=4;");
  await page.eval("G.app.ui.start()");
  console.log('race', await wait("G.app.race && G.app.race.phase === 'run'", 90000));
  await page.eval("G.app.resScale = 1; G.app.resize(); G.app.post.setQuality(2)");
  await page.keyDown('KeyW'); await page.sleep(2800); await page.keyDown('ShiftLeft'); await page.sleep(1300);
  await page.screenshot(path.join(ws, 'shots', 'final_speed.png')); await page.keyUp('ShiftLeft'); await page.keyUp('KeyW');
  console.log('state', await page.eval("JSON.stringify({ fps: Math.round(G.app.fpsN / Math.max(G.app.fpsAcc, .01)), boost: G.app.race.player.boosting, model: G.app.race.player.vis.wheels.length === 0 })"));
  console.log('ERR', JSON.stringify(page.logs.filter((l) => /exception|error/i.test(l.type)).map((l) => l.text.slice(0, 130)).slice(0, 5)));
};
