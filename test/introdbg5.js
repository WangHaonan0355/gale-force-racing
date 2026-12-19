const path = require('path');
const ws = path.resolve(__dirname, '..');
module.exports = async function (page) {
  const wait = async (expr, ms) => { for (let i = 0; i < ms / 200; i++) { if (await page.eval('!!(' + expr + ')')) return true; await page.sleep(200); } return false; };
  await page.setSize(1280, 720);
  await page.goto('file:///' + path.join(ws, 'build', 'game.html').replace(/\\/g, '/'));
  await wait("window.G && G.app && G.app.state === 'menu' && !document.getElementById('gate').classList.contains('hidden')", 120000);
  await page.eval("document.getElementById('gate').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); G.app.ui.setup.mode='quick'; G.app.ui.setup.track='stadium'; G.app.ui.setup.rivals=2; G.save.tut=1; G.app.ui.start()");
  await wait("G.app.race", 60000);
  await page.sleep(2500);
  console.log('LOG', JSON.stringify(page.logs.filter((l) => /SHOWINTRO|GOEV/.test(l.text)).map((l) => l.text)));
  console.log('CLS', await page.eval("document.getElementById('intro').className + '|' + Math.round(G.app.race.count * 10) / 10 + '|' + G.app.race.phase"));
};
