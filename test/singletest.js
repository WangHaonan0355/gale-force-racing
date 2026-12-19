const path = require('path');
const ws = path.resolve(__dirname, '..');
module.exports = async function (page) {
  const wait = async (expr, ms) => { for (let i = 0; i < ms / 250; i++) { if (await page.eval('!!(' + expr + ')')) return true; await page.sleep(250); } return false; };
  await page.setSize(1280, 720);
  const t0 = Date.now();
  await page.goto('file:///' + path.join(ws, '_single_test', '疾风赛车.html').replace(/\\/g, '/'), 180000);
  console.log('menu', await wait("window.G && G.app && G.app.state === 'menu'", 180000), 'ms', Date.now() - t0);
  await page.eval("localStorage.clear(); G.save.car='night'; G.save.owned.night=true; G.save.skin={night:'blackgold'}; G.app.ui.setup.mode='quick'; G.app.ui.setup.track='coast'; G.app.ui.setup.rivals=3; G.app.ui.start()");
  console.log('race', await wait("G.app.race && G.app.race.phase === 'run'", 120000));
  await page.eval("G.app.resScale = 1; G.app.resize(); G.app.post.setQuality(2)");
  await page.keyDown('KeyW'); await page.sleep(3000); await page.screenshot(path.join(ws, 'shots', 'single_race.png')); await page.keyUp('KeyW');
  console.log('state', await page.eval("JSON.stringify({ hdr: !!G.app.world.hdrTex, model: !!(G.CAR_MODELS && G.CAR_MODELS.super), texLoaded: Object.values(G.A._tex).filter((t) => t.image).length, texTotal: Object.keys(G.A._tex).length, music: (G.app.audio.musicEl && G.app.audio.musicEl.src.slice(0, 5)) || 'none', fps: Math.round(G.app.fpsN / Math.max(G.app.fpsAcc, .01)), rawLeft: Object.keys(G.A._raw || {}).length })"));
  const errs = page.logs.filter((l) => /exception|error/i.test(l.type)).map((l) => l.text.slice(0, 140));
  console.log('ERR', JSON.stringify(errs.slice(0, 6)));
};
