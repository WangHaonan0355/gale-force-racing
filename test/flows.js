// Championship flow, time-trial ghost, keyboard nav, pause. node cdp.js flows.js
const path = require('path');
const ws = path.resolve(__dirname, '..');
module.exports = async function (page, args) {
  const shot = (n) => page.screenshot(path.join(ws, 'shots', 'g_' + n + '.png'));
  const wait = async (expr, ms) => { for (let i = 0; i < ms / 250; i++) { if (await page.eval('!!(' + expr + ')')) return true; await page.sleep(250); } return false; };
  await page.setSize(1280, 720);
  await page.goto('file:///' + path.join(ws, 'build', 'game.html').replace(/\\/g, '/'));
  await wait("window.G && G.app && G.app.state === 'menu'", 60000);
  await page.eval("localStorage.clear(); G.app.ui.renderMenu()"); await page.sleep(300);
  // 键盘导航：下 → 选中第二个模式
  await page.tap('ArrowDown'); await page.sleep(200);
  console.log('kbd mode:', await page.eval("G.app.ui.setup.mode"));
  // 暂停 / 恢复
  await page.eval("G.app.ui.setup.mode='quick'; G.app.ui.setup.track='stadium'; G.app.ui.start();");
  await wait("G.app.race && G.app.race.phase === 'run'", 30000);
  await page.tap('Escape'); await page.sleep(400);
  console.log('paused:', await page.eval("G.app.paused + ' view=' + G.app.ui.view")); await shot('pause');
  await page.tap('Escape'); await page.sleep(400);
  console.log('resumed:', await page.eval("!G.app.paused"));
  await page.eval("G.app.ui.goto('menu')"); await wait("G.app.state === 'menu'", 20000);
  // 锦标赛：连跑三站（直接判完赛）
  await page.eval("G.app.ui.setup.mode='champ'; G.app.ui.setup.cup='c1'; G.app.ui.renderMenu(); G.app.ui.start();");
  for (let leg = 0; leg < 3; leg++) {
    await wait("G.app.state === 'race' && G.app.race && G.app.race.mode === 'champ'", 60000);
    const info = await page.eval("(() => { const r = G.app.race; const I = { throttle: 0.7, brake: 0, steer: 0, hand: 0, nitro: 0 }; for (let k = 0; k < 30; k++) r.update(1 / 60, I); r.player.t.lap = r.laps; r.player.t.gate = 5; r.player.t.dist += 400; r.ranks(); r.onPlayerFinish(); return JSON.stringify({track: r.world.def.id, pos: r.result.pos, coins: r.result.coins, pts: r.result.points}); })()");
    await page.sleep(1900);
    if (leg === 0) await shot('result_champ');
    await page.eval("document.querySelector('[data-act=res][data-v=standings]').click()"); await page.sleep(300);
    if (leg === 1) await shot('standings');
    console.log('leg', leg, info, await page.eval("JSON.stringify({view: G.app.ui.view, stage: G.save.cups.c1.stage, pts: G.save.cups.c1.pt ? 'x' : G.save.cups.c1.pts})"));
    await page.eval("document.querySelector('#st-btns [data-act=res]').click()");
  }
  await wait("G.app.state === 'menu'", 30000); await page.sleep(500);
  console.log('cup:', await page.eval("JSON.stringify({won: G.save.cups.c1.won, coins: G.save.coins, view: G.app.ui.view, c2open: (() => { const won = Object.values(G.save.cups).filter((c) => c.won).length; return won >= G.CUPS[1].need; })()})"));
  // 计时赛：跑完一圈，验证幽灵
  await page.eval("G.app.ui.setup.mode='time'; G.app.ui.setup.track='stadium'; G.app.ui.start();");
  await wait("G.app.race && G.app.race.phase === 'run'", 30000);
  console.log('ghost:', await page.eval("(() => { const r = G.app.race, I = { throttle: 0.8, brake: 0, steer: 0, hand: 0, nitro: 0 }; for (let k = 0; k < 600; k++) { r.update(1 / 60, I); if (k % 7 === 0) { /* 让车手辅助转向 */ } } const P = r.player; const before = { lap: P.t.lap, best: P.t.bestLap, rec: r.rec.length, ghost: !!r.ghost, saved: !!G.save.ghost.stadium }; r.onPlayerLap(41000, 1); r.ruleTime(0.016); const g = r.ghost; return JSON.stringify(Object.assign(before, { lapAfter: P.t.lap, ghostNow: !!g, ghostVisible: g && g.vis.root.visible, newGhost: r.newGhost })); })()"));
  await page.sleep(500); await shot('ghost');
  const errs = page.logs.filter((l) => l.type === 'exception' || /error/i.test(l.type));
  console.log('errors:', JSON.stringify(errs.map((l) => l.text.slice(0, 300))));
};
