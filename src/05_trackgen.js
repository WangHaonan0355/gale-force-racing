// ============================================================================
// 05_trackgen.js — 赛道几何：样条采样 / 曲率 / 护墙 / 行车线 / 投影查询（纯数学）
// ============================================================================
'use strict';

function smoothLoop(arr, radius, passes) {
  const N = arr.length;
  let a = arr, b = new Float32Array(N);
  const w = 1 / (2 * radius + 1);
  for (let p = 0; p < passes; p++) {
    let sum = 0;
    for (let j = -radius; j <= radius; j++) sum += a[((j % N) + N) % N];
    for (let i = 0; i < N; i++) {
      b[i] = sum * w;
      sum += a[(i + radius + 1) % N] - a[(((i - radius) % N) + N) % N];
    }
    const t = a; a = b; b = t;
  }
  return a === arr ? Float32Array.from(arr) : a;
}

// 向心 Catmull-Rom（alpha = 0.5），Barry–Goldman 递推
function crEval(p0, p1, p2, p3, t0, t1, t2, t3, t) {
  const A1 = ((t1 - t) / (t1 - t0)) * p0 + ((t - t0) / (t1 - t0)) * p1;
  const A2 = ((t2 - t) / (t2 - t1)) * p1 + ((t - t1) / (t2 - t1)) * p2;
  const A3 = ((t3 - t) / (t3 - t2)) * p2 + ((t - t2) / (t3 - t2)) * p3;
  const B1 = ((t2 - t) / (t2 - t0)) * A1 + ((t - t0) / (t2 - t0)) * A2;
  const B2 = ((t3 - t) / (t3 - t1)) * A2 + ((t - t1) / (t3 - t1)) * A3;
  return ((t2 - t) / (t2 - t1)) * B1 + ((t - t1) / (t2 - t1)) * B2;
}

G.buildTrack = function (def) {
  const P = def.points, n = P.length, SUB = 48;
  const dx = [], dy = [], dz = [];
  const knot = (a, b) => Math.sqrt(Math.max(1e-3, Math.hypot(b[0] - a[0], b[1] - a[1], (b[2] || 0) - (a[2] || 0))));
  for (let i = 0; i < n; i++) {
    const p0 = P[(i - 1 + n) % n], p1 = P[i], p2 = P[(i + 1) % n], p3 = P[(i + 2) % n];
    const t0 = 0, t1 = knot(p0, p1), t2 = t1 + knot(p1, p2), t3 = t2 + knot(p2, p3);
    for (let k = 0; k < SUB; k++) {
      const t = t1 + ((t2 - t1) * k) / SUB;
      dx.push(crEval(p0[0], p1[0], p2[0], p3[0], t0, t1, t2, t3, t));
      dy.push(crEval(p0[2] || 0, p1[2] || 0, p2[2] || 0, p3[2] || 0, t0, t1, t2, t3, t));
      dz.push(crEval(p0[1], p1[1], p2[1], p3[1], t0, t1, t2, t3, t));
    }
  }
  const M = dx.length;
  const cum = new Float32Array(M + 1);
  for (let i = 0; i < M; i++) { const j = (i + 1) % M; cum[i + 1] = cum[i] + Math.hypot(dx[j] - dx[i], dz[j] - dz[i]); }
  const L = cum[M];
  const N = Math.max(64, Math.round(L / 2)), ds = L / N;

  let x = new Float32Array(N), y = new Float32Array(N), z = new Float32Array(N);
  for (let i = 0, seg = 0; i < N; i++) {
    const s = i * ds;
    while (seg < M - 1 && cum[seg + 1] < s) seg++;
    const f = clamp01((s - cum[seg]) / Math.max(1e-6, cum[seg + 1] - cum[seg]));
    const j = (seg + 1) % M;
    x[i] = lerp(dx[seg], dx[j], f); y[i] = lerp(dy[seg], dy[j], f); z[i] = lerp(dz[seg], dz[j], f);
  }
  x = smoothLoop(x, 3, 2); y = smoothLoop(y, 6, 2); z = smoothLoop(z, 3, 2);

  const tx = new Float32Array(N), tz = new Float32Array(N), rx = new Float32Array(N), rz = new Float32Array(N);
  const hd = new Float32Array(N), slope = new Float32Array(N);
  let k = new Float32Array(N), bank = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const a = (i - 1 + N) % N, b = (i + 1) % N;
    const ux = x[b] - x[a], uz = z[b] - z[a], l = Math.hypot(ux, uz) || 1;
    tx[i] = ux / l; tz[i] = uz / l;
    rx[i] = -tz[i]; rz[i] = tx[i];
    hd[i] = Math.atan2(tx[i], tz[i]);
    slope[i] = (y[b] - y[a]) / (2 * ds);
  }
  for (let i = 0; i < N; i++) {
    const a = (i - 1 + N) % N, b = (i + 1) % N;
    k[i] = wrapAngle(hd[b] - hd[a]) / (2 * ds);
    bank[i] = clamp(k[i] * 9, -0.09, 0.09);
  }
  k = smoothLoop(k, 2, 2);
  bank = smoothLoop(bank, 10, 2);

  // 控制点 -> 采样索引
  const cp = [];
  for (let i = 0; i < n; i++) cp.push(Math.round(cum[i * SUB] / ds) % N);
  const flag = (ranges) => {
    const f = new Uint8Array(N);
    if (ranges) for (const r of ranges) {
      const a = cp[r[0]], b = cp[r[1]];
      for (let i = a; ; i = (i + 1) % N) { f[i] = 1; if (i === b) break; }
    }
    return f;
  };
  const tunnel = flag(def.tunnel), bridge = flag(def.bridge), ice = flag(def.ice);

  // 物理走廊半宽（护墙位置）：普通路段 = 路宽 + 路肩；桥/隧道更窄
  const hw = def.width, sh = def.shoulder != null ? def.shoulder : 4.5;
  let cw = new Float32Array(N);
  for (let i = 0; i < N; i++) cw[i] = bridge[i] ? hw + 0.9 : tunnel[i] ? hw + 1.4 : hw + sh;
  cw = smoothLoop(cw, 5, 2);

  // 行车线：入弯靠外、弯心贴内
  const kN = smoothLoop(k, 6, 2), kW = smoothLoop(k, 45, 1);
  let line = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const lim = Math.max(0.5, Math.min(hw, cw[i]) - 2.2);
    line[i] = clamp(-kN[i] * 380 + kW[i] * 260, -lim, lim);
  }
  line = smoothLoop(line, 10, 2);

  let minX = 1e9, maxX = -1e9, minZ = 1e9, maxZ = -1e9, maxK = 0;
  for (let i = 0; i < N; i++) {
    minX = Math.min(minX, x[i]); maxX = Math.max(maxX, x[i]); minZ = Math.min(minZ, z[i]); maxZ = Math.max(maxZ, z[i]);
    maxK = Math.max(maxK, Math.abs(k[i]));
  }

  const tr = {
    def, n: N, ds, length: L, x, y, z, tx, tz, rx, rz, hd, k, bank, slope, hw, cw, line, tunnel, bridge, ice, cp,
    bbox: { minX, maxX, minZ, maxZ }, cx: (minX + maxX) / 2, cz: (minZ + maxZ) / 2,
    minRadius: 1 / Math.max(maxK, 1e-6), maxSlope: 0,
    _hash: null, _cell: 48,
  };
  for (let i = 0; i < N; i++) tr.maxSlope = Math.max(tr.maxSlope, Math.abs(slope[i]));

  // 空间哈希：任意点的最近采样查询
  tr.buildHash = function () {
    const cell = this._cell, h = new Map();
    for (let i = 0; i < N; i++) {
      const key = (Math.floor(x[i] / cell) + 2048) * 4096 + (Math.floor(z[i] / cell) + 2048);
      let a = h.get(key); if (!a) h.set(key, (a = []));
      a.push(i);
    }
    this._hash = h;
  };
  // 返回最近采样索引与距离平方；maxR 内找不到则返回 -1
  tr.nearest = function (px, pz, maxR) {
    if (!this._hash) this.buildHash();
    const cell = this._cell, R = Math.ceil(maxR / cell), h = this._hash;
    const cx = Math.floor(px / cell), cz = Math.floor(pz / cell);
    let best = -1, bd = maxR * maxR;
    for (let ix = -R; ix <= R; ix++) for (let iz = -R; iz <= R; iz++) {
      const a = h.get((cx + ix + 2048) * 4096 + (cz + iz + 2048));
      if (!a) continue;
      for (let q = 0; q < a.length; q++) {
        const i = a[q], ddx = px - x[i], ddz = pz - z[i], d = ddx * ddx + ddz * ddz;
        if (d < bd) { bd = d; best = i; }
      }
    }
    tr._nd2 = bd;
    return best;
  };

  // 车辆 → 赛道坐标。hint = 上次索引（-1 表示全局搜索）。out: { i, s, lat, along }
  tr.project = function (px, pz, hint, out) {
    let best = -1, bd = 1e18;
    if (hint >= 0) {
      for (let j = hint - 16; j <= hint + 16; j++) {
        const i = ((j % N) + N) % N, ddx = px - x[i], ddz = pz - z[i], d = ddx * ddx + ddz * ddz;
        if (d < bd) { bd = d; best = i; }
      }
    }
    if (hint < 0 || bd > 60 * 60) {
      bd = 1e18;
      for (let i = 0; i < N; i += 2) {
        const ddx = px - x[i], ddz = pz - z[i], d = ddx * ddx + ddz * ddz;
        if (d < bd) { bd = d; best = i; }
      }
      for (let j = best - 2; j <= best + 2; j++) {
        const i = ((j % N) + N) % N, ddx = px - x[i], ddz = pz - z[i], d = ddx * ddx + ddz * ddz;
        if (d < bd) { bd = d; best = i; }
      }
    }
    const ddx = px - x[best], ddz = pz - z[best];
    out.i = best;
    out.along = ddx * tx[best] + ddz * tz[best];
    out.lat = ddx * rx[best] + ddz * rz[best];
    out.s = best * ds + out.along;
    return out;
  };
  // 赛道坐标 → 世界坐标（s 沿程，lat 向右为正）
  tr.posAt = function (s, lat, out) {
    let f = s / ds; f = ((f % N) + N) % N;
    const i = Math.floor(f) % N, t = f - Math.floor(f), j = (i + 1) % N;
    out.x = lerp(x[i], x[j], t) + lerp(rx[i], rx[j], t) * lat;
    out.z = lerp(z[i], z[j], t) + lerp(rz[i], rz[j], t) * lat;
    out.y = lerp(y[i], y[j], t) + lat * lerp(bank[i], bank[j], t);
    out.h = hd[i] + wrapAngle(hd[j] - hd[i]) * t;
    out.i = i;
    return out;
  };
  tr.heightAt = function (i, along, lat) { return y[i] + along * slope[i] + lat * bank[i]; };
  // 路面类型：0 沥青 1 路肩石 2 草地/沙地
  tr.surfaceAt = function (i, lat) {
    const a = Math.abs(lat);
    if (a <= hw) return 0;
    if (a <= hw + 1.1 && Math.abs(k[i]) > 0.006) return 1;
    return 2;
  };
  // 赛道坐标差：a 相对 b 领先多少米（考虑环绕）
  tr.gap = function (sA, sB) {
    let d = sA - sB;
    if (d > L / 2) d -= L; else if (d < -L / 2) d += L;
    return d;
  };
  return tr;
};

// AI 目标速度曲线：曲率限速 + 制动距离回推
G.speedProfile = function (tr, aLat, vmax, aBrake, lineFactor) {
  const N = tr.n, v = new Float32Array(N), lf = lineFactor || 0.88;
  for (let i = 0; i < N; i++) {
    const kk = Math.abs(tr.k[i]) * lf;
    let lim = Math.sqrt(aLat / Math.max(kk, 1e-4));
    if (tr.ice[i]) lim *= 0.72;
    v[i] = Math.min(vmax, lim);
  }
  for (let pass = 0; pass < 2; pass++) {
    for (let i = N - 1; i >= 0; i--) {
      const nx = v[(i + 1) % N], lim = Math.sqrt(nx * nx + 2 * aBrake * tr.ds);
      if (v[i] > lim) v[i] = lim;
    }
  }
  return v;
};
