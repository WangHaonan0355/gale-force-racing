const path = require('path');
const ws = path.resolve(__dirname, '..');
module.exports = async function (page) {
  const wait = async (expr, ms) => { for (let i = 0; i < ms / 200; i++) { if (await page.eval('!!(' + expr + ')')) return true; await page.sleep(200); } return false; };
  await page.goto('file:///' + path.join(ws, 'web', 'index.html').replace(/\\/g, '/'));
  await wait("window.G && G.app && G.app.state === 'menu' && !document.getElementById('gate').classList.contains('hidden')", 120000);
  await page.eval("document.getElementById('gate').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); G.app.ui.goto('menu'); G.app.ui.setup.mode='quick'; G.app.ui.setup.track='city'; G.app.ui.setup.rivals=1; G.app.ui.setup.laps=1; G.app.ui.setup.diff=1; G.save.tut=1; G.app.ui.start()");
  await wait("G.app.race && G.app.race.phase === 'run'", 120000);
  console.log('dbg', await page.eval("(function(){var w=G.app.world; var r={sd:!!w.sunDir, td:(w.track.def||{}).time, df:(w.def||{}).time, tx:typeof TX.flare, sceneHas:!!w.scene.getObjectByName('sunflare'), n:w.scene.children.length}; try{r.sdv=[w.sunDir.x,w.sunDir.y,w.sunDir.z];}catch(e){r.e=String(e)} return JSON.stringify(r);})()"));
  console.log('flareTry', await page.eval("(function(){try{var t=TX.flare(); return 'ok '+t.image.width}catch(e){return 'err '+e.message}})()"));
  console.log('LOGS', JSON.stringify(page.logs.filter((l) => /flare|error/i.test(l.text)).map((l) => l.text.slice(0, 160)).slice(0, 4)));
};
