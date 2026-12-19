const path = require('path');
const ws = path.resolve(__dirname, '..');
module.exports = async function (page, args) {
  const shot = (n) => page.screenshot(path.join(ws, 'shots', 'final_' + n + '.png'));
  const wait = async (expr, ms) => { for (let i = 0; i < ms / 250; i++) { if (await page.eval('!!(' + expr + ')')) return true; await page.sleep(250); } return false; };
  await page.setSize(1280, 720);
  await page.goto('file:///' + path.join(ws, 'build', 'game.html').replace(/\\/g, '/'));
  await wait("window.G && G.app && G.app.state === 'menu'", 90000);
  await page.eval("localStorage.clear(); G.save.coins = 60000; G.save.skins = { stock: true, blackgold: true, neon: true }; G.save.skin = { gale: 'neon' }; G.app.showPreview('gale', 0xe5383b, G.skinById('neon')); G.app.ui.renderMenu(); G.app.resScale = 1; G.app.resize(); G.app.post.setQuality(2)");
  await page.sleep(2500); await shot('menu');
  await page.eval("G.app.ui.goto('garage')"); await page.sleep(2600); await shot('garage');
  await page.eval("G.app.ui.goto('menu')"); await page.sleep(300);
  await page.eval("G.app.ui.setup.mode='quick'; G.app.ui.setup.track='coast'; G.app.ui.setup.rivals=5; G.app.ui.start();");
  await wait("G.app.race && G.app.race.phase === 'run'", 60000);
  await page.eval("G.app.resScale = 1; G.app.resize(); G.app.post.setQuality(2)");
  await page.keyDown('KeyW'); await page.sleep(3800); await shot('coast'); await page.keyUp('KeyW');
  await page.keyDown('KeyD'); await page.keyDown('Space'); await page.sleep(750); await shot('drift'); await page.keyUp('Space'); await page.keyUp('KeyD');
  // 锦标赛流程
  await page.eval("G.app.ui.goto('menu')"); await wait("G.app.state === 'menu'", 30000);
  await page.eval("G.app.ui.setup.mode='champ'; G.app.ui.setup.cup='c1'; G.app.ui.renderMenu(); G.app.ui.start();");
  await wait("G.app.state === 'race' && G.app.race && G.app.race.mode === 'champ'", 60000);
  console.log('champ', await page.eval("(() => { const r = G.app.race; const I = { throttle: 0.7, brake: 0, steer: 0, hand: 0, nitro: 0 }; for (let k = 0; k < 30; k++) r.update(1 / 60, I); r.player.t.lap = r.laps; r.player.t.gate = 5; r.player.t.dist += 400; r.ranks(); r.onPlayerFinish(); return JSON.stringify({ track: r.world.def.id, pos: r.result.pos, title: r.result.title }); })()"));
  await page.sleep(1900);
  await page.eval("document.querySelector('[data-act=res][data-v=standings]').click()"); await page.sleep(400); await shot('standings');
  console.log('standings', await page.eval("G.app.ui.view + ' stars ' + G.save.stars"));
  console.log('ERR', JSON.stringify(page.logs.filter((l) => /exception/i.test(l.type)).map((l) => l.text.slice(0, 200))));
};
