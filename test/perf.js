const path = require('path');
const ws = path.resolve(__dirname, '..');
module.exports = async function (page, args) {
  const wait = async (expr, ms) => { for (let i = 0; i < ms / 250; i++) { if (await page.eval('!!(' + expr + ')')) return true; await page.sleep(250); } return false; };
  const fps = () => page.eval("new Promise((res) => { let n = 0; const t0 = performance.now(); (function f(){ n++; if (performance.now() - t0 < 2500) requestAnimationFrame(f); else res(+(n / 2.5).toFixed(1)); })(); })");
  await page.setSize(1280, 720);
  await page.goto('file:///' + path.join(ws, 'build', 'game.html').replace(/\\/g, '/'));
  console.log('menu', await wait("window.G && G.app && G.app.state === 'menu'", 90000));
  for (const tr of ['coast', 'forest', 'city']) {
    await page.eval("G.app.ui.goto('menu')"); await wait("G.app.state === 'menu'", 30000);
    await page.eval("G.app.ui.setup.mode='quick'; G.app.ui.setup.track='" + tr + "'; G.app.ui.setup.rivals=5; G.app.ui.start();");
    await wait("G.app.race && G.app.race.phase === 'run'", 60000);
    await page.eval("G.app.resScale = 1; G.app.resize(); G.app.post.setQuality(2); G.app.paused = true;");
    await page.sleep(400);
    const a = await fps();
    const info = await page.eval("JSON.stringify({calls: G.app.renderer.info.render.calls, tris: G.app.renderer.info.render.triangles})");
    await page.eval("G.app.post.setQuality(0)"); await page.sleep(200);
    const b = await fps();
    console.log(tr, 'post2', a, 'post0', b, info);
  }
};
