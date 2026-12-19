// ============================================================================
// 06_world.js — 场景构建：地形 / 路面 / 护栏 / 桥隧 / 天空 / 水面 / 光照
// ============================================================================
'use strict';

const colLin = (hex) => { const c = new THREE.Color(hex); return { r: c.r, g: c.g, b: c.b }; };
const nextTick = () => new Promise((r) => setTimeout(r, 0));

// 带顶点色的三角形集合（平直着色）
class TriSoup {
  constructor() { this.p = []; this.c = []; }
  tri(a, b, c, col) {
    this.p.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
    for (let i = 0; i < 3; i++) this.c.push(col.r, col.g, col.b);
  }
  quad(a, b, c, d, col) { this.tri(a, b, c, col); this.tri(a, c, d, col); }
  box(cx, cy, cz, sx, sy, sz, col, colTop) {
    const x0 = cx - sx / 2, x1 = cx + sx / 2, y0 = cy - sy / 2, y1 = cy + sy / 2, z0 = cz - sz / 2, z1 = cz + sz / 2;
    const v = [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]];
    this.quad(v[4], v[5], v[6], v[7], col); this.quad(v[1], v[0], v[3], v[2], col);
    this.quad(v[5], v[1], v[2], v[6], col); this.quad(v[0], v[4], v[7], v[3], col);
    this.quad(v[7], v[6], v[2], v[3], colTop || col); this.quad(v[0], v[1], v[5], v[4], col);
  }
  // 竖直圆台 / 圆锥
  cyl(x, y0, z, r0, r1, h, seg, col, capCol) {
    for (let j = 0; j < seg; j++) {
      const a0 = (j / seg) * TAU, a1 = ((j + 1) / seg) * TAU;
      const b0 = [x + r0 * Math.cos(a0), y0, z + r0 * Math.sin(a0)], b1 = [x + r0 * Math.cos(a1), y0, z + r0 * Math.sin(a1)];
      const t0 = [x + r1 * Math.cos(a0), y0 + h, z + r1 * Math.sin(a0)], t1 = [x + r1 * Math.cos(a1), y0 + h, z + r1 * Math.sin(a1)];
      this.quad(b0, t0, t1, b1, col);
      if (r1 > 0.001 && capCol !== null) this.tri([x, y0 + h, z], t1, t0, capCol || col);
    }
  }
  // 二十面体团块（岩石 / 树冠 / 雪球）
  blob(x, y, z, rx, ry, rz, col, colTop, seed) {
    const src = G.icoPos, k = seed || 0;
    const P = (i) => {
      const j = 1 + (hash2(i, k, 77) - 0.5) * 0.36;
      return [x + src[i * 3] * rx * j, y + src[i * 3 + 1] * ry * j, z + src[i * 3 + 2] * rz * j];
    };
    const ct = colTop || col;
    for (let f = 0; f < 20; f++) {
      const a = P(f * 3), b = P(f * 3 + 1), c = P(f * 3 + 2);
      const ny = (src[f * 3 + 1] + src[f * 3 + 4] + src[f * 3 + 7]) / 3;
      const t = clamp01(ny * 0.6 + 0.5);
      this.tri(a, b, c, { r: lerp(col.r, ct.r, t), g: lerp(col.g, ct.g, t), b: lerp(col.b, ct.b, t) });
    }
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.computeVertexNormals();
    return g;
  }
}
G.TriSoup = TriSoup;
G.icoPos = (function () {
  const g = new THREE.IcosahedronGeometry(1, 0);
  return g.attributes.position.array.slice();
})();

function distToPolyline(px, pz, pts) {
  let best = 1e18;
  for (let i = 0; i < pts.length - 1; i++) {
    const ax = pts[i][0], az = pts[i][1], bx = pts[i + 1][0], bz = pts[i + 1][1];
    const dx = bx - ax, dz = bz - az;
    const t = clamp01(((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz || 1));
    const d = (px - ax - dx * t) ** 2 + (pz - az - dz * t) ** 2;
    if (d < best) best = d;
  }
  return Math.sqrt(best);
}
// 标志位为 1 的连续采样区间 [a, b]
function rangesOf(flag) {
  const N = flag.length, r = [];
  let st = -1;
  for (let i = 0; i < N; i++) {
    if (flag[i] && st < 0) st = i;
    if (!flag[i] && st >= 0) { r.push([st, i - 1]); st = -1; }
  }
  if (st >= 0) r.push([st, N - 1]);
  return r;
}

// 沿赛道延伸的条带（每采样 2 个顶点）。latA/latB/dyA/dyB 可为数值或函数 (i)=>数值
function ribbonGeo(tr, i0, count, latA, latB, dyA, dyB, o) {
  o = o || {};
  const f = (v, i) => (typeof v === 'function' ? v(i) : v);
  const pos = [], uv = [], col = [], idx = [];
  const vs = o.vScale || 1;
  for (let q = 0; q <= count; q++) {
    const i = (i0 + q) % tr.n, s = (i0 + q) * tr.ds;
    const la = f(latA, i), lb = f(latB, i), ha = f(dyA, i), hb = f(dyB, i);
    const ax = tr.x[i] + tr.rx[i] * la, az = tr.z[i] + tr.rz[i] * la, ay = tr.y[i] + la * tr.bank[i] + ha;
    const bx = tr.x[i] + tr.rx[i] * lb, bz = tr.z[i] + tr.rz[i] * lb, by = tr.y[i] + lb * tr.bank[i] + hb;
    pos.push(ax, ay, az, bx, by, bz);
    if (o.worldUV) uv.push(ax / 8, az / 8, bx / 8, bz / 8); else uv.push(o.uA || 0, s * vs, o.uB == null ? 1 : o.uB, s * vs);
    if (o.color) { const c = o.color(i, 0), d = o.color(i, 1); col.push(c.r, c.g, c.b, d.r, d.g, d.b); }
    if (q < count) {
      const a = q * 2;
      if (o.flip) idx.push(a, a + 3, a + 1, a, a + 2, a + 3); else idx.push(a, a + 1, a + 3, a, a + 3, a + 2);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  if (o.color) g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// 分段着色的条带（每个四边形独立顶点，用于路肩石等）
function blockStripGeo(tr, i0, count, latA, latB, dyA, dyB, colorFn) {
  const f = (v, i) => (typeof v === 'function' ? v(i) : v);
  const pos = [], col = [], idx = [];
  let n = 0;
  for (let q = 0; q < count; q++) {
    const c = colorFn(q);
    if (!c) continue;
    const pts = [];
    for (let e = 0; e < 2; e++) {
      const i = (i0 + q + e) % tr.n;
      const la = f(latA, i), lb = f(latB, i), ha = f(dyA, i), hb = f(dyB, i);
      pts.push([tr.x[i] + tr.rx[i] * la, tr.y[i] + la * tr.bank[i] + ha, tr.z[i] + tr.rz[i] * la, tr.x[i] + tr.rx[i] * lb, tr.y[i] + lb * tr.bank[i] + hb, tr.z[i] + tr.rz[i] * lb]);
    }
    for (const p of pts) pos.push(p[0], p[1], p[2], p[3], p[4], p[5]);
    for (let k = 0; k < 4; k++) col.push(c.r, c.g, c.b);
    idx.push(n, n + 1, n + 3, n, n + 3, n + 2);
    n += 4;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

const RIVERS = {
  forest: [[70, -1000], [35, -600], [10, -400], [-40, -250], [-115, -200], [-260, -170], [-700, -110]],
  volcano: [[260, -70], [150, -130], [70, -175], [-20, -215], [-120, -290], [-400, -380]],
};

G.World = class {
  constructor(def, opts) {
    this.def = def; this.opts = opts || {};
    this.q = G.QUALITY[this.opts.quality] || G.QUALITY.high;
    this.biome = G.BIOMES[def.biome];
    this.time = G.TIMES[this.opts.time || def.time];
    this.weather = G.WEATHERS[this.opts.weather || def.weather];
    this.night = this.time.night;
    this.seed = 0; for (let i = 0; i < def.id.length; i++) this.seed = (this.seed * 31 + def.id.charCodeAt(i)) % 9973;
    this.scene = new THREE.Scene();
    this.own = [];            // 需要释放的材质 / 几何体
    this.animated = [];
    this.glows = [];          // [x, y, z, size, r, g, b]
    this.gates = []; this.boosts = []; this.startLights = [];
    this.track = null; this.envMap = null;
    this.clock = 0;
  }
  ownMat(m) { this.own.push(m); return m; }
  ownGeo(g) { this.own.push(g); return g; }

  async build(progress) {
    const step = async (p, label) => { if (progress) progress(p, label); await nextTick(); };
    await step(0.03, '勘测赛道');
    const tr = (this.track = G.buildTrack(this.def));
    await step(0.08, '塑造地形');
    this.buildField();
    await step(0.22, '铺设路面');
    this.buildTerrainMesh();
    this.buildRoad();
    await step(0.4, '架设护栏与桥隧');
    this.buildBarriers();
    this.buildStructures();
    await step(0.55, '布置景物');
    try { if (G.A && G.A.loadGLB) this.rockGLB = await G.A.loadGLB('lowpoly/namaqualand_boulder_03.glb'); } catch (e) { this.rockGLB = null; }
    try { if (G.A && G.A.loadGLB) this.rockGLB2 = await G.A.loadGLB('lowpoly/boulder_01.glb'); } catch (e) { this.rockGLB2 = null; }
    this.buildScenery();
    await step(0.8, '点亮天空');
    this.buildSky(); this.buildLights(); this.buildWater(); this.buildGlows();
    await step(0.92, '最后润色');
    await this.buildHDRI();
    if (!this.envMap) this.buildEnvMap();
    this.scene.updateMatrixWorld(true);
    await step(1, '完成');
  }

  // ------------------------------------------------------------ 地形高度场
  buildField() {
    const tr = this.track, b = tr.bbox, M = (this.margin = 470);
    this.fx0 = b.minX - M; this.fz0 = b.minZ - M;
    this.fw = b.maxX - b.minX + 2 * M; this.fh = b.maxZ - b.minZ + 2 * M;
    this.edgeBase = this.biome.water ? this.biome.water.level - 8 : (Math.min(...tr.y) + Math.max(...tr.y)) / 2 - 6;
    const cell = 48, gw = Math.ceil(this.fw / cell) + 1, gh = Math.ceil(this.fh / cell) + 1;
    const idw = new Float32Array(gw * gh);
    for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) {
      const px = this.fx0 + i * cell, pz = this.fz0 + j * cell;
      let sw = 0, sy = 0;
      for (let k = 0; k < tr.n; k += 3) {
        const dx = px - tr.x[k], dz = pz - tr.z[k], d2 = dx * dx + dz * dz + 1200, w = 1 / (d2 * Math.sqrt(d2));
        sw += w; sy += w * tr.y[k];
      }
      idw[j * gw + i] = sy / sw;
    }
    this.idw = idw; this.idwCell = cell; this.idwW = gw; this.idwH = gh;
  }
  idwAt(x, z) {
    let fx = (x - this.fx0) / this.idwCell, fz = (z - this.fz0) / this.idwCell;
    fx = clamp(fx, 0, this.idwW - 1.001); fz = clamp(fz, 0, this.idwH - 1.001);
    const i = Math.floor(fx), j = Math.floor(fz), t = fx - i, u = fz - j, w = this.idwW, a = this.idw;
    return lerp(lerp(a[j * w + i], a[j * w + i + 1], t), lerp(a[(j + 1) * w + i], a[(j + 1) * w + i + 1], t), u);
  }
  // 自然地形（不含道路走廊）
  natural(x, z, d) {
    const B = this.biome, sd = this.seed, wl = B.water ? B.water.level : -1e9;
    const ramp = smoothstep(18, 150, d);
    const hills = (fbm(x / 260, z / 260, 4, sd) - 0.5) * 2 * B.hill;
    const rough = (fbm(x / 38, z / 38, 2, sd + 5) - 0.5) * 4.4 * B.rough;
    const mount = Math.pow(fbm(x / 520, z / 520, 4, sd + 50), 1.7) * B.mount * 2.4 * smoothstep(190, 600, d);
    let h = this.idwAt(x, z) + (hills + rough) * ramp + mount;
    switch (this.def.biome) {
      case 'coast': {
        const zc = 46 + 38 * Math.sin(x / 330) + 22 * Math.sin(x / 140 + 1.3);
        const sea = smoothstep(zc - 45, zc + 130, z);
        h = lerp(h, wl - 3 - 10 * smoothstep(zc + 80, zc + 650, z) + (fbm(x / 60, z / 60, 2, sd + 9) - 0.5) * 1.5, sea);
        break;
      }
      case 'forest': {
        const m = 1 - smoothstep(11, 40, distToPolyline(x, z, RIVERS.forest));
        h = lerp(h, wl - 2.8, m);
        break;
      }
      case 'snow': {
        const lake = smoothstep(60, 135, z + 30 * Math.sin(x / 200));
        h = lerp(h, wl - 2.2, lake);
        break;
      }
      case 'volcano': {
        const m = 1 - smoothstep(10, 36, distToPolyline(x, z, RIVERS.volcano));
        const pool = smoothstep(0.6, 0.72, fbm(x / 170, z / 170, 3, sd + 77)) * smoothstep(60, 160, d);
        h = lerp(h, wl - 2.6, Math.max(m, pool * 0.92));
        break;
      }
      case 'desert': {
        const mesa = smoothstep(0.5, 0.57, fbm(x / 310, z / 310, 3, sd + 31)) * 40 * ramp;
        h += mesa;
        break;
      }
    }
    return h;
  }
  // 最近赛道采样（分级搜索），返回索引并把距离写入 this._d（远处用粗扫 + 局部精扫，始终返回真实距离）
  nearTrack(x, z) {
    const tr = this.track, N = tr.n;
    let i = tr.nearest(x, z, 50);
    if (i >= 0 && tr._nd2 < 48 * 48) { this._d = Math.sqrt(tr._nd2); return i; }
    i = tr.nearest(x, z, 150);
    if (i >= 0) { this._d = Math.sqrt(tr._nd2); return i; }
    let best = 0, bd = 1e18;
    for (let k = 0; k < N; k += 8) { const dx = x - tr.x[k], dz = z - tr.z[k], d = dx * dx + dz * dz; if (d < bd) { bd = d; best = k; } }
    for (let j = best - 8; j <= best + 8; j++) { const k = ((j % N) + N) % N, dx = x - tr.x[k], dz = z - tr.z[k], d = dx * dx + dz * dz; if (d < bd) { bd = d; best = k; } }
    this._d = Math.sqrt(bd); return best;
  }
  heightRaw(x, z) {
    const tr = this.track, i = this.nearTrack(x, z), d = this._d;
    const nat = this.natural(x, z, d);
    if (i < 0 || tr.bridge[i]) return nat;
    const c = tr.cw[i] + 6;
    const base = tr.y[i] - 1.2;
    return lerp(base, nat, smoothstep(c, c + 110, d));
  }
  edgeFade(x, z) {
    const ex = Math.abs(x - this.fx0 - this.fw / 2) / (this.fw / 2), ez = Math.abs(z - this.fz0 - this.fh / 2) / (this.fh / 2);
    return smoothstep(0.76, 1.0, Math.max(ex, ez));
  }
  heightAt(x, z) { return lerp(this.heightRaw(x, z), this.edgeBase, this.edgeFade(x, z)); }
  // 该点是否被水（海 / 河 / 熔岩）覆盖
  overWater(x, z) { const w = this.biome.water; return !!w && this.heightAt(x, z) < w.level + 0.4; }

  // ------------------------------------------------------------ 地形网格
  buildTerrainMesh() {
    const cell = this.q.cell * (this.q.pr > 1.2 ? 0.8 : 0.9), nx = Math.ceil(this.fw / cell), nz = Math.ceil(this.fh / cell);
    const vx = nx + 1, vz = nz + 1, n = vx * vz;
    const pos = new Float32Array(n * 3), col = new Float32Array(n * 3), uv = new Float32Array(n * 2);
    const hs = new Float32Array(n), ds = new Float32Array(n);
    for (let j = 0; j < vz; j++) for (let i = 0; i < vx; i++) {
      const edge = i === 0 || j === 0 || i === nx || j === nz, k = j * vx + i;
      const jx = edge ? 0 : (hash2(i, j, this.seed + 1) - 0.5) * cell * 0.5, jz = edge ? 0 : (hash2(i, j, this.seed + 2) - 0.5) * cell * 0.5;
      const x = this.fx0 + i * cell + jx, z = this.fz0 + j * cell + jz;
      const h = this.heightAt(x, z);
      pos[k * 3] = x; pos[k * 3 + 1] = h; pos[k * 3 + 2] = z;
      uv[k * 2] = x / 8; uv[k * 2 + 1] = z / 8;
      hs[k] = h; ds[k] = this._d;
    }
    const B = this.biome, sd = this.seed, w = B.water;
    for (let j = 0; j < vz; j++) for (let i = 0; i < vx; i++) {
      const k = j * vx + i, x = pos[k * 3], z = pos[k * 3 + 2], h = hs[k];
      const hl = hs[j * vx + Math.max(0, i - 1)], hr = hs[j * vx + Math.min(nx, i + 1)], hu = hs[Math.max(0, j - 1) * vx + i], hd = hs[Math.min(nz, j + 1) * vx + i];
      const slope = Math.hypot(hr - hl, hd - hu) / (2 * cell);
      const n1 = fbm(x / 130, z / 130, 3, sd + 3), n2 = fbm(x / 45, z / 45, 2, sd + 8);
      // 顶点色只保留明暗起伏（写实贴图负责颜色）
      const lum = clamp(0.8 + (n1 - 0.5) * 0.42 + (n2 - 0.5) * 0.2 - smoothstep(0.35, 0.9, slope) * 0.12, 0.62, 1.12);
      col[k * 3] = lum; col[k * 3 + 1] = lum; col[k * 3 + 2] = lum;
    }
    const idx = new Uint32Array(nx * nz * 6);
    let q = 0;
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const a = j * vx + i, b = a + 1, c = a + vx, d = c + 1;
      idx[q++] = a; idx[q++] = c; idx[q++] = b; idx[q++] = b; idx[q++] = c; idx[q++] = d;
    }
    const g = this.ownGeo(new THREE.BufferGeometry());
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    g.computeVertexNormals();
    // 写实地面：按地貌混合 草地/岩石/低洼处(沙滩等) 三种程序化 PBR 贴图
    const GT = [0.52, 0.92, 0.36], GT_F = [0.4, 0.78, 0.33], GT_SAND = [1.0, 0.9, 0.68], GT_SNOW = [1.12, 1.16, 1.22], GT_VOL = [0.34, 0.3, 0.28], GT_CON = [0.8, 0.82, 0.86];
    const GOPT = { coast: { base: 'grass', rock: 'rock', low: 'sand', lowY: (w ? w.level : -4) + 0.6, lowRange: 2.6, tintB: GT, tintL: GT_SAND },
      forest: { base: 'forest', rock: 'cliff_side', tintB: GT_F, tintR: [0.7, 0.74, 0.7], rockA: 1.00, rockB: 0.82 }, desert: { base: 'sand', rock: 'red_sandstone_wall', tintB: GT_SAND, tintR: [1.05, 0.9, 0.8], rockA: 1.04, rockB: 0.85 },
      snow: { base: 'snow', rock: 'cliff_side', tintB: GT_SNOW, tintR: [0.72, 0.76, 0.82], rockA: 1.02, rockB: 0.84 }, volcano: { base: 'volcano', rock: 'rock', tintB: GT_VOL, tintR: [0.36, 0.31, 0.29] },
      city: { base: 'concrete', rock: 'concrete', tintB: GT_CON }, stadium: { base: 'grass', rock: 'rock', tintB: [0.56, 0.96, 0.4] } };
    const go = (this.gopt = GOPT[this.def.biome] || GOPT.coast);
    const mat = G.PBR ? G.PBR.ground(Object.assign({ scale: 0.2 }, go)) : this.ownMat(new THREE.MeshLambertMaterial({ vertexColors: true, map: TX.detail(B.detail) }));
    if (go.tint) mat.color.setHex(go.tint);
    const mesh = new THREE.Mesh(g, mat);
    mesh.receiveShadow = true; mesh.name = 'terrain';
    this.scene.add(mesh);
    this.terrain = mesh;

    // 远处的地面 / 海床圆盘，遮住地平线
    const far = this.ownMat(new THREE.MeshLambertMaterial({ color: w ? w.deep : mixHex(B.g1, B.g2, 0.5) }));
    const disc = new THREE.Mesh(this.ownGeo(new THREE.CircleGeometry(7000, 48)), far);
    disc.rotation.x = -PI / 2; disc.position.set(this.fx0 + this.fw / 2, this.edgeBase - 0.5, this.fz0 + this.fh / 2);
    this.scene.add(disc);
  }

  // ------------------------------------------------------------ 路面 / 路肩 / 路肩石
  buildRoad() {
    const tr = this.track, N = tr.n, hw = tr.hw, B = this.biome, wet = this.weather.wet;
    const tile = 12, vt = Math.max(1, Math.round(tr.length / tile)), vs = vt / tr.length;
    const iceC = colLin(0xbfe6ff), white = colLin(0xffffff);
    const roadMat = G.PBR ? G.PBR.surface('asphalt', { color: B.road, roughness: lerp(0.84, 0.34, wet), metalness: lerp(0, 0.12, wet), repeat: [hw >= 9 ? 3 : 2, 3], nscale: 0.9 })
      : this.ownMat(new THREE.MeshStandardMaterial({ map: TX.asphalt(B.road, hw >= 9 ? 4 : 2, this.q.aniso), roughness: lerp(0.9, 0.32, wet), metalness: lerp(0, 0.15, wet), vertexColors: true, envMapIntensity: 0.5 }));
    roadMat.vertexColors = true; roadMat.envMapIntensity = 0.6;
    const road = new THREE.Mesh(this.ownGeo(ribbonGeo(tr, 0, N, -hw, hw, 0.02, 0.02, {
      vScale: vs, uA: 0, uB: 1, color: (i) => (tr.ice[i] ? iceC : white),
    })), roadMat);
    road.receiveShadow = true; road.name = 'road';
    this.scene.add(road);

    // 标线：边线为实线，车道分隔为虚线
    if (G.PBR) {
      const lm = this.ownMat(new THREE.MeshStandardMaterial({ color: 0xd9dad2, roughness: 0.55, metalness: 0.0 }));
      lm.polygonOffset = true; lm.polygonOffsetFactor = -2; lm.polygonOffsetUnits = -2; lm.depthWrite = false;
      for (const sd of [1, -1]) {
        const e = new THREE.Mesh(this.ownGeo(ribbonGeo(tr, 0, N, sd * (hw - 0.5), sd * (hw - 0.34), 0.035, 0.035)), lm);
        e.receiveShadow = true; this.scene.add(e);
      }
      const lanes = hw >= 9 ? [-hw / 2, 0, hw / 2] : [0];
      for (const lx of lanes) {
        const d = new THREE.Mesh(this.ownGeo(blockStripGeo(tr, 0, N, lx - 0.075, lx + 0.075, 0.035, 0.035, (q) => (q % 12 < 5 ? colLin(0xffffff) : null))), lm);
        d.receiveShadow = true; this.scene.add(d);
      }
    }
    // 路肩 + 边坡裙边
    const detail = TX.detail(B.detail), vergeBase = colLin(B.verge), skirt = colLin(mixHex(B.rock, 0x000000, 0.45));
    const concrete = colLin(0x9aa0a8), skirtB = colLin(0x5c6068);
    const vergeMat = this.ownMat(G.PBR ? G.PBR.surface(this.gopt.base, { color: B.verge, roughness: 0.95, repeat: [0.88, 0.88], nscale: 0.8, roughMap: false }) : new THREE.MeshLambertMaterial({ vertexColors: true, map: detail }));
    vergeMat.vertexColors = true;
    const vcol = (i, side) => {
      if (tr.bridge[i]) return concrete;
      const k = 0.88 + hash2(i >> 2, side, 5) * 0.2;
      return { r: vergeBase.r * k, g: vergeBase.g * k, b: vergeBase.b * k };
    };
    for (const side of [-1, 1]) {
      const vg = this.ownGeo(ribbonGeo(tr, 0, N, side * hw, (i) => side * tr.cw[i], 0.0, 0.0, { worldUV: true, color: (i) => vcol(i, side), flip: side > 0 }));
      const m = new THREE.Mesh(vg, vergeMat); m.receiveShadow = true; this.scene.add(m);
      const sg = this.ownGeo(ribbonGeo(tr, 0, N, (i) => side * tr.cw[i], (i) => side * (tr.cw[i] + 0.4), (i) => (tr.bridge[i] ? -1.4 : -0.05), (i) => (tr.bridge[i] ? -1.4 : -6),
        { color: (i) => (tr.bridge[i] ? skirtB : skirt) }));
      this.scene.add(new THREE.Mesh(sg, this.ownMat(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }))));
    }

    // 路肩石：弯道处红白相间
    const red = colLin(0xd62828), wht = colLin(0xf2f2f2);
    const curbMat = this.ownMat(new THREE.MeshLambertMaterial({ vertexColors: true }));
    for (const side of [-1, 1]) {
      const cg = this.ownGeo(blockStripGeo(tr, 0, N, (i) => side * (hw - 0.05), (i) => side * (hw + 1.05), 0.035, 0.075,
        (q) => {
          const i = q % N, k = Math.abs(tr.k[i]);
          if (tr.bridge[i] || tr.tunnel[i] || k < 0.0055) return null;
          const inner = Math.sign(tr.k[i]) === -side;
          if (!inner && k < 0.011) return null;
          return q % 2 ? red : wht;
        }));
      const m = new THREE.Mesh(cg, curbMat); m.receiveShadow = true;
      // 左侧条带的绕序与右侧相反，统一用双面材质避免朝向问题
      curbMat.side = THREE.DoubleSide;
      this.scene.add(m);
    }
  }

  // ------------------------------------------------------------ 护栏
  buildBarriers() {
    const tr = this.track, N = tr.n, B = this.biome, style = B.barrier;
    const h = (i) => hash2(i, 7, this.seed);
    const wallMat = this.ownMat(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }));
    const posts = [];   // [x, y, z, h, w, colorHex]
    const P = (i, lat, dy) => [tr.x[i] + tr.rx[i] * lat, tr.y[i] + lat * tr.bank[i] + dy, tr.z[i] + tr.rz[i] * lat];
    const cC = colLin(0xc8ccd2), cD = colLin(0x6f757e), cW = colLin(0xf1f1ec), cLog = colLin(0x7a5230), cLog2 = colLin(0x5e3d22);
    const cSnow = colLin(0xf4f8fc), cSnow2 = colLin(0xd5e2ee), cRock = colLin(0x2a2426), cRock2 = colLin(0x4a3836), cSteel = colLin(0xaeb6c0), cRail = colLin(0xd8dde4);
    for (const side of [-1, 1]) {
      const lat = (i) => side * tr.cw[i];
      const seg = (latA, latB, dyA, dyB, color) => {
        const g = this.ownGeo(ribbonGeo(tr, 0, N, latA, latB, dyA, dyB, { color, flip: side > 0 }));
        const m = new THREE.Mesh(g, wallMat); this.scene.add(m); return m;
      };
      if (style === 'fence') {
        seg(lat, lat, 0.38, 0.55, () => cW); seg(lat, lat, 0.8, 0.98, () => cW);
      } else if (style === 'log') {
        seg(lat, lat, 0, 0.85, (i) => (h(i) > 0.5 ? cLog : cLog2));
      } else if (style === 'guardrail') {
        seg(lat, lat, 0.32, 0.74, (i) => (h(i) > 0.8 ? cD : cSteel));
      } else if (style === 'snowbank') {
        seg(lat, lat, 0, 0.6, () => cSnow2);
        seg(lat, (i) => side * (tr.cw[i] + 2.6), 0.6, -0.4, () => cSnow);
      } else if (style === 'rock') {
        seg(lat, (i) => side * (tr.cw[i] + 0.7), (i) => -0.1, (i) => 1.0 + h(i) * 1.1, (i) => (h(i + 3) > 0.5 ? cRock : cRock2));
      } else {
        const dark = style === 'neon';
        const base = dark ? colLin(0x3c4050) : cC, base2 = dark ? colLin(0x30333f) : cD;
        seg(lat, lat, 0, 0.6, (i) => (h(i) > 0.5 ? base : base2));
        const red = colLin(dark ? 0x2a2d38 : 0xd62828), wht = colLin(dark ? 0x4a4e5e : 0xf2f2f2);
        const top = this.ownGeo(blockStripGeo(tr, 0, N, lat, lat, 0.6, 0.92, (q) => {
          const i = q % N;
          if (tr.bridge[i] || tr.tunnel[i]) return null;
          return Math.abs(tr.k[i]) > 0.0055 ? (q % 2 ? red : wht) : (q % 4 < 2 ? base : base2);
        }));
        this.scene.add(new THREE.Mesh(top, wallMat));
        if (dark) {
          const neon = this.ownMat(new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, toneMapped: false }));
          const cA = colLin(0x00e5ff), cB = colLin(0xff2bd6), cC2 = colLin(0x9d4dff);
          this.scene.add(new THREE.Mesh(this.ownGeo(ribbonGeo(tr, 0, N, lat, lat, 0.92, 1.04, {
            color: (i) => (tr.tunnel[i] ? cC2 : Math.floor(i / 40) % 2 ? cA : cB),
          })), neon));
        }
      }
      // 立柱 / 桥栏杆
      const stepN = style === 'fence' || style === 'guardrail' ? 2 : style === 'log' ? 3 : 4;
      for (let i = 0; i < N; i += stepN) {
        if (tr.tunnel[i]) continue;
        if (tr.bridge[i]) { posts.push([...P(i, lat(i), 0.55), 1.15, 0.16, 0xd8dde4]); continue; }
        if (style === 'fence') posts.push([...P(i, lat(i), 0.5), 1.05, 0.14, 0xf1f1ec]);
        else if (style === 'guardrail') posts.push([...P(i, lat(i) + side * 0.12, 0.35), 0.75, 0.12, 0x7d848c]);
        else if (style === 'log') posts.push([...P(i, lat(i) + side * 0.1, 0.5), 1.05, 0.24, 0x5e3d22]);
      }
      // 桥面栏杆（仅桥段）
      if (style !== 'snowbank' && style !== 'rock') {
        for (const r of rangesOf(tr.bridge)) {
          const g = this.ownGeo(ribbonGeo(tr, (r[0] - 1 + N) % N, r[1] - r[0] + 2, lat, lat, 0.2, 1.08, { color: () => cRail }));
          this.scene.add(new THREE.Mesh(g, wallMat));
        }
      }
      // 反光警示桩：提供速度感
      for (let i = 0; i < N; i += 6) {
        if (tr.tunnel[i] || tr.bridge[i]) continue;
        posts.push([...P(i, lat(i) - side * 0.35, 0.45), 0.9, 0.11, 0xffffff]);
      }
    }
    const s = new TriSoup();
    for (const p of posts) s.box(p[0], p[1], p[2], p[4], p[3], p[4], colLin(p[5]));
    const pm = new THREE.Mesh(this.ownGeo(s.geometry()), this.ownMat(new THREE.MeshLambertMaterial({ vertexColors: true })));
    this.scene.add(pm);
  }

  // ------------------------------------------------------------ 桥墩 / 隧道 / 龙门 / 检查点 / 加速带
  buildStructures() {
    const tr = this.track, N = tr.n, hw = tr.hw, B = this.biome;
    const P = (i, lat, dy) => [tr.x[i] + tr.rx[i] * lat, tr.y[i] + lat * tr.bank[i] + dy, tr.z[i] + tr.rz[i] * lat];
    const s = new TriSoup();
    const cP = colLin(0x8a8f98), cP2 = colLin(0x6e737c);
    const wl = B.water ? B.water.level : -50;
    for (let i = 0; i < N; i += 7) {
      if (!tr.bridge[i]) continue;
      const top = tr.y[i] - 1.4, bot = Math.min(wl - 10, this.heightAt(tr.x[i], tr.z[i]) - 1);
      for (const lat of [-hw * 0.55, hw * 0.55]) {
        const p = P(i, lat, 0);
        s.box(p[0], (top + bot) / 2, p[2], 1.8, top - bot, 1.8, cP2, cP);
      }
      const c = P(i, 0, 0);
      s.box(c[0], top - 0.5, c[2], hw * 1.6, 1.0, 2.2, cP);
    }
    if (s.p.length) { const m = new THREE.Mesh(this.ownGeo(s.geometry()), this.ownMat(new THREE.MeshLambertMaterial({ vertexColors: true }))); m.castShadow = true; this.scene.add(m); }

    // 隧道
    const ranges = rangesOf(tr.tunnel);
    const W = hw + 1.5, Hh = 7.4, M = 11;
    const arch = (a) => [W * Math.cos(a), Hh * Math.pow(Math.sin(a), 0.75)];
    const isCity = this.def.biome === 'city';
    const tcol = colLin(isCity ? 0x6f757e : mixHex(B.rock, 0x8a8f98, 0.55)), tcol2 = colLin(isCity ? 0x5a6068 : mixHex(B.rock, 0x8a8f98, 0.7));
    const ground1 = colLin(isCity ? 0x9a9fa4 : B.g1), ground2 = colLin(isCity ? 0xa8adb2 : B.g2), cWall = colLin(isCity ? 0xcfd2d6 : 0x9a9da3);
    const tube = new TriSoup(), lights = new TriSoup(), mound = new TriSoup();
    const lc1 = isCity ? colLin(0xff4a3c) : colLin(0xffe2a8), lc2 = isCity ? colLin(0xf4f6f8) : colLin(0xffb347);
    const topW = W + 0.5, farW = isCity ? topW + 2.5 : W + 26, topH = isCity ? 9.4 : 12.2;
    for (const r of ranges) {
      const i0 = r[0], len = r[1] - r[0] + 1, pre = 12;
      for (let q = -pre; q <= len - 1 + pre; q++) {
        const i = (((i0 + q) % N) + N) % N, j = (i0 + q + 1 + N) % N;
        const inside = q >= 0 && q < len - 1;
        const t = inside ? 1 : clamp01(1 - (q < 0 ? -q : q - (len - 1)) / pre);
        const tt = t * t * (3 - 2 * t);
        if (inside) {
          for (let m = 0; m < M - 1; m++) {
            const a0 = (PI * m) / (M - 1), a1 = (PI * (m + 1)) / (M - 1);
            const p0 = arch(a0), p1 = arch(a1);
            const A = P(i, p0[0], p0[1] - 0.3), Bp = P(i, p1[0], p1[1] - 0.3), C = P(j, p1[0], p1[1] - 0.3), D = P(j, p0[0], p0[1] - 0.3);
            tube.quad(A, Bp, C, D, (m + q) % 3 ? tcol : tcol2);
          }
          // 灯带
          const on = q % 2 === 0;
          for (const sd of [-1, 1]) {
            const A = P(i, sd * (W - 0.12), 2.9), Bp = P(i, sd * (W - 0.12), 3.35), C = P(j, sd * (W - 0.12), 3.35), D = P(j, sd * (W - 0.12), 2.9);
            if (on) lights.quad(A, Bp, C, D, q % 4 ? lc1 : lc2);
          }
        }
        // 山体 / 覆顶
        const prof = (ii, tt2) => {
          const e = P(ii, -farW, -3.5), a = P(ii, -topW, topH * tt2), c = P(ii, 0, (topH + 0.5) * tt2), b = P(ii, topW, topH * tt2), f = P(ii, farW, -3.5);
          return [e, a, c, b, f];
        };
        const pr0 = prof(i, t), pr1 = prof(j, inside ? 1 : t);
        if (inside) {
          mound.quad(pr0[0], pr0[1], pr1[1], pr1[0], (q & 1) ? ground1 : ground2);
          mound.quad(pr0[1], pr0[2], pr1[2], pr1[1], (q & 1) ? ground2 : ground1);
          mound.quad(pr0[2], pr0[3], pr1[3], pr1[2], (q & 1) ? ground1 : ground2);
          mound.quad(pr0[3], pr0[4], pr1[4], pr1[3], (q & 1) ? ground2 : ground1);
        } else {
          for (const sd of [0, 3]) {
            mound.quad(pr0[sd], pr0[sd + 1], pr1[sd + 1], pr1[sd], (q & 1) ? ground1 : ground2);
            const w0 = P(i, (sd ? 1 : -1) * topW, -0.6), w1 = P(j, (sd ? 1 : -1) * topW, -0.6);
            mound.quad(pr0[sd + 1], w0, w1, pr1[sd + 1], cWall);
          }
        }
      }
      // 洞口立面
      for (const e of [0, len - 1]) {
        const i = (i0 + e) % N, out = [];
        const poly = [[farW, -3.5], [topW, topH], [0, topH + 0.5], [-topW, topH], [-farW, -3.5]];
        for (let m = 0; m < M; m++) {
          const u = (m / (M - 1)) * (poly.length - 1), k = Math.min(poly.length - 2, Math.floor(u)), f = u - k;
          out.push([lerp(poly[k][0], poly[k + 1][0], f), lerp(poly[k][1], poly[k + 1][1], f)]);
        }
        for (let m = 0; m < M - 1; m++) {
          const a0 = (PI * m) / (M - 1), a1 = (PI * (m + 1)) / (M - 1);
          const p0 = arch(a0), p1 = arch(a1);
          mound.quad(P(i, p0[0], p0[1] - 0.3), P(i, out[m][0], out[m][1]), P(i, out[m + 1][0], out[m + 1][1]), P(i, p1[0], p1[1] - 0.3), cWall);
        }
      }
    }
    if (tube.p.length) {
      this.scene.add(new THREE.Mesh(this.ownGeo(tube.geometry()), this.ownMat(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }))));
      this.scene.add(new THREE.Mesh(this.ownGeo(lights.geometry()), this.ownMat(new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, toneMapped: false }))));
      this.scene.add(new THREE.Mesh(this.ownGeo(mound.geometry()), this.ownMat(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, flatShading: true }))));
    }

    // 起终点龙门 + 发车灯
    const g = new TriSoup();
    const cG = colLin(0x2b2f3a), cG2 = colLin(0xe63946);
    const cw0 = tr.cw[0] + 0.7, baseY = tr.y[0];
    for (const sd of [-1, 1]) { const p = P(0, sd * cw0, 0); g.box(p[0], baseY + 4.3, p[2], 0.7, 8.6, 0.7, cG, cG2); }
    const c0 = P(0, 0, 0);
    g.box(c0[0], baseY + 8.0, c0[2], cw0 * 2 + 0.7, 1.7, 0.6, cG, cG2);
    const gm = new THREE.Mesh(this.ownGeo(g.geometry()), this.ownMat(new THREE.MeshLambertMaterial({ vertexColors: true })));
    gm.castShadow = true; this.scene.add(gm);
    const banner = new THREE.Mesh(this.ownGeo(new THREE.PlaneGeometry(cw0 * 2 - 0.6, 1.5)), this.ownMat(new THREE.MeshBasicMaterial({ map: TX.banner('START  ·  FINISH', '#151821', '#ffffff'), toneMapped: false })));
    banner.position.set(c0[0] - tr.tx[0] * 0.32, baseY + 8.0, c0[2] - tr.tz[0] * 0.32);
    banner.rotation.y = tr.hd[0] + PI;
    this.scene.add(banner);
    const banner2 = banner.clone(); banner2.position.set(c0[0] + tr.tx[0] * 0.32, baseY + 8.0, c0[2] + tr.tz[0] * 0.32); banner2.rotation.y = tr.hd[0];
    this.scene.add(banner2);
    for (let k = 0; k < 5; k++) {
      const lat = (k - 2) * 1.5, p = P(0, lat, 6.75);
      const lm = this.ownMat(new THREE.MeshBasicMaterial({ color: 0x1a1a1a, toneMapped: false }));
      const sp = new THREE.Mesh(this.ownGeo(new THREE.SphereGeometry(0.34, 12, 8)), lm);
      sp.position.set(p[0] - tr.tx[0] * 0.5, baseY + 6.75, p[2] - tr.tz[0] * 0.5);
      this.scene.add(sp); this.startLights.push(sp);
    }
    // 终点方格线
    const chk = new THREE.Mesh(this.ownGeo(new THREE.PlaneGeometry(hw * 2, 2.6)), this.ownMat(new THREE.MeshBasicMaterial({ map: TX.checker(), polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })));
    TX.checker().repeat.set(8, 1);
    chk.rotation.set(-PI / 2, 0, 0); chk.rotation.z = 0;
    chk.position.set(tr.x[0], tr.y[0] + 0.04, tr.z[0]);
    chk.rotation.order = 'YXZ'; chk.rotation.y = tr.hd[0]; chk.rotation.x = -PI / 2;
    this.scene.add(chk);

    // 检查点拱门（每圈 6 个）
    const gateMat = this.ownMat(new THREE.MeshLambertMaterial({ vertexColors: true }));
    for (let k = 1; k <= 5; k++) {
      const i = Math.round((N * k) / 6) % N, gs = new TriSoup(), cA = colLin(0x30343f), cB = colLin(0xffd60a);
      const w = tr.cw[i] + 0.6;
      for (const sd of [-1, 1]) { const p = P(i, sd * w, 0); gs.box(p[0], tr.y[i] + 3.3, p[2], 0.5, 6.6, 0.5, cA, cB); }
      const c = P(i, 0, 0);
      gs.box(c[0], tr.y[i] + 6.5, c[2], w * 2 + 0.5, 0.55, 0.5, cA, cB);
      const m = new THREE.Mesh(this.ownGeo(gs.geometry()), gateMat);
      m.castShadow = true; this.scene.add(m);
      const em = this.ownMat(new THREE.MeshBasicMaterial({ color: 0xffd60a, toneMapped: false }));
      const bar = new THREE.Mesh(this.ownGeo(new THREE.BoxGeometry(w * 2 - 0.4, 0.16, 0.56)), em);
      bar.position.set(c[0], tr.y[i] + 6.1, c[2]); bar.rotation.y = tr.hd[i];
      this.scene.add(bar);
      this.gates.push({ s: i * tr.ds, i, idx: k, mat: em, bar });
    }

    // 加速带
    const btex = TX.boost();
    const bmat = this.ownMat(new THREE.MeshBasicMaterial({ map: btex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, toneMapped: false }));
    this.boostTex = btex;
    const fr = this.def.boosts || [0.3, 0.7];
    fr.forEach((f, k) => {
      const i = Math.round(N * f) % N, lat = k % 2 ? 2.6 : -2.6;
      const m = new THREE.Mesh(this.ownGeo(new THREE.PlaneGeometry(4.4, 10)), bmat);
      const p = P(i, lat, 0.05);
      m.position.set(p[0], p[1], p[2]); m.rotation.order = 'YXZ'; m.rotation.y = tr.hd[i]; m.rotation.x = -PI / 2;
      this.scene.add(m);
      this.boosts.push({ s: i * tr.ds, i, lat, hw: 2.4, len: 10 });
    });
  }

  // ------------------------------------------------------------ 天空 / 光照 / 水面
  buildSky() {
    const T = this.time, W = this.weather;
    const cover = W.rain ? 0.95 : W.snow ? 0.85 : this.def.biome === 'city' ? 0.25 : 0.42;
    this.cover = cover;
    this.skyMat = this.ownMat(new THREE.ShaderMaterial({
      uniforms: {
        top: { value: new THREE.Color(T.top) }, hor: { value: new THREE.Color(T.hor) }, bot: { value: new THREE.Color(T.bot) },
        sunDir: { value: new THREE.Vector3(T.sunDir[0], T.sunDir[1], T.sunDir[2]).normalize() }, sunCol: { value: new THREE.Color(T.sun) },
        stars: { value: T.stars }, cloudCol: { value: new THREE.Color(mixHex(T.cloud, 0x808890, W.rain ? 0.7 : W.snow ? 0.5 : 0)) }, cloudA: { value: T.cloudA },
        time: { value: 0 }, flash: { value: 0 }, cover: { value: cover },
      },
      vertexShader: 'varying vec3 vDir; void main(){ vDir = position; vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = p.xyww; }',
      fragmentShader: `
        uniform vec3 top, hor, bot, sunDir, sunCol, cloudCol; uniform float stars, cloudA, time, flash, cover; varying vec3 vDir;
        float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(hash(i), hash(i+vec2(1.,0.)), f.x), mix(hash(i+vec2(0.,1.)), hash(i+vec2(1.,1.)), f.x), f.y); }
        float fbm(vec2 p){ float s = 0., a = .5; for(int i=0;i<5;i++){ s += a*noise(p); p *= 2.02; a *= .5; } return s; }
        void main(){
          vec3 d = normalize(vDir); float h = d.y;
          vec3 col = mix(hor, top, pow(clamp(h, 0., 1.), 0.5));
          col = mix(col, bot, smoothstep(0.0, -0.3, h));
          float sd = max(dot(d, sunDir), 0.);
          col += sunCol * (pow(sd, 900.) * 6. + pow(sd, 60.) * 0.5 + pow(sd, 6.) * 0.18) * (1.0 - cover * 0.9);
          if (stars > 0.01) {
            vec2 sp = d.xz / (abs(d.y) + 0.25) * 90.; vec2 cell = floor(sp); vec2 f = fract(sp) - 0.5; float r = hash(cell);
            float star = step(0.985, r) * (1.0 - smoothstep(0.0, 0.25, length(f))) * (0.6 + 0.4 * sin(time * 2. + r * 80.));
            col += vec3(star) * stars * smoothstep(0.0, 0.25, h) * (1. - cover);
          }
          if (h > 0.0) {
            vec2 cuv = d.xz / (h + 0.18) * 1.1 + vec2(time * 0.006, time * 0.0025);
            float c = fbm(cuv * 1.4);
            float cov = smoothstep(0.62 - cover * 0.34, 0.92 - cover * 0.2, c) * smoothstep(0.015, 0.2, h);
            col = mix(col, mix(cloudCol * 0.7, cloudCol, smoothstep(0.45, 1.0, c)), cov * cloudA);
          }
          col += flash;
          gl_FragColor = vec4(col, 1.0);
          #include <colorspace_fragment>
        }`,
      side: THREE.BackSide, depthWrite: false, fog: false, toneMapped: false,
    }));
    this.sky = new THREE.Mesh(this.ownGeo(new THREE.SphereGeometry(1, 32, 16)), this.skyMat);
    this.sky.scale.setScalar(3500); this.sky.frustumCulled = false; this.sky.renderOrder = -10;
    this.scene.add(this.sky);
  }
  buildLights() {
    const T = this.time, W = this.weather, dim = W.rain || W.snow ? 0.72 : this.def.biome === 'city' ? 0.9 : 1;
    const dark = this.def.biome === 'volcano' && T.night > 0.5 ? 1.8 : this.def.biome === 'city' && T.night > 0.5 ? 1.25 : 1;
    this.hemi = new THREE.HemisphereLight(T.hemiSky, T.hemiGnd, T.hemiI * dim * dark);
    this.sun = new THREE.DirectionalLight(T.sun, T.sunI * dim * dark);
    this.sunDir = new THREE.Vector3(T.sunDir[0], T.sunDir[1], T.sunDir[2]).normalize();
    if (this.sunDir.y < 0.12) { this.sunDir.y = 0.12; this.sunDir.normalize(); }
    if (this.q.shadow) {
      this.sun.castShadow = true;
      const s = this.sun.shadow;
      s.mapSize.set(this.q.shadow, this.q.shadow);
      s.camera.left = -70; s.camera.right = 70; s.camera.top = 70; s.camera.bottom = -70; s.camera.near = 10; s.camera.far = 700;
      s.bias = -0.0005; s.normalBias = 0.05;
    }
    this.scene.add(this.hemi, this.sun, this.sun.target);
    const fogCol = mixHex(T.fog, 0x8a929c, W.rain ? 0.6 : W.snow ? 0.35 : W === G.WEATHERS.fog ? 0.5 : 0);
    this.fogNear = 240 * W.fogMul; this.fogFar = 2100 * W.fogMul;
    this.fogColor = new THREE.Color(fogCol);
    this.scene.fog = new THREE.Fog(fogCol, this.fogNear, this.fogFar);
    this.night = T.night;
  }
  buildWater() {
    const w = this.biome.water;
    if (!w) return;
    const T = this.time;
    this.waterMat = this.ownMat(new THREE.ShaderMaterial({
      uniforms: {
        time: { value: 0 }, sunDir: { value: this.sunDir }, sunCol: { value: new THREE.Color(T.sun) }, skyCol: { value: new THREE.Color(T.hor) },
        shallow: { value: new THREE.Color(w.color) }, deep: { value: new THREE.Color(w.deep) },
        lava: { value: w.lava ? 1 : 0 }, ice: { value: this.def.biome === 'snow' ? 1 : 0 },
        fogColor: { value: this.fogColor }, fogNear: { value: this.fogNear }, fogFar: { value: this.fogFar },
      },
      vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `
        uniform float time, lava, ice, fogNear, fogFar; uniform vec3 sunDir, sunCol, skyCol, shallow, deep, fogColor; varying vec3 vW;
        float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(hash(i), hash(i+vec2(1.,0.)), f.x), mix(hash(i+vec2(0.,1.)), hash(i+vec2(1.,1.)), f.x), f.y); }
        float fbm(vec2 p){ float s = 0., a = .5; for(int i=0;i<4;i++){ s += a*noise(p); p *= 2.03; a *= .5; } return s; }
        void main(){
          vec3 V = normalize(cameraPosition - vW); float dist = length(cameraPosition - vW); vec3 col; float alpha = 1.0;
          if (lava > 0.5) {
            vec2 p = vW.xz * 0.03; float t = time * 0.04;
            float n = fbm(p + vec2(t, -t * 0.7)); float crust = smoothstep(0.4, 0.6, fbm(p * 2.3 - t));
            col = mix(vec3(1.0, 0.5, 0.08) * 2.6, vec3(0.9, 0.1, 0.0) * 1.4, n);
            col = mix(col, vec3(0.05, 0.025, 0.025), crust * 0.92);
            col += vec3(1.0, 0.8, 0.3) * pow(1.0 - abs(n - 0.5) * 2.0, 6.0) * 1.6;
            alpha = 0.97;
          } else if (ice > 0.5) {
            vec2 p = vW.xz * 0.05; float n = fbm(p * 1.5);
            float crack = 1.0 - smoothstep(0.0, 0.03, abs(fbm(p * 0.8 + 3.1) - 0.5));
            col = mix(vec3(0.74, 0.85, 0.93), vec3(0.92, 0.96, 1.0), n); col = mix(col, vec3(0.5, 0.68, 0.82), crack * 0.7);
            col = mix(col, skyCol, pow(1.0 - max(V.y, 0.0), 4.0) * 0.45);
            alpha = 0.93;
          } else {
            vec2 p = vW.xz * 0.06; float t = time;
            vec2 g = vec2(cos(p.x * 1.7 + t * 1.2) + cos((p.x + p.y) * 1.1 - t * 0.9) * 0.7, cos(p.y * 1.9 - t * 1.0) + cos((p.x - p.y) * 1.3 + t * 0.8) * 0.7);
            float fade = 1.0 / (1.0 + dist * 0.004);
            vec3 N = normalize(vec3(-g.x * 0.2 * fade, 1.0, -g.y * 0.2 * fade));
            float fres = pow(1.0 - max(dot(N, V), 0.0), 3.0);
            col = mix(deep, shallow, 0.45 + 0.25 * sin(p.x * 0.3 + p.y * 0.2 + t * 0.3));
            col = mix(col, skyCol, clamp(fres, 0.0, 1.0) * 0.8);
            col += sunCol * pow(max(dot(reflect(-sunDir, N), V), 0.0), 160.0) * 1.8 * (1.0 - this_cover);
            alpha = 0.74;
          }
          col = mix(col, fogColor, smoothstep(fogNear, fogFar, dist));
          gl_FragColor = vec4(col, alpha);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`.replace('this_cover', this.cover.toFixed(2)),
      transparent: true, depthWrite: false,
    }));
    const m = new THREE.Mesh(this.ownGeo(new THREE.PlaneGeometry(14000, 14000)), this.waterMat);
    m.rotation.x = -PI / 2; m.position.set(this.fx0 + this.fw / 2, w.level, this.fz0 + this.fh / 2); m.renderOrder = 2;
    this.scene.add(m);
    this.water = m;
  }
  buildGlows() {
    if (!this.glows.length) return;
    const n = this.glows.length, pos = new Float32Array(n * 3), col = new Float32Array(n * 3), size = new Float32Array(n);
    this.glows.forEach((g, i) => { pos.set([g[0], g[1], g[2]], i * 3); col.set([g[4], g[5], g[6]], i * 3); size[i] = g[3]; });
    const geo = this.ownGeo(new THREE.BufferGeometry());
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.setAttribute('size', new THREE.BufferAttribute(size, 1));
    this.glowMat = this.ownMat(new THREE.ShaderMaterial({
      uniforms: { map: { value: TX.glow() }, scale: { value: 600 }, k: { value: this.night > 0.3 ? 1 : 0 } },
      vertexShader: 'attribute float size; attribute vec3 color; varying vec3 vC; uniform float scale; void main(){ vC = color; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = min(size * scale / -mv.z, 220.0); gl_Position = projectionMatrix * mv; }',
      fragmentShader: 'uniform sampler2D map; uniform float k; varying vec3 vC; void main(){ float a = texture2D(map, gl_PointCoord).a; gl_FragColor = vec4(vC * a * k, a * k); }',
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
    }));
    const pts = new THREE.Points(geo, this.glowMat);
    pts.frustumCulled = false; pts.renderOrder = 5;
    this.scene.add(pts);
  }
  // 真实 HDRI 天空与反射环境（Poly Haven CC0）
  async buildHDRI() {
    const T = this.time, nm = T.hdr || (T.night > 0.6 ? 'night' : T.night > 0.2 ? 'dusk' : 'day');
    if (!G.A || !G.A.loadHDR) return;
    try {
      const tex = await G.A.loadHDR(nm);
      tex.mapping = THREE.EquirectangularReflectionMapping;
      this.hdrTex = tex;
      this.scene.background = tex;
      const r = this.opts.renderer;
      if (r) {
        const pm = new THREE.PMREMGenerator(r);
        const rt = pm.fromEquirectangular(tex); this.envMap = rt.texture; pm.dispose();
        this.scene.environment = rt.texture;
      }
      if (this.sky) this.sky.visible = false;
      // HDRI 已经提供环境光，日光/半球光相应减弱，避免过曝与色彩失真
      this.hemi.intensity *= 0.22; this.sun.intensity *= 0.78;
      if (r) r.toneMappingExposure = 0.74 * (T.expo || 1) * (nm === 'night' ? 1.35 : nm === 'dusk' ? 0.86 : 1.0);
    } catch (e) { console.warn('hdr load failed', e && e.message); }
  }
  buildEnvMap() {
    const r = this.opts.renderer;
    if (!r) return;
    try {
      const pm = new THREE.PMREMGenerator(r);
      const sc = new THREE.Scene();
      const dome = new THREE.Mesh(this.sky.geometry, this.skyMat);
      dome.scale.setScalar(50);
      sc.add(dome);
      const rt = pm.fromScene(sc, 0.02, 0.1, 200);
      this.envMap = rt.texture;
      pm.dispose();
    } catch (e) { console.warn('envmap failed', e); }
  }

  // ------------------------------------------------------------ 每帧更新
  update(dt, cam, focus) {
    this.clock += dt;
    if (this.sky) { this.sky.position.copy(cam.position); this.skyMat.uniforms.time.value = this.clock; }
    if (this.waterMat) this.waterMat.uniforms.time.value = this.clock;
    if (this.boostTex) this.boostTex.offset.y = (this.clock * 1.6) % 1;
    if (this.sun && focus) {
      this.sun.position.copy(focus).addScaledVector(this.sunDir, 320);
      this.sun.target.position.copy(focus);
    }
    for (let i = 0; i < this.animated.length; i++) this.animated[i](dt, this.clock);
  }
  setStartLights(n, green) {
    for (let k = 0; k < this.startLights.length; k++) {
      this.startLights[k].material.color.setHex(green ? 0x2bff5a : k < n ? 0xff2a2a : 0x1a1a1a);
    }
  }
  dispose() {
    for (const o of this.own) { if (o && o.dispose) o.dispose(); }
    if (this.envMap && this.envMap.dispose) this.envMap.dispose();
    this.scene.clear();
    this.own.length = 0; this.animated.length = 0;
  }
};
