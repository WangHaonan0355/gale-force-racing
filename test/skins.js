const path = require('path');
const ws = path.resolve(__dirname, '..');
module.exports = async function (page, args) {
  const shot = (n) => page.screenshot(path.join(ws, 'shots', 'sk_' + n + '.png'));
  const wait = async (expr, ms) => { for (let i = 0; i < ms / 250; i++) { if (await page.eval('!!(' + expr + ')')) return true; await page.sleep(250); } return false; };
  await page.setSize(1280, 720);
  await page.goto('file:///' + path.join(ws, 'build', 'game.html').replace(/\\/g, '/'));
  console.log('menu', await wait("window.G && G.app && G.app.state === 'menu'", 90000));
  await page.eval("localStorage.clear(); G.app.ui.goto('menu'); G.app.ui.renderMenu();");
  await page.eval("G.app.ui.goto('garage')"); await page.sleep(2200); await shot('garage_stock');
  console.log('chips', await page.eval("document.querySelectorAll('.chip.skin').length + ' skins, ' + document.querySelectorAll('.upg').length + ' upgrades, ' + document.querySelectorAll('.paint').length + ' paints'"));
  // 加钱买皮肤、升级
  await page.eval("G.save.coins = 99999; G.app.ui.renderGarage(false)");
  await page.eval("G.app.ui.act('skin', 'blackgold'); G.app.ui.act('upg', 'eng'); G.app.ui.act('upg', 'eng'); G.app.ui.act('upg', 'turbo'); G.app.ui.act('upg', 'tire'); G.app.ui.act('upg', 'susp'); G.app.ui.act('upg', 'nit'); G.app.ui.act('upg', 'nit'); G.app.ui.act('upg', 'nit')");
  await page.sleep(2200); await shot('garage_skin');
  console.log('save', await page.eval("JSON.stringify({coins: G.save.coins, skin: G.save.skin, upg: G.save.upg.gale, stats: G.carStats('gale')})"));
  await page.eval("G.app.ui.act('skin', 'neon')"); await page.sleep(1600); await shot('garage_neon');
  await page.eval("G.app.ui.goto('menu')"); await page.sleep(500);
  await page.eval("G.app.ui.setup.mode='quick'; G.app.ui.setup.track='coast'; G.app.ui.setup.rivals=5; G.app.ui.start();");
  console.log('race', await wait("G.app.race && G.app.race.phase === 'run'", 60000));
  await page.eval("G.app.resScale = 1; G.app.resize(); G.app.post.setQuality(2); G.app.paused = true;");
  await page.sleep(1200); await shot('race_skins');
  console.log('skinNames', await page.eval("JSON.stringify(G.app.race.cars.map((c) => c.name + ':' + (c.vis.skin ? c.vis.skin.id : '?')))"));
  console.log('ERR', JSON.stringify(page.logs.filter((l) => /exception/i.test(l.type)).map((l) => l.text.slice(0, 300))));
};
