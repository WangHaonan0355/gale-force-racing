// Fast-forward each rule-heavy mode with an AI-driven player. node cdp.js rules.js
const path = require('path');
const ws = path.resolve(__dirname, '..');
module.exports = async function (page, args) {
  await page.goto('file:///' + path.join(ws, 'build', 'test_race.html').replace(/\\/g, '/') + '?track=stadium&diag=1');
  for (let i = 0; i < 100 && !(await page.eval('!!window.__diag')); i++) await page.sleep(200);
  const run = (mode, track, secs, extra) => `(async () => {
    const w = new G.World(G.trackById('${track}'), { quality: 'low' }); await w.build();
    const r = new G.Race(w, Object.assign({ mode: '${mode}', skipCount: true }, ${extra || '{}'})); const ev = [];
    r.onEvent = (e) => { if (['elim', 'cp', 'near', 'bank', 'lost', 'finish', 'toast'].includes(e.type)) ev.push(e.type + (e.n ? ':' + e.n : '') + (e.name ? ':' + e.name : '') + (e.text ? ':' + e.text : '')); };
    const P = r.player, h = 1 / 60; let maxB = 0, maxChain = 0;
    for (let t = 0; t < ${secs}; t += h) { r.update(h, r.aiThink(P, h)); maxB = Math.max(maxB, r.busted); maxChain = Math.max(maxChain, r.chain); if (r.over) { t += 2; } }
    return JSON.stringify({ over: r.over, title: r.result && r.result.title, coins: r.result && r.result.coins, cp: r.cpCount, busted: +maxB.toFixed(2), chain: Math.round(maxChain), score: Math.round(r.score), alive: r.cars.filter((c) => !c.t.out).length, playerOut: P.t.out, ev: ev.slice(0, 14), nev: ev.length });
  })()`;
  for (const [m, tr, s, x] of [['elim', 'stadium', 110], ['rush', 'coast', 80, '{duration: 30, rivals: 11}'], ['pursuit', 'canyon', 90], ['drift', 'city', 95]]) {
    console.log(m, await page.eval(run(m, tr, s, x), 150000));
  }
  console.log(JSON.stringify(page.logs.filter((l) => l.type === 'exception').map((l) => l.text.slice(0, 300))));
};
