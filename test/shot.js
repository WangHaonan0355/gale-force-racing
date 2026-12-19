// Generic screenshot: node cdp.js shot.js <page.html> "<query>" <out.png> [frames] [w] [h]
const path = require('path');
const ws = path.resolve(__dirname, '..');
module.exports = async function (page, args) {
  const [html, query, out, frames, w, h] = args;
  if (w) await page.setSize(+w, +h || 720);
  await page.goto('file:///' + path.join(ws, 'build', html).replace(/\\/g, '/') + '?' + (query || ''));
  const need = +(frames || 12);
  for (let i = 0; i < 80; i++) {
    if ((await page.eval('window.__frames || 0')) >= need) break;
    await page.sleep(250);
  }
  await page.screenshot(path.isAbsolute(out) ? out : path.join(ws, 'shots', out));
  console.log('shot', out, JSON.stringify(await page.eval('window.__info ? window.__info() : null')));
};
