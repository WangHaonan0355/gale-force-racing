// node cdp.js racesim.js "<query>" ["<query>" ...]
const path = require('path');
const fs = require('fs');
const ws = path.resolve(__dirname, '..');
module.exports = async function (page, args) {
  for (const q of args) {
    await page.goto('file:///' + path.join(ws, 'build', 'test_race.html').replace(/\\/g, '/') + '?' + q);
    const out = await page.eval("new Promise((res) => { const t0 = Date.now(); (function w(){ if (window.__out || Date.now() - t0 > 150000) res(window.__out || null); else setTimeout(w, 300); })(); })", 170000);
    console.log(q + ' => ' + JSON.stringify(out));
  }
};
