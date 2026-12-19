const path = require('path');
const ws = path.resolve(__dirname, '..');
module.exports = async function (page) {
  const wait = async (expr, ms) => { for (let i = 0; i < ms / 200; i++) { if (await page.eval('!!(' + expr + ')')) return true; await page.sleep(200); } return false; };
  await page.setSize(1280, 720);
  await page.goto('file:///' + path.join(ws, 'web', 'index.html').replace(/\\/g, '/'));
  await wait("window.G && G.app && G.app.state === 'menu' && !document.getElementById('gate').classList.contains('hidden')", 120000);
  await page.eval("document.getElementById('gate').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))");
  // 设置：手动挡 + 测试 UI 生成
  await page.eval("G.app.ui.goto('settings')"); await page.sleep(300);
  console.log('settings', await page.eval("JSON.stringify({ trans: !!document.querySelector('[data-act=\"trans\"][data-v=\"manual\"]'), assist: !!document.querySelector('[data-act=\"assist\"][data-v=\"2\"]'), abs: !!document.getElementById('s-abs'), esp: !!document.getElementById('s-esp') })"));
  await page.eval("document.querySelector('[data-act=\"trans\"][data-v=\"manual\"]').click(); document.getElementById('s-abs').click(); G.app.ui.goto('menu');");
  console.log('saved', await page.eval("JSON.stringify({ trans: G.save.settings.trans, abs: G.save.settings.abs, esp: G.save.settings.esp, bodyManual: document.body.classList.contains('manual') })"));
  // 开赛：手动挡，按 W 起步并换挡
  await page.eval("G.app.ui.setup.mode='quick'; G.app.ui.setup.track='stadium'; G.app.ui.setup.rivals=3; G.save.tut=1; G.app.ui.start()");
  await wait("G.app.race && G.app.race.phase === 'run'", 120000);
  await page.keyDown('KeyW'); await page.sleep(2500);
  let g1 = await page.eval("JSON.stringify({ gear: G.app.race.player.gear, rpm: Math.round(G.app.race.player.rpm), speed: Math.round(G.app.race.player.speed * 3.6) })");
  await page.keyDown('KeyE'); await page.sleep(150); await page.keyUp('KeyE'); await page.sleep(600);
  let g2 = await page.eval("JSON.stringify({ gear: G.app.race.player.gear, rpm: Math.round(G.app.race.player.rpm), speed: Math.round(G.app.race.player.speed * 3.6), manual: G.app.race.player.manual })");
  await page.keyUp('KeyW');
  console.log('drive', g1, g2);
  await page.screenshot(path.join(ws, 'shots', 'core_drive.png'));
  // 成长结算：模拟一场胜利
  console.log('prog', await page.eval("(() => { G.app.lastOpts = { mode: 'quick', diff: 1, career: 0 }; const r = { pos: 1, n: 4, coins: 0, lines: [], mode: 'quick', score: 1500, cp: 0, escape: false, elimWin: false }; G.app.progressAfterRace(r); return JSON.stringify({ rank: G.save.rank, rankDelta: r.rankDelta, daily: G.ensureDaily().tasks.map((t) => t.id + ':' + t.prog), career: G.save.career, careerMsg: r.careerMsg, taskMsg: r.taskMsg, coins: G.save.coins }); })()"));
  // 车手之路界面
  await page.eval("G.app.ui.goto('menu'); G.app.ui.goto('career');"); await page.sleep(500);
  await page.screenshot(path.join(ws, 'shots', 'core_career.png'));
  console.log('career rows', await page.eval("document.querySelectorAll('#career-list .mrow').length + '|' + document.getElementById('c-rank').textContent + '|' + document.getElementById('career-tasks').textContent.slice(0, 60)"));
  console.log('ERR', JSON.stringify(page.logs.filter((l) => /exception|error/i.test(l.type)).map((l) => l.text.slice(0, 200)).slice(0, 6)));
};
