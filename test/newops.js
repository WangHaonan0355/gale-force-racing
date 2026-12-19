const path = require('path');
const fs = require('fs');
const ws = path.resolve(__dirname, '..');
module.exports = async function (page) {
  const wait = async (expr, ms) => { for (let i = 0; i < ms / 250; i++) { if (await page.eval('!!(' + expr + ')')) return true; await page.sleep(250); } return false; };
  await page.setSize(1280, 720);
  await page.goto('file:///' + path.join(ws, 'web', 'index.html').replace(/\\/g, '/'));
  console.log('menu', await wait("window.G && G.app && G.app.state === 'menu' && !document.getElementById('gate').classList.contains('hidden')", 120000));
  await page.sleep(600); await page.screenshot(path.join(ws, 'shots', 'ng_gate.png'));
  await page.eval("document.getElementById('gate').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))");
  await page.sleep(300);
  console.log('gateHidden', await page.eval("document.getElementById('gate').classList.contains('hidden')"));
  // 车库海报
  await page.eval("G.app.ui.goto('garage')"); await page.sleep(1500);
  await page.eval("G.app.makePoster()");
  console.log('poster', await wait("!document.getElementById('poster').classList.contains('hidden')", 8000));
  const src = await page.eval("document.getElementById('poster-img').src");
  fs.writeFileSync(path.join(ws, 'shots', 'ng_poster.png'), Buffer.from(src.split(',')[1], 'base64'));
  await page.screenshot(path.join(ws, 'shots', 'ng_poster_ui.png'));
  await page.eval("document.getElementById('poster-close').click()"); await page.sleep(300);
  // 开赛：引导 + 入场字幕 + 发车镜头
  await page.eval("G.app.ui.goto('menu'); G.app.ui.setup.mode='quick'; G.app.ui.setup.track='coast'; G.app.ui.setup.rivals=3; G.app.ui.start()");
  console.log('count', await wait("G.app.race && G.app.race.phase === 'count'", 90000));
  await page.sleep(900); await page.screenshot(path.join(ws, 'shots', 'ng_intro_tut.png'));
  await page.eval("document.getElementById('tut-ok').click()"); await page.sleep(400);
  await page.screenshot(path.join(ws, 'shots', 'ng_intro.png'));
  console.log('run', await wait("G.app.race.phase === 'run'", 60000));
  await page.eval("G.app.resScale = 1; G.app.resize(); G.app.post.setQuality(2)");
  await page.keyDown('KeyW'); await page.sleep(3200); await page.screenshot(path.join(ws, 'shots', 'ng_race.png')); await page.keyUp('KeyW');
  console.log('state', await page.eval("JSON.stringify({ tut: G.save.tut, introShown: document.getElementById('intro').classList.contains('show'), gateHidden: document.getElementById('gate').classList.contains('hidden'), fps: Math.round(G.app.fpsN / Math.max(G.app.fpsAcc, .01)) })"));
  console.log('ERR', JSON.stringify(page.logs.filter((l) => /exception|error/i.test(l.type)).map((l) => l.text.slice(0, 160)).slice(0, 5)));
};

