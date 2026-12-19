const path = require('path');
const ws = path.resolve(__dirname, '..');
module.exports = async function (page, args) {
  const shot = (n) => page.screenshot(path.join(ws, 'shots', 'b_' + n + '.png'));
  const wait = async (expr, ms) => { for (let i = 0; i < ms / 250; i++) { if (await page.eval('!!(' + expr + ')')) return true; await page.sleep(250); } return false; };
  await page.setSize(1280, 720);
  await page.goto('file:///' + path.join(ws, 'build', 'game.html').replace(/\\/g, '/'));
  await wait("window.G && G.app && G.app.state === 'menu'", 90000);
  await page.eval("G.app.ui.setup.mode='quick'; G.app.ui.setup.track='coast'; G.app.ui.setup.rivals=5; G.app.ui.start();");
  await wait("G.app.race && G.app.race.phase === 'run'", 60000);
  await page.eval("G.app.resScale = 1; G.app.resize(); G.app.post.setQuality(1)");
  await page.keyDown('KeyW'); await page.sleep(4000);
  console.log(await page.eval("JSON.stringify({fxN: G.app.fx.n, spark: G.app.fx.sn, cars: G.app.race.cars.map((c) => ({n: c.name, surf: c.surf, dr: c.drifting, br: +c.inp.brake.toFixed(2), v: Math.round(c.speed), lat: +c.lat.toFixed(1)})), fog: G.app.world.scene.fog ? [G.app.world.scene.fog.near, G.app.world.scene.fog.far, G.app.world.scene.fog.color.getHexString()] : null})"));
  await page.eval("G.app.fx.points.visible = false"); await page.sleep(400); await shot('nofx');
  await page.eval("G.app.fx.points.visible = true; G.app.fx.marks.visible = false"); await page.sleep(300); await shot('nomarks');
  await page.eval("G.app.fx.points.visible = true; G.app.fx.marks.visible = true; G.app.world.scene.getObjectByName('terrain').visible = false"); await page.sleep(300); await shot('noterr');
  await page.keyUp('KeyW');
};
