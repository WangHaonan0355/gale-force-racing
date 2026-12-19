const path = require('path');
const ws = path.resolve(__dirname, '..');
module.exports = async function (page) {
  const wait = async (expr, ms) => { for (let i = 0; i < ms / 200; i++) { if (await page.eval('!!(' + expr + ')')) return true; await page.sleep(200); } return false; };
  const errs = () => page.logs.filter((l) => /exception|error/i.test(l.type)).map((l) => l.text.slice(0, 200));
  await page.setSize(1280, 720);
  await page.goto('file:///' + path.join(ws, 'web', 'index.html').replace(/\\/g, '/'));
  await wait("window.G && G.app && G.app.state === 'menu' && !document.getElementById('gate').classList.contains('hidden')", 120000);
  await page.eval("document.getElementById('gate').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); localStorage.clear(); G.save.tut = 1;");
  // 1) 设置项
  await page.eval("G.app.ui.goto('settings')"); await page.sleep(200);
  await page.eval("document.querySelector('[data-act=\"trans\"][data-v=\"manual\"]').click(); document.querySelector('[data-act=\"assist\"][data-v=\"2\"]').click(); document.getElementById('s-abs').click(); document.getElementById('s-esp').click(); document.getElementById('s-shake').click();");
  console.log('settings', await page.eval("JSON.stringify({ t: G.save.settings.trans, a: G.save.settings.assist, abs: G.save.settings.abs, esp: G.save.settings.esp, shake: G.save.settings.shake, body: document.body.classList.contains('manual'), on: document.getElementById('s-abs').classList.contains('on') })"));
  await page.eval("document.querySelector('[data-act=\"trans\"][data-v=\"auto\"]').click(); G.app.ui.goto('menu');");
  // 2) 车库逐车预览
  await page.eval("G.app.ui.goto('garage')");
  let gok = 0, gbad = '';
  for (const id of await page.eval("JSON.stringify(G.CARS.map((c) => c.id))") && JSON.parse(await page.eval("JSON.stringify(G.CARS.map((c) => c.id))"))) {
    await page.eval("G.app.ui.gIdx = G.CARS.findIndex((c) => c.id === '" + id + "'); G.app.ui.renderGarage(true);");
    await page.sleep(120);
    const ok = await page.eval("!!(G.app.preview && G.app.preview.vis && G.app.preview.vis.root.parent)");
    if (ok) gok++; else gbad += id + ',';
  }
  console.log('garage', gok, 'bad:', gbad || 'none');
  // 3) 车手之路 / 对决 / 生涯启动
  await page.eval("G.app.ui.goto('menu'); G.app.ui.goto('career');"); await page.sleep(200);
  console.log('career', await page.eval("document.querySelectorAll('#career-list .mrow').length + '|' + (!!document.querySelector('[data-act=\"duel\"]')) + '|' + (!!document.querySelector('[data-act=\"taskclaim\"]'))"));
  await page.eval("document.querySelector('[data-act=\"career\"]:not([disabled])').click()");
  console.log('careerStart', await wait("G.app.race && G.app.state === 'race'", 60000), await page.eval("G.app.lastOpts && G.app.lastOpts.career"));
  await page.keyDown('KeyW'); await page.sleep(1200); await page.keyUp('KeyW');
  // 4) 七条赛道 quick 逐条
  for (const tr of ['stadium', 'coast', 'forest', 'city', 'canyon', 'snow', 'volcano']) {
    await page.eval("G.app.startRace({ mode: 'quick', track: '" + tr + "', laps: 1, rivals: 2, diff: 1 })");
    const ok = await wait("G.app.race && G.app.race.phase === 'run'", 90000);
    await page.keyDown('KeyW'); await page.sleep(800); await page.keyUp('KeyW');
    console.log(tr, ok ? 'run' : 'FAIL', await page.eval("JSON.stringify({ fps: Math.round(G.app.fpsN / Math.max(G.app.fpsAcc, .01)), cars: G.app.race.cars.map((c) => c.def.id).join('/') })"));
  }
  console.log('ERR', JSON.stringify(errs().slice(0, 8)));
};
