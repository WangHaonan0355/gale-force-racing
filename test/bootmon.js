const path = require('path');
const ws = path.resolve(__dirname, '..');
module.exports = async function (page) {
  await page.setSize(1280, 720);
  const t0 = Date.now();
  await page.goto('file:///' + path.join(ws, 'web', 'index.html').replace(/\\/g, '/'));
  console.log('goto done in', Date.now() - t0);
  for (let i = 0; i < 60; i++) {
    const s = await page.eval("JSON.stringify({ now: Math.round(performance.now()), st: (window.G && G.app) ? G.app.state : 'noapp', tip: (document.getElementById('boot-tip') || {}).textContent, gate: !document.getElementById('gate').classList.contains('hidden'), loading: document.getElementById('loading').classList.contains('on') })");
    console.log('t', Date.now() - t0, s);
    if (s.includes('"st":"menu"') && s.includes('"gate":true')) break;
    await page.sleep(1000);
  }
};
