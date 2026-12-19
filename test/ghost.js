const path = require('path');
const ws = path.resolve(__dirname, '..');
module.exports = async function (page, args) {
  const wait = async (expr, ms) => { for (let i = 0; i < ms / 250; i++) { if (await page.eval('!!(' + expr + ')')) return true; await page.sleep(250); } return false; };
  await page.setSize(1280, 720);
  await page.goto('file:///' + path.join(ws, 'build', 'game.html').replace(/\\/g, '/'));
  await wait("window.G && G.app && G.app.state === 'menu'", 60000);
  await page.eval("G.app.ui.setup.mode='time'; G.app.ui.setup.track='stadium'; G.app.ui.start();");
  await wait("G.app.race && G.app.race.phase === 'run'", 30000);
  // 让 AI 车手替玩家跑一圈，记录幽灵
  console.log('lap1:', await page.eval("(() => { const r = G.app.race, P = r.player; let k = 0; for (; k < 60 * 90; k++) { r.update(1 / 60, r.aiThink(P, 1 / 60)); if (P.t.lap > 1) break; } return JSON.stringify({frames: k, lap: P.t.lap, best: +P.t.bestLap.toFixed(0), rec: r.rec.length, saved: !!G.save.ghost.stadium, t: G.save.ghost.stadium && Math.round(G.save.ghost.stadium.t)}); })()"));
  console.log('lap2 ghost:', await page.eval("(() => { const r = G.app.race, P = r.player, g = r.ghost; for (let k = 0; k < 240; k++) r.update(1 / 60, r.aiThink(P, 1 / 60)); return JSON.stringify({ghost: !!g, visible: g && g.vis.root.visible, d: g && Math.round(Math.hypot(g.vis.root.position.x - P.x, g.vis.root.position.z - P.z))}); })()"));
  await page.sleep(300); await page.screenshot(path.join(ws, 'shots', 'g_ghost.png'));
  console.log('kb', await page.eval("JSON.stringify(Object.keys(G.save.ghost.stadium || {}).map((k) => k + ':' + (k === 'rec' ? G.save.ghost.stadium.rec.length : G.save.ghost.stadium[k])))"));
  // 金牌参考
  console.log('ref', await page.eval("Math.round(G.app.race.refLap()) + ' best ' + Math.round(G.app.race.player.t.bestLap)"));
  const errs = page.logs.filter((l) => l.type === 'exception' || /error/i.test(l.type));
  console.log('errors:', JSON.stringify(errs.map((l) => l.text.slice(0, 300))));
};
