const path = require('path');
const ws = path.resolve(__dirname, '..');
module.exports = async function (page, args) {
  const wait = async (expr, ms) => { for (let i = 0; i < ms / 250; i++) { if (await page.eval('!!(' + expr + ')')) return true; await page.sleep(250); } return false; };
  await page.setSize(1280, 720);
  await page.goto('file:///' + path.join(ws, 'build', 'game.html').replace(/\\/g, '/'));
  await wait("window.G && G.app && G.app.state === 'menu'", 90000);
  await page.eval("G.app.ui.setup.mode='quick'; G.app.ui.setup.track='coast'; G.app.ui.setup.rivals=3; G.app.ui.start();");
  await wait("G.app.race && G.app.race.phase === 'run'", 60000);
  await page.keyDown('KeyW'); await page.sleep(4500);
  await page.screenshot(path.join(ws, 'shots', 'real1.png'));
  console.log('state', await page.eval("JSON.stringify({fps: Math.round(G.app.fpsN / Math.max(G.app.fpsAcc, 0.01)), hdr: !!(G.app.world && G.app.world.hdrTex), bg: !!(G.app.world && G.app.world.scene.background)})"));
  console.log('ERR', JSON.stringify(page.logs.filter((l) => /exception|error/i.test(l.type)).map((l) => l.text.slice(0, 300))));
};
