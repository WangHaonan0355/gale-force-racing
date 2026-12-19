// TEMP (agent-2): batch screenshots of test_post.html — node cdp.js postshots.js <w> <h> "name|query" ...
const path = require('path');
const fs = require('fs');
const ws = path.resolve(__dirname, '..');
module.exports = async function (page, args) {
  const [w, h] = args, base = 'file:///' + path.join(ws, 'build', 'test_post.html').replace(/\\/g, '/');
  await page.setSize(+w, +h);
  for (const spec of args.slice(2)) {
    const i = spec.indexOf('|'), name = spec.slice(0, i), q = spec.slice(i + 1);
    await page.goto(base + '?' + q);
    for (let k = 0; k < 160; k++) { if ((await page.eval('window.__frames || 0')) >= 40) break; await page.sleep(250); }
    await page.screenshot(path.join(ws, 'shots', name + '.png'));
    console.log('shot', name, JSON.stringify(await page.eval('window.__info ? window.__info() : null')));
  }
  const bad = page.logs.filter((l) => /exception|error/i.test(l.type) || /error|fail/i.test(l.text));
  console.log('LOGS', page.logs.length, 'bad:', JSON.stringify(bad).slice(0, 1500));
};
