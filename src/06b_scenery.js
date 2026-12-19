// ============================================================================
// 06b_scenery.js �?�?��：程序化低�?边形道具 + 实例化布�?
// ============================================================================
'use strict';
const PROP = (G.props = { geo: {} });
// 有机�?��（树�?/ 岩石 / 冰凌）：焊接重合顶点后重算法线，得到平滑曲面
const SMOOTH_PROPS = new Set(['pine', 'pineS', 'leafy', 'bush', 'rock', 'rockD', 'ice', 'spire', 'palm', 'cactus', 'balloon0', 'balloon1', 'balloon2', 'balloon3', 'pineL', 'pineSL', 'leafyL', 'pineM', 'pineSM', 'leafyM', 'bushL', 'rockL', 'rockDL']);
function smoothGeo(g) {
  const p = g.attributes.position.array, c = g.attributes.color.array, vp = [], vc = [], map = new Map(), idx = [];
  const key = (i) => Math.round(p[i] * 300) + ',' + Math.round(p[i + 1] * 300) + ',' + Math.round(p[i + 2] * 300);
  const add = (i) => { const k = key(i); let q = map.get(k); if (q === undefined) { q = vp.length / 3; map.set(k, q); vp.push(p[i], p[i + 1], p[i + 2]); vc.push(c[i], c[i + 1], c[i + 2]); } return q; };
  for (let t = 0; t + 8 < p.length; t += 9) {
    const ax = p[t + 3] - p[t], ay = p[t + 4] - p[t + 1], az = p[t + 5] - p[t + 2], bx = p[t + 6] - p[t], by = p[t + 7] - p[t + 1], bz = p[t + 8] - p[t + 2];
    if (Math.hypot(ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx) < 1e-7) continue;   // �?化三�?
    idx.push(add(t), add(t + 3), add(t + 6));
  }
  const o = new THREE.BufferGeometry();
  o.setAttribute('position', new THREE.Float32BufferAttribute(vp, 3)); o.setAttribute('color', new THREE.Float32BufferAttribute(vc, 3));
  o.setIndex(idx); o.computeVertexNormals();
  const na = o.attributes.normal.array;
  for (let i = 0; i < na.length; i += 3) if (!(Math.hypot(na[i], na[i + 1], na[i + 2]) > 0.3)) { na[i] = 0; na[i + 1] = 1; na[i + 2] = 0; }
  g.dispose(); return o;
}
function propGeo(name, make) { if (!PROP.geo[name]) PROP.geo[name] = SMOOTH_PROPS.has(name) ? smoothGeo(make()) : make(); return PROP.geo[name]; }
// 细分二十�?��团块：带�?��起伏的平滑树�?/ 岩石
const ICO_SRC = {};
function blobD(s, x, y, z, rx, ry, rz, col, colTop, seed, det) {
  const src = ICO_SRC[det] || (ICO_SRC[det] = new THREE.IcosahedronGeometry(1, det).attributes.position.array);
  const P = (i) => {
    const px = src[i * 3], py = src[i * 3 + 1], pz = src[i * 3 + 2];
    const j = 1 + (hash2(Math.round(px * 997), Math.round(py * 997) * 131 + Math.round(pz * 997) * 17, seed) - 0.5) * 0.55;
    return [x + px * rx * j, y + py * ry * j, z + pz * rz * j];
  };
  const t0 = clamp01(src[1] * 0.6 + 0.5), mix = (a, b, t) => ({ r: lerp(a.r, b.r, t), g: lerp(a.g, b.g, t), b: lerp(a.b, b.b, t) });
  for (let f = 0; f < src.length / 9; f++) {
    const t = clamp01((src[f * 9 + 1] + src[f * 9 + 4] + src[f * 9 + 7]) / 3 * 0.7 + 0.5);
    s.tri(P(f * 3), P(f * 3 + 1), P(f * 3 + 2), mix(col, colTop || col, t));
  }
}

// 实例批�?：按 420m 网格分块，便于�?锥剔�?
class InstBatch {
  constructor(scene, geo, mat, cast) { this.scene = scene; this.geo = geo; this.mat = mat; this.cast = !!cast; this.cells = new Map(); this.n = 0; this.farGeo = null; }
  add(x, y, z, ry, sx, sy, sz, tint) {
    const key = Math.floor(x / 420) + ',' + Math.floor(z / 420);
    let a = this.cells.get(key); if (!a) this.cells.set(key, (a = []));
    a.push([x, y, z, ry, sx, sy, sz, tint == null ? 0xffffff : tint]); this.n++;
  }
  // 全部实例按到赛道的距离分档后合并成少量实例化网格（每档一�?��显著减少绘制调用�?
  build() {
    const m4 = new THREE.Matrix4(), qt = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3(), c = new THREE.Color();
    const buckets = new Map();
    for (const cell of this.cells.values()) for (const it of cell) {
      let lv = 0;
      if (this.lod && this.dist) { const d = this.dist(it[0], it[2]); lv = this.lod.length - 1; for (let q = 0; q < this.lod.length; q++) if (d <= this.lod[q][0]) { lv = q; break; } }
      const key = this.lod ? lv : 0;
      if (!buckets.has(key)) buckets.set(key, []);
      buckets.get(key).push(it);
    }
    for (const [lv, arr] of buckets) {
      const im = new THREE.InstancedMesh(this.lod ? this.lod[lv][1] : this.geo, this.mat, arr.length);
      for (let i = 0; i < arr.length; i++) {
        const it = arr[i];
        e.set(0, it[3], 0); qt.setFromEuler(e); p.set(it[0], it[1], it[2]); s.set(it[4], it[5], it[6]);
        im.setMatrixAt(i, m4.compose(p, qt, s)); im.setColorAt(i, c.setHex(it[7]));
      }
      im.instanceMatrix.needsUpdate = true; im.instanceColor.needsUpdate = true;
      im.castShadow = this.cast && (!this.lod || this.lod[lv][0] <= 150);
      if (im.castShadow && this.mat && this.mat.map && this.mat.alphaTest) {
        im.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: this.mat.map, alphaTest: this.mat.alphaTest });
      }
      im.computeBoundingSphere();
      this.scene.add(im);
    }
    this.cells.clear();
  }
}

// ---------------------------------------------------------------- 道具几何
function gPalm() {
  const s = new TriSoup(), c1 = colLin(0x9a7a4e), c2 = colLin(0x7c6040), l1 = colLin(0x2f8f3a), l2 = colLin(0x58b84e);
  const segs = 5, H = 8.5, R = 5;
  const ring = (t, j) => { const a = (j / R) * TAU, r = lerp(0.3, 0.17, t); return [1.4 * t * t + r * Math.cos(a), H * t, r * Math.sin(a)]; };
  for (let k = 0; k < segs; k++) for (let j = 0; j < R; j++) s.quad(ring(k / segs, j), ring((k + 1) / segs, j), ring((k + 1) / segs, j + 1), ring(k / segs, j + 1), k % 2 ? c1 : c2);
  for (let f = 0; f < 9; f++) {
    const a = (f / 9) * TAU + 0.4, dx = Math.cos(a), dz = Math.sin(a), px = -dz, pz = dx, L = 4.2;
    const pt = (t, sg) => { const w = lerp(0.62, 0.06, t) * sg, d = L * t; return [1.4 + dx * d + px * w, H + 0.5 + 1.3 * t - 3.4 * t * t, dz * d + pz * w]; };
    for (let k = 0; k < 3; k++) { const t0 = k / 3, t1 = (k + 1) / 3; s.quad(pt(t0, -1), pt(t1, -1), pt(t1, 1), pt(t0, 1), (f + k) % 2 ? l1 : l2); }
  }
  return s.geometry();
}
function gPine(snow, det, nb) {
  const s = new TriSoup(), tk = colLin(0x4a3a2c), cs = snow ? [0x35624f, 0x3f7059, 0x4c8068, 0xdfe9ee] : [0x1f5230, 0x27653a, 0x2f7843, 0x3a8a4e];
  s.cyl(0, 0, 0, 0.3, 0.18, 3.6, 7, tk, null);
  [[0, 2.3, 3.2, 2.3], [0.15, 4.0, 2.7, 2.6], [-0.2, 5.6, 1.9, 2.4], [0, 7.0, 1.1, 2.0]].slice(0, nb || 4).forEach((t, i) => blobD(s, t[0], t[1], 0, t[2], t[3] * 0.7, t[2], colLin(cs[i]), colLin(snow ? 0xf4f8fc : cs[3]), 11 + i, det));
  return s.geometry();
}
function gLeafy(det, nb) {
  const s = new TriSoup(), tk = colLin(0x4f3b28), a = colLin(0x2a6a30), b = colLin(0x6aa844);
  s.cyl(0, 0, 0, 0.36, 0.22, 3.6, 7, tk, null);
  s.cyl(0.9, 2.2, 0.5, 0.13, 0.08, 1.6, 5, tk, null); s.cyl(-0.8, 2.4, -0.6, 0.13, 0.07, 1.6, 5, tk, null);
  if ((nb || 4) < 4) { blobD(s, 0, 4.9, 0, 2.7, 2.2, 2.7, a, b, 1, det); blobD(s, 0.2, 6.3, 0.4, 1.7, 1.3, 1.7, a, b, 4, det); return s.geometry(); }
  blobD(s, 0, 4.9, 0, 2.7, 2.2, 2.7, a, b, 1, det); blobD(s, 1.7, 3.9, 0.8, 1.8, 1.5, 1.8, a, b, 2, det);
  blobD(s, -1.5, 4.1, -1.0, 1.9, 1.6, 1.9, a, b, 3, det); blobD(s, 0.2, 6.3, 0.4, 1.7, 1.3, 1.7, a, b, 4, det);
  return s.geometry();
}
function gBush(det) { const s = new TriSoup(), a = colLin(0x2f6e34), b = colLin(0x74b04c); blobD(s, 0, 0.65, 0, 1.15, 0.8, 1.15, a, b, 4, det); blobD(s, 0.95, 0.45, 0.3, 0.75, 0.55, 0.75, a, b, 5, det); return s.geometry(); }
function gRock(dark, det) {
  const s = new TriSoup(), a = colLin(dark ? 0x2a2426 : 0x7d786c), b = colLin(dark ? 0x5a4642 : 0xb5afa2);
  blobD(s, 0, 0.42, 0, 1.5, 0.95, 1.25, a, b, 6, det); blobD(s, 1.05, 0.25, 0.5, 0.65, 0.45, 0.6, a, b, 8, det);
  return s.geometry();
}
function gCactus() {
  const s = new TriSoup(), g = colLin(0x3f8f4a), g2 = colLin(0x5fae5a);
  s.cyl(0, 0, 0, 0.42, 0.34, 4.8, 7, g, g2);
  s.box(0.85, 2.2, 0, 1.2, 0.5, 0.5, g); s.cyl(1.35, 2.0, 0, 0.28, 0.24, 2.0, 6, g, g2);
  s.box(-0.8, 3.0, 0, 1.1, 0.46, 0.46, g); s.cyl(-1.25, 2.8, 0, 0.26, 0.22, 1.5, 6, g, g2);
  return s.geometry();
}
function gBurnt() {
  const s = new TriSoup(), d = colLin(0x241c1c), d2 = colLin(0x3a2c2a);
  s.cyl(0, 0, 0, 0.34, 0.14, 5.6, 5, d, d2); s.cyl(0.8, 2.8, 0, 0.14, 0.05, 2.0, 4, d2, null);
  s.cyl(-0.7, 3.6, 0.3, 0.12, 0.04, 1.8, 4, d, null); s.cyl(0.2, 4.6, -0.6, 0.1, 0.03, 1.4, 4, d2, null);
  return s.geometry();
}
function gSpike(c1, c2) { const s = new TriSoup(), a = colLin(c1), b = colLin(c2); s.cyl(0, 0, 0, 1.0, 0, 4.6, 5, a, null); s.cyl(0.9, 0, 0.4, 0.6, 0, 2.6, 5, b, null); s.cyl(-0.7, 0, -0.5, 0.5, 0, 2.0, 5, a, null); return s.geometry(); }
function gSnowman() {
  const s = new TriSoup(), w = colLin(0xf8fbff), w2 = colLin(0xdfe8f2), o = colLin(0xff7a1a), k = colLin(0x1a1a1a);
  s.blob(0, 0.6, 0, 0.72, 0.62, 0.72, w2, w, 1); s.blob(0, 1.5, 0, 0.5, 0.45, 0.5, w2, w, 2); s.blob(0, 2.2, 0, 0.34, 0.32, 0.34, w2, w, 3);
  s.box(0, 2.2, 0.4, 0.08, 0.08, 0.32, o); s.box(0, 2.62, 0, 0.42, 0.3, 0.42, k); s.box(0, 2.48, 0, 0.6, 0.05, 0.6, k);
  return s.geometry();
}
function gLamp() {
  const s = new TriSoup(), d = colLin(0x4a4f5a), h = colLin(0xf2f2e6);
  s.box(0, 4.0, 0, 0.2, 8.0, 0.2, d); s.box(1.0, 7.9, 0, 2.2, 0.16, 0.16, d); s.box(2.0, 7.76, 0, 0.9, 0.14, 0.4, h);
  return s.geometry();
}
function gTires() { const s = new TriSoup(), a = colLin(0xd62828), b = colLin(0xf2f2f2), c = colLin(0x1d1d1d); for (let k = 0; k < 3; k++) s.cyl(0, k * 0.3, 0, 0.5, 0.5, 0.28, 8, [a, b, c][k], c); return s.geometry(); }
function gCone() { const s = new TriSoup(), o = colLin(0xff6b00), w = colLin(0xffffff); s.box(0, 0.03, 0, 0.5, 0.06, 0.5, o); s.cyl(0, 0.06, 0, 0.2, 0.12, 0.3, 6, o, null); s.cyl(0, 0.36, 0, 0.12, 0.07, 0.2, 6, w, null); s.cyl(0, 0.56, 0, 0.07, 0.02, 0.2, 6, o, null); return s.geometry(); }
function gCabin(snow) {
  const s = new TriSoup(), w = colLin(0x7a5230), w2 = colLin(0x5e3d22), r = colLin(snow ? 0xf4f8fc : 0x8a3a2a), win = colLin(0xffd98a), dr = colLin(0x3a2a1c);
  s.box(0, 1.5, 0, 6, 3, 5, w, w2);
  const x0 = -3.4, x1 = 3.4, z0 = -2.9, z1 = 2.9, y0 = 3.0, y1 = 4.7;
  s.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, 0], [x0, y1, 0], r); s.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, 0], [x1, y1, 0], r);
  s.tri([x0, y0, z0], [x0, y0, z1], [x0, y1, 0], w2); s.tri([x1, y0, z1], [x1, y0, z0], [x1, y1, 0], w2);
  s.box(0, 1.1, 2.52, 1.0, 2.2, 0.1, dr); s.box(-1.8, 1.8, 2.52, 1.1, 1.0, 0.1, win); s.box(1.8, 1.8, 2.52, 1.1, 1.0, 0.1, win);
  s.box(1.8, 5.2, -0.8, 0.7, 1.6, 0.7, colLin(0x6e737c));
  return s.geometry();
}
function gTurbineTower() { const s = new TriSoup(), w = colLin(0xeef1f4), w2 = colLin(0xc9ced6); s.cyl(0, 0, 0, 1.7, 0.95, 46, 8, w, null); s.box(0, 46.6, 0.6, 1.7, 1.7, 4.6, w2); return s.geometry(); }
function gRotor() {
  const s = new TriSoup(), w = colLin(0xf6f8fa), hub = colLin(0xd0d5db);
  s.box(0, 0, 0, 1.6, 1.6, 1.2, hub);
  for (let b = 0; b < 3; b++) {
    const a = (b / 3) * TAU, dx = Math.cos(a), dy = Math.sin(a), px = -dy, py = dx;
    const p = (t, sg) => { const w2 = lerp(0.9, 0.18, t) * sg, d = 1 + 23 * t; return [dx * d + px * w2, dy * d + py * w2, 0]; };
    s.quad(p(0, -1), p(1, -1), p(1, 1), p(0, 1), w);
  }
  return s.geometry();
}
function gBalloon(hexA, hexB) {
  const s = new TriSoup(), cA = colLin(hexA), cB = colLin(hexB), bk = colLin(0x7a5230);
  const src = new THREE.IcosahedronGeometry(1, 1).attributes.position.array;
  for (let f = 0; f < 80; f++) {
    const pts = [];
    for (let v = 0; v < 3; v++) {
      const x = src[(f * 3 + v) * 3], y = src[(f * 3 + v) * 3 + 1], z = src[(f * 3 + v) * 3 + 2], k = y < 0 ? 1 + y * 0.45 : 1;
      pts.push([x * 7 * k, y * 8.5 + (y < 0 ? y * 1.5 : 0), z * 7 * k]);
    }
    const ang = Math.atan2((pts[0][2] + pts[1][2] + pts[2][2]) / 3, (pts[0][0] + pts[1][0] + pts[2][0]) / 3);
    s.tri(pts[0], pts[1], pts[2], Math.floor(((ang + PI) / TAU) * 8 + 0.5) % 2 ? cA : cB);
  }
  s.box(0, -12.6, 0, 1.8, 1.3, 1.8, bk);
  for (const p of [[0.8, 0.8], [-0.8, 0.8], [0.8, -0.8], [-0.8, -0.8]]) s.box(p[0] * 0.75, -10.6, p[1] * 0.75, 0.06, 2.8, 0.06, bk);
  return s.geometry();
}
function gBoat(hullHex) {
  const s = new TriSoup(), hull = colLin(hullHex), deck = colLin(0xf4f1e8), sail = colLin(0xffffff), sail2 = colLin(0xffe9c9), mast = colLin(0x5a4a3a);
  const L = 3.6, W = 1.2, y0 = -0.3, y1 = 0.9;
  const bl = [-W, y0, -L], br = [W, y0, -L], fl = [-W, y0, L * 0.5], fr = [W, y0, L * 0.5], bow = [0, y0, L];
  const BL = [-W, y1, -L], BR = [W, y1, -L], FL = [-W * 0.9, y1, L * 0.55], FR = [W * 0.9, y1, L * 0.55], BOW = [0, y1 + 0.2, L + 0.3];
  s.quad(bl, fl, FL, BL, hull); s.quad(br, BR, FR, fr, hull); s.quad(bl, BL, BR, br, hull);
  s.tri(fl, bow, BOW, hull); s.tri(fl, BOW, FL, hull); s.tri(bow, fr, FR, hull); s.tri(bow, FR, BOW, hull);
  s.quad(BL, FL, FR, BR, deck); s.tri(FL, BOW, FR, deck);
  s.box(0, 5.2, 0.4, 0.16, 9.2, 0.16, mast);
  s.tri([0, 1.6, 0.25], [0, 9.6, 0.3], [0, 1.6, -3.3], sail); s.tri([0, 1.4, 0.6], [0, 8.6, 0.5], [0, 1.4, 3.6], sail2);
  return s.geometry();
}
function gLighthouse() {
  const s = new TriSoup(), w = colLin(0xf4f1ea), r = colLin(0xd62828), d = colLin(0x2b2f3a), y = colLin(0xffe9a0);
  for (let k = 0; k < 6; k++) s.cyl(0, k * 5, 0, lerp(3.2, 2.0, k / 6), lerp(3.2, 2.0, (k + 1) / 6), 5, 10, k % 2 ? w : r, null);
  s.cyl(0, 30, 0, 2.9, 2.9, 0.5, 10, d, d); s.cyl(0, 30.5, 0, 1.6, 1.6, 2.4, 8, y, null); s.cyl(0, 32.9, 0, 2.1, 0, 2.3, 8, r, null);
  return s.geometry();
}

const LAMPS = { coast: 0.5, forest: 0.3, city: 1, desert: 0.4, snow: 0.4, volcano: 0.6, stadium: 0.7 };

G.World.prototype.buildScenery = function () {
  const tr = this.track, N = tr.n, B = this.biome, biome = this.def.biome, water = B.water;
  const rnd = mulberry32(this.seed * 7 + 13), den = this.q.trees;
  this.propMat = this.ownMat(new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.92, metalness: 0 }));
  const cast = !!this.q.shadow;
  const batch = (geo, c, farGeo, mat) => { const b = new InstBatch(this.scene, geo, mat || this.propMat, c); b.lod = farGeo; b.dist = (x, z) => { this.nearTrack(x, z); return this._d; }; return b; };
  // 真实植�?：交叉面片（贴图来自 Poly Haven CC0 模型的�?屏渲染）
  const bbGeo = (() => { const g = new THREE.BufferGeometry(), p = [], uv = [], idx = [];
    for (let k = 0; k < 2; k++) { const a = k * Math.PI / 2, cx = Math.cos(a) * 0.5, cz = Math.sin(a) * 0.5; p.push(-cx, 0, -cz, cx, 0, cz, cx, 1, cz, -cx, 1, -cz); uv.push(0, 0, 1, 0, 1, 1, 0, 1); const b = k * 4; idx.push(b, b + 1, b + 2, b, b + 2, b + 3); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g; })();
  const bbMat = (file) => { const m = this.ownMat(new THREE.MeshStandardMaterial({ map: G.A.sprite(file), alphaTest: 0.42, side: THREE.DoubleSide, roughness: 0.86, metalness: 0 })); return m; };
  const bbIsland = batch(bbGeo, false, null, bbMat('tree_island2.png')), bbFir = batch(bbGeo, false, null, bbMat('tree_fir.png')), bbFirS = batch(bbGeo, false, null, bbMat('tree_fir_snow.png')), bbShrub = batch(bbGeo, false, null, bbMat('shrub.png')), bbGrass = batch(bbGeo, false, null, bbMat('grass_clump.png')), bbRock = batch(bbGeo, false, null, bbMat('rock_big.png')), bbJac = batch(bbGeo, false, null, bbMat('tree_jacaranda.png')), bbSmall = batch(bbGeo, false, null, bbMat('tree_small.png')), bbIslandSnow = batch(bbGeo, false, null, bbMat('tree_island2_snow.png')), cliffC = batch(bbGeo, false, null, bbMat('cliff_coast.png')), cliffC2 = batch(bbGeo, false, null, bbMat('cliff_coast2.png')), cliffD = batch(bbGeo, false, null, bbMat('cliff_desert.png')), rockF = batch(bbGeo, false, null, bbMat('rockface.png')), boulderB = batch(bbGeo, false, null, bbMat('boulder1.png')), bouldersD = batch(bbGeo, false, null, bbMat('boulders_desert.png')), rocksS = batch(bbGeo, false, null, bbMat('rocks_small.png')), benchB = batch(bbGeo, false, null, bbMat('bench.png')), benchW = batch(bbGeo, false, null, bbMat('bench_wood.png')), hydrantB = batch(bbGeo, false, null, bbMat('hydrant.png')), planterB = batch(bbGeo, false, null, bbMat('planter.png')), barrelsB = batch(bbGeo, false, null, bbMat('barrels.png')), polesB = batch(bbGeo, false, null, bbMat('poles.png')), lamp2B = batch(bbGeo, false, null, bbMat('lamp2.png')), whaleB = batch(bbGeo, false, null, bbMat('whale.png')), fernB = batch(bbGeo, false, null, bbMat('fern.png')), grassBB = batch(bbGeo, false, null, bbMat('grassb.png')), flower1B = batch(bbGeo, false, null, bbMat('flower1.png')), flower2B = batch(bbGeo, false, null, bbMat('flower2.png')), shrub2B = batch(bbGeo, false, null, bbMat('shrub2.png')), stumpB = batch(bbGeo, false, null, bbMat('stump.png')), plantB = batch(bbGeo, false, null, bbMat('potted_plant.png')), sharkB = batch(bbGeo, false, null, bbMat('shark.png')), horseB = batch(bbGeo, false, null, bbMat('horse.png')), gateB = batch(bbGeo, false, null, bbMat('gate.png')), chainB = batch(bbGeo, false, null, bbMat('chainfence.png')), planter2B = batch(bbGeo, false, null, bbMat('planter2.png')), quiverB = batch(bbGeo, false, null, bbMat('quiver.png')), deadB = batch(bbGeo, false, null, bbMat('deadtree.png')), mossB = batch(bbGeo, false, null, bbMat('mossrock.png')), rooibosB = batch(bbGeo, false, null, bbMat('rooibos.png')), coastRocksB = batch(bbGeo, false, null, bbMat('coastrocks.png')), namaB = batch(bbGeo, false, null, bbMat('namarocks.png')), shrub3B = batch(bbGeo, false, null, bbMat('shrub3.png')), shrub4B = batch(bbGeo, false, null, bbMat('shrub4.png')), flower3B = batch(bbGeo, false, null, bbMat('flower3.png')), potted2B = batch(bbGeo, false, null, bbMat('potted2.png')), coastRocks3B = batch(bbGeo, false, null, bbMat('coastrocks3.png')), deadTrunkB = batch(bbGeo, false, null, bbMat('deadtrunk.png')), cliffD2B = batch(bbGeo, false, null, bbMat('cliff_desert2.png')), rock07B = batch(bbGeo, false, null, bbMat('rock07.png')), rock09B = batch(bbGeo, false, null, bbMat('rock09.png')), coastR4B = batch(bbGeo, false, null, bbMat('coastrocks4.png')), narock2B = batch(bbGeo, false, null, bbMat('narock2.png')), narock3B = batch(bbGeo, false, null, bbMat('narock3.png')), planter3B = batch(bbGeo, false, null, bbMat('planter3.png')), potted3B = batch(bbGeo, false, null, bbMat('potted3.png')), pierB = batch(bbGeo, false, null, bbMat('pier.png'));
  const P = (i, lat, dy) => [tr.x[i] + tr.rx[i] * lat, tr.y[i] + lat * tr.bank[i] + (dy || 0), tr.z[i] + tr.rz[i] * lat];
  const idxDist = (a, b) => { const d = Math.abs(a - b); return Math.min(d, N - d); };
  const groundOK = (h) => !water || h > water.level + 0.8;
  const TINTS = [0xffffff, 0xe6ffe0, 0xd4f0cc, 0xfff6d0, 0xc8e8d8];

  // 随机散布
  const scatter = (bt, count, minD, maxD, o) => {
    o = o || {};
    count = Math.round(count * (o.fixed ? 1 : den));
    let placed = 0, tries = 0;
    while (placed < count && tries++ < count * 7 + 30) {
      const x = this.fx0 + rnd() * this.fw, z = this.fz0 + rnd() * this.fh;
      const d = this.nearTrack(x, z), dd = this._d;
      if (d < 0 || dd < minD || dd > maxD || this.edgeFade(x, z) > 0.04) continue;
      if (dd < tr.cw[d] + 2.5) continue;
      if (rnd() > Math.pow(1 - (dd - minD) / (maxD - minD), 0.7) + 0.1) continue;   // 靠近赛道更密
      const h = this.heightAt(x, z);
      if (!o.allowWater && !groundOK(h)) continue;
      const sc = (o.s || 1) * (0.72 + rnd() * 0.62);
      bt.add(x, h - 0.12 + ((o && o.yoff) || 0), z, rnd() * TAU, sc, sc * (o.sy || 1), sc, o.tint ? o.tint[Math.floor(rnd() * o.tint.length)] : 0xffffff);
      placed++;
    }
  };
  // 沿路两侧成排
  const row = (bt, step, offMin, offMax, o) => {
    o = o || {};
    for (let i = 0; i < N; i += step) {
      if (tr.tunnel[i] || (tr.bridge[i] && !o.onBridge)) continue;
      for (const side of o.sides || [-1, 1]) {
        if (o.skip && rnd() < o.skip) continue;
        const lat = side * (tr.cw[i] + offMin + rnd() * (offMax - offMin));
        const x = tr.x[i] + tr.rx[i] * lat, z = tr.z[i] + tr.rz[i] * lat;
        const j = this.nearTrack(x, z);
        if (j < 0 || this._d < tr.cw[j] + 2.5) continue;
        const h = this.heightAt(x, z);
        if (!o.allowWater && !groundOK(h)) continue;
        const sc = (o.s || 1) * (0.75 + rnd() * 0.55);
        bt.add(x, h - 0.12 + ((o && o.yoff) || 0), z, rnd() * TAU, sc, sc * (o.sy || 1), sc, o.tint ? o.tint[Math.floor(rnd() * o.tint.length)] : 0xffffff);
      }
    }
  };

  const far = (n, f) => propGeo(n, f);
  const LOD3 = (a, b, c) => [[45, a], [200, b], [1e9, c]], LOD2 = (a, b) => [[150, a], [1e9, b]];
  const palm = batch(propGeo('palm', gPalm), cast), pine = batch(propGeo('pine', () => gPine(false, 1)), cast, LOD3(propGeo('pine', () => gPine(false, 1, 3)), far('pineM', () => gPine(false, 0)), far('pineL', () => gPine(false, 0, 2)))), snowPine = batch(propGeo('pineS', () => gPine(true, 1)), cast, LOD3(propGeo('pineS', () => gPine(true, 1, 3)), far('pineSM', () => gPine(true, 0)), far('pineSL', () => gPine(true, 0, 2))));
  const leafy = batch(propGeo('leafy', () => gLeafy(1)), cast, LOD3(propGeo('leafy', () => gLeafy(1, 3)), far('leafyM', () => gLeafy(0)), far('leafyL', () => gLeafy(0, 2)))), bush = batch(propGeo('bush', () => gBush(1)), false, LOD2(propGeo('bush', () => gBush(1)), far('bushL', () => gBush(0)))), rock = batch(propGeo('rock', () => gRock(false, 1)), cast, LOD2(propGeo('rock', () => gRock(false, 1)), far('rockL', () => gRock(false, 0)))), darkRock = batch(propGeo('rockD', () => gRock(true, 1)), cast, LOD2(propGeo('rockD', () => gRock(true, 1)), far('rockDL', () => gRock(true, 0))));
  const cactus = batch(propGeo('cactus', gCactus), cast), burnt = batch(propGeo('burnt', gBurnt), cast), ice = batch(propGeo('ice', () => gSpike(0xa8dcf2, 0xe2f6ff)), false), spire = batch(propGeo('spire', () => gSpike(0x241c1e, 0x3a2a28)), cast);
  const snowman = batch(propGeo('snowman', gSnowman), false), cabin = batch(propGeo('cabin', () => gCabin(false)), cast), cabinS = batch(propGeo('cabinS', () => gCabin(true)), cast);
  const tires = batch(propGeo('tires', gTires), false), cone = batch(propGeo('cone', gCone), false);
  for (const bt of [bbIsland, bbFir, bbFirS, bbJac, bbSmall, bbShrub, shrub2B, stumpB]) bt.cast = true;   // 面片树/灌木/树桩投阴影（带 alpha 深度材质）
  const all = [palm, pine, snowPine, leafy, bush, rock, darkRock, cactus, burnt, ice, spire, snowman, cabin, cabinS, tires, cone, bbIsland, bbFir, bbFirS, bbShrub, bbGrass, bbRock, bbJac, bbSmall, cliffC, cliffC2, cliffD, rockF, boulderB, bouldersD, rocksS, benchB, benchW, hydrantB, planterB, barrelsB, polesB, lamp2B, whaleB, fernB, grassBB, flower1B, flower2B, shrub2B, stumpB, plantB, sharkB, horseB, gateB, chainB, planter2B, quiverB, deadB, mossB, rooibosB, coastRocksB, namaB, shrub3B, shrub4B, flower3B, potted2B, coastRocks3B, deadTrunkB, cliffD2B, rock07B, rock09B, coastR4B, narock2B, narock3B, planter3B, potted3B, pierB];

  if (biome === 'coast') {
    row(cliffC, 9, 14, 26, { skip: 0.45, s: 13, sy: 0.11, yoff: -0.2 });
    scatter(cliffC2, 26, 26, 130, { s: 13, sy: 0.26, yoff: -0.3, tint: [0xf2f0ea, 0xe6e2d8, 0xffffff] });
    scatter(rocksS, 220, 12, 140, { s: 3.0, sy: 0.18, yoff: -0.05 });
    scatter(boulderB, 90, 14, 150, { s: 3.2, sy: 0.81, yoff: -0.2, tint: [0xe8e4dc, 0xd8d2c8, 0xffffff] });
    scatter(whaleB, 3, 20, 60, { s: 3.4, sy: 1.25 });
    scatter(benchW, 22, 12, 40, { s: 2.3, sy: 0.69 });
    scatter(planterB, 26, 12, 50, { s: 2.2, sy: 0.48 });
    scatter(barrelsB, 26, 14, 60, { s: 1.8, sy: 0.27 });
    scatter(grassBB, 420, 8, 70, { s: 1.6, sy: 0.09 });
    scatter(flower1B, 140, 9, 60, { s: 0.9, sy: 0.21, yoff: 0.05 });
    scatter(flower2B, 140, 9, 60, { s: 0.9, sy: 0.13, yoff: 0.05 });
    scatter(fernB, 140, 10, 70, { s: 1.6, sy: 0.28 });
    scatter(stumpB, 20, 14, 70, { s: 1.8, sy: 0.45 });
    scatter(coastRocksB, 60, 14, 150, { s: 5.5, sy: 0.38, yoff: -0.3, tint: [0xf0ece4, 0xe0dcd2] }); scatter(mossB, 40, 12, 100, { s: 2.8, sy: 0.25, yoff: -0.05, tint: [0xd8e2c8] });
    scatter(coastRocks3B, 50, 14, 150, { s: 6, sy: 0.17, yoff: -0.2, tint: [0xf2eee6, 0xe4e0d6] }); scatter(shrub3B, 100, 10, 100, { s: 2, sy: 0.31 }); scatter(flower3B, 140, 9, 60, { s: 1.0, sy: 0.08, yoff: 0.05 });
    scatter(coastR4B, 50, 14, 150, { s: 6.5, sy: 0.12, yoff: -0.1, tint: [0xf2eee6, 0xe4e0d6] });
    scatter(sharkB, 2, 12, 40, { s: 1.8, sy: 1.15 }); scatter(plantB, 16, 10, 45, { s: 0.7, sy: 2.36 }); scatter(gateB, 2, 20, 60, { s: 5, sy: 1.02 });
    row(bbIsland, 5, 4, 18, { skip: 0.35, s: 9.5, sy: 1.0 }); scatter(bbIsland, 340, 24, 320, { s: 10.5, sy: 1.0 }); scatter(bbJac, 110, 26, 280, { s: 8.5, sy: 1.0 }); scatter(bbSmall, 170, 14, 240, { s: 5.5, sy: 1.0 });
    scatter(bbGrass, 380, 10, 70, { s: 1.4, sy: 1.1 }); scatter(bbShrub, 180, 12, 160, { s: 2.0, sy: 1.5 });
    scatter(bush, 500, 14, 260, { tint: TINTS }); scatter(bbRock, 90, 16, 340, { s: 2.6, sy: 1.8 }); scatter(rock, 80, 16, 340, { s: 1.3 });
  } else if (biome === 'forest') {
    scatter(cliffC2, 36, 22, 140, { s: 15, sy: 0.26, yoff: -0.4, tint: [0xd8e4cc, 0xc8d8bc, 0xe8f0dc] });
    scatter(boulderB, 70, 12, 140, { s: 3.0, sy: 0.81, yoff: -0.2, tint: [0xbfd0b0, 0xaec4a0] });
    scatter(fernB, 420, 8, 80, { s: 1.7, sy: 0.28 }); scatter(grassBB, 420, 8, 70, { s: 1.6, sy: 0.09 });
    scatter(flower1B, 140, 10, 70, { s: 0.9, sy: 0.21, yoff: 0.05 }); scatter(flower2B, 140, 10, 70, { s: 0.9, sy: 0.13, yoff: 0.05 });
    scatter(stumpB, 60, 12, 90, { s: 2.0, sy: 0.45, yoff: -0.1 });
    scatter(shrub2B, 180, 10, 100, { s: 2.4, sy: 0.29, tint: [0xd8f0c8, 0xc8e4b8] });
    scatter(mossB, 140, 10, 120, { s: 3.2, sy: 0.25, yoff: -0.05, tint: [0xc8d8b8, 0xb4c8a4] }); scatter(deadB, 40, 14, 110, { s: 3.5, sy: 0.27, yoff: -0.05, tint: [0x8a8f72, 0x7a8068] });
    scatter(shrub3B, 150, 10, 100, { s: 2.2, sy: 0.31, tint: [0xd8f0c8, 0xc8e4b8] }); scatter(shrub4B, 130, 10, 100, { s: 2.2, sy: 0.38, tint: [0xd8f0c8, 0xe4f4d8] }); scatter(flower3B, 120, 9, 60, { s: 1.0, sy: 0.08, yoff: 0.05 });
    scatter(rock09B, 60, 12, 120, { s: 3.0, sy: 0.65, yoff: -0.2, tint: [0xbfd0b0, 0xaec4a0] });
    row(bbFir, 9, 3, 16, { skip: 0.5, s: 11, sy: 1.0, tint: [0xd8ead0, 0xc8dcc0, 0xa8c8a0] }); scatter(bbFir, 150, 16, 360, { s: 12, sy: 1.0, tint: [0xd8ead0, 0xc8dcc0, 0xa8c8a0] });
    row(bbIsland, 5, 3, 16, { skip: 0.3, s: 9.5, sy: 1.0, tint: [0xe0f4d8, 0xd0ecc8, 0xffffff, 0xeefce0] }); scatter(bbIsland, 560, 12, 340, { s: 10.5, sy: 1.0, tint: [0xe0f4d8, 0xd0ecc8, 0xffffff, 0xeefce0] }); scatter(bbJac, 260, 16, 320, { s: 7.5, sy: 1.0, tint: [0xe8ffe0, 0xd8f0d0, 0xffffff] }); scatter(bbSmall, 240, 12, 260, { s: 5.5, sy: 1.0, tint: [0xe8ffe0, 0xd8f0d0, 0xffffff] });
    scatter(bbGrass, 360, 10, 70, { s: 1.4, sy: 1.1 }); scatter(bbShrub, 220, 10, 140, { s: 1.8, sy: 1.4 });
    scatter(bush, 380, 12, 220, { tint: TINTS }); scatter(bbRock, 150, 14, 320, { s: 2.4, sy: 1.7 });
    scatter(cabin, 6, 24, 90, { fixed: true, s: 1.1 });
  } else if (biome === 'desert') {
    row(cliffD, 10, 22, 44, { skip: 0.45, s: 16, sy: 0.39, yoff: -0.6, tint: [0xffe6cc, 0xf4d2b4] });
    scatter(cliffD, 30, 30, 160, { s: 18, sy: 0.39, yoff: -0.8, tint: [0xffead4, 0xf6d6ba] });
    scatter(bouldersD, 140, 12, 140, { s: 6.5, sy: 0.29, yoff: -0.3, tint: [0xffdcb4, 0xf2c8a4] });
    scatter(boulderB, 130, 12, 140, { s: 3.6, sy: 0.81, yoff: -0.25, tint: [0xffc8a0, 0xf6b890] });
    scatter(rocksS, 220, 10, 100, { s: 2.8, sy: 0.18, yoff: -0.05, tint: [0xffd8b8, 0xf0c8a8] });
    scatter(polesB, 10, 16, 70, { s: 9, sy: 0.54, yoff: -0.4 });
    scatter(quiverB, 70, 14, 150, { s: 4.5, sy: 2.42, yoff: -0.2, tint: [0xe8f0d0, 0xd8e8c0] }); scatter(rooibosB, 160, 10, 120, { s: 2.2, sy: 0.25, tint: [0xe8e0b8, 0xdcd0a0] }); scatter(namaB, 120, 12, 140, { s: 7.5, sy: 0.12, yoff: -0.1, tint: [0xffe0c0, 0xf2d0aa] }); scatter(deadB, 24, 18, 120, { s: 4.5, sy: 0.27, yoff: -0.05, tint: [0xd8c8b0] });
    scatter(deadTrunkB, 50, 14, 130, { s: 5.5, sy: 0.09, tint: [0xd8c8b0, 0xc8b8a0] }); scatter(flower3B, 100, 10, 70, { s: 0.9, sy: 0.08, yoff: 0.05, tint: [0xffe0b0] }); scatter(shrub3B, 80, 12, 110, { s: 1.8, sy: 0.31, tint: [0xe8e0b8] });
    scatter(cliffD2B, 26, 24, 150, { s: 12, sy: 0.62, yoff: -0.8, tint: [0xffe4c8, 0xf2d0b4] }); scatter(rock07B, 110, 12, 130, { s: 3.4, sy: 0.86, yoff: -0.2, tint: [0xffd8b0, 0xf0c8a0] }); scatter(rock09B, 90, 12, 130, { s: 3.2, sy: 0.65, yoff: -0.2, tint: [0xf6d4b2] }); scatter(narock2B, 80, 14, 140, { s: 4.2, sy: 0.40, yoff: -0.2, tint: [0xffdcb4] }); scatter(narock3B, 70, 14, 140, { s: 3.2, sy: 0.78, yoff: -0.25, tint: [0xf6d0aa] });
    row(cactus, 7, 4, 20, { skip: 0.5, s: 1.1 }); scatter(cactus, 900, 20, 320, { s: 1.2 });
    scatter(bbRock, 320, 12, 360, { s: 3.0, sy: 2.0, tint: [0xf2d8b8, 0xe8c8a0, 0xdcc0a0] }); scatter(rock, 420, 14, 360, { s: 1.9, sy: 1.2 }); scatter(bush, 420, 12, 220, { tint: [0xd8c890, 0xc8b070, 0xe8d8a0] });
  } else if (biome === 'snow') {
    row(rockF, 12, 22, 44, { skip: 0.5, s: 20, sy: 0.64, yoff: -1.5, tint: [0xb8c4d4, 0xa8b4c8] });
    scatter(cliffC2, 26, 26, 140, { s: 15, sy: 0.26, yoff: -0.4, tint: [0xe8eef4, 0xdce6f0] });
    scatter(boulderB, 90, 12, 140, { s: 3.4, sy: 0.81, yoff: -0.2, tint: [0xe4ecf4, 0xd0dae6] });
    scatter(polesB, 12, 16, 70, { s: 9, sy: 0.54, yoff: -0.4, tint: [0xd0d8e4] });
    scatter(stumpB, 20, 12, 80, { s: 2.0, sy: 0.45, yoff: -0.1, tint: [0x9a8a7a] });
    scatter(coastRocksB, 40, 16, 150, { s: 5.5, sy: 0.38, yoff: -0.3, tint: [0xdce6f2, 0xccd8e8] }); scatter(deadB, 60, 14, 120, { s: 4.2, sy: 0.27, yoff: -0.05, tint: [0x6a6e78, 0x585c66] });
    scatter(coastR4B, 40, 16, 150, { s: 6.5, sy: 0.12, yoff: -0.1, tint: [0xe0e8f2, 0xd0dae8] });
    row(bbIsland, 6, 3, 16, { skip: 0.4, s: 9, sy: 1.0, tint: [0xcfe8d8, 0xe0f4ec, 0xd8ecd8, 0xeef6f0] }); scatter(bbIsland, 360, 12, 340, { s: 10, sy: 1.0, tint: [0xcfe8d8, 0xe0f4ec, 0xd8ecd8, 0xeef6f0] }); row(bbFirS, 9, 3, 16, { skip: 0.5, s: 11, sy: 1.0 }); scatter(bbFirS, 260, 16, 360, { s: 12, sy: 1.0 });
    scatter(bbRock, 120, 16, 320, { s: 2.2, sy: 1.6, tint: [0xffffff, 0xe8f0f8] }); scatter(ice, 180, 12, 280, { s: 1.2 });
    scatter(snowman, 8, 15, 26, { fixed: true, s: 1.3 }); scatter(cabinS, 4, 24, 90, { fixed: true, s: 1.1 });
  } else if (biome === 'volcano') {
    row(rockF, 10, 20, 42, { skip: 0.45, s: 22, sy: 0.64, yoff: -1.8, tint: [0x4a3c34, 0x3a302a] });
    scatter(bouldersD, 90, 14, 130, { s: 5.5, sy: 0.29, yoff: -0.3, tint: [0x4a3e36, 0x3a302c] });
    scatter(boulderB, 120, 12, 130, { s: 3.6, sy: 0.81, yoff: -0.25, tint: [0x4a4040, 0x383030] });
    scatter(rocksS, 160, 10, 100, { s: 2.6, sy: 0.18, yoff: -0.05, tint: [0x50443c] });
    scatter(deadB, 160, 12, 130, { s: 4.8, sy: 0.27, yoff: -0.05, tint: [0x5a4a44, 0x4a3c36] }); scatter(namaB, 100, 12, 130, { s: 7.0, sy: 0.12, yoff: -0.1, tint: [0x4a3e38, 0x3a302c] });
    scatter(deadTrunkB, 80, 12, 120, { s: 5, sy: 0.09, tint: [0x5a4a44, 0x4a3c36] });
    scatter(narock2B, 80, 12, 130, { s: 4.2, sy: 0.40, yoff: -0.2, tint: [0x4a3e38, 0x3a302c] }); scatter(narock3B, 60, 12, 130, { s: 3.2, sy: 0.78, yoff: -0.25, tint: [0x443a34] });
    row(burnt, 6, 4, 18, { skip: 0.5, s: 1.2 }); scatter(burnt, 380, 16, 320, { s: 1.3 });
    scatter(bbRock, 420, 14, 360, { s: 2.6, sy: 1.8, tint: [0x8a8078, 0x7a7068] }); scatter(darkRock, 500, 14, 360, { s: 2.0, sy: 1.3 }); scatter(spire, 200, 18, 320, { s: 1.6 });
} else if (biome === 'city') {
    row(benchB, 20, 5.0, 6.2, { skip: 0.45, s: 2.6, sy: 0.22, yoff: 0.05 });
    row(planterB, 24, 4.8, 6.0, { skip: 0.4, s: 2.4, sy: 0.48, yoff: 0.05 });
    scatter(hydrantB, 30, 8, 40, { s: 0.8, sy: 0.93, yoff: 0.05 });
    scatter(barrelsB, 18, 12, 60, { s: 1.9, sy: 0.27, yoff: 0.05 });
    scatter(lamp2B, 26, 10, 60, { s: 3.2, sy: 3.64, yoff: -0.2 });
    scatter(polesB, 14, 18, 80, { s: 9, sy: 0.54, yoff: -0.4 });
    scatter(benchW, 22, 12, 50, { s: 2.3, sy: 0.69, yoff: 0.05 });
    scatter(rocksS, 40, 12, 80, { s: 2.4, sy: 0.18, yoff: 0.05 });
    scatter(grassBB, 220, 10, 80, { s: 1.5, sy: 0.09, yoff: 0.05 });
    scatter(flower1B, 90, 10, 70, { s: 0.9, sy: 0.21, yoff: 0.08 });
    scatter(flower2B, 90, 10, 70, { s: 0.9, sy: 0.13, yoff: 0.08 });
    scatter(plantB, 26, 8, 50, { s: 0.7, sy: 2.36, yoff: 0.05 }); scatter(horseB, 2, 10, 28, { s: 2.4, sy: 1.43, yoff: 0.05 });
    scatter(gateB, 3, 12, 40, { s: 5.2, sy: 1.02, yoff: 0.05 }); scatter(planter2B, 20, 8, 40, { s: 2.2, sy: 0.37, yoff: 0.05 });
    row(chainB, 14, 8.6, 11, { skip: 0.5, s: 8, sy: 0.35, yoff: 0.3 });
    scatter(potted2B, 20, 8, 40, { s: 0.8, sy: 1.13, yoff: 0.05 });
    scatter(planter3B, 18, 8, 40, { s: 2.0, sy: 0.85, yoff: 0.05 }); scatter(potted3B, 18, 8, 40, { s: 0.8, sy: 1.60, yoff: 0.05 });
    row(bbIsland, 6, 5.2, 8.2, { skip: 0.3, s: 6.8, sy: 1.0, tint: [0xdcf0d4, 0xe8f6e0, 0xffffff, 0xd0e8c8] });
    scatter(bbIsland, 70, 22, 150, { s: 7.5, sy: 1.0, tint: [0xdcf0d4, 0xe8f6e0, 0xffffff] });
    scatter(bbGrass, 240, 14, 80, { s: 1.2, sy: 1.1 }); scatter(bbShrub, 160, 16, 120, { s: 1.6, sy: 1.2 });
  } else if (biome === 'stadium') {
    scatter(benchW, 18, 12, 40, { s: 2.3, sy: 0.69 }); scatter(planterB, 20, 12, 44, { s: 2.2, sy: 0.48 });
    scatter(hydrantB, 14, 10, 30, { s: 0.8, sy: 0.93 }); scatter(horseB, 1, 14, 34, { s: 2.4, sy: 1.43 }); scatter(plantB, 10, 10, 44, { s: 0.7, sy: 2.36 });
    row(bbIsland, 7, 6, 22, { skip: 0.55, s: 8.5, sy: 1.0 }); scatter(bbIsland, 220, 22, 320, { s: 9, sy: 1.0 }); scatter(bbJac, 70, 22, 300, { s: 6.5, sy: 1.0 }); scatter(bbGrass, 320, 10, 70, { s: 1.3, sy: 1.1 });
    scatter(bush, 380, 14, 220, { tint: TINTS }); scatter(bbRock, 40, 20, 280, { s: 2.2 });
  }

  // �?�� + 夜间�?��光斑
  const lamp = batch(propGeo('lamp', gLamp), false), pools = [];
  const lampStep = Math.round(36 / tr.ds);
  for (let i = 0; i < N; i += lampStep) {
    if (tr.tunnel[i] || tr.bridge[i]) continue;
    for (const side of [-1, 1]) {
      if (rnd() > LAMPS[biome]) continue;
      const p = P(i, side * (tr.cw[i] + 0.9), 0);
      lamp.add(p[0], p[1], p[2], Math.atan2(side * tr.rz[i], -side * tr.rx[i]), 1, 1, 1, 0xffffff);
      this.glows.push([p[0] - side * tr.rx[i] * 2.0, p[1] + 7.5, p[2] - side * tr.rz[i] * 2.0, 7, 1.0, 0.82, 0.5]);
      if (this.night > 0.3) pools.push(P(i, side * (tr.hw - 1.5), 0.09));
    }
  }
  all.push(lamp);
  if (pools.length) {
    const pg = this.ownGeo(new THREE.PlaneGeometry(1, 1).rotateX(-PI / 2));
    const pm = this.ownMat(new THREE.MeshBasicMaterial({ map: TX.glow(), color: 0xffc98a, transparent: true, opacity: 0.34, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    const im = new THREE.InstancedMesh(pg, pm, pools.length), m4 = new THREE.Matrix4();
    pools.forEach((p, k) => { m4.makeScale(20, 1, 20); m4.setPosition(p[0], p[1], p[2]); im.setMatrixAt(k, m4); });
    im.renderOrder = 1; this.scene.add(im);
  }

  // 广告�?
  const ads = TX.ads(), nb = biome === 'city' ? 3 : biome === 'stadium' ? 7 : 5;
  const bs = new TriSoup(), bd = colLin(0x3a3f4a), bd2 = colLin(0x23262e);
  bs.box(-3.3, 3.2, 0, 0.35, 6.4, 0.35, bd); bs.box(3.3, 3.2, 0, 0.35, 6.4, 0.35, bd); bs.box(0, 7.6, -0.1, 8.8, 4.7, 0.3, bd2, bd);
  const boardGeo = this.ownGeo(bs.geometry()), adGeo = this.ownGeo(new THREE.PlaneGeometry(8.4, 4.2));
  for (let k = 0; k < nb; k++) {
    const i = Math.round((N * (k + 0.5)) / nb) % N;
    if (tr.tunnel[i] || tr.bridge[i]) continue;
    const side = k % 2 ? 1 : -1, lat = side * (tr.cw[i] + 7);
    const x = tr.x[i] + tr.rx[i] * lat, z = tr.z[i] + tr.rz[i] * lat;
    this.nearTrack(x, z);
    if (this._d < tr.cw[i] + 5) continue;
    const h = this.heightAt(x, z);
    if (!groundOK(h)) continue;
    const g = new THREE.Group();
    g.add(new THREE.Mesh(boardGeo, this.propMat));
    const tex = ads[(k * 3 + this.seed) % ads.length];
    const am = this.ownMat(new THREE.MeshLambertMaterial({ map: tex, emissiveMap: tex, emissive: 0xffffff, emissiveIntensity: this.night > 0.3 ? 0.85 : 0.12 }));
    const ad = new THREE.Mesh(adGeo, am); ad.position.set(0, 7.6, 0.07); g.add(ad);
    const a = 0.42, nx = -tr.tx[i] * Math.cos(a) - side * tr.rx[i] * Math.sin(a), nz = -tr.tz[i] * Math.cos(a) - side * tr.rz[i] * Math.sin(a);
    g.position.set(x, h - 0.3, z); g.rotation.y = Math.atan2(nx, nz);
    this.scene.add(g);
  }

  // �?��导向�?
  const cs = new TriSoup(); cs.box(0, 0.8, -0.05, 0.12, 1.6, 0.12, colLin(0x555a66));
  const postGeo = this.ownGeo(cs.geometry()), chevGeo = this.ownGeo(new THREE.PlaneGeometry(2.4, 1.1));
  const chevMat = this.ownMat(new THREE.MeshLambertMaterial({ map: TX.chevron(), side: THREE.DoubleSide }));
  const kf = new Uint8Array(N);
  for (let i = 0; i < N; i++) kf[i] = Math.abs(tr.k[i]) > 0.011 && !tr.tunnel[i] && !tr.bridge[i] ? 1 : 0;
  for (const r of rangesOf(kf)) {
    const cnt = Math.min(14, Math.floor((r[1] - r[0] + 1) / 3));
    for (let q = 0; q < cnt; q++) {
      const i = (r[0] + q * 3) % N, side = tr.k[i] > 0 ? 1 : -1;
      const p = P(i, side * (tr.cw[i] + 1.3), 0);
      const g = new THREE.Group();
      g.add(new THREE.Mesh(postGeo, this.propMat));
      const b = new THREE.Mesh(chevGeo, chevMat); b.position.set(0, 1.65, 0.03); g.add(b);
      g.position.set(p[0], p[1] - 0.1, p[2]); g.rotation.y = tr.hd[i] + PI;
      if (tr.k[i] > 0) g.scale.x = -1;
      this.scene.add(g);
    }
  }

  // 看台
  const gsFrac = biome === 'stadium' ? [0, 0.3, 0.55, 0.8] : [0];
  const gsS = new TriSoup(), gc1 = colLin(0x8a8f98), gc2 = colLin(0x6e737c), gc3 = colLin(0x2b2f3a), gc4 = colLin(0xe63946);
  gsS.box(0, 1.0, -2, 36, 2.0, 8, gc1, gc2); gsS.box(0, 2.6, -4.5, 36, 1.2, 3, gc2); gsS.box(0, 3.8, -6.4, 36, 1.2, 1.6, gc1);
  gsS.box(0, 6.4, -4, 37, 0.3, 8.8, gc3, gc4);
  for (const x of [-17.6, 0, 17.6]) gsS.box(x, 4.8, -7.6, 0.35, 3.2, 0.35, gc3);
  const gsGeo = this.ownGeo(gsS.geometry()), crowdGeo = this.ownGeo(new THREE.PlaneGeometry(35, 7.4));
  const crowdMat = this.ownMat(new THREE.MeshLambertMaterial({ map: TX.crowd() }));
  gsFrac.forEach((f, k) => {
    const i = Math.round(N * f + 20) % N, side = k % 2 ? 1 : -1;
    const x = tr.x[i] + tr.rx[i] * side * (tr.cw[i] + 10), z = tr.z[i] + tr.rz[i] * side * (tr.cw[i] + 10);
    this.nearTrack(x, z);
    if (this._d < tr.cw[i] + 6.5) return;
    const g = new THREE.Group();
    const m = new THREE.Mesh(gsGeo, this.propMat); m.castShadow = cast; g.add(m);
    const c = new THREE.Mesh(crowdGeo, crowdMat); c.position.set(0, 3.0, -3.2); c.rotation.x = -0.62; g.add(c);
    g.position.set(x, this.heightAt(x, z) - 0.3, z); g.rotation.y = Math.atan2(-side * tr.rx[i], -side * tr.rz[i]);
    this.scene.add(g);
  });

  // �?���?/ 锥桶（赛场弯道�?侧）
  if (biome === 'stadium') {
    const kf2 = new Uint8Array(N);
    for (let i = 0; i < N; i++) kf2[i] = Math.abs(tr.k[i]) > 0.012 ? 1 : 0;
    for (const r of rangesOf(kf2)) for (let i = r[0]; i <= r[1]; i += 2) {
      const side = tr.k[i] > 0 ? 1 : -1, p = P(i, side * (tr.cw[i] - 0.7), 0);
      tires.add(p[0], p[1], p[2], i, 1, 1, 1, 0xffffff);
    }
    for (let i = 0; i < N; i += 9) { if (Math.abs(tr.k[i]) > 0.006) continue; const p = P(i, (i % 2 ? 1 : -1) * (tr.hw + 2.2), 0); cone.add(p[0], p[1], p[2], 0, 1.4, 1.4, 1.4, 0xffffff); }
  }

  // 风力发电�?
  if (biome === 'coast' || biome === 'stadium' || biome === 'forest') {
    const tg = propGeo('turbine', gTurbineTower), rg = propGeo('rotor', gRotor);
    let placed = 0, tries = 0;
    while (placed < 5 && tries++ < 200) {
      const x = this.fx0 + rnd() * this.fw, z = this.fz0 + rnd() * this.fh, d = this.nearTrack(x, z);
      if (d < 0 || this._d < 130 || this._d > 380 || this.edgeFade(x, z) > 0.1) continue;
      const h = this.heightAt(x, z);
      if (!groundOK(h)) continue;
      const g = new THREE.Group(), ry = rnd() * TAU;
      g.add(new THREE.Mesh(tg, this.propMat));
      const r = new THREE.Mesh(rg, this.propMat); r.position.set(0, 46.6, 3.2); g.add(r);
      g.position.set(x, h - 1, z); g.rotation.y = ry;
      this.scene.add(g);
      const sp = 0.9 + rnd() * 0.8, ph = rnd() * TAU;
      this.animated.push((dt, t) => { r.rotation.z = ph + t * sp; });
      placed++;
    }
  }

  // �?���?
  if (biome !== 'city' && biome !== 'volcano') {
    const combos = [[0xe63946, 0xf1faee], [0xffb703, 0x14213d], [0x00b4d8, 0xffffff], [0x9d4edd, 0xffd60a]];
    let placed = 0, tries = 0;
    while (placed < 4 && tries++ < 200) {
      const x = this.fx0 + rnd() * this.fw, z = this.fz0 + rnd() * this.fh, d = this.nearTrack(x, z);
      if (d < 0 || this._d < 110 || this._d > 520) continue;
      const c = combos[placed % combos.length], geo = propGeo('balloon' + placed % 4, () => gBalloon(c[0], c[1]));
      const m = new THREE.Mesh(geo, this.propMat), y0 = this.heightAt(x, z) + 60 + rnd() * 90, ph = rnd() * TAU;
      m.position.set(x, y0, z); this.scene.add(m);
      this.animated.push((dt, t) => { m.position.y = y0 + Math.sin(t * 0.3 + ph) * 4; m.rotation.y = ph + t * 0.05; });
      placed++;
    }
  }

  // 帆船 / �??（海岸）
  if (biome === 'coast') {
    const b = tr.bbox;
    for (let k = 0; k < 9; k++) {
      const geo = propGeo('boat' + (k % 3), () => gBoat([0xe63946, 0x1d3557, 0xf4f1de][k % 3]));
      const m = new THREE.Mesh(geo, this.propMat), x = b.minX - 250 + rnd() * (b.maxX - b.minX + 500), z = 190 + rnd() * 560, ph = rnd() * TAU;
      m.position.set(x, water.level, z); m.rotation.y = rnd() * TAU; this.scene.add(m);
      this.animated.push((dt, t) => { m.position.y = water.level + Math.sin(t * 1.1 + ph) * 0.25; m.rotation.z = Math.sin(t * 0.9 + ph) * 0.05; });
    }
    const lh = new THREE.Mesh(propGeo('lighthouse', gLighthouse), this.propMat);
    const lx = tr.x[0] + 470, lz = 92;
    lh.position.set(lx, Math.max(this.heightAt(lx, lz), water.level - 1) - 0.5, lz); lh.castShadow = cast;
    this.scene.add(lh);
    this.glows.push([lx, lh.position.y + 31.7, lz, 16, 1.0, 0.9, 0.6]);
  }

  // 城市建筑
  if (biome === 'city') this.buildCity(rnd);

  // distant mountain bluffs (large hazy billboards)
  {
    const farTint = { coast: [0xb9c7d2, 0xa9b9c6], forest: [0x93a394, 0x83947f], desert: [0xd8a684, 0xc89876], snow: [0xcfd9e6, 0xbfcbdc], volcano: [0x4a3f3a, 0x3c322e] }[biome];
    if (farTint) {
      const farr = biome === 'desert' ? cliffD : (biome === 'coast' ? cliffC2 : rockF);
      scatter(farr, 7, 200, 430, { s: biome === 'desert' ? 120 : 100, sy: biome === 'coast' ? 0.26 : (biome === 'desert' ? 0.39 : 0.64), yoff: -8, tint: farTint });
    }
  }
  if (biome === 'coast' || biome === 'forest' || biome === 'snow') this.buildVillage(rnd);
  if (biome === 'city') this.buildAwnings(rnd);
  if (biome === 'city') this.buildRoadMarks(rnd);
  if (biome === 'volcano') this.buildEmbers(rnd);
  if (biome === 'snow') this.buildSnow(rnd);
  if (biome === 'forest' || biome === 'desert') this.buildMotes(rnd, biome);
  if (biome === 'coast' || biome === 'forest' || biome === 'desert' || biome === 'snow') this.buildWires(rnd);
  if (biome === 'coast' || biome === 'forest' || biome === 'city' || biome === 'stadium') this.buildBirds(rnd);
  if (biome !== 'city') this.buildFlags(rnd);
  if (biome === 'coast') this.buildBeach(rnd);
  // wooden piers at the shoreline
  if (biome === 'coast' && this.biome.water) {
    const wl = this.biome.water.level; let pcnt = 0;
    for (let t = 0; t < 700 && pcnt < 5; t++) {
      const i = Math.floor(rnd() * N), sd = rnd() < 0.5 ? 1 : -1;
      const lat = sd * (tr.cw[i] + 8 + rnd() * 60), along = (rnd() - 0.5) * 80;
      const x = tr.x[i] + tr.tx[i] * along + tr.rx[i] * lat, z = tr.z[i] + tr.tz[i] * along + tr.rz[i] * lat;
      const j = this.nearTrack(x, z); if (j < 0 || this._d < tr.cw[j] + 7) continue;
      const h = this.heightAt(x, z);
      if (h < wl + 0.02 || h > wl + 1.1) continue;
      if (this.edgeFade(x, z) > 0.25) continue;
      pierB.add(x, h - 0.1, z, rnd() * TAU, 5.5, 5.5 * 1.29, 5.5, 0xffffff); pcnt++;
    }
  }
  this.buildRoadside(rnd);
  // 太阳耀斑（附加混合 Sprite，随地形/建筑遮挡）
  try {
    const td = (this.track && this.track.def) || this.def || {}; const tm = (G.TIMES && G.TIMES[td.time || 'day']) || G.TIMES.day;
    const sdv = tm.sunDir || [0.5, 0.75, 0.3], sd = new THREE.Vector3(sdv[0], sdv[1], sdv[2]).normalize();
    if (tm) {
      const flareOp = (td.time === 'overcast') ? 0.22 : (tm.night ? 0.45 : 0.92);
      const sm = this.ownMat(new THREE.SpriteMaterial({ map: TX.flare(), color: tm.sun || 0xffffff, transparent: true, opacity: flareOp, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: true, fog: false }));
      const sp = new THREE.Sprite(sm);
      const dd = 900; sp.position.set(sd.x * dd, sd.y * dd + 25, sd.z * dd); sp.scale.set(180, 180, 1);
      sp.name = 'sunflare'; sp.renderOrder = 5; this.scene.add(sp);
    }
  } catch (e) { console.warn('flare failed', e && e.message); }
  // real 3D instanced boulders (Poly Haven CC0 glb)
  if ((this.rockGLB || this.rockGLB2) && ['desert', 'coast', 'forest', 'snow', 'volcano'].includes(biome)) {
    if (this.rockGLB) this.buildRocks3D(this.rockGLB, rnd, biome, 26);
    if (this.rockGLB2) this.buildRocks3D(this.rockGLB2, rnd, biome, 20);
  }
for (const bt of all) if (bt.n) bt.build();
};

// ---------------------------------------------------------------- 白天都市：贴图立面大楼 + 底商 + 屋顶设备/广告牌 + 人行道
G.World.prototype.buildCity = function (rnd) {
  const tr = this.track, N = tr.n;
  const FAC = ['facade_concrete', 'facade_brick', 'facade_glass', 'facade_stone', 'facade_shop'];
  const mats = FAC.map((n) => {
    const m = this.ownMat(new THREE.MeshStandardMaterial({
      map: G.A.tex(n, '_d', true, [1, 1]), roughnessMap: G.A.tex(n, '_r', false, [1, 1]), normalMap: G.A.tex(n, '_n', false, [1, 1]),
      normalScale: new THREE.Vector2(0.9, 0.9), roughness: 1, metalness: 0.3, vertexColors: true, envMapIntensity: 1.25,
    }));
    try { m.map.anisotropy = 8; } catch (e) {}
    return m;
  });
  const B = FAC.map(() => ({ pos: [], uv: [], col: [], idx: [], vn: 0 }));
  const wtS = new TriSoup();
  const addQ = (b, p0, p1, p2, p3, u0, v0, u1, v1, cc) => {
    b.pos.push(p0[0], p0[1], p0[2], p1[0], p1[1], p1[2], p2[0], p2[1], p2[2], p3[0], p3[1], p3[2]);
    b.uv.push(u0, v0, u1, v0, u1, v1, u0, v1);
    for (let k = 0; k < 4; k++) b.col.push(cc.r, cc.g, cc.b);
    b.idx.push(b.vn, b.vn + 1, b.vn + 2, b.vn, b.vn + 2, b.vn + 3); b.vn += 4;
  };
  const boards = [];
  for (const side of [-1, 1]) {
    for (let i = 0; i < N;) {
      const w = 18 + rnd() * 26, len = Math.max(4, Math.round((w + 3 + rnd() * 6) / tr.ds)), depth = 16 + rnd() * 20;
      const mid = (i + (len >> 1)) % N;
      let ok = true;
      for (let k = 0; k < len; k += 2) if (tr.tunnel[(i + k) % N]) { ok = false; break; }
      if (ok) {
        const lat = side * (tr.cw[mid] + 9 + depth / 2);
        const cx = tr.x[mid] + tr.rx[mid] * lat, cz = tr.z[mid] + tr.rz[mid] * lat;
        const j = this.nearTrack(cx, cz);
        if (j >= 0) { const dj = Math.abs(j - mid); if (Math.min(dj, N - dj) > 0 && Math.min(dj, N - dj) < len / 2 + 40) ok = false; }
        if (ok) {
          const v = Math.floor(rnd() * 4), glassTower = v === 2;
          const tall = rnd() < (glassTower ? 0.5 : 0.18);
          const hgt = glassTower ? (tall ? 55 + rnd() * 85 : 22 + rnd() * 30) : (tall ? 34 + rnd() * 40 : 11 + rnd() * 22);
          const y0 = this.heightAt(cx, cz) - 0.4, y1 = y0 + hgt;
          const tx = tr.tx[mid], tz = tr.tz[mid], rx = tr.rx[mid], rz = tr.rz[mid];
          const C = (lx, lz, y) => [cx + tx * lx + rx * lz, y, cz + tz * lx + rz * lz];
          const tint = colLin(mixHex(0xffffff, [0xe9ecef, 0xffffff, 0xcfe0f0, 0xf0e8d8][v], 0.35 + rnd() * 0.45));
          const a = w / 2, d2 = depth / 2;
          const b0 = C(-a, -d2, y0), b1 = C(a, -d2, y0), b2 = C(a, d2, y0), b3 = C(-a, d2, y0);
          const t0 = C(-a, -d2, y1), t1 = C(a, -d2, y1), t2 = C(a, d2, y1), t3 = C(-a, d2, y1);
          const TILE = 3.2 * 8, uo = Math.floor(rnd() * 8) / 8, vo = Math.floor(rnd() * 8) / 8;
          const uw = w / TILE, ud = depth / TILE, vh = hgt / TILE, bb = B[v];
          addQ(bb, b1, b0, t0, t1, uo, vo, uo + uw, vo + vh, tint); addQ(bb, b3, b2, t2, t3, uo, vo, uo + uw, vo + vh, tint);
          addQ(bb, b2, b1, t1, t2, uo, vo, uo + ud, vo + vh, tint); addQ(bb, b0, b3, t3, t0, uo, vo, uo + ud, vo + vh, tint);
          addQ(bb, t0, t3, t2, t1, 0.004, 0.004, 0.006, 0.006, colLin(0x4a4f56));
          // 底商裙房
          const ph = 4.4, A = a + 0.5, D = d2 + 0.5;
          const m0 = C(-A, -D, y0), m1 = C(A, -D, y0), m2 = C(A, D, y0), m3 = C(-A, D, y0);
          const n0 = C(-A, -D, y0 + ph), n1 = C(A, -D, y0 + ph), n2 = C(A, D, y0 + ph), n3 = C(-A, D, y0 + ph);
          const pv = B[4], puv = w / 14, puo = rnd(), ptint = colLin(0xffffff);
          addQ(pv, m1, m0, n0, n1, puo, 0.0, puo + puv, 0.5, ptint); addQ(pv, m3, m2, n2, n3, puo, 0.0, puo + puv, 0.5, ptint);
          addQ(pv, m2, m1, n1, n2, puo + 0.37, 0.0, puo + 0.37 + puv, 0.5, ptint); addQ(pv, m0, m3, n3, n0, puo + 0.37, 0.0, puo + 0.37 + puv, 0.5, ptint);
          // 屋顶设备
          if (hgt > 18 && rnd() < 0.8) {
            const bw = 2.6 + rnd() * 3.2, bd2 = 1.8 + rnd() * 2.2, bh = 1.4 + rnd() * 2.4;
            const ox = (rnd() - 0.5) * (w - bw - 2), oz = (rnd() - 0.5) * (depth - bd2 - 2), q = (lx, lz, y) => C(ox + lx, oz + lz, y);
            const r0 = q(-bw / 2, -bd2 / 2, y1), r1 = q(bw / 2, -bd2 / 2, y1), r2 = q(bw / 2, bd2 / 2, y1), r3 = q(-bw / 2, bd2 / 2, y1);
            const s0 = q(-bw / 2, -bd2 / 2, y1 + bh), s1 = q(bw / 2, -bd2 / 2, y1 + bh), s2 = q(bw / 2, bd2 / 2, y1 + bh), s3 = q(-bw / 2, bd2 / 2, y1 + bh);
            const rc = colLin(0x9a9fa6), rb = B[3];
            addQ(rb, r1, r0, s0, s1, 0.001, 0.001, 0.03, 0.03, rc); addQ(rb, r3, r2, s2, s3, 0.001, 0.001, 0.03, 0.03, rc);
            addQ(rb, r2, r1, s1, s2, 0.001, 0.001, 0.03, 0.03, rc); addQ(rb, r0, r3, s3, s0, 0.001, 0.001, 0.03, 0.03, rc);
            addQ(rb, s0, s3, s2, s1, 0.05, 0.05, 0.06, 0.06, colLin(0x70757c));
          }
          // 屋顶广告牌（朝路一侧）
          // roof water tower
      if (hgt > 14 && rnd() < 0.45 && !glassTower) {
        const ox = (rnd() - 0.5) * (w - 5), oz = (rnd() - 0.5) * (depth - 5);
        const p = C(ox, oz, y1), bx2 = p[0], bz2 = p[2];
        for (const [lx, lz] of [[-0.8, -0.8], [0.8, -0.8], [0.8, 0.8], [-0.8, 0.8]]) { const q2 = C(ox + lx, oz + lz, y1); wtS.cyl(q2[0], y1, q2[2], 0.09, 0.08, 1.6, 5, colLin(0x3f4247), null); }
        wtS.cyl(bx2, y1 + 1.6, bz2, 1.5, 1.5, 2.6, 10, colLin(0x7a5a3c), null);
        wtS.cyl(bx2, y1 + 4.2, bz2, 1.7, 0.06, 1.05, 10, colLin(0x5a4632), null);
      }
      if (hgt > 22 && rnd() < 0.45) {
            const bw = Math.min(w - 5, 13), bh = 4.6;
            const bp = C((rnd() - 0.5) * (w - bw), -side * (d2 - 1.2), y1 + 1.8 + bh / 2);
            boards.push({ x: bp[0], y: bp[1], z: bp[2], w: bw, h: bh, ry: Math.atan2(-side * rx, -side * rz) });
          }
        }
      }
      i += len;
    }
  }
  // 人行道 + 路缘
  if (wtS.p.length) { const wm = new THREE.Mesh(this.ownGeo(wtS.geometry()), this.ownMat(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0.05 }))); wm.castShadow = true; wm.name = 'watertowers'; this.scene.add(wm); }
  const SWW = 3.4, swPos = [], swUv = [], swIdx = [], crPos = [], crIdx = [];
  for (const side of [-1, 1]) {
    let base = swPos.length / 3, acc = 0;
    for (let i = 0; i <= N; i++) {
      const k = i % N, cw = tr.cw[k];
      const x1 = tr.x[k] + tr.rx[k] * side * cw, z1 = tr.z[k] + tr.rz[k] * side * cw;
      const x2 = tr.x[k] + tr.rx[k] * side * (cw + SWW), z2 = tr.z[k] + tr.rz[k] * side * (cw + SWW);
      swPos.push(x1, this.heightAt(x1, z1) + 0.06, z1, x2, this.heightAt(x2, z2) + 0.16, z2);
      swUv.push(acc / 3.2, 0, acc / 3.2, SWW / 3.2);
      crPos.push(x1, this.heightAt(x1, z1) - 0.12, z1, x1, this.heightAt(x1, z1) + 0.06, z1);
      if (i < N) {
        swIdx.push(base, base + 1, base + 3, base, base + 3, base + 2);
        crIdx.push(base, base + 1, base + 3, base, base + 3, base + 2);
        acc += Math.hypot(tr.x[(i + 1) % N] - tr.x[k], tr.z[(i + 1) % N] - tr.z[k]);
        base += 2;
      }
    }
  }
  const swg = new THREE.BufferGeometry();
  swg.setAttribute('position', new THREE.Float32BufferAttribute(swPos, 3));
  swg.setAttribute('uv', new THREE.Float32BufferAttribute(swUv, 2)); swg.setIndex(swIdx); swg.computeVertexNormals();
  const swm = this.ownMat(G.PBR ? G.PBR.surface('concrete', { color: 0xbfc3c8, roughness: 0.9, metalness: 0.02, repeat: [1, 1], nscale: 0.7 }) : new THREE.MeshStandardMaterial({ color: 0xbfc3c8, roughness: 0.9 }));
  swm.side = THREE.DoubleSide;
  const sw = new THREE.Mesh(this.ownGeo(swg), swm); sw.receiveShadow = true; sw.name = 'sidewalk'; this.scene.add(sw);
  const crg = new THREE.BufferGeometry();
  crg.setAttribute('position', new THREE.Float32BufferAttribute(crPos, 3)); crg.setIndex(crIdx); crg.computeVertexNormals();
  const crm = new THREE.Mesh(this.ownGeo(crg), this.ownMat(new THREE.MeshStandardMaterial({ color: 0xa7adb3, roughness: 0.85, metalness: 0.04, side: THREE.DoubleSide })));
  crm.name = 'curb'; this.scene.add(crm);
  // 生成 4 种立面
  FAC.forEach((n, vi) => {
    const b = B[vi]; if (!b.vn) return;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(b.col, 3));
    g.setIndex(b.idx); g.computeVertexNormals();
    const mesh = new THREE.Mesh(this.ownGeo(g), mats[vi]); mesh.name = 'city-' + n; mesh.castShadow = true; mesh.receiveShadow = true; this.scene.add(mesh);
  });
  // 屋顶广告牌
  const ads = TX.ads(), adG = this.ownGeo(new THREE.PlaneGeometry(1, 1));
  for (const bd of boards) {
    const g = new THREE.Group();
    const tex = ads[Math.floor(rnd() * ads.length)];
    const m = this.ownMat(new THREE.MeshStandardMaterial({ map: tex, roughness: 0.62, metalness: 0.08, emissiveMap: tex, emissive: 0x333333, emissiveIntensity: 0.1, side: THREE.DoubleSide }));
    const pl = new THREE.Mesh(adG, m); pl.scale.set(bd.w, bd.h, 1);
    const fm = this.ownMat(new THREE.MeshStandardMaterial({ color: 0x3c4148, roughness: 0.55, metalness: 0.5 }));
    const bar = new THREE.Mesh(this.ownGeo(new THREE.BoxGeometry(bd.w + 0.4, 0.22, 0.28)), fm); bar.position.y = -bd.h / 2 - 0.12;
    const lg1 = new THREE.Mesh(this.ownGeo(new THREE.BoxGeometry(0.16, 2.0, 0.16)), fm); lg1.position.set(-bd.w * 0.3, -bd.h / 2 - 1.1, 0);
    const lg2 = lg1.clone(); lg2.position.x = bd.w * 0.3;
    g.add(pl, bar, lg1, lg2); g.position.set(bd.x, bd.y, bd.z); g.rotation.y = bd.ry;
    this.scene.add(g);
  }
  // ---------- 远景楼群 ----------
  for (const side of [-1, 1]) {
    const cnt = Math.max(3, Math.round(N / 32));
    for (let k = 0; k < cnt; k++) {
      const i = Math.floor(N * ((k + rnd() * 0.7) / cnt)) % N;
      if (tr.tunnel[i]) continue;
      const w = 20 + rnd() * 16, depth = 20 + rnd() * 14, hgt = 50 + rnd() * 110;
      const lat = side * (tr.cw[i] + 58 + rnd() * 75);
      const cx = tr.x[i] + tr.rx[i] * lat, cz = tr.z[i] + tr.rz[i] * lat;
      const j = this.nearTrack(cx, cz);
      if (j >= 0) { const dj = Math.abs(j - i); if (Math.min(dj, N - dj) > 0 && Math.min(dj, N - dj) < 62) continue; }
      const tx = tr.tx[i], tz = tr.tz[i], rx = tr.rx[i], rz = tr.rz[i];
      const C2 = (lx, lz, y) => [cx + tx * lx + rx * lz, y, cz + tz * lx + rz * lz];
      const y0 = this.heightAt(cx, cz) - 0.6, y1 = y0 + hgt;
      const vv = rnd() < 0.62 ? 2 : (rnd() < 0.5 ? 0 : 3), b = B[vv];
      const a = w / 2, d2 = depth / 2, TILE = 3.2 * 8, uo2 = Math.floor(rnd() * 8) / 8, vo2 = Math.floor(rnd() * 8) / 8;
      const uw = w / TILE, ud = depth / TILE, vh = hgt / TILE;
      const tint = colLin(mixHex(0xffffff, vv === 2 ? 0xcfe0f0 : 0xe9ecef, 0.4 + rnd() * 0.4));
      const q0 = C2(-a, -d2, y0), q1 = C2(a, -d2, y0), q2 = C2(a, d2, y0), q3 = C2(-a, d2, y0);
      const r0 = C2(-a, -d2, y1), r1 = C2(a, -d2, y1), r2 = C2(a, d2, y1), r3 = C2(-a, d2, y1);
      addQ(b, q1, q0, r0, r1, uo2, vo2, uo2 + uw, vo2 + vh, tint); addQ(b, q3, q2, r2, r3, uo2, vo2, uo2 + uw, vo2 + vh, tint);
      addQ(b, q2, q1, r1, r2, uo2, vo2, uo2 + ud, vo2 + vh, tint); addQ(b, q0, q3, r3, r0, uo2, vo2, uo2 + ud, vo2 + vh, tint);
      addQ(b, r0, r3, r2, r1, 0.004, 0.004, 0.006, 0.006, colLin(0x565b62));
    }
  }
  // ---------- 斑马线 ----------
  {
    const zp = [], zi = []; let zn = 0;
    for (const f of [0.045, 0.2, 0.4, 0.58, 0.78, 0.93]) {
      const i = Math.floor(N * f) % N;
      if (tr.tunnel[i] || tr.bridge[i]) continue;
      const hwid = tr.cw[i] - 1.0;
      for (let k = 0; k < 7; k++) {
        const sA = -3.6 + k * 1.05, sB = sA + 0.55;
        const P = (sx, lat) => { const x = tr.x[i] + tr.tx[i] * sx + tr.rx[i] * lat, z = tr.z[i] + tr.tz[i] * sx + tr.rz[i] * lat; return [x, this.heightAt(x, z) + 0.045, z]; };
        zp.push(...P(sA, -hwid), ...P(sA, hwid), ...P(sB, hwid), ...P(sB, -hwid));
        zi.push(zn, zn + 2, zn + 1, zn, zn + 3, zn + 2); zn += 4;
      }
    }
    if (zn) {
      const zg = new THREE.BufferGeometry();
      zg.setAttribute('position', new THREE.Float32BufferAttribute(zp, 3)); zg.setIndex(zi); zg.computeVertexNormals();
      const zm = this.ownMat(new THREE.MeshStandardMaterial({ color: 0xe9e9e4, roughness: 0.72, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, depthWrite: false, side: THREE.DoubleSide }));
      const zmesh = new THREE.Mesh(this.ownGeo(zg), zm); zmesh.name = 'zebra'; this.scene.add(zmesh);
    }
  }
  // ---------- 路边停放的车 ----------
  if (G.CAR_MODELS && G.createCar) {
    const defs = ['gale', 'blaze', 'night', 'phantom', 'sandfox', 'leopard', 'arrow', 'interceptor'];
    [0.07, 0.14, 0.24, 0.33, 0.47, 0.62, 0.7, 0.84, 0.9].forEach((f, k) => {
      const i = Math.floor(N * f) % N; if (tr.tunnel[i] || tr.bridge[i]) return;
      const side = k % 2 ? 1 : -1, lat = side * (tr.cw[i] + 2.0);
      const x = tr.x[i] + tr.rx[i] * lat, z = tr.z[i] + tr.rz[i] * lat;
      const def = G.carById(defs[(k + (this.seed || 0)) % defs.length]);
      const color = def.colors[Math.floor(rnd() * def.colors.length)];
      const skin = G.skinById(rnd() < 0.5 ? 'stock' : G.SKINS[1 + Math.floor(rnd() * (G.SKINS.length - 1))].id);
      try {
        const v = G.createCar(def, color, skin);
        v.root.position.set(x, this.heightAt(x, z), z);
        v.root.rotation.y = tr.hd[i] + (side > 0 ? 0 : Math.PI);
        v.root.traverse((o) => { if (o.isMesh) o.castShadow = false; });
        for (const m of (v.mats || [])) this.own.push(m);   // 换图时随世界一起释放
        this.scene.add(v.root);
      } catch (e) {}
    });
  }
};

// ---------------------------------------------------------------- 乡村聚落：贴图房屋 + 瓦屋顶 + 风车 + 干草捆 + 木栅栏
G.World.prototype.buildVillage = function (rnd) {
  const tr = this.track, N = tr.n, biome = this.def.biome;
  const roofName = biome === 'snow' ? 'grey_roof_tiles' : 'roof_terra';
  const pbr = (n) => this.ownMat(new THREE.MeshStandardMaterial({ map: G.A.tex(n, '_d', true, [1, 1]), normalMap: G.A.tex(n, '_n', false, [1, 1]), roughnessMap: G.A.tex(n, '_r', false, [1, 1]), roughness: 1, metalness: 0.02, vertexColors: true }));
  const mat = { wall: pbr('white_stucco'), roof: pbr(roofName), wood: pbr('weathered_brown_planks'), house_a: pbr('house_a'), house_b: pbr('house_b'), house_c: pbr('house_c') };
  const BG = {};
  const B = (k) => BG[k] || (BG[k] = { pos: [], uv: [], col: [], idx: [], vn: 0 });
  const quad = (k, p0, p1, p2, p3, u0, v0, u1, v1, cc) => {
    const b = B(k); cc = cc == null ? 0xffffff : cc; const c = new THREE.Color(cc);
    b.pos.push(p0[0], p0[1], p0[2], p1[0], p1[1], p1[2], p2[0], p2[1], p2[2], p3[0], p3[1], p3[2]);
    b.uv.push(u0, v0, u1, v0, u1, v1, u0, v1);
    for (let i = 0; i < 4; i++) b.col.push(c.r, c.g, c.b);
    b.idx.push(b.vn, b.vn + 1, b.vn + 2, b.vn, b.vn + 2, b.vn + 3); b.vn += 4;
  };
  const tri = (k, a, b2, c2, cc) => {
    const b = B(k); cc = cc == null ? 0xffffff : cc; const c = new THREE.Color(cc);
    b.pos.push(a[0], a[1], a[2], b2[0], b2[1], b2[2], c2[0], c2[1], c2[2]);
    b.uv.push(0.5, 0.85, 0.05, 0.05, 0.95, 0.05);
    for (let i = 0; i < 3; i++) b.col.push(c.r, c.g, c.b);
    b.idx.push(b.vn, b.vn + 1, b.vn + 2); b.vn += 3;
  };
  const SPEC = [{ k: 'house_a', W: 8.4, H: 3.4, R: 2.2 }, { k: 'house_b', W: 9.6, H: 4.3, R: 2.6 }, { k: 'house_c', W: 8.4, H: 6.3, R: 2.2 }];
  const snowTint = biome === 'snow' ? 0xe8eef6 : 0xffffff;
  const addHouse = (x, z, ry, sp, sc) => {
    const W = sp.W * sc, H = sp.H * sc, R = sp.R * sc, D = W * 0.74;
    const y0 = this.heightAt(x, z) - 0.15, cs = Math.cos(ry), sn = Math.sin(ry);
    const P = (lx, lz, y) => [x + lx * cs + lz * sn, y, z - lx * sn + lz * cs];
    const hw = W / 2, hd = D / 2, eY = y0 + H, rY = eY + R;
    const b0 = P(-hw, hd, y0), b1 = P(hw, hd, y0), b2 = P(hw, -hd, y0), b3 = P(-hw, -hd, y0);
    const t0 = P(-hw, hd, eY), t1 = P(hw, hd, eY), t2 = P(hw, -hd, eY), t3 = P(-hw, -hd, eY);
    quad(sp.k, b1, b0, t0, t1, 1, 0, 0, 1); quad(sp.k, b3, b2, t2, t3, 1, 0, 0, 1);
    const sw = sp.k === 'house_b' ? 'wood' : 'wall';
    quad(sw, b2, b1, t1, t2, 0, 0, D / 4, H / 3, snowTint); quad(sw, b0, b3, t3, t0, 0, 0, D / 4, H / 3, snowTint);
    const rf = P(0, hd, rY), rb = P(0, -hd, rY);
    tri(sw, t0, t1, rf, snowTint); tri(sw, t3, t2, rb, snowTint);
    const o = 0.45, sl = Math.sqrt(hw * hw + R * R);
    const e0 = P(-hw - o, hd + o, eY - 0.04), e1 = P(-hw - o, -hd - o, eY - 0.04), e2 = P(hw + o, hd + o, eY - 0.04), e3 = P(hw + o, -hd - o, eY - 0.04);
    const rl = P(0, hd + o, rY), rr = P(0, -hd - o, rY);
    const ru = (D + 2 * o) / 2.4, rv = sl / 2.4;
    quad('roof', e0, e1, rr, rl, 0, 0, ru, rv, snowTint); quad('roof', e3, e2, rl, rr, 0, 0, ru, rv, snowTint);
    if (rnd() < 0.65) {
      const cx = (rnd() - 0.5) * W * 0.35, cz = -hd * 0.3, cw = 0.55, ch = 1.5;
      const c0 = P(cx - cw, cz - cw, rY - 0.5), c1 = P(cx + cw, cz - cw, rY - 0.5), c2 = P(cx + cw, cz + cw, rY - 0.5), c3 = P(cx - cw, cz + cw, rY - 0.5);
      const d0 = P(cx - cw, cz - cw, rY + ch), d1 = P(cx + cw, cz - cw, rY + ch), d2 = P(cx + cw, cz + cw, rY + ch), d3 = P(cx - cw, cz + cw, rY + ch);
      const t = 0xb0a89c;
      quad('wall', c1, c0, d0, d1, 0, 0, 1.2, 1.2, t); quad('wall', c3, c2, d2, d3, 0, 0, 1.2, 1.2, t);
      quad('wall', c2, c1, d1, d2, 0, 0, 1.2, 1.2, t); quad('wall', c0, c3, d3, d0, 0, 0, 1.2, 1.2, t);
      quad('wall', d0, d3, d2, d1, 0, 0, 1, 1, 0x6f6a62);
    }
  };
  // 合并几何体的非顶点色材质（风车/干草/栅栏用）
  const matNV = (n, col) => this.ownMat(new THREE.MeshStandardMaterial({ map: G.A.tex(n, '_d', true, [1, 1]), roughnessMap: G.A.tex(n, '_r', false, [1, 1]), roughness: 1, metalness: 0.02, side: THREE.DoubleSide, color: col == null ? 0xffffff : col }));
  const fracs = [0.1, 0.3, 0.52, 0.72, 0.9];
  for (const f of fracs) {
    const i = Math.floor(N * f) % N;
    if (tr.tunnel[i] || tr.bridge[i]) continue;
    const side = rnd() < 0.5 ? 1 : -1, lat = side * (tr.cw[i] + 30 + rnd() * 14);
    const cx0 = tr.x[i] + tr.rx[i] * lat, cz0 = tr.z[i] + tr.rz[i] * lat;
    const j = this.nearTrack(cx0, cz0);
    if (j < 0 || this._d < tr.cw[j] + 18 || this.edgeFade(cx0, cz0) > 0.15) continue;
    const ry0 = Math.atan2(-side * tr.rx[i], -side * tr.rz[i]);
    const cnt = 3 + Math.floor(rnd() * 3);
    let placed = 0;
    for (let h = 0; h < cnt; h++) {
      const sOff = (rnd() - 0.5) * 46, rOff = (rnd() - 0.5) * 20;
      const x = cx0 + tr.tx[i] * sOff + tr.rx[i] * rOff, z = cz0 + tr.tz[i] * sOff + tr.rz[i] * rOff;
      const jj = this.nearTrack(x, z);
      if (jj < 0 || this._d < tr.cw[jj] + 13) continue;
      const si = Math.floor(rnd() * SPEC.length);
      addHouse(x, z, ry0 + (rnd() - 0.5) * 0.45, SPEC[si], 0.88 + rnd() * 0.24);
      placed++;
    }
    if (!placed) continue;
    // 风车（一半概率）
    if (rnd() < 0.6) {
      const ws = (rnd() - 0.5) * 40, wr = (rnd() > 0.5 ? 1 : -1) * (rnd() * 8);
      const wx = cx0 + tr.tx[i] * ws + tr.rx[i] * wr, wz = cz0 + tr.tz[i] * ws + tr.rz[i] * wr;
      const jw = this.nearTrack(wx, wz);
      if (jw >= 0 && this._d > tr.cw[jw] + 12) {
        const y0 = this.heightAt(wx, wz) - 0.1, g = new THREE.Group();
        const tw = this.ownMat(new THREE.MeshStandardMaterial({ map: G.A.tex('white_stucco', '_d', true, [1, 1]), roughnessMap: G.A.tex('white_stucco', '_r', false, [1, 1]), roughness: 1, color: snowTint }));
        const tower = new THREE.Mesh(this.ownGeo(new THREE.CylinderGeometry(1.8, 2.6, 10, 14)), tw); tower.position.y = 5; tower.castShadow = true;
        const cap = new THREE.Mesh(this.ownGeo(new THREE.ConeGeometry(2.3, 2.6, 14)), matNV(roofName)); cap.position.y = 11.3; cap.castShadow = true;
        const blades = new THREE.Group(); blades.position.set(0, 9.0, 2.5);
        const hub = new THREE.Mesh(this.ownGeo(new THREE.CylinderGeometry(0.28, 0.28, 0.6, 8).rotateX(Math.PI / 2)), matNV('weathered_brown_planks')); blades.add(hub);
        const bm = matNV('weathered_brown_planks');
        for (let q = 0; q < 4; q++) {
          const bl = new THREE.Mesh(this.ownGeo(new THREE.PlaneGeometry(1.15, 7.4)), bm);
          bl.position.set(Math.sin(q * Math.PI / 2) * 3.7, Math.cos(q * Math.PI / 2) * 3.7, 0.05); bl.rotation.z = -q * Math.PI / 2; bl.castShadow = true; blades.add(bl);
        }
        g.add(tower, cap, blades); g.position.set(wx, y0, wz); g.rotation.y = ry0; this.scene.add(g);
        this.animated.push((dt) => { blades.rotation.z += dt * 0.55; });
      }
    }
    // 干草捆 + 木栅栏（合并为单个网格）
    const geoms = [];
    const addBox = (w, h, d, px, py, pz, rotY) => { const g = new THREE.BoxGeometry(w, h, d); if (rotY) g.rotateY(rotY); g.translate(px, py, pz); geoms.push(g); };
    const fenceN = 5;
    for (let q = 0; q < fenceN; q++) {
      const sOff = (q - (fenceN - 1) / 2) * 2.6;
      const fx = cx0 + tr.tx[i] * sOff - tr.rx[i] * side * 12, fz = cz0 + tr.tz[i] * sOff - tr.rz[i] * side * 12;
      const fy = this.heightAt(fx, fz);
      addBox(0.14, 1.15, 0.14, fx, fy + 0.55, fz, ry0);
      if (q < fenceN - 1) {
        const s2 = sOff + 1.3, fx2 = cx0 + tr.tx[i] * s2 - tr.rx[i] * side * 12, fz2 = cz0 + tr.tz[i] * s2 - tr.rz[i] * side * 12;
        addBox(2.7, 0.1, 0.06, (fx + fx2) / 2, fy + 0.95, (fz + fz2) / 2, ry0 + Math.PI / 2);
        addBox(2.7, 0.1, 0.06, (fx + fx2) / 2, fy + 0.55, (fz + fz2) / 2, ry0 + Math.PI / 2);
      }
    }
    if (geoms.length && THREE.BufferGeometryUtils) {
      try {
        const mg = THREE.BufferGeometryUtils.mergeGeometries(geoms, false);
        geoms.forEach((g) => g.dispose());
        const fm = new THREE.Mesh(this.ownGeo(mg), matNV('weathered_brown_planks')); fm.castShadow = true; this.scene.add(fm);
      } catch (e) { geoms.forEach((g) => g.dispose()); }
    }
    for (let q = 0; q < 6; q++) {
      const sOff = (rnd() - 0.5) * 40, rOff = (rnd() - 0.5) * 16;
      const hx = cx0 + tr.tx[i] * sOff + tr.rx[i] * rOff, hz = cz0 + tr.tz[i] * sOff + tr.rz[i] * rOff;
      const jh = this.nearTrack(hx, hz); if (jh < 0 || this._d < tr.cw[jh] + 10) continue;
      const hay = new THREE.Mesh(this.ownGeo(new THREE.CylinderGeometry(0.78, 0.78, 1.35, 14).rotateZ(Math.PI / 2)), matNV('thatch_roof_angled'));
      hay.position.set(hx, this.heightAt(hx, hz) + 0.75, hz); hay.rotation.y = rnd() * 3.14; hay.castShadow = true; this.scene.add(hay);
    }
  }
  for (const k in BG) {
    const b = BG[k]; if (!b.vn) continue;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(b.col, 3));
    g.setIndex(b.idx); g.computeVertexNormals();
    const mesh = new THREE.Mesh(this.ownGeo(g), mat[k]); mesh.name = 'village-' + k; mesh.castShadow = true; mesh.receiveShadow = true; this.scene.add(mesh);
  }
};


// ---------------------------------------------------------------- road furniture: bollards, signs, traffic lights, bus stops
G.World.prototype.buildRoadside = function (rnd) {
  const tr = this.track, N = tr.n, biome = this.def.biome, def = tr.def || this.def;
  const mat = this.ownMat(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.25 }));
  const lit = this.ownMat(new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }));
  const ts = new TriSoup(), tl = new TriSoup();
  // reflector bollards
  if (biome !== 'city') {
    const cW = colLin(0xe8e8e2), cR = colLin(0xd42824), step = Math.max(8, Math.floor(N / 46));
    for (let i = 0; i < N; i += step) {
      if (tr.tunnel[i] || tr.bridge[i]) continue;
      for (const side of [-1, 1]) {
        const lat = side * (tr.cw[i] + 0.55);
        const x = tr.x[i] + tr.rx[i] * lat, z = tr.z[i] + tr.rz[i] * lat, gy = this.heightAt(x, z) - 0.05;
        ts.box(x, gy + 0.45, z, 0.1, 0.9, 0.1, cW); ts.box(x, gy + 0.74, z, 0.115, 0.2, 0.115, cR);
      }
    }
  }
  // signs
  const signMat = (tx) => this.ownMat(new THREE.MeshStandardMaterial({ map: tx, roughness: 0.5, metalness: 0.1, transparent: true, alphaTest: 0.35, side: THREE.DoubleSide }));
  const addSign = (i, side, tex, w, h, yTop, pw) => {
    if (tr.tunnel[i] || tr.bridge[i]) return;
    const lat = side * (tr.cw[i] + 2.5);
    const x = tr.x[i] + tr.rx[i] * lat, z = tr.z[i] + tr.rz[i] * lat, gy = this.heightAt(x, z) - 0.04;
    ts.box(x, gy + yTop / 2, z, pw || 0.1, yTop, pw || 0.1, colLin(0x8f969c));
    const m = new THREE.Mesh(this.ownGeo(new THREE.PlaneGeometry(w, h)), signMat(tex));
    const dx = -tr.tx[i] + side * tr.rx[i] * 0.22, dz = -tr.tz[i] + side * tr.rz[i] * 0.22;
    m.position.set(x, gy + yTop - h * 0.45, z); m.rotation.y = Math.atan2(dx, dz);
    this.scene.add(m);
  };
  try {
    addSign(Math.floor(N * 0.04) % N, 1, TX.signDir(def.name || '', def.en || ''), 3.9, 0.98, 3.0, 0.12);
    addSign(Math.floor(N * 0.22) % N, 1, TX.signSpeed(80), 0.92, 0.92, 2.3, 0.07);
    addSign(Math.floor(N * 0.9) % N, -1, TX.signSpeed(60), 0.92, 0.92, 2.3, 0.07);
    let wi = -1;
    for (let i = Math.floor(N * 0.12); i < Math.floor(N * 0.85); i++) { if (Math.abs(tr.k[i]) > 0.011 && !tr.tunnel[i] && !tr.bridge[i]) { wi = i; break; } }
    if (wi > 0) addSign((wi - 16 + N) % N, tr.k[wi] > 0 ? -1 : 1, TX.signWarn(), 1.0, 1.0, 2.35, 0.07);
  } catch (e) { /* signs optional */ }
  // traffic lights + bus stops for city
  if (biome === 'city') {
    const g = new TriSoup(), gt = new TriSoup();
    const cD = colLin(0x3c4148), cY = colLin(0x1c1f24);
    g.box(0, 2.6, 0, 0.16, 5.2, 0.16, cD); g.box(1.5, 5.0, 0, 3.0, 0.12, 0.12, cD); g.box(2.5, 4.5, 0, 0.34, 1.05, 0.22, cY);
    gt.box(2.5, 4.84, 0.12, 0.2, 0.24, 0.04, colLin(0x7a1a16));
    gt.box(2.5, 4.5, 0.12, 0.2, 0.24, 0.04, colLin(0x7a5a16));
    gt.box(2.5, 4.16, 0.12, 0.2, 0.24, 0.04, colLin(0x37e06a));
    const tg = this.ownGeo(g.geometry()), tlg = this.ownGeo(gt.geometry());
    for (const f of [0.045, 0.2, 0.4, 0.58, 0.78, 0.93]) {
      const i = Math.floor(N * f) % N; if (tr.tunnel[i] || tr.bridge[i]) continue;
      for (const side of [-1, 1]) {
        const lat = side * (tr.cw[i] + 1.3);
        const x = tr.x[i] + tr.rx[i] * lat, z = tr.z[i] + tr.rz[i] * lat, gy = this.heightAt(x, z) + 0.06;
        const ry = Math.atan2(side * tr.rz[i], -side * tr.rx[i]);
        const m1 = new THREE.Mesh(tg, mat); m1.position.set(x, gy, z); m1.rotation.y = ry; m1.castShadow = true; this.scene.add(m1);
        const m2 = new THREE.Mesh(tlg, lit); m2.position.set(x, gy, z); m2.rotation.y = ry; this.scene.add(m2);
      }
    }
    const streets = [['天际大道', 'SKYLINE AVE'], ['中央大街', 'CENTRAL ST'], ['滨海路', 'HARBOR RD']];
    [0.045, 0.4, 0.78].forEach((f, q) => {
      const i = Math.floor(N * f) % N; if (tr.tunnel[i] || tr.bridge[i]) return;
      const side = q % 2 ? -1 : 1, lat = side * (tr.cw[i] + 1.4);
      const x = tr.x[i] + tr.rx[i] * lat, z = tr.z[i] + tr.rz[i] * lat, gy = this.heightAt(x, z) + 0.06;
      ts.box(x, gy + 1.4, z, 0.07, 2.8, 0.07, colLin(0x8f969c));
      const m = new THREE.Mesh(this.ownGeo(new THREE.PlaneGeometry(1.7, 0.38)), signMat(TX.street(streets[q][0], streets[q][1])));
      m.position.set(x, gy + 2.75, z); m.rotation.y = Math.atan2(-tr.tx[i], -tr.tz[i]);
      this.scene.add(m);
    });
    const bg = new TriSoup(), gg = new TriSoup();
    const cM = colLin(0x4a4f56), cRL = colLin(0x2f343a), cB = colLin(0x8a6a4a);
    bg.box(0, 2.5, 0, 3.4, 0.12, 1.7, cRL);
    bg.box(-1.5, 1.25, 0.55, 0.1, 2.5, 0.1, cM); bg.box(1.5, 1.25, 0.55, 0.1, 2.5, 0.1, cM); bg.box(0, 1.25, -0.6, 3.4, 2.5, 0.08, cM);
    bg.box(0, 0.5, -0.25, 2.3, 0.1, 0.42, cB); bg.box(-1.0, 0.24, -0.25, 0.1, 0.48, 0.38, cM); bg.box(1.0, 0.24, -0.25, 0.1, 0.48, 0.38, cM);
    gg.box(0, 1.55, -0.58, 3.2, 1.8, 0.04, colLin(0xbfe0ec));
    const bgeo = this.ownGeo(bg.geometry()), ggeo = this.ownGeo(gg.geometry());
    const glassM = this.ownMat(new THREE.MeshStandardMaterial({ color: 0xbfe6f2, transparent: true, opacity: 0.32, roughness: 0.08, metalness: 0.1, side: THREE.DoubleSide }));
    for (const f of [0.15, 0.45, 0.75]) {
      const i = Math.floor(N * f) % N; if (tr.tunnel[i] || tr.bridge[i]) continue;
      const side = rnd() < 0.5 ? 1 : -1, lat = side * (tr.cw[i] + 2.5);
      const x = tr.x[i] + tr.rx[i] * lat, z = tr.z[i] + tr.rz[i] * lat, gy = this.heightAt(x, z) + 0.1;
      const ry = Math.atan2(-side * tr.rx[i], -side * tr.rz[i]);
      const m1 = new THREE.Mesh(bgeo, mat); m1.position.set(x, gy, z); m1.rotation.y = ry; m1.castShadow = true; this.scene.add(m1);
      const m2 = new THREE.Mesh(ggeo, glassM); m2.position.set(x, gy, z); m2.rotation.y = ry; this.scene.add(m2);
    }
  }
  if (ts.p.length) { const m = new THREE.Mesh(this.ownGeo(ts.geometry()), mat); m.castShadow = true; m.name = 'roadside'; this.scene.add(m); }
  if (tl.p.length) { const m = new THREE.Mesh(this.ownGeo(tl.geometry()), lit); m.name = 'roadside-lit'; this.scene.add(m); }
};

// ---------------------------------------------------------------- beach life: umbrellas, towels, flags, sailboats
G.World.prototype.buildBeach = function (rnd) {
  const tr = this.track, N = tr.n, wl = this.biome.water ? this.biome.water.level : null;
  if (wl == null) return;
  const s = new TriSoup(), C = (h) => colLin(h);
  const umbCols = [[0xe63946, 0xf8f4ec], [0x1d8cf8, 0xfff3e0], [0xf4b400, 0xffffff], [0x2ec4b6, 0xfff8f0], [0xff6b9c, 0xffffff]];
  let placed = 0;
  for (let t = 0; t < 1200 && placed < 38; t++) {
    const i = Math.floor(rnd() * N), side = rnd() < 0.5 ? 1 : -1;
    const lat = side * (tr.cw[i] + 12 + rnd() * 70), along = (rnd() - 0.5) * 120;
    const x = tr.x[i] + tr.tx[i] * along + tr.rx[i] * lat, z = tr.z[i] + tr.tz[i] * along + tr.rz[i] * lat;
    const j = this.nearTrack(x, z); if (j < 0) continue;
    const d = this._d; if (d < tr.cw[j] + 9 || d > 150) continue;
    if (this.edgeFade(x, z) > 0.2) continue;
    const h = this.heightAt(x, z); if (h < wl + 0.25 || h > wl + 2.4) continue;
    const uc = umbCols[Math.floor(rnd() * umbCols.length)], gy = h, tilt = (rnd() - 0.5) * 0.22;
    s.cyl(x, gy, z, 0.06, 0.05, 2.3, 6, C(0xd8d2c4), null);
    const top = [x + tilt * 1.2, gy + 2.6, z + tilt * 0.8], R = 2.0, seg = 10;
    for (let q = 0; q < seg; q++) {
      const a0 = q / seg * TAU, a1 = (q + 1) / seg * TAU;
      const p0 = [x + Math.cos(a0) * R, gy + 2.05, z + Math.sin(a0) * R], p1 = [x + Math.cos(a1) * R, gy + 2.05, z + Math.sin(a1) * R];
      s.tri(top, p0, p1, C(q % 2 ? uc[0] : uc[1]));
      const p2 = [x + Math.cos(a1) * R * 1.05, gy + 1.82, z + Math.sin(a1) * R * 1.05], p3 = [x + Math.cos(a0) * R * 1.05, gy + 1.82, z + Math.sin(a0) * R * 1.05];
      s.quad(p3, p2, p1, p0, C(q % 2 ? uc[0] : uc[1]));
    }
    const tw = 1.9 + rnd() * 0.5, td = 1.1, ang = rnd() * TAU, txp = x + (rnd() < 0.5 ? -1 : 1) * (2.2 + rnd()), tzp = z + (rnd() - 0.5) * 3;
    const th = this.heightAt(txp, tzp) + 0.04, cs = Math.cos(ang), sn = Math.sin(ang);
    const tp = (lx, lz) => [txp + lx * cs + lz * sn, th, tzp - lx * sn + lz * cs];
    const tcol = [0xe63946, 0x1d8cf8, 0xffd166, 0x06d6a0, 0xef476f, 0xf8f9fa][Math.floor(rnd() * 6)];
    s.quad(tp(-tw / 2, -td / 2), tp(tw / 2, -td / 2), tp(tw / 2, td / 2), tp(-tw / 2, td / 2), C(tcol));
    placed++;
  }
  for (let q = 0; q < 14; q++) {
    const i = Math.floor(rnd() * N), side = rnd() < 0.5 ? 1 : -1;
    const lat = side * (tr.cw[i] + 8 + rnd() * 10), along = (rnd() - 0.5) * 30;
    const x = tr.x[i] + tr.tx[i] * along + tr.rx[i] * lat, z = tr.z[i] + tr.tz[i] * along + tr.rz[i] * lat;
    const h = this.heightAt(x, z); if (h < wl + 0.2 || h > wl + 3) continue;
    const j = this.nearTrack(x, z); if (j < 0 || this._d < tr.cw[j] + 6) continue;
    s.cyl(x, h, z, 0.05, 0.04, 2.6, 6, C(0xf2f2ee), null);
    const dir = rnd() * TAU, dx = Math.cos(dir), dz = Math.sin(dir);
    const f1 = [x, h + 2.55, z], f2 = [x + dx * 1.0, h + 2.35, z + dz * 1.0], f3 = [x + dx * 0.95, h + 1.85, z + dz * 0.95], f4 = [x, h + 2.05, z];
    s.quad(f1, f4, f3, f2, C(q % 2 ? 0xe63946 : 0xf4b400));
  }
  for (let q = 0; q < 12; q++) {
    const i = Math.floor(rnd() * N), side = rnd() < 0.5 ? 1 : -1;
    const lat = side * (tr.cw[i] + 60 + rnd() * 170), along = (rnd() - 0.5) * 200;
    const x = tr.x[i] + tr.tx[i] * along + tr.rx[i] * lat, z = tr.z[i] + tr.tz[i] * along + tr.rz[i] * lat;
    if (this.heightAt(x, z) > wl - 1.2) continue;
    const y = wl + 0.05, dir = rnd() * TAU, cs = Math.cos(dir), sn = Math.sin(dir), L = 3.6, W2 = 1.0;
    const B = (lx, lz, yy) => [x + lx * cs + lz * sn, yy, z - lx * sn + lz * cs];
    s.quad(B(-L / 2, -W2, y), B(L / 2, -W2, y), B(L / 2, W2, y), B(-L / 2, W2, y), C(0xf4f2ec));
    s.quad(B(L / 2, -W2, y), B(L / 2, -W2, y + 0.6), B(L / 2, W2, y + 0.6), B(L / 2, W2, y), C(0xf4f2ec));
    s.quad(B(-L / 2, -W2, y + 0.6), B(L / 2, -W2, y + 0.6), B(L / 2, W2, y + 0.6), B(-L / 2, W2, y + 0.6), C(0x2f6d9e));
    const m = B(0, 0, y + 0.6);
    s.box(m[0], m[1] + 2.6, m[2], 0.08, 5.2, 0.08, C(0xd9d2c2));
    const topP = [m[0], m[1] + 5.0, m[2]], b1 = B(-L * 0.42, 0.04, y + 1.0), b2 = B(L * 0.42, 0.04, y + 1.0);
    s.tri(topP, b1, b2, C(0xfbfaf4));
    s.tri([topP[0], m[1] + 3.2, topP[2]], B(-L * 0.26, 0.05, y + 1.6), B(L * 0.26, 0.05, y + 1.6), C(0xe63946));
  }
  if (s.p.length) { const mesh = new THREE.Mesh(this.ownGeo(s.geometry()), this.propMat); mesh.name = 'beach'; this.scene.add(mesh); }
};

// ---------------------------------------------------------------- city awnings (striped shop canopies over sidewalks)
G.World.prototype.buildAwnings = function (rnd) {
  const tr = this.track, N = tr.n, s = new TriSoup(), C = (h) => colLin(h);
  const pairs = [[0xc62828, 0xf6f4ee], [0x1565c0, 0xf4f6f8], [0x2e7d32, 0xf4f6ee], [0xef6c00, 0xf6f2e8], [0x00838f, 0xf2f6f6], [0xd84315, 0xfbf3ea], [0xad1457, 0xf8f0f4]];
  const step = Math.max(9, Math.floor(N / 26));
  for (let i = 0; i < N; i += step) {
    if (tr.tunnel[i] || tr.bridge[i]) continue;
    for (const side of [-1, 1]) {
      if (rnd() < 0.22) continue;
      const w = 3.8 + rnd() * 3.2, nseg = Math.max(4, Math.round(w / 0.62));
      const pc = pairs[Math.floor(rnd() * pairs.length)];
      const lat0 = side * (tr.cw[i] + 3.35), lat1 = side * (tr.cw[i] + 2.15);
      const bx = tr.x[i] + tr.rx[i] * lat0, bz = tr.z[i] + tr.rz[i] * lat0, gy = this.heightAt(bx, bz);
      const P = (sx, lat, y) => { const x = tr.x[i] + tr.tx[i] * sx + tr.rx[i] * lat, z = tr.z[i] + tr.tz[i] * sx + tr.rz[i] * lat; return [x, gy + y, z]; };
      const yTop = 3.45 + rnd() * 0.25, yFr = 2.95 + rnd() * 0.2;
      for (let k = 0; k < nseg; k++) {
        const s0 = (k - nseg / 2) * (w / nseg), s1 = s0 + w / nseg, cc = C(k % 2 ? pc[0] : pc[1]);
        s.quad(P(s0, lat0, yTop), P(s1, lat0, yTop), P(s1, lat1, yFr), P(s0, lat1, yFr), cc);
        s.quad(P(s0, lat1, yFr), P(s1, lat1, yFr), P(s1, lat1, yFr - 0.26), P(s0, lat1, yFr - 0.26), cc);
      }
      s.quad(P(-w / 2, lat0, yTop - 0.04), P(w / 2, lat0, yTop - 0.04), P(w / 2, lat1, yFr - 0.04), P(-w / 2, lat1, yFr - 0.04), C(0x6f757c));
      if (rnd() < 0.62) {
        try {
          const tx = TX.shopSign(Math.floor(rnd() * 16));
          const m = new THREE.Mesh(this.ownGeo(new THREE.PlaneGeometry(w * 0.82, 0.78)), this.ownMat(new THREE.MeshStandardMaterial({ map: tx, roughness: 0.5, metalness: 0.08, emissiveMap: tx, emissive: 0x222222, emissiveIntensity: 0.35 })));
          const px = tr.x[i]  - tr.rx[i] * 0.04 * (lat0 < 0 ? 1 : 1), pz = tr.z[i] * 1;
          const sgn = side * (tr.cw[i] + 3.32);
          const sx2 = tr.x[i] + tr.rx[i] * sgn, sz2 = tr.z[i] + tr.rz[i] * sgn;
          m.position.set(sx2, gy + yTop + 0.5, sz2);
          m.rotation.y = Math.atan2(-side * tr.rx[i], -side * tr.rz[i]);
          this.scene.add(m);
        } catch (e) {}
      }
    }
  }
  if (s.p.length) { const mesh = new THREE.Mesh(this.ownGeo(s.geometry()), this.propMat); mesh.name = 'awnings'; this.scene.add(mesh); }
};

// ---------------------------------------------------------------- flying bird flocks (instanced, animated)
G.World.prototype.buildBirds = function (rnd) {
  const tr = this.track, N = tr.n;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([
    0, 0, 0.38, -1.1, 0.42, 0.03, 0, 0, -0.32,
    0, 0, 0.38, 0, 0, -0.32, 1.1, 0.42, 0.03
  ], 3));
  g.computeVertexNormals();
  const mat = this.ownMat(new THREE.MeshBasicMaterial({ color: 0x2b2c31, side: THREE.DoubleSide, fog: true }));
  const birds = [];
  const flocks = 5;
  for (let f = 0; f < flocks; f++) {
    const i = Math.floor(N * (0.08 + 0.84 * (f + rnd() * 0.6) / flocks)) % N;
    const side = rnd() < 0.5 ? 1 : -1, lat = side * (tr.cw[i] + 25 + rnd() * 60);
    const cx = tr.x[i] + tr.rx[i] * lat, cz = tr.z[i] + tr.rz[i] * lat;
    const cy = this.heightAt(cx, cz) + 16 + rnd() * 14;
    const R0 = 14 + rnd() * 16, W0 = (0.28 + rnd() * 0.2) * (rnd() < 0.5 ? 1 : -1);
    const cnt = 5 + Math.floor(rnd() * 5);
    for (let b = 0; b < cnt; b++) {
      birds.push({ cx, cz, cy, r: R0 + (rnd() - 0.5) * 8, w: W0 + (rnd() - 0.5) * 0.08, ph: rnd() * TAU, yoff: (rnd() - 0.5) * 6, flap: 5 + rnd() * 3.5, sc: 0.75 + rnd() * 0.6, bob: rnd() * TAU });
    }
  }
  if (!birds.length) return;
  const im = new THREE.InstancedMesh(this.ownGeo(g), mat, birds.length);
  im.frustumCulled = false; im.castShadow = false; this.scene.add(im);
  const m4 = new THREE.Matrix4(), qt = new THREE.Quaternion(), eu = new THREE.Euler(), pv = new THREE.Vector3(), sv = new THREE.Vector3();
  let tt = 0;
  const upd = (dt) => {
    tt += dt;
    for (let k = 0; k < birds.length; k++) {
      const b = birds[k], a = b.ph + tt * b.w;
      const x = b.cx + Math.cos(a) * b.r, z = b.cz + Math.sin(a) * b.r;
      const y = b.cy + b.yoff + Math.sin(tt * 0.7 + b.bob) * 1.5;
      const dx = -Math.sin(a) * b.w, dz = Math.cos(a) * b.w;
      eu.set(0, Math.atan2(dx, dz), Math.sin(tt * 0.9 + b.bob) * 0.18); qt.setFromEuler(eu);
      pv.set(x, y, z); sv.set(b.sc, 0.25 + 1.3 * Math.sin(tt * b.flap + b.bob), b.sc);
      im.setMatrixAt(k, m4.compose(pv, qt, sv));
    }
    im.instanceMatrix.needsUpdate = true;
  };
  upd(0); this.animated.push(upd);
};

// ---------------------------------------------------------------- volcano embers / ash particles
G.World.prototype.buildEmbers = function (rnd) {
  const tr = this.track, N = tr.n, cnt = 280;
  const pos = new Float32Array(cnt * 3), vel = new Float32Array(cnt * 2), base = [];
  for (let k = 0; k < cnt; k++) {
    const i = Math.floor(rnd() * N), lat = (rnd() < 0.5 ? 1 : -1) * (tr.cw[i] + 4 + rnd() * 90), along = (rnd() - 0.5) * 60;
    const x = tr.x[i] + tr.tx[i] * along + tr.rx[i] * lat, z = tr.z[i] + tr.tz[i] * along + tr.rz[i] * lat;
    const y0 = this.heightAt(x, z) + 0.3 + rnd() * 6;
    base.push(x, y0, z, 22 + rnd() * 26, rnd() * TAU);
    pos[k * 3] = x; pos[k * 3 + 1] = y0 + rnd() * 24; pos[k * 3 + 2] = z;
    vel[k] = 1.6 + rnd() * 3.0; vel[k + 0] = vel[k];
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  let tex = null; try { tex = TX.ember(); } catch (e) {}
  const mat = this.ownMat(new THREE.PointsMaterial({
    map: tex, size: 1.9, sizeAttenuation: true, transparent: true, opacity: 0.9,
    depthWrite: false, blending: THREE.AdditiveBlending, color: 0xffbf80, fog: true
  }));
  const pts = new THREE.Points(this.ownGeo(g), mat); pts.frustumCulled = false; pts.name = 'embers';
  this.scene.add(pts);
  let tt = 0;
  const upd = (dt) => {
    tt += dt;
    for (let k = 0; k < cnt; k++) {
      const bx = base[k * 5], by = base[k * 5 + 1], bz = base[k * 5 + 2], rise = base[k * 5 + 3], ph = base[k * 5 + 4];
      const sp = 1.5 + (k % 7) * 0.35;
      let y = pos[k * 3 + 1] + sp * dt;
      if (y > by + rise) y = by;
      pos[k * 3] = bx + Math.sin(tt * 0.5 + ph) * 3.2;
      pos[k * 3 + 1] = y;
      pos[k * 3 + 2] = bz + Math.cos(tt * 0.42 + ph * 1.7) * 3.2;
    }
    g.attributes.position.needsUpdate = true;
  };
  upd(0); this.animated.push(upd);
};

// ---------------------------------------------------------------- snow resort: ski lift + slalom flags
G.World.prototype.buildSnow = function (rnd) {
  const tr = this.track, N = tr.n;
  const metal = this.ownMat(new THREE.MeshStandardMaterial({ color: 0x7d858e, roughness: 0.5, metalness: 0.5 }));
  const chairMat = this.ownMat(new THREE.MeshStandardMaterial({ color: 0xd4472f, roughness: 0.55, metalness: 0.25 }));
  const side = rnd() < 0.5 ? 1 : -1;
  const i0 = Math.floor(N * (0.15 + rnd() * 0.3)), span = Math.max(28, Math.floor(N * 0.26));
  const towers = [];
  for (let k = 0; k <= 13; k++) {
    const i = (i0 + Math.floor(k * span / 13)) % N;
    if (tr.tunnel[i] || tr.bridge[i]) continue;
    const lat = side * (tr.cw[i] + 36 + (k % 2) * 2.5);
    const x = tr.x[i] + tr.rx[i] * lat, z = tr.z[i] + tr.rz[i] * lat, gy = this.heightAt(x, z) - 0.25;
    const pole = new THREE.Mesh(this.ownGeo(new THREE.CylinderGeometry(0.16, 0.24, 10.6, 7)), metal);
    pole.position.set(x, gy + 5.3, z); pole.castShadow = true; this.scene.add(pole);
    const ry = Math.atan2(-tr.tz[i], tr.tx[i]);
    const arm = new THREE.Mesh(this.ownGeo(new THREE.BoxGeometry(2.6, 0.14, 0.14)), metal);
    arm.position.set(x, gy + 10.1, z); arm.rotation.y = ry; this.scene.add(arm);
    towers.push({ x, z, top: gy + 10.1, ry, tx: tr.tx[i], tz: tr.tz[i], rx: tr.rx[i], rz: tr.rz[i], i });
  }
  if (towers.length >= 2) {
    const LA = [], LB = [];
    for (const t of towers) { LA.push(t.x + t.rx * -0.65, t.top + 0.12, t.z + t.rz * -0.65); LB.push(t.x + t.rx * 0.65, t.top + 0.12, t.z + t.rz * 0.65); }
    for (const arr of [LA, LB]) {
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3));
      const ln = new THREE.Line(g, new THREE.LineBasicMaterial({ color: 0x2b2e33 })); this.scene.add(ln);
    }
    const seatP = (g) => new THREE.Mesh(this.ownGeo(g), chairMat);
    for (let k = 0; k < towers.length - 1; k++) {
      const a = towers[k], b = towers[k + 1];
      const mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2, my = (a.top + b.top) / 2;
      const ch = new THREE.Group();
      const seat = seatP(new THREE.BoxGeometry(1.05, 0.1, 0.52)); seat.position.set(0, -1.95, 0);
      const back = seatP(new THREE.BoxGeometry(1.05, 0.62, 0.09)); back.position.set(0, -1.62, 0.24);
      const hang = seatP(new THREE.BoxGeometry(0.07, 1.75, 0.07)); hang.position.set(0, -1.0, 0);
      ch.add(seat, back, hang); ch.position.set(mx + (a.rx + b.rx) * 0.3, my, mz + (a.rz + b.rz) * 0.3);
      ch.rotation.y = Math.atan2(-tr.tz[a.i], tr.tx[a.i]); this.scene.add(ch);
    }
  }
  // slalom flags
  const s = new TriSoup(), C = (h) => colLin(h);
  for (let f = 0; f < 14; f++) {
    const i = Math.floor(N * (0.06 + 0.88 * (f + rnd() * 0.5) / 14)) % N;
    if (tr.tunnel[i] || tr.bridge[i]) continue;
    for (const sd of [-1, 1]) {
      const lat = sd * (tr.cw[i] + 1.35), x = tr.x[i] + tr.rx[i] * lat, z = tr.z[i] + tr.rz[i] * lat, gy = this.heightAt(x, z) - 0.03;
      s.cyl(x, gy, z, 0.045, 0.04, 1.7, 5, C(0xeeeeee), null);
      const fx = tr.tx[i] * 0.85, fz = tr.tz[i] * 0.85;
      const f1 = [x, gy + 1.66, z], f2 = [x + fx, gy + 1.56, z + fz], f3 = [x + fx, gy + 1.14, z + fz], f4 = [x, gy + 1.24, z];
      s.quad(f1, f2, f3, f4, C(f % 2 ? 0xd62828 : 0x1867c0));
    }
  }
  if (s.p.length) { const m = new THREE.Mesh(this.ownGeo(s.geometry()), this.propMat); m.name = 'slalom'; this.scene.add(m); }
};

// ---------------------------------------------------------------- rural power lines (wooden poles + wires)
G.World.prototype.buildWires = function (rnd) {
  const tr = this.track, N = tr.n, ts = new TriSoup(), C = (h) => colLin(h);
  const side = rnd() < 0.5 ? 1 : -1, dark = C(0x1f2228), wood = C(0x6b4e36), wood2 = C(0x57402c);
  const step = Math.max(10, Math.floor(N / 15));
  let prev = null;
  const wire = [];
  for (let i = Math.floor(N * 0.06); i < N * 0.94; i += step) {
    if (tr.tunnel[i] || tr.bridge[i]) { prev = null; continue; }
    const lat = side * (tr.cw[i] + 7.5 + rnd() * 3), along = (rnd() - 0.5) * 5;
    const x = tr.x[i] + tr.tx[i] * along + tr.rx[i] * lat, z = tr.z[i] + tr.tz[i] * along + tr.rz[i] * lat, gy = this.heightAt(x, z) - 0.3;
    const H = 8.0 + rnd() * 0.8;
    ts.cyl(x, gy, z, 0.16, 0.11, H, 6, wood, null);
    // 横担（交叉两片）
    const tx = tr.tx[i], tz = tr.tz[i], rx = tr.rx[i], rz = tr.rz[i], ay = gy + H - 0.55, aw = 1.25;
    const p0 = [x - tx * aw, ay - 0.06, z - tz * aw], p1 = [x + tx * aw, ay - 0.06, z + tz * aw], p2 = [x + tx * aw, ay + 0.06, z + tz * aw], p3 = [x - tx * aw, ay + 0.06, z - tz * aw];
    ts.quad(p0, p1, p2, p3, wood2);
    const q0 = [x - rx * 0.14, ay - 0.06, z - rz * 0.14], q1 = [x + rx * 0.14, ay - 0.06, z + rz * 0.14], q2 = [x + rx * 0.14, ay + 0.06, z + rz * 0.14], q3 = [x - rx * 0.14, ay + 0.06, z - rz * 0.14];
    ts.quad(q0, q1, q2, q3, wood2);
    const tops = [[x - tx * aw * 0.92, ay + 0.1, z - tz * aw * 0.92], [x + tx * aw * 0.92, ay + 0.1, z + tz * aw * 0.92]];
    if (prev) {
      for (let w = 0; w < 2; w++) {
        const a1 = prev[w], b1 = tops[w];
        // 悬链近似：两段折线
        const mx = (a1[0] + b1[0]) / 2, mz = (a1[2] + b1[2]) / 2, my = (a1[1] + b1[1]) / 2 - 0.9;
        wire.push(a1[0], a1[1], a1[2], mx, my, mz, mx, my, mz, b1[0], b1[1], b1[2]);
      }
    }
    prev = tops;
  }
  if (ts.p.length) { const m = new THREE.Mesh(this.ownGeo(ts.geometry()), this.propMat); m.name = 'poles'; this.scene.add(m); }
  if (wire.length) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(wire, 3));
    const ln = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0x1f2228 })); ln.name = 'wires'; this.scene.add(ln);
  }
};

// ---------------------------------------------------------------- road markings: stop lines, arrows
G.World.prototype.buildRoadMarks = function (rnd) {
  const tr = this.track, N = tr.n, ts = new TriSoup(), C = (h) => colLin(h), white = C(0xeaeae4);
  const ptAt = (i, sOff, lat, y) => { const x = tr.x[i] + tr.tx[i] * sOff + tr.rx[i] * lat, z = tr.z[i] + tr.tz[i] * sOff + tr.rz[i] * lat; return [x, this.heightAt(x, z) + (y || 0.045), z]; };
  const quadL = (i, s0, s1, l0, l1, col) => ts.quad(ptAt(i, s0, l0), ptAt(i, s0, l1), ptAt(i, s1, l1), ptAt(i, s1, l0), col);
  // 斑马线前的停止线
  for (const f of [0.045, 0.2, 0.4, 0.58, 0.78, 0.93]) {
    const i = Math.floor(N * f) % N; if (tr.tunnel[i] || tr.bridge[i]) continue;
    const hw = tr.cw[i] - 1.0, s0 = -5.2, s1 = -4.7;
    quadL(i, s0, s1, -hw, -0.35, white); quadL(i, s0, s1, 0.35, hw, white);
  }
  // 车道直行箭头
  for (const f of [0.1, 0.14, 0.28, 0.34, 0.5, 0.64, 0.72, 0.86, 0.9]) {
    const i = Math.floor(N * f) % N; if (tr.tunnel[i] || tr.bridge[i]) continue;
    const cw = tr.cw[i], lanes = cw > 7 ? [-cg(cw, 0.72), -cg(cw, 0.3), cg(cw, 0.3), cg(cw, 0.72)] : [-cg(cw, 0.52), cg(cw, 0.52)];
    for (const lc of lanes) {
      const s0 = 0, s1 = 2.4;
      quadL(i, s0, s1, lc - 0.13, lc + 0.13, white);
      quadL(i, s1, s1 + 0.55, lc - 0.42, lc + 0.42, white);
      quadL(i, s1 + 0.55, s1 + 1.15, lc - 0.18, lc + 0.18, white);
    }
  }
  function cg(cw, t) { return cw * t; }
  if (ts.p.length) {
    const m = new THREE.Mesh(this.ownGeo(ts.geometry()), this.ownMat(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, depthWrite: false, side: THREE.DoubleSide })));
    m.name = 'roadmarks'; m.renderOrder = 1; this.scene.add(m);
  }
};

// ---------------------------------------------------------------- start-straight banners
G.World.prototype.buildFlags = function (rnd) {
  const tr = this.track, N = tr.n, ts = new TriSoup(), C = (h) => colLin(h);
  const pal = { stadium: [0xe63946, 0x1d8cf8, 0xffd166, 0xf8f9fa, 0x2ec4b6], coast: [0x1d8cf8, 0xffd166, 0xe63946, 0xfbfaf4, 0x06d6a0], forest: [0x2e7d32, 0xf6d55c, 0xe63946, 0xf4f1ea, 0x2a9d8f], desert: [0xef6c00, 0xf8e7c8, 0xc62828, 0xf4b400, 0x6d4c41], snow: [0x1565c0, 0xf6f9fc, 0xd62828, 0x00a5c4, 0xf4b400], volcano: [0xff3d20, 0x111214, 0xf4b400, 0xd9d9d9, 0xff7a00] }[this.def.biome] || [0xe63946, 0x1d8cf8, 0xf4b400, 0xf4f4f4];
  const i0 = Math.floor(N * 0.015), i1 = Math.floor(N * 0.16), step = Math.max(4, Math.floor((i1 - i0) / 13));
  let q = 0;
  const poleC = C(0xd8dadd);
  for (let i = i0; i < i1; i += step, q++) {
    if (tr.tunnel[i] || tr.bridge[i]) continue;
    for (const side of [-1, 1]) {
      const lat = side * (tr.cw[i] + 1.55), x = tr.x[i] + tr.rx[i] * lat, z = tr.z[i] + tr.rz[i] * lat, gy = this.heightAt(x, z) - 0.03;
      ts.cyl(x, gy, z, 0.05, 0.04, 3.6, 5, poleC, null);
      const col = C(pal[(q + (side > 0 ? 1 : 0)) % pal.length]);
      const tx = tr.tx[i], tz = tr.tz[i], rx = tr.rx[i], rz = tr.rz[i];
      // 竖幅沿切向展开 0.85m，靠赛道的旗帜面
      const a0 = [x, gy + 3.45, z], a1 = [x + tx * 0.85, gy + 3.45, z + tz * 0.85], a2 = [x + tx * 0.85, gy + 1.55, z + tz * 0.85], a3 = [x, gy + 1.55, z];
      ts.quad(a0, a1, a2, a3, col);
      const bx = x + rx * -side * 0.06, bz = z + rz * -side * 0.06;
      ts.quad([bx, gy + 3.45, bz], [bx + tx * 0.85, gy + 3.45, bz + tz * 0.85], [bx + tx * 0.85, gy + 1.55, bz + tz * 0.85], [bx, gy + 1.55, bz], col);
      // 白色条带
      const b0 = [x + rx * -side * 0.02, gy + 2.9, z + rz * -side * 0.02];
      ts.quad([b0[0], b0[1] + 0.28, b0[2]], [b0[0] + tx * 0.85, b0[1] + 0.28, b0[2] + tz * 0.85], [b0[0] + tx * 0.85, b0[1], b0[2] + tz * 0.85], [b0[0], b0[1], b0[2]], C(0xf6f6f2));
    }
  }
  if (ts.p.length) { const m = new THREE.Mesh(this.ownGeo(ts.geometry()), this.propMat); m.name = 'banners'; this.scene.add(m); }
};

// ---------------------------------------------------------------- ambient motes (leaves / dust)
G.World.prototype.buildMotes = function (rnd, biome) {
  const tr = this.track, N = tr.n, cnt = 220;
  const desert = biome === 'desert';
  const pos = new Float32Array(cnt * 3), base = [];
  for (let k = 0; k < cnt; k++) {
    const i = Math.floor(rnd() * N), lat = (rnd() < 0.5 ? 1 : -1) * (tr.cw[i] + 3 + rnd() * 42), along = (rnd() - 0.5) * 40;
    const x = tr.x[i] + tr.tx[i] * along + tr.rx[i] * lat, z = tr.z[i] + tr.tz[i] * along + tr.rz[i] * lat;
    const y0 = this.heightAt(x, z) + 0.6 + rnd() * 9;
    base.push(x, y0, z, rnd() * TAU, 0.6 + rnd() * 1.1, rnd() * 40);
    pos[k * 3] = x + (rnd() - 0.5) * 8; pos[k * 3 + 1] = y0 + rnd() * 4; pos[k * 3 + 2] = z + (rnd() - 0.5) * 8;
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  let tex = null; try { tex = TX.mote(); } catch (e) {}
  const mat = this.ownMat(new THREE.PointsMaterial({
    map: tex, size: desert ? 0.34 : 0.42, sizeAttenuation: true, transparent: true,
    opacity: desert ? 0.36 : 0.55, depthWrite: false, color: desert ? 0xf0d2a0 : 0xd8e69a, fog: true
  }));
  const pts = new THREE.Points(this.ownGeo(g), mat); pts.frustumCulled = false; pts.name = 'motes'; this.scene.add(pts);
  let tt = 0;
  const upd = (dt) => {
    tt += dt;
    const wx = desert ? 3.2 : 1.1, wz = desert ? 1.2 : 0.8;
    for (let k = 0; k < cnt; k++) {
      const bx = base[k * 5], by = base[k * 5 + 1], bz = base[k * 5 + 2], ph = base[k * 5 + 3], sp = base[k * 5 + 4], r = base[k * 5 + 5];
      const px = bx + Math.sin(tt * sp + ph) * 5 + tt * wx * 0.4 % 14 - 7 + (r - 20) * 0.3;
      const pz = bz + Math.cos(tt * sp * 0.8 + ph * 1.5) * 5 + tt * wz * 0.4 % 14 - 7;
      const py = by + Math.sin(tt * (desert ? 0.9 : 0.6) + r) * 1.6 - (desert ? 0 : (tt * 0.35 + r) % 6);
      pos[k * 3] = px; pos[k * 3 + 1] = py; pos[k * 3 + 2] = pz;
    }
    g.attributes.position.needsUpdate = true;
  };
  upd(0); this.animated.push(upd);
};

// ---------------------------------------------------------------- instanced 3D rocks helper
G.World.prototype.buildRocks3D = function (glb, rnd, biome, want) {
  try {
    const tr = this.track, N = tr.n;
    const list = [], tint = { desert: 0xffd6b0, coast: 0xe8e4dc, forest: 0xbfd0ae, snow: 0xdfe8f2, volcano: 0x4a403c }[biome] || 0xffffff;
    for (let t = 0; t < 900 && list.length < want; t++) {
      const i = Math.floor(rnd() * N), sd = rnd() < 0.5 ? 1 : -1;
      const lat = sd * (tr.cw[i] + 12 + rnd() * 110), along = (rnd() - 0.5) * 90;
      const x = tr.x[i] + tr.tx[i] * along + tr.rx[i] * lat, z = tr.z[i] + tr.tz[i] * along + tr.rz[i] * lat;
      const j = this.nearTrack(x, z); if (j < 0 || this._d < tr.cw[j] + 9) continue;
      if (this.edgeFade(x, z) > 0.22) continue;
      list.push([x, this.heightAt(x, z), z, rnd() * TAU, 1.5 + rnd() * 3.2, rnd(), rnd()]);
    }
    if (!list.length) return;
    glb.scene.updateMatrixWorld(true);
    let src = null; glb.scene.traverse((o) => { if (!src && o.isMesh && o.geometry && o.material) src = o; });
    if (!src) return;
    const mat = this.ownMat((Array.isArray(src.material) ? src.material[0] : src.material).clone());
    mat.color = new THREE.Color(tint); mat.side = THREE.DoubleSide; mat.roughness = 1; mat.metalness = 0.02;
    const g2 = src.geometry.clone(); g2.applyMatrix4(src.matrixWorld);
    const im = new THREE.InstancedMesh(this.ownGeo(g2), mat, list.length);
    const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), e4 = new THREE.Euler(), p4 = new THREE.Vector3(), s4 = new THREE.Vector3();
    list.forEach((it, k) => {
      e4.set((it[6] - 0.5) * 0.2, it[3], (it[5] - 0.5) * 0.2); q4.setFromEuler(e4);
      const sc = it[4] * (0.85 + it[5] * 0.45);
      p4.set(it[0], it[1] - 0.3, it[2]); s4.set(sc, sc * (0.75 + it[6] * 0.5), sc);
      im.setMatrixAt(k, m4.compose(p4, q4, s4));
    });
    im.instanceMatrix.needsUpdate = true; im.castShadow = true; im.receiveShadow = true; im.computeBoundingSphere();
    im.name = 'rocks3d'; this.scene.add(im);
  } catch (e) { console.warn('rocks3d fail', e && e.message); }
};
