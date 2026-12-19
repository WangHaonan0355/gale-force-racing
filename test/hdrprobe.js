const path = require('path');
const ws = path.resolve(__dirname, '..');
module.exports = async function (page, args) {
  await page.setSize(640, 360);
  await page.goto('file:///' + path.join(ws, 'build', 'game.html').replace(/\\/g, '/'));
  for (let i = 0; i < 240; i++) { if (await page.eval("!!(window.G && G.app)")) break; await page.sleep(250); }
  console.log('t1', await page.eval("new Promise((res) => { const t0 = performance.now(); const x = new XMLHttpRequest(); x.open('GET', 'assets/hdri/day.hdr', true); x.responseType = 'arraybuffer'; x.onload = () => res('xhr ok ' + x.response.byteLength + ' in ' + Math.round(performance.now() - t0)); x.onerror = () => res('xhr err'); x.ontimeout = () => res('xhr timeout'); x.send(); setTimeout(() => res('xhr stuck after 8s'), 8000); })"));
  console.log('t2', await page.eval("new Promise((res) => { const t0 = performance.now(); const x = new XMLHttpRequest(); x.open('GET', 'build/game.html', false); try { x.send(); res('sync ok ' + x.responseText.length + ' ' + Math.round(performance.now() - t0)); } catch (e) { res('sync err ' + e.message); } })"));
};
