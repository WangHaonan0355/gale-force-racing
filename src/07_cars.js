// ============================================================================
// 07_cars.js — 程序化车辆（精细版）：平滑放样车身 / 轮拱 / 灯组 / 多辐轮毂
// 局部坐标：x 向右，y 向上，z 向前
// ============================================================================
'use strict';

const CAR_SPEC = {
  coupe:   { L: 4.40, W: 1.86, r: 0.33, clear: 0.30, belt: 0.84, roof: 1.34, rw: 0.60, roofF: 0.45, roofB: -1.05, cowl: 0.98, hood: 0.82, nose: 0.62, deckZ: -2.20, deckH: 0.80, spoiler: 'lip',   pw: 0.13, cpw: 0.30 },
  muscle:  { L: 4.90, W: 1.98, r: 0.36, clear: 0.32, belt: 0.98, roof: 1.46, rw: 0.66, roofF: 0.35, roofB: -1.15, cowl: 0.95, hood: 1.00, nose: 0.86, deckZ: -1.95, deckH: 0.98, spoiler: 'duck',  pw: 0.16, cpw: 0.52, stripe: 1 },
  rally:   { L: 4.30, W: 1.80, r: 0.35, clear: 0.42, belt: 0.95, roof: 1.58, rw: 0.74, roofF: 0.70, roofB: -1.25, cowl: 1.08, hood: 1.00, nose: 0.72, deckZ: -2.15, deckH: 0.94, spoiler: 'wing',  pw: 0.14, cpw: 0.34, stripe: 1, pod: 1, scoop: 1 },
  suv:     { L: 4.70, W: 1.95, r: 0.42, clear: 0.50, belt: 1.12, roof: 1.86, rw: 0.82, roofF: 0.95, roofB: -2.00, cowl: 1.15, hood: 1.14, nose: 0.96, deckZ: -2.35, deckH: 1.14, spoiler: 'rails', pw: 0.12, cpw: 0.16, spare: 1 },
  classic: { L: 4.60, W: 1.78, r: 0.36, clear: 0.34, belt: 0.94, roof: 1.40, rw: 0.56, roofF: 0.30, roofB: -1.20, cowl: 0.90, hood: 1.00, nose: 0.96, deckZ: -1.60, deckH: 1.00, spoiler: 'chrome', pw: 0.10, cpw: 0.36, chrome: 1, stripe: 1 },
  super:   { L: 4.50, W: 1.98, r: 0.34, clear: 0.26, belt: 0.78, roof: 1.18, rw: 0.50, roofF: 0.20, roofB: -0.90, cowl: 0.85, hood: 0.74, nose: 0.50, deckZ: -1.70, deckH: 0.80, spoiler: 'wing',  pw: 0.12, cpw: 0.30 },
  formula: { L: 4.60, W: 1.10, r: 0.36, clear: 0.14, belt: 0.50, roof: 0.96, rw: 0.34, roofF: 0.25, roofB: -0.55, cowl: 0.55, hood: 0.50, nose: 0.30, deckZ: -1.60, deckH: 0.80, spoiler: 'f1',    pw: 0.06, cpw: 0.30, open: 1 },
  hyper:   { L: 4.70, W: 2.02, r: 0.35, clear: 0.26, belt: 0.80, roof: 1.16, rw: 0.48, roofF: 0.15, roofB: -0.80, cowl: 0.90, hood: 0.72, nose: 0.46, deckZ: -1.90, deckH: 0.84, spoiler: 'fin',   pw: 0.11, cpw: 0.34 },
  police:  { L: 4.90, W: 1.94, r: 0.35, clear: 0.32, belt: 0.92, roof: 1.48, rw: 0.70, roofF: 0.75, roofB: -1.50, cowl: 1.05, hood: 0.98, nose: 0.78, deckZ: -2.10, deckH: 0.94, spoiler: 'lip',   pw: 0.13, cpw: 0.30, beacon: 1 },
  hyper2:  { L: 4.80, W: 2.05, r: 0.35, clear: 0.25, belt: 0.76, roof: 1.12, rw: 0.46, roofF: 0.10, roofB: -0.70, cowl: 0.80, hood: 0.70, nose: 0.44, deckZ: -2.00, deckH: 0.82, spoiler: 'big',   pw: 0.11, cpw: 0.36, neon: 1 },
};
const R_WHEEL = 1.16;   // 轮胎半径放大系数

// 车身关键分段（自尾向首）。带 pillar 标记的分段之间是立柱，其余肩线以上是玻璃
function carStations(s) {
  const hw = s.W / 2, hL = s.L / 2, st = [];
  const add = (z, ys, ws, o) => st.push(Object.assign({
    z, yb: s.clear, wb: hw * 0.80, ym: Math.min(s.belt, ys - 0.02), wm: hw * 0.99, ys, ws, yr: ys, wr: ws, pillar: 0,
  }, o || {}));
  const roof = (z, pillar) => add(z, s.belt, hw * 0.97, { yr: s.roof, wr: hw * s.rw, ym: s.belt, wm: hw, pillar });
  add(-hL, s.deckH - 0.04, hw * 0.86, { wb: hw * 0.60, wm: hw * 0.86, ym: s.deckH - 0.22 });
  if (s.deckZ > -hL + 0.2) add(s.deckZ, s.deckH, hw * 0.98, { ym: s.deckH - 0.22 });
  roof(s.roofB, 0); roof(s.roofB + s.cpw, 1);
  const mid = (s.roofB + s.roofF) / 2 + 0.12;
  if (mid - s.roofB > 0.55 && s.roofF - mid > 0.45) { roof(mid - 0.05, 1); roof(mid + 0.05, 1); }
  roof(s.roofF - s.pw, 1); roof(s.roofF, 0);
  add(s.cowl, s.hood, hw * 0.98);
  add(hL - 0.4, s.nose, hw * 0.86, { wm: hw * 0.88, ym: s.nose - 0.12 });
  add(hL - 0.14, s.nose - 0.1, hw * 0.78, { wb: hw * 0.5, wm: hw * 0.78, ym: s.nose - 0.2 });
  add(hL, s.nose - 0.22, hw * 0.62, { wb: hw * 0.42, wm: hw * 0.62, ym: s.nose - 0.3 });
  return st;
}
// 关键分段之间再插值，配合平滑法线得到连续曲面
function carSubdivide(sts, n) {
  const out = [], keys = ['z', 'yb', 'wb', 'ym', 'wm', 'ys', 'ws', 'yr', 'wr'];
  for (let q = 0; q + 1 < sts.length; q++) {
    const a = sts[q], b = sts[q + 1], pil = a.pillar;
    for (let k = 0; k < n; k++) {
      const t = k / n, o = { pillar: pil };
      for (const key of keys) o[key] = lerp(a[key], b[key], t);
      out.push(o);
    }
  }
  out.push(Object.assign({}, sts[sts.length - 1]));
  return out;
}
// 截面环（12 点）：底中 → 右下 → 右侧 → 肩线 → 顶边 → 顶中，再镜像到左侧
function carRing(t) {
  const wl = lerp(t.wb, t.wm, 0.6) + 0.012, yl = lerp(t.yb, t.ym, 0.45);
  const R = [[0, t.yb], [t.wb, t.yb], [wl, yl], [t.wm, t.ym], [t.ws, t.ys], [t.wr, t.yr], [0, t.yr + 0.03]];
  const out = R.slice();
  for (let i = 5; i >= 1; i--) out.push([-R[i][0], R[i][1]]);
  return out;
}
// 车身侧面在某高度处的 x（用于把贴片贴合到曲面上）
function sideX(t, y) {
  const P = [[t.yb, t.wb], [lerp(t.yb, t.ym, 0.45), lerp(t.wb, t.wm, 0.6) + 0.012], [t.ym, t.wm]];
  if (y <= P[0][0]) return P[0][1];
  for (let i = 0; i < 2; i++) if (y <= P[i + 1][0]) return lerp(P[i][1], P[i + 1][1], (y - P[i][0]) / Math.max(1e-4, P[i + 1][0] - P[i][0]));
  return P[2][1];
}

const CAR_MAT = {
  tyre: new THREE.MeshStandardMaterial({ color: 0x15161a, roughness: 0.9 }),
  rim: new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.8, roughness: 0.26, side: THREE.DoubleSide }),
  dark: new THREE.MeshStandardMaterial({ color: 0x1a1c21, roughness: 0.55, metalness: 0.3 }),
  chrome: new THREE.MeshStandardMaterial({ color: 0xe4e8ed, metalness: 1, roughness: 0.12 }),
  disc: new THREE.MeshStandardMaterial({ color: 0x555a61, metalness: 0.8, roughness: 0.45 }),
  caliper: new THREE.MeshStandardMaterial({ color: 0xd62828, roughness: 0.4 }),
  arch: new THREE.MeshBasicMaterial({ color: 0x07080a, side: THREE.DoubleSide }),
};
const carGeoCache = {};
const boxGeo = (w, h, d) => { const k = 'b' + w + ',' + h + ',' + d; return carGeoCache[k] || (carGeoCache[k] = new THREE.BoxGeometry(w, h, d)); };

function carGeometry(model) {
  if (carGeoCache[model]) return carGeoCache[model];
  const s = Object.assign({}, CAR_SPEC[model] || CAR_SPEC.coupe, { r: (CAR_SPEC[model] || CAR_SPEC.coupe).r * R_WHEEL }), hw = s.W / 2, hL = s.L / 2;
  const sts = carSubdivide(carStations(s), 4), n = sts.length, m = 12;
  const C = { body: [1, 1, 1], low: [0.8, 0.82, 0.85], top: [0.96, 0.97, 0.98], dark: [0.09, 0.095, 0.11], glass: [2.6, 3.2, 4.2] };
  const acc = new TriSoup(), rings = sts.map(carRing), idx = [];
  // 1) 先用共享顶点算出平滑法线
  const ip = [];
  for (let q = 0; q < n; q++) for (let i = 0; i < m; i++) ip.push(rings[q][i][0], rings[q][i][1], sts[q].z);
  for (let q = 0; q + 1 < n; q++) for (let i = 0; i < m; i++) {
    const j = (i + 1) % m, a = q * m + i, b = q * m + j, c = (q + 1) * m + j, d = (q + 1) * m + i;
    idx.push(a, b, c, a, c, d);
  }
  const tmp = new THREE.BufferGeometry();
  tmp.setAttribute('position', new THREE.Float32BufferAttribute(ip, 3)); tmp.setIndex(idx); tmp.computeVertexNormals();
  const nor = tmp.attributes.normal.array; tmp.dispose();
  // 平滑法线清洗：仅属于退化面的顶点法线为零向量，着色器里 normalize(0) 会得到 NaN
  for (let i = 0; i < nor.length; i += 3) { if (!(Math.hypot(nor[i], nor[i + 1], nor[i + 2]) > 0.3)) { nor[i] = 0; nor[i + 1] = 1; nor[i + 2] = 0; } }
  const P3 = (v) => [ip[v * 3], ip[v * 3 + 1], ip[v * 3 + 2]];
  const area2 = (u, v, w) => { const ax = v[0] - u[0], ay = v[1] - u[1], az = v[2] - u[2], bx = w[0] - u[0], by = w[1] - u[1], bz = w[2] - u[2]; return Math.hypot(ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx); };
  // 2) 再按面输出：每个面独立顶点（颜色分明），法线沿用平滑结果
  const pos = [], col = [], nrm = [], gpos = [], gnrm = [], face = (a, b, c, d, cc) => {
    // 零面积三角形跳过，否则会在着色器里产生 NaN 像素
    const glass = cc === C.glass, P = glass ? gpos : pos, N = glass ? gnrm : nrm;
    const tri = (v0, v1, v2) => {
      if (area2(P3(v0), P3(v1), P3(v2)) < 1e-6) return;
      for (const v of [v0, v1, v2]) { P.push(ip[v * 3], ip[v * 3 + 1], ip[v * 3 + 2]); N.push(nor[v * 3], nor[v * 3 + 1], nor[v * 3 + 2]); if (!glass) col.push(cc[0], cc[1], cc[2]); }
    };
    tri(a, b, c); tri(a, c, d);
  };
  for (let q = 0; q + 1 < n; q++) for (let i = 0; i < m; i++) {
    const j = (i + 1) % m, a = q * m + i, b = q * m + j, c = (q + 1) * m + j, d = (q + 1) * m + i;
    let cc = C.body;
    if (i === 0 || i === 11) cc = C.dark; else if (i === 1 || i === 10) cc = C.low;
    else if (i >= 4 && i <= 7) {
      const h = (rings[q][5][1] - rings[q][4][1]) + (rings[q + 1][5][1] - rings[q + 1][4][1]);
      if (h > 0.05 && !sts[q].pillar) cc = C.glass; else if (i === 5 || i === 6) cc = C.top;
    }
    face(a, b, c, d, cc);
  }
  // 前后端面（平面）
  for (const end of [0, n - 1]) {
    const R = rings[end], z = sts[end].z; let cy = 0; for (const p of R) cy += p[1]; cy /= m;
    const nz = end === 0 ? -1 : 1;
    for (let i = 0; i < m; i++) {
      const p1 = R[i], p2 = R[(i + 1) % m], tri3 = end === 0 ? [[0, cy], p2, p1] : [[0, cy], p1, p2];
      if (Math.abs((tri3[1][0] - tri3[0][0]) * (tri3[2][1] - tri3[0][1]) - (tri3[1][1] - tri3[0][1]) * (tri3[2][0] - tri3[0][0])) < 1e-7) continue;
      for (const p of tri3) { pos.push(p[0], p[1], z); nrm.push(0, 0, nz); col.push(0.93, 0.94, 0.95); }
    }
  }
  const all = pos.concat(gpos), an = nrm.concat(gnrm);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(all, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(an, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col.concat(new Array(gpos.length).fill(1)), 3));   // 玻璃走独立材质，顶点色填 1 而不是空洞（空洞→NaN）
  g.addGroup(0, pos.length / 3, 0); g.addGroup(pos.length / 3, gpos.length / 3, 1);   // 0 车身漆面，1 玻璃
  // 轮拱：深色衬底 + 亮色轮眉
  const a0 = new TriSoup(), cDark = colLin(0x07080a), cLip = colLin(0x8a8f98);
  if (!s.open) for (const z of [hL - 0.82, -(hL - 0.82)]) for (const sd of [1, -1]) {
    const t = sts[Math.max(0, Math.min(n - 1, Math.round(((z + hL) / (2 * hL)) * (n - 1))))], R = s.r + 0.13, cy = s.r + 0.04, P = (rad, ang) => [sd * (sideX(t, cy + rad * Math.sin(ang)) + 0.012), cy + rad * Math.sin(ang), z + rad * Math.cos(ang)];
    for (let k = 0; k < 14; k++) {
      const t0 = (k / 14) * PI, t1 = ((k + 1) / 14) * PI, c = [sd * (sideX(t, cy) + 0.012), cy, z];
      const b0 = P(R, t0), b1 = P(R, t1), l0 = P(R + 0.07, t0), l1 = P(R + 0.07, t1);
      if (sd > 0) { a0.tri(c, b1, b0, cDark); a0.quad(b0, b1, l1, l0, cLip); } else { a0.tri(c, b0, b1, cDark); a0.quad(b0, l0, l1, b1, cLip); }
    }
  }
  // 车门缝线
  const seam = new TriSoup();
  if (!s.open) for (const z of [s.cowl - 0.02, s.roofB - 0.02]) for (const sd of [1, -1]) {
    const t = sts[Math.max(0, Math.min(n - 1, Math.round(((z + hL) / (2 * hL)) * (n - 1))))], y0 = s.clear + 0.06, y1 = s.belt - 0.03;
    const p = (y, dz) => [sd * (sideX(t, y) + 0.008), y, z + dz];
    seam.quad(p(y0, -0.007), p(y0, 0.007), p(y1, 0.007), p(y1, -0.007), cDark);
  }
  // 中央拉花（引擎盖 / 车顶 / 后备箱）
  if (s.stripe) {
    const c = colLin(0xffffff), top = (t, x) => { const r = t.yr > t.ys + 0.02, h = r ? t.yr : t.ys, w = r ? t.wr : t.ws; return h + 0.03 * (1 - Math.abs(x) / w) + 0.012; };
    for (let q = 0; q + 1 < n; q++) {
      const a = sts[q], b = sts[q + 1], w = 0.2, inRange = (z) => (z >= s.roofF && z <= hL - 0.02) || (z >= s.roofB && z <= s.roofF) || (z >= -hL + 0.02 && z <= Math.min(s.deckZ, s.roofB));
      if (!inRange(a.z) || !inRange(b.z)) continue;
      acc.quad([-w, top(a, -w), a.z], [w, top(a, w), a.z], [w, top(b, w), b.z], [-w, top(b, -w), b.z], c);
    }
  }
  const out = { body: g, arch: a0.geometry(), seam: seam.geometry(), acc: acc.geometry(), s, hL, hw, sts };
  carGeoCache[model] = out;
  return out;
}
// 旋转盒（用于轮毂辐条）：u 沿辐条方向，v 切向
function rotBox(soup, L, W, T, ang, off, col) {
  const X = [T / 2, 0, 0], U = [0, Math.cos(ang), Math.sin(ang)], V = [0, -Math.sin(ang), Math.cos(ang)], o = [0, off * Math.cos(ang), off * Math.sin(ang)];
  const P = (x, u, v) => [o[0] + x * X[0] + u * U[0] + v * V[0], o[1] + x * X[0] + u * U[1] + v * V[1], o[2] + x * X[0] + u * U[2] + v * V[2]];
  const Q = (a, b, c, d) => soup.quad(P(a[0] * T / 2, a[1] * L / 2, a[2] * W / 2), P(b[0] * T / 2, b[1] * L / 2, b[2] * W / 2), P(c[0] * T / 2, c[1] * L / 2, c[2] * W / 2), P(d[0] * T / 2, d[1] * L / 2, d[2] * W / 2), col);
  const F = [[[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]], [[-1, -1, -1], [-1, 1, -1], [1, 1, -1], [1, -1, -1]], [[-1, 1, -1], [1, 1, -1], [1, 1, 1], [-1, 1, 1]], [[-1, -1, -1], [-1, -1, 1], [1, -1, 1], [1, -1, -1]], [[1, -1, -1], [1, 1, -1], [1, 1, 1], [1, -1, 1]], [[-1, -1, -1], [-1, -1, 1], [-1, 1, 1], [-1, 1, -1]]];
  for (const f of F) Q(f[0], f[1], f[2], f[3]);
}
function wheelGeo(r, w) {
  const key = r.toFixed(2) + w.toFixed(2);
  if (carGeoCache['w' + key]) return carGeoCache['w' + key];
  const tyre = new THREE.CylinderGeometry(r, r, w, 26, 1).rotateZ(PI / 2);
  const s = new TriSoup(), a = colLin(0xe8ecf0), b = colLin(0xcfd6dd), hub = colLin(0x9aa1aa);
  s.cyl(0, -w * 0.42, 0, r * 0.64, r * 0.64, w * 0.84, 22, b, null);                // 轮辋
  s.cyl(0, -w * 0.43, 0, r * 0.66, r * 0.66, 0.03, 22, a, a);                        // 外缘
  for (let k = 0; k < 7; k++) rotBox(s, r * 0.5, 0.075, w * 0.55, (k / 7) * TAU, r * 0.37, b);   // 辐条
  s.cyl(0, -w * 0.5, 0, r * 0.15, r * 0.15, 0.1, 10, hub, hub);                       // 轮毂
  s.cyl(0, -0.02, 0, r * 0.5, r * 0.5, 0.04, 20, colLin(0x6c7178), colLin(0x6c7178));   // 刹车盘
  s.box(r * 0.5, 0, -r * 0.5, 0.12, 0.09, 0.07, colLin(0xd62828));                      // 卡钳
  const rim = s.geometry().rotateZ(PI / 2);
  return (carGeoCache['w' + key] = { tyre, rim });
}
function carBox(parent, mat, w, h, d, x, y, z, shadow, rx) {
  const g = new THREE.BoxGeometry(w, h, d);
  if (rx) g.rotateX(rx);
  g.translate(x, y, z);
  if (parent && parent.collect) { let a = parent.groups.get(mat); if (!a) parent.groups.set(mat, (a = [])); a.push(g); return null; }
  const m = new THREE.Mesh(g, mat); if (shadow) m.castShadow = true; parent.add(m); return m;
}
// 连接两点的方条（支架）
function carStrut(parent, mat, p, q, t) {
  const a = new THREE.Vector3(...p), b = new THREE.Vector3(...q), d = b.clone().sub(a), len = d.length();
  const g = new THREE.BoxGeometry(t, len, t);
  const q4 = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
  const m4 = new THREE.Matrix4().compose(a.clone().addScaledVector(d, 0), q4, new THREE.Vector3(1, 1, 1));
  m4.setPosition(a.x + d.x * len * 0.5, a.y + d.y * len * 0.5, a.z + d.z * len * 0.5);
  g.applyMatrix4(m4);
  if (parent && parent.collect) { let arr = parent.groups.get(mat); if (!arr) parent.groups.set(mat, (arr = [])); arr.push(g); return null; }
  const m = new THREE.Mesh(g, mat); parent.add(m); return m;
}
// 合并一组几何体（丢弃索引，拼接 position / normal）
function carMerge(geos) {
  let n = 0; const parts = geos.map((g) => { const ng = g.index ? g.toNonIndexed() : g; g.dispose(); n += ng.attributes.position.count; return ng; });
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3); let o = 0;
  for (const ng of parts) { pos.set(ng.attributes.position.array, o * 3); nor.set(ng.attributes.normal.array, o * 3); o += ng.attributes.position.count; ng.dispose(); }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.computeBoundingSphere(); return out;
}

// ---------------------------------------------------------------- 豪车皮肤 / 漆面
const CAR_FINISH = {
  gloss:    { metalness: 0.45, roughness: 0.32, clearcoat: 0.9,  clearcoatRoughness: 0.12, envMapIntensity: 1.0 },
  metallic: { metalness: 0.78, roughness: 0.26, clearcoat: 0.8,  clearcoatRoughness: 0.08, envMapIntensity: 1.1 },
  pearl:    { metalness: 0.32, roughness: 0.3,  clearcoat: 1.0,  clearcoatRoughness: 0.1,  envMapIntensity: 1.2 },
  matte:    { metalness: 0.34, roughness: 0.68, clearcoat: 0.15, clearcoatRoughness: 0.5,  envMapIntensity: 0.7 },
  chrome:   { metalness: 1.0,  roughness: 0.07, clearcoat: 0.0,  clearcoatRoughness: 0.3,  envMapIntensity: 1.25 },
};
G.SKINS = [
  { id: 'stock',     name: '原厂漆',   en: 'FACTORY',      price: 0,    accent: null,     stripe: null,     finish: null },
  { id: 'rally',     name: '拉力蓝白', en: 'RALLY BLUE',   price: 3000, paint: 0x1f4fa3, accent: 0xf2f2ee, stripe: 'center', finish: 'gloss',    rim: 0xf0f0f0 },
  { id: 'pearl',     name: '珍珠白',   en: 'PEARL WHITE',  price: 3500, paint: 0xf3f1ea, accent: 0x17191f, stripe: 'side',   finish: 'pearl',    rim: 0xe7e8ea },
  { id: 'carbon',    name: '碳纤暗红', en: 'CARBON RED',   price: 4500, paint: 0x17181c, accent: 0xe10600, stripe: 'dual',   finish: 'matte',    rim: 0x2b2d33 },
  { id: 'blackgold', name: '黑金王朝', en: 'BLACK GOLD',   price: 5000, paint: 0x0c0c0f, accent: 0xd4a017, stripe: 'dual',   finish: 'metallic', rim: 0xd4a017 },
  { id: 'lava',      name: '熔岩橙',   en: 'LAVA',         price: 5500, paint: 0x2a0d08, accent: 0xff6a14, stripe: 'side',   finish: 'metallic', rim: 0x2a2a2a },
  { id: 'rose',      name: '玫瑰金',   en: 'ROSE GOLD',    price: 6500, paint: 0xd99096, accent: 0xf8ead9, stripe: 'center', finish: 'metallic', rim: 0xd9a441 },
  { id: 'chrome',    name: '液态银',   en: 'LIQUID SILVER', price: 7000, paint: 0xd8dce1, accent: 0x101216, stripe: 'center', finish: 'chrome',   rim: 0xe4e8ee },
  { id: 'neon',      name: '赛博霓虹', en: 'CYBER NEON',   price: 8000, paint: 0x14121f, accent: 0x35f0ff, stripe: 'dual',   finish: 'gloss',    rim: 0x35f0ff, underglow: 0x35f0ff },
];
G.skinById = (id) => G.SKINS.find((x) => x.id === id) || G.SKINS[0];
// 拉花几何：center 单条中置 / dual 双边 / side 侧裙条
const carStripeGeoCache = {};
function carStripeGeo(model, kind) {
  const key = model + ':' + kind; if (carStripeGeoCache[key]) return carStripeGeoCache[key];
  const g = carGeometry(model), s = g.s, sts = g.sts, hL = g.hL, soup = new TriSoup(), c = colLin(0xffffff);
  const isRoof = (t) => t.yr - t.ys > 0.05;
  const topY = (t, x) => { const r = isRoof(t), h = r ? t.yr : t.ys, w = r ? t.wr : t.ws; return h + 0.03 * (1 - Math.abs(x) / w) + 0.02; };
  for (let q = 0; q + 1 < sts.length; q++) {
    const a = sts[q], b = sts[q + 1], ra = isRoof(a), rb = isRoof(b);
    if (ra !== rb) continue;                                   // 风挡/后窗过渡面不画拉花
    if (!ra && !(a.z >= s.cowl - 0.02 || a.z <= s.roofB + 0.02)) continue;   // 只画引擎盖与后备箱
    if (Math.abs(b.z - a.z) < 1e-4) continue;
    if (kind === 'side') {
      if (!ra) continue;
      for (const sd of [1, -1]) {
        const y0 = s.belt - 0.3, y1 = s.belt - 0.14;
        soup.quad([sd * (sideX(a, y0) + 0.012), y0, a.z], [sd * (sideX(b, y0) + 0.012), y0, b.z], [sd * (sideX(b, y1) + 0.012), y1, b.z], [sd * (sideX(a, y1) + 0.012), y1, a.z], c);
      }
    } else {
      const bands = kind === 'dual' ? [[-0.34, -0.19], [0.19, 0.34]] : [[-0.2, 0.2]];
      for (const [x0, x1] of bands) soup.quad([x0, topY(a, x0), a.z], [x1, topY(a, x1), a.z], [x1, topY(b, x1), b.z], [x0, topY(b, x0), b.z], c);
    }
  }
  return (carStripeGeoCache[key] = soup.geometry());
}

// ---------------------------------------------------------------- 真实车模（CC-BY 社区资源）
// ferrari：three.js 示例 Ferrari 458（减面版，训练/示例素材）
// concept：Khronos glTF-Sample-Assets CarConcept（CC-BY 4.0, Eric Chadwick，Blender 减面版）
const CAR_TPL = {
  ferrari: { rotY: Math.PI, liftY: 0, offZ: 0, wheel: /^wheel_(fl|fr|rl|rr)$/, frontW: /fl$|fr$/, r: 0.33, hw: 1.1, hL: 2.27, axF: 1.42, axB: -1.42, W: 2.2, L: 4.54,
    exhaust: [0.42, 0.42, -2.55], flameScale: 1, glowY: 0.6, paintNames: ['Body_Color'], paintPrefix: null, glassNames: ['Glass_Gray'], tailNames: ['Taillight_Glass', 'Turn_Signal_LED'], rimMat: 'metal_gray', rimNames: null },
  concept: { rotY: 0, liftY: 0.1, offZ: -0.24, wheel: /^Wheel(Front|Rear)(L|R)$/, frontW: /^WheelFront/, r: 0.5, hw: 1.28, hL: 2.18, axF: 1.26, axB: -1.54, W: 2.6, L: 4.36,
    exhaust: [0.5, 0.42, -2.22], flameScale: 1.2, glowY: 0.68, paintNames: [], paintPrefix: /^Paint\s/, glassNames: ['Glass'], tailNames: [], rimMat: null, rimNames: /^Rim/ },
};
G.CAR_MODELS = null;
G.loadCarModels = async function () {
  if (G.CAR_MODELS) return G.CAR_MODELS;
  const out = {};
  try { const g = await G.A.loadGLB('cars/ferrari_lod.glb'); out.ferrari = { scene: g.scene }; } catch (e) { console.warn('ferrari tpl', e && e.message); }
  try { const g = await G.A.loadGLB('cars/carconcept_lod.glb'); out.concept = { scene: g.scene }; } catch (e) { console.warn('concept tpl', e && e.message); }
  G.CAR_MODELS = out; return out;
};
function createCarModel(def, paint, skin, tpl, kind) {
  skin = skin || G.skinById('stock');
  if (skin.paint != null) paint = skin.paint;
  const T = CAR_TPL[kind] || CAR_TPL.ferrari;
  const fin = Object.assign({}, CAR_FINISH.gloss, CAR_FINISH[skin.finish] || {});
  const mats = [], M = (o) => { mats.push(o); return o; };
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const sc = tpl.scene.clone(true);
  const tailMats = [], glassMats = [];
  sc.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = true; const nm = (o.material && o.material.name) || '';
    const m = M(o.material.clone()); o.material = m;
    m.envMapIntensity = fin.envMapIntensity || 1;
    const isPaint = T.paintNames.indexOf(nm) >= 0 || (T.paintPrefix && T.paintPrefix.test(nm));
    if (isPaint) {
      m.color.setHex(paint); m.metalness = fin.metalness; m.roughness = fin.roughness;
      if ('clearcoat' in m) m.clearcoat = fin.clearcoat; if ('clearcoatRoughness' in m) m.clearcoatRoughness = fin.clearcoatRoughness; m.needsUpdate = true;
    } else if (T.glassNames.indexOf(nm) >= 0) { m.transparent = true; m.opacity = 0.45; m.roughness = 0.06; m.metalness = 0.1; m.depthWrite = false; glassMats.push(m); }
    else if (T.tailNames.indexOf(nm) >= 0) { m.emissive = new THREE.Color(0x7a0f12); tailMats.push(m); }
    else if (skin.rim != null && ((T.rimMat && nm === T.rimMat) || (T.rimNames && T.rimNames.test(nm)))) { m.color.setHex(skin.rim); }
  });
  sc.rotation.y = T.rotY; sc.position.set(0, T.liftY, T.offZ);
  body.add(sc);
  // 轮组节点：转动 + 前轮转向
  const wheelNodes = [];
  sc.traverse((o) => { if (o !== sc && o.name && T.wheel.test(o.name)) { o.rotation.order = 'YXZ'; wheelNodes.push({ pivot: o, spin: o, front: T.frontW.test(o.name), r: T.r }); } });
  // 拉花（车模模板尺寸不同，程序化条纹几何会错位，暂不叠加；颜色/轮毂/底光仍随皮肤变化）
  // 氮气焰、灯光晕、地面阴影
  const flameMat = M(new THREE.MeshBasicMaterial({ color: 0x6fd8ff, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
  const flames = [], ex = T.exhaust;
  for (const sd of [1, -1]) { const f = new THREE.Mesh(new THREE.ConeGeometry(0.11 * (T.flameScale || 1), 0.6 * (T.flameScale || 1), 10).rotateX(-PI / 2), flameMat); f.position.set(sd * ex[0], ex[1], ex[2]); f.visible = false; body.add(f); flames.push(f); }
  const lampGlows = new THREE.Group(); lampGlows.visible = false; body.add(lampGlows);
  const mkGlow = (x, y, z, c, sz) => { const sp = new THREE.Sprite(M(new THREE.SpriteMaterial({ map: TX.glow(), color: c, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }))); sp.position.set(x, y, z); sp.scale.setScalar(sz); lampGlows.add(sp); };
  mkGlow(T.hw * 0.64, T.glowY, T.L / 2 - 0.05, 0xfff0c0, 1.1); mkGlow(-T.hw * 0.64, T.glowY, T.L / 2 - 0.05, 0xfff0c0, 1.1);
  mkGlow(T.hw * 0.6, T.glowY + 0.18, -(T.L / 2 - 0.05), 0xff2a30, 0.7); mkGlow(-T.hw * 0.6, T.glowY + 0.18, -(T.L / 2 - 0.05), 0xff2a30, 0.7);
  const blob = new THREE.Mesh(new THREE.PlaneGeometry(T.hw * 2.6, T.L * 1.16).rotateX(-PI / 2), M(new THREE.MeshBasicMaterial({ map: TX.glow(), color: 0x000000, transparent: true, opacity: 0.45, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })));
  blob.position.y = 0.03; blob.renderOrder = 1; root.add(blob);
  let underglow = null;
  if (skin.underglow != null) {
    underglow = new THREE.Mesh(new THREE.PlaneGeometry(T.hw * 3.8, T.L * 1.45).rotateX(-PI / 2), M(new THREE.MeshBasicMaterial({ map: TX.glow(), color: skin.underglow, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })));
    underglow.position.y = 0.06; underglow.renderOrder = 2; root.add(underglow);
  }
  return {
    root, body, wheels: wheelNodes, flames, beacon: null, lampGlows, underglow, mats, skin,
    spec: { W: T.W, L: T.L, r: T.r, clear: 0.15, belt: T.glowY + 0.1, roof: 1.2, rw: 0.5, roofF: 0.4, roofB: -1.0, cowl: 0.9, hood: 0.74, nose: 0.45, deckZ: -T.L / 2 + 0.2, deckH: 0.82 },
    tail: null, head: null, dims: { hw: T.hw, hL: T.hL, r: T.r, axF: T.axF, axB: T.axB },
    setBrake(on) { for (const m of tailMats) m.emissive.setHex(on ? 0xff2a30 : 0x5a0a0c); },
    dispose() { for (const m of mats) m.dispose(); },
  };
}

// 创建一辆车。返回 { root, body, wheels, flames, beacon, lampGlows, spec, dims, tail, setBrake, dispose }
G.createCar = function (def, paint, skin) {
  skin = skin || G.skinById('stock');
  // 高档画质下，部分超跑使用真实车模（Ferrari 458 减面版）
  const kind = def.tpl;
  if (kind && G.CAR_MODELS && G.CAR_MODELS[kind]) {
    const qn = G.app && G.app.qualityName ? G.app.qualityName() : 'high';
    if (qn !== 'low') return createCarModel(def, paint, skin, G.CAR_MODELS[kind], kind);
  }
  if (skin.paint != null) paint = skin.paint;
  const model = def.model || 'coupe', g = carGeometry(model), s = g.s, hw = s.W / 2, hL = s.L / 2;
  const col = new THREE.Color(paint), lum = col.r * 0.3 + col.g * 0.59 + col.b * 0.11;
  const fin = Object.assign({}, CAR_FINISH.gloss, CAR_FINISH[skin.finish] || {});
  const mats = [], M = (o) => { mats.push(o); return o; };
  const paintMat = M(new THREE.MeshPhysicalMaterial(Object.assign({ color: paint, vertexColors: true }, fin)));
  const paintPlain = M(new THREE.MeshPhysicalMaterial(Object.assign({ color: paint }, fin)));
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const COL = { collect: true, groups: new Map() };   // 静态小件按材质收集，最后合并成少量网格
  const glassMat = M(new THREE.MeshPhysicalMaterial({ color: 0x0b1219, vertexColors: true, metalness: 0.2, roughness: 0.06, clearcoat: 1, clearcoatRoughness: 0.04, envMapIntensity: 1.6 }));
  const bm = new THREE.Mesh(g.body, [paintMat, glassMat]); bm.castShadow = true; body.add(bm);
  body.add(new THREE.Mesh(g.arch, CAR_MAT.arch)); body.add(new THREE.Mesh(g.seam, CAR_MAT.arch));
  const accentHex = skin.accent != null ? skin.accent : (lum > 0.42 ? 0x17191f : 0xf4f5f7);
  const accentMat = M(new THREE.MeshStandardMaterial({ color: accentHex, metalness: 0.35, roughness: 0.4 }));
  if (skin.stripe) { const sm = new THREE.Mesh(carStripeGeo(model, skin.stripe), accentMat); body.add(sm); }
  else if (g.acc.attributes.position.count) { const am = new THREE.Mesh(g.acc, accentMat); am.castShadow = true; body.add(am); }
  const tailH = s.deckH - 0.04;
  // 灯组：外壳 + 透镜 + 日行灯带
  const headMat = M(new THREE.MeshBasicMaterial({ color: 0xfff6dc, toneMapped: false }));
  const tailMat = M(new THREE.MeshBasicMaterial({ color: 0x8a1014, toneMapped: false }));
  const ly = Math.max(s.clear + 0.2, s.nose * 0.74), lx = hw * 0.6, ty = Math.max(s.clear + 0.2, tailH * 0.8);
  for (const sd of [1, -1]) {
    carBox(COL, CAR_MAT.dark, 0.46, 0.15, 0.06, sd * lx, ly, hL - 0.005);
    carBox(COL, headMat, 0.34, 0.085, 0.07, sd * lx, ly + 0.005, hL + 0.004);
    carBox(COL, headMat, 0.4, 0.022, 0.065, sd * lx, ly - 0.052, hL + 0.003);
    carBox(COL, CAR_MAT.dark, 0.52, 0.13, 0.06, sd * hw * 0.58, ty, -hL + 0.005);
    carBox(COL, tailMat, 0.44, 0.075, 0.07, sd * hw * 0.58, ty + 0.005, -hL - 0.004);
    // 后视镜
    carStrut(COL, CAR_MAT.dark, [sd * (hw * 0.9), s.hood + 0.02, s.cowl - 0.08], [sd * (hw + 0.1), s.hood + 0.07, s.cowl - 0.1], 0.035);
    carBox(COL, paintPlain, 0.2, 0.09, 0.12, sd * (hw + 0.13), s.hood + 0.08, s.cowl - 0.1);
    carBox(COL, CAR_MAT.dark, 0.012, 0.07, 0.1, sd * (hw + 0.032), s.hood + 0.08, s.cowl - 0.1);
    // 门把手 / 窗线饰条
    carBox(COL, CAR_MAT.chrome, 0.014, 0.032, 0.16, sd * (hw + 0.006), s.belt - 0.11, s.cowl - 0.62);
    carBox(COL, s.chrome ? CAR_MAT.chrome : CAR_MAT.dark, 0.014, 0.028, s.roofF - s.roofB - 0.3, sd * (hw * 0.97 + 0.004), s.belt + 0.012, (s.roofF + s.roofB) / 2);
  }
  // 前脸：格栅 / 进气口 / 前唇
  carBox(COL, CAR_MAT.dark, hw * 0.9, 0.09, 0.05, 0, ly - 0.14, hL + 0.002);
  carBox(COL, CAR_MAT.dark, hw * 1.15, 0.1, 0.06, 0, s.clear + 0.13, hL - 0.01);
  carBox(COL, CAR_MAT.dark, hw * 1.9, 0.045, 0.26, 0, s.clear + 0.005, hL - 0.08);
  // 车尾：扩散器 + 排气管 + 氮气焰
  carBox(COL, CAR_MAT.dark, hw * 1.7, 0.11, 0.2, 0, s.clear + 0.03, -hL + 0.02);
  for (let k = -1; k <= 1; k++) carBox(COL, CAR_MAT.dark, 0.03, 0.1, 0.24, k * hw * 0.5, s.clear + 0.06, -hL + 0.03);
  const flameMat = M(new THREE.MeshBasicMaterial({ color: 0x6fd8ff, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
  const flames = [];
  for (const sd of [1, -1]) {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.16, 12).rotateX(PI / 2), CAR_MAT.chrome);
    p.position.set(sd * hw * 0.42, s.clear + 0.08, -hL - 0.03); body.add(p);
    const f = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.62, 10).rotateX(-PI / 2), flameMat);
    f.position.set(sd * hw * 0.42, s.clear + 0.08, -hL - 0.5); f.visible = false; body.add(f); flames.push(f);
  }
  // 车型专属部件
  const sp = s.spoiler;
  if (sp === 'lip') carBox(COL, paintPlain, hw * 1.7, 0.045, 0.26, 0, tailH + 0.045, -hL + 0.12, true);
  if (sp === 'duck') carBox(COL, paintPlain, hw * 1.8, 0.07, 0.34, 0, tailH + 0.08, -hL + 0.16, true, -0.22);
  if (sp === 'wing' || sp === 'big') {
    const H = sp === 'big' ? 0.5 : 0.3, W2 = sp === 'big' ? hw * 2.1 : hw * 1.9, darkWing = sp === 'big';
    for (const sd of [1, -1]) carStrut(COL, CAR_MAT.dark, [sd * hw * 0.55, tailH - 0.05, -hL + 0.32], [sd * hw * 0.55, tailH + H, -hL + 0.2], 0.06);
    carBox(COL, darkWing ? CAR_MAT.dark : paintPlain, W2, 0.045, 0.42, 0, tailH + H, -hL + 0.18, true, 0.1);
    for (const sd of [1, -1]) carBox(COL, CAR_MAT.dark, 0.04, 0.2, 0.44, sd * W2 / 2, tailH + H + 0.05, -hL + 0.18);
  }
  if (sp === 'fin') { carStrut(COL, paintPlain, [0, tailH, -hL + 0.9], [0, tailH + 0.28, -hL + 0.1], 0.05); carBox(COL, paintPlain, hw * 1.6, 0.035, 0.2, 0, tailH + 0.03, -hL + 0.1); }
  if (sp === 'rails') { for (const sd of [1, -1]) carBox(COL, CAR_MAT.dark, 0.05, 0.05, s.roofF - s.roofB - 0.2, sd * hw * s.rw * 0.92, s.roof + 0.08, (s.roofF + s.roofB) / 2); }
  if (sp === 'chrome') { carBox(COL, CAR_MAT.chrome, hw * 2.05, 0.11, 0.2, 0, s.clear + 0.1, hL + 0.03); carBox(COL, CAR_MAT.chrome, hw * 2.05, 0.11, 0.2, 0, s.clear + 0.1, -hL - 0.03); }
  if (sp === 'f1') {
    carBox(COL, paintPlain, 1.95, 0.045, 0.5, 0, 0.12, hL - 0.1, true);
    for (const sd of [1, -1]) { carBox(COL, paintPlain, 0.04, 0.16, 0.52, sd * 0.975, 0.18, hL - 0.1); carBox(COL, CAR_MAT.dark, 0.36, 0.3, 1.5, sd * 0.52, 0.4, -0.3); }
    for (const sd of [1, -1]) carStrut(COL, CAR_MAT.dark, [sd * 0.2, 0.5, -1.75], [sd * 0.2, 0.98, -hL + 0.3], 0.05);
    carBox(COL, paintPlain, 1.5, 0.045, 0.42, 0, 1.0, -hL + 0.22, true);
    for (const sd of [1, -1]) carBox(COL, paintPlain, 0.04, 0.26, 0.46, sd * 0.75, 1.06, -hL + 0.22);
    carBox(COL, CAR_MAT.dark, 0.5, 0.04, 0.16, 0, 0.86, 0.5);
    const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.15, 12, 10), M(new THREE.MeshStandardMaterial({ color: 0xffd60a, roughness: 0.3 })));
    helmet.position.set(0, 0.82, 0.0); body.add(helmet);
  }
  if (s.spare) { const sp2 = new THREE.Mesh(wheelGeo(s.r * 0.9, 0.24).tyre, CAR_MAT.tyre); sp2.rotation.y = PI / 2; sp2.position.set(0, s.deckH * 0.78, -hL - 0.14); body.add(sp2); }
  if (s.scoop) carBox(COL, CAR_MAT.dark, 0.5, 0.09, 0.34, 0, s.roof + 0.09, s.roofF - 0.5);
  if (s.pod) for (let k = 0; k < 4; k++) carBox(COL, headMat, 0.16, 0.12, 0.06, (k - 1.5) * 0.34, s.hood + 0.13, s.cowl + 0.1);
  if (s.neon) for (const sd of [1, -1]) carBox(COL, M(new THREE.MeshBasicMaterial({ color: 0x35f0ff, toneMapped: false })), 0.014, 0.035, s.cowl - s.roofB + 0.3, sd * (hw + 0.006), s.belt - 0.03, (s.cowl + s.roofB) / 2);
  let beacon = null;
  if (s.beacon) {
    carBox(COL, CAR_MAT.dark, 1.0, 0.07, 0.28, 0, s.roof + 0.07, (s.roofF + s.roofB) / 2);
    const mr = M(new THREE.MeshBasicMaterial({ color: 0xff2030, toneMapped: false })), mb = M(new THREE.MeshBasicMaterial({ color: 0x2a6bff, toneMapped: false }));
    carBox(body, mr, 0.46, 0.12, 0.24, -0.25, s.roof + 0.16, (s.roofF + s.roofB) / 2);
    carBox(body, mb, 0.46, 0.12, 0.24, 0.25, s.roof + 0.16, (s.roofF + s.roofB) / 2);
    beacon = [mr, mb];
  }
  // 输出合并后的静态小件（每辆车的车身小件从 ~35 个网格降到 5 个左右）
  for (const [mat, geos] of COL.groups) { const mm = new THREE.Mesh(carMerge(geos), mat); mm.castShadow = true; body.add(mm); }
  // 轮组：轮胎 + 多辐轮毂（含刹车盘与卡钳）；皮肤可给轮毂着色
  let rimMat = CAR_MAT.rim;
  if (skin.rim != null) { rimMat = M(CAR_MAT.rim.clone()); rimMat.color.setHex(skin.rim); rimMat.needsUpdate = true; }
  const wg = wheelGeo(s.r, 0.26), wheels = [];
  const wx = s.open ? 0.95 : hw - 0.17, axF = hL - 0.82, axB = -(hL - 0.82);
  for (const [x, z, front] of [[wx, axF, 1], [-wx, axF, 1], [wx, axB, 0], [-wx, axB, 0]]) {
    const pivot = new THREE.Group(); pivot.position.set(x, s.r, z); root.add(pivot);
    const spin = new THREE.Group(); pivot.add(spin);
    const t = new THREE.Mesh(wg.tyre, CAR_MAT.tyre); t.castShadow = true; spin.add(t);
    const rimMesh = new THREE.Mesh(wg.rim, rimMat); spin.add(rimMesh);
    wheels.push({ pivot, spin, front, r: s.r });
  }
  // 夜间灯光晕 + 地面阴影块
  const lampGlows = new THREE.Group(); lampGlows.visible = false; body.add(lampGlows);
  const mkGlow = (x, y, z, c, sz) => {
    const sp = new THREE.Sprite(M(new THREE.SpriteMaterial({ map: TX.glow(), color: c, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })));
    sp.position.set(x, y, z); sp.scale.setScalar(sz); lampGlows.add(sp);
  };
  mkGlow(lx, ly, hL + 0.2, 0xfff0c0, 1.1); mkGlow(-lx, ly, hL + 0.2, 0xfff0c0, 1.1);
  mkGlow(hw * 0.58, ty, -hL - 0.15, 0xff2a30, 0.7); mkGlow(-hw * 0.58, ty, -hL - 0.15, 0xff2a30, 0.7);
  const blob = new THREE.Mesh(new THREE.PlaneGeometry(s.W * 1.35, s.L * 1.12).rotateX(-PI / 2), M(new THREE.MeshBasicMaterial({ map: TX.glow(), color: 0x000000, transparent: true, opacity: 0.42, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })));
  blob.position.y = 0.03; blob.renderOrder = 1; root.add(blob);
  let underglow = null;
  if (skin.underglow != null) {
    underglow = new THREE.Mesh(new THREE.PlaneGeometry(s.W * 1.9, s.L * 1.55).rotateX(-PI / 2), M(new THREE.MeshBasicMaterial({ map: TX.glow(), color: skin.underglow, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })));
    underglow.position.y = 0.06; underglow.renderOrder = 2; root.add(underglow);
  }
  return {
    root, body, wheels, flames, beacon, lampGlows, underglow, mats, skin, spec: s,
    tail: tailMat, head: headMat,
    dims: { hw, hL, r: s.r, axF, axB },
    setBrake(on) { tailMat.color.setHex(on ? 0xff3038 : 0x8a1014); },
    dispose() { for (const m of mats) m.dispose(); },
  };
};
