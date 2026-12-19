// Visual QA of world builder: screenshots of each track from a few camera spots.
const path = require('path');
const ws = path.resolve(__dirname, '..');
module.exports = async function (page, args) {
  const base = 'file:///' + path.join(ws, 'build', 'test_world.html').replace(/\\/g, '/');
  const shots = [];
  const tracks = args.length ? args : ['coast', 'forest', 'city', 'canyon', 'snow', 'volcano', 'stadium'];
  const views = [
    { n: 'start', q: 's=0&h=2.2&look=40' },
    { n: 'mid', q: 's=600&h=3.5&look=50&side=3' },
    { n: 'high', q: 's=300&h=40&look=160&lh=0' },
  ];
  for (const t of tracks) {
    for (const v of views) {
      await page.goto(base + '?track=' + t + '&' + v.q);
      for (let i = 0; i < 100; i++) { if (await page.eval('window.__frames || 0') > 3) break; await page.sleep(200); }
      const info = await page.eval('window.__info ? window.__info() : null');
      console.log(t, v.n, JSON.stringify(info));
      await page.screenshot(path.join(ws, 'shots', 'w_' + t + '_' + v.n + '.png'));
    }
  }
};
