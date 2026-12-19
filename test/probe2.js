const path = require('path');
const ws = path.resolve(__dirname, '..');
module.exports = async function (page) {
  await page.setSize(640, 360);
  await page.goto('file:///' + path.join(ws, '_single_test', '疾风赛车.html').replace(/\\/g, '/'));
  for (let i = 0; i < 240; i++) { if (await page.eval("!!(window.G && G.app && G.app.state === 'menu')")) break; await page.sleep(250); }
  console.log(await page.eval("JSON.stringify(Array.from(document.querySelectorAll('script[type=\"application/octet-stream\"]')).map((s) => s.id + ':' + s.textContent.length))"));
};
