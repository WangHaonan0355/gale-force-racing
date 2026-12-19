const path = require('path');
const ws = path.resolve(__dirname, '..');
module.exports = async function (page) {
  const wait = async (expr, ms) => { for (let i = 0; i < ms / 200; i++) { if (await page.eval('!!(' + expr + ')')) return true; await page.sleep(200); } return false; };
  await page.setSize(1280, 720);
  await page.goto('file:///' + path.join(ws, 'web', 'index.html').replace(/\\/g, '/'));
  await wait("window.G && G.app && G.app.state === 'menu' && !document.getElementById('gate').classList.contains('hidden')", 120000);
  await page.eval("document.getElementById('gate').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); G.app.ui.goto('menu'); G.app.ui.setup.mode='quick'; G.app.ui.setup.track='coast'; G.app.ui.setup.rivals=1; G.app.ui.setup.laps=1; G.app.ui.setup.diff=1; G.save.tut=1; G.app.ui.start()");
  await wait("G.app.race && G.app.race.phase === 'run'", 120000);
  console.log('birdsMesh', await page.eval("(function(){var n=0; G.app.world.scene.traverse(function(o){if(o.isInstancedMesh && o.count>20 && o.count<60 && o.geometry.attributes.position.count===6) n=o.count}); return n})()"));
  await page.eval("G.app.resScale = 1; G.app.resize(); G.app.post.setQuality(2); if (G.app.paused) G.app.pause(false);");
  await page.keyDown('KeyW'); await page.sleep(1800); await page.screenshot(path.join(ws, 'shots', 'g16_coast.png')); await page.keyUp('KeyW');
  console.log('ERR', JSON.stringify(page.logs.filter((l) => /exception|error/i.test(l.type)).map((l) => l.text.slice(0, 140)).slice(0, 4)));
};
