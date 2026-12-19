const path = require('path');
const ws = path.resolve(__dirname, '..');
module.exports = async function (page, args) {
  const wait = async (expr, ms) => { for (let i = 0; i < ms / 250; i++) { if (await page.eval('!!(' + expr + ')')) return true; await page.sleep(250); } return false; };
  await page.goto('file:///' + path.join(ws, 'build', 'game.html').replace(/\\/g, '/'));
  await wait("window.G && G.app && G.app.state === 'menu'", 60000);
  await page.send('Emulation.setDeviceMetricsOverride', { width: 844, height: 390, deviceScaleFactor: 2, mobile: false });
  await page.eval("G.app.resize()"); await page.sleep(2500); await page.screenshot(path.join(ws, 'shots', 'f_small_menu.png'));
  await page.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: false });
  await page.eval("G.app.resize()"); await page.sleep(1500); await page.screenshot(path.join(ws, 'shots', 'f_phone_menu.png'));
  await page.eval("document.querySelector('[data-act=start]').scrollIntoView(); document.querySelector('[data-act=start]').click()");
  console.log('race', await wait("G.app.race && G.app.race.phase === 'run'", 40000));
  console.log(JSON.stringify(page.logs.filter((l) => l.type === 'exception').map((l) => l.text.slice(0, 200))));
};
