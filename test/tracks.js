// Track layout analysis: stats + SVG overview rendered to PNG via headless Edge.
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { launch } = require('./cdp');

const ws = path.resolve(__dirname, '..');
vm.runInThisContext(fs.readFileSync(path.join(ws, 'src', '02_core.js'), 'utf8'), { filename: '02_core.js' });
vm.runInThisContext(fs.readFileSync(path.join(ws, 'src', '05_trackgen.js'), 'utf8'), { filename: '05_trackgen.js' });

let html = '<!DOCTYPE html><html><body style="margin:0;background:#1b1f2a;font-family:Segoe UI;color:#fff"><div style="display:flex;flex-wrap:wrap">';
for (const def of G.TRACKS) {
  const t0 = Date.now();
  const tr = G.buildTrack(def);
  const ms = Date.now() - t0;
  const N = tr.n;
  // self-proximity
  let minSep = 1e9, at = null;
  for (let i = 0; i < N; i += 3) {
    for (let j = i + 110; j < N; j += 3) {
      if (N - j + i < 110) continue;
      const d = Math.hypot(tr.x[i] - tr.x[j], tr.z[i] - tr.z[j]);
      if (d < minSep) { minSep = d; at = [i, j]; }
    }
  }
  const prof = G.speedProfile(tr, 15, 90, 16);
  let vmin = 1e9, vavg = 0;
  for (let i = 0; i < N; i++) { vmin = Math.min(vmin, prof[i]); vavg += prof[i]; }
  vavg /= N;
  const est = tr.length / vavg;
  console.log(`${def.id.padEnd(8)} L=${tr.length.toFixed(0)}m N=${N} minR=${tr.minRadius.toFixed(1)}m maxSlope=${(tr.maxSlope * 100).toFixed(1)}% minSep=${minSep.toFixed(1)}m@${at} cw=${(tr.hw + 4.5)} vmin=${(vmin * 3.6).toFixed(0)} vavg=${(vavg * 3.6).toFixed(0)}km/h estLap=${est.toFixed(1)}s build=${ms}ms y=[${Math.min(...tr.y).toFixed(1)},${Math.max(...tr.y).toFixed(1)}]`);

  const b = tr.bbox, m = 70;
  const W = b.maxX - b.minX + 2 * m, H = b.maxZ - b.minZ + 2 * m;
  const sc = Math.min(400 / W, 300 / H);
  const P = (i) => `${(tr.x[i] - b.minX + m).toFixed(1)},${(tr.z[i] - b.minZ + m).toFixed(1)}`;
  let d = '';
  for (let i = 0; i < N; i += 2) d += (i ? 'L' : 'M') + P(i);
  d += 'Z';
  const seg = (flag, color) => {
    let s = '', open = false;
    for (let i = 0; i <= N; i++) {
      const f = flag[i % N];
      if (f && !open) { s += 'M' + P(i % N); open = true; } else if (f && open) { s += 'L' + P(i % N); } else open = false;
    }
    return `<path d="${s}" fill="none" stroke="${color}" stroke-width="${tr.hw * 2 + 2}" stroke-linecap="round"/>`;
  };
  let pts = '';
  def.points.forEach((p, i) => {
    pts += `<circle cx="${p[0] - b.minX + m}" cy="${p[1] - b.minZ + m}" r="4" fill="#ffd60a"/><text x="${p[0] - b.minX + m + 6}" y="${p[1] - b.minZ + m - 6}" font-size="13" fill="#ffd60a">${i}</text>`;
  });
  html += `<div style="margin:6px"><div style="font-size:13px">${def.name} ${def.id} L=${tr.length.toFixed(0)} minR=${tr.minRadius.toFixed(0)} sep=${minSep.toFixed(0)}</div>
  <svg width="${(W * sc).toFixed(0)}" height="${(H * sc).toFixed(0)}" viewBox="0 0 ${W.toFixed(0)} ${H.toFixed(0)}" style="background:#2a3040">
  <path d="${d}" fill="none" stroke="#9aa3b5" stroke-width="${(tr.cw[0] * 2).toFixed(1)}" stroke-linejoin="round"/>
  <path d="${d}" fill="none" stroke="#3b3f4a" stroke-width="${tr.hw * 2}"/>
  <path d="${d}" fill="none" stroke="#e8e8e8" stroke-width="0.8" stroke-dasharray="6 6"/>
  ${seg(tr.tunnel, '#ff4d4d')}${seg(tr.bridge, '#4da3ff')}${seg(tr.ice, '#7df9ff')}
  <circle cx="${tr.x[0] - b.minX + m}" cy="${tr.z[0] - b.minZ + m}" r="9" fill="#3ddc84"/>
  ${pts}</svg></div>`;
}
html += '</div></body></html>';
(async () => {
  const file = path.join(ws, 'build', 'tracks.html');
  fs.writeFileSync(file, html);
  const page = await launch({ width: 1320, height: 1000 });
  await page.goto('file:///' + file.replace(/\\/g, '/'));
  await page.sleep(500);
  await page.screenshot(path.join(ws, 'shots', 'tracks.png'));
  await page.close();
})();
