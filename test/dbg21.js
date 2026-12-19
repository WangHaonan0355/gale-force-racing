const path = require('path');
const ws = path.resolve(__dirname, '..');
module.exports = async function (page) {
  const wait = async (expr, ms) => { for (let i = 0; i < ms / 200; i++) { if (await page.eval('!!(' + expr + ')')) return true; await page.sleep(200); } return false; };
  await page.goto('file:///' + path.join(ws, 'web', 'index.html').replace(/\\/g, '/'));
  await wait("window.G && G.app && G.app.state === 'menu' && !document.getElementById('gate').classList.contains('hidden')", 120000);
  await page.eval("document.getElementById('gate').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); G.app.ui.goto('menu'); G.app.ui.setup.mode='quick'; G.app.ui.setup.track='canyon'; G.app.ui.setup.rivals=1; G.app.ui.setup.laps=1; G.app.ui.setup.diff=1; G.save.tut=1; G.app.ui.start()");
  await wait("G.app.race && G.app.race.phase === 'run'", 120000);
  console.log('dbg', await page.eval("(function(){var w=G.app.world, tr=w.track, n=tr.n; var t=0,b=0; for(var i=0;i<n;i++){if(tr.tunnel[i])t++;if(tr.bridge[i])b++;} return JSON.stringify({n:n,tunnel:t,bridge:b, biome:w.def.biome, names:w.scene.children.map(function(c){return c.name}).filter(function(x){return x}).slice(0,40)});})()"));
};
