// ============================================================================
// 05b_textures.js — 程序化贴图（Canvas 生成，零外部资源）
// ============================================================================
'use strict';
const TX = (G.tex = { cache: {} });

function makeCanvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function canvasTex(c, opts) {
  opts = opts || {};
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  if (opts.repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (opts.repeatS) t.wrapS = THREE.RepeatWrapping;
  if (opts.repeatT) t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = opts.aniso || 4;
  return t;
}
function cached(key, make) { if (!TX.cache[key]) TX.cache[key] = make(); return TX.cache[key]; }

// 沥青路面：车道线 + 颗粒 + 胎痕
TX.asphalt = function (baseHex, lanes, aniso) {
  return cached('asphalt' + baseHex + '_' + lanes, () => {
    const W = 256, H = 512, c = makeCanvas(W, H), g = c.getContext('2d');
    g.fillStyle = hexCss(baseHex); g.fillRect(0, 0, W, H);
    const img = g.getImageData(0, 0, W, H), d = img.data, rnd = mulberry32(7);
    for (let i = 0; i < d.length; i += 4) { const n = (rnd() - 0.5) * 26; d[i] += n; d[i + 1] += n; d[i + 2] += n; }
    g.putImageData(img, 0, 0);
    // 纵向轻微明暗带（修补痕迹）
    for (let i = 0; i < 6; i++) {
      const x = rnd() * W, w = 10 + rnd() * 40;
      const gr = g.createLinearGradient(x, 0, x + w, 0);
      gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(0.5, 'rgba(0,0,0,' + (0.05 + rnd() * 0.08) + ')'); gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr; g.fillRect(x, 0, w, H);
    }
    // 胎痕
    const laneX = lanes === 4 ? [0.125, 0.375, 0.625, 0.875] : [0.25, 0.75];
    for (const lx of laneX) for (const o of [-0.045, 0.045]) {
      const gr = g.createLinearGradient((lx + o - 0.02) * W, 0, (lx + o + 0.02) * W, 0);
      gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(0.5, 'rgba(0,0,0,0.10)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr; g.fillRect((lx + o - 0.02) * W, 0, 0.04 * W, H);
    }
    // 标线
    g.fillStyle = 'rgba(240,240,236,0.92)';
    g.fillRect(W * 0.03 - 2.5, 0, 5, H); g.fillRect(W * 0.97 - 2.5, 0, 5, H);
    const dash = lanes === 4 ? [0.25, 0.5, 0.75] : [0.5];
    for (const u of dash) { g.fillRect(u * W - 2, 0, 4, H * 0.5); }
    // 标线磨损
    const img2 = g.getImageData(0, 0, W, H), d2 = img2.data;
    for (let i = 0; i < d2.length; i += 4) if (d2[i] > 200) { const n = (rnd() - 0.5) * 50; d2[i] += n; d2[i + 1] += n; d2[i + 2] += n; }
    g.putImageData(img2, 0, 0);
    return canvasTex(c, { repeatT: true, aniso });
  });
};

// 地表细节（近白色，乘到顶点色上）
TX.detail = function (kind) {
  return cached('detail_' + kind, () => {
    const S = 256, c = makeCanvas(S, S), g = c.getContext('2d');
    const img = g.createImageData(S, S), d = img.data;
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      let v;
      if (kind === 'grass') v = 196 + 40 * fbm(x / 22, y / 22, 3, 3) + (hash2(x, y, 5) - 0.5) * 34;
      else if (kind === 'sand') v = 205 + 30 * fbm(x / 30, y / 12, 3, 9) + (hash2(x, y, 6) - 0.5) * 20;
      else if (kind === 'snow') v = 226 + 22 * fbm(x / 40, y / 40, 2, 11) + (hash2(x, y, 8) > 0.985 ? 30 : 0);
      else if (kind === 'rock') v = 178 + 62 * fbm(x / 26, y / 26, 4, 13) + (hash2(x, y, 9) - 0.5) * 26;
      else v = 198 + 26 * fbm(x / 34, y / 34, 3, 17) + (hash2(x, y, 10) - 0.5) * 18;
      v = clamp(v, 0, 255);
      const i = (y * S + x) * 4; d[i] = v; d[i + 1] = v; d[i + 2] = v; d[i + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    if (kind === 'concrete') {
      g.strokeStyle = 'rgba(0,0,0,0.22)'; g.lineWidth = 2;
      for (let i = 0; i <= 2; i++) { g.beginPath(); g.moveTo(0, i * 128); g.lineTo(S, i * 128); g.stroke(); g.beginPath(); g.moveTo(i * 128, 0); g.lineTo(i * 128, S); g.stroke(); }
    }
    return canvasTex(c, { repeat: true, aniso: 4 });
  });
};

// 城市建筑：立面 + 夜间亮窗自发光
TX.facade = function () {
  return cached('facade', () => {
    const S = 1024, N = 16, cs = S / N, rnd = mulberry32(99);
    const c = makeCanvas(S, S), g = c.getContext('2d');
    const e = makeCanvas(S, S), ge = e.getContext('2d');
    // 混凝土墙板底 + 细噪点
    g.fillStyle = '#262b33'; g.fillRect(0, 0, S, S);
    for (let k = 0; k < 2600; k++) { g.fillStyle = 'rgba(' + (rnd() < 0.5 ? '255,255,255' : '0,0,0') + ',' + (0.02 + rnd() * 0.04).toFixed(2) + ')'; g.fillRect(rnd() * S, rnd() * S, 2 + rnd() * 26, 1 + rnd() * 5); }
    ge.fillStyle = '#000'; ge.fillRect(0, 0, S, S);
    const panesX = rnd() < 0.5 ? 2 : 1;
    for (let j = 0; j < N; j++) {
      g.fillStyle = 'rgba(0,0,0,0.42)'; g.fillRect(0, j * cs, S, 5);           // 楼层板缝
      g.fillStyle = 'rgba(255,255,255,0.07)'; g.fillRect(0, j * cs + 5, S, 2);
      for (let i = 0; i < N; i++) {
        const x = i * cs + 6, y = j * cs + 10, w = cs - 12, h = cs - 20;
        const gr = g.createLinearGradient(0, y, 0, y + h), t = rnd();
        gr.addColorStop(0, t < 0.4 ? '#4c6278' : t < 0.75 ? '#33455a' : '#222d3c');
        gr.addColorStop(0.55, '#1b2534'); gr.addColorStop(1, '#0e141e');
        g.fillStyle = gr; g.fillRect(x, y, w, h);
        if (rnd() < 0.3) { g.fillStyle = 'rgba(150,190,220,0.10)'; g.fillRect(x, y, w, h * (0.25 + rnd() * 0.3)); }
        const rb = rnd();
        if (rb < 0.35) { g.fillStyle = 'rgba(205,200,190,0.30)'; g.fillRect(x, y, w, h * (0.3 + rnd() * 0.6)); }
        else if (rb < 0.5) { g.fillStyle = 'rgba(30,40,55,0.55)'; g.fillRect(x, y, w, h); }
        g.strokeStyle = 'rgba(12,15,20,0.85)'; g.lineWidth = 3; g.strokeRect(x + 1.5, y + 1.5, w - 3, h - 3);
        g.fillStyle = 'rgba(16,19,24,0.85)'; g.fillRect(x + w / panesX - 2, y, 4, h); g.fillRect(x, y + h * 0.42, w, 3);
        if (rnd() < 0.38) {
          const warm = rnd() < 0.62, a = 0.45 + rnd() * 0.55;
          const col = warm ? (190 + Math.floor(rnd() * 40)) + ',' + (150 + Math.floor(rnd() * 45)) + ',' + (95 + Math.floor(rnd() * 40)) : (190 + Math.floor(rnd() * 30)) + ',' + (205 + Math.floor(rnd() * 30)) + ',' + (225 + Math.floor(rnd() * 25));
          ge.fillStyle = 'rgba(' + col + ',' + a.toFixed(2) + ')'; ge.fillRect(x, y, w, h);
          ge.fillStyle = 'rgba(0,0,0,0.55)'; ge.fillRect(x + w / panesX - 2, y, 4, h); ge.fillRect(x, y + h * 0.42, w, 3);
          if (rnd() < 0.5) { ge.fillStyle = 'rgba(0,0,0,0.3)'; ge.fillRect(x + rnd() * w * 0.5, y + h * (0.45 + rnd() * 0.25), w * (0.18 + rnd() * 0.25), h * (0.25 + rnd() * 0.3)); }
        } else if (rb < 0.35) { ge.fillStyle = 'rgba(40,55,80,0.25)'; ge.fillRect(x, y, w, h * 0.5); }
      }
    }
    for (let i = 0; i <= N; i++) { g.fillStyle = 'rgba(0,0,0,0.5)'; g.fillRect(i * cs - 3, 0, 6, S); }
    return { map: canvasTex(c, { repeat: true, aniso: 8 }), emissive: canvasTex(e, { repeat: true, aniso: 8 }) };
  });
};

// 柔光圆斑 / 粒子
TX.glow = function () {
  return cached('glow', () => {
    const S = 128, c = makeCanvas(S, S), g = c.getContext('2d');
    const gr = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.18, 'rgba(255,255,255,0.75)'); gr.addColorStop(0.45, 'rgba(255,255,255,0.22)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, S, S);
    return canvasTex(c, {});
  });
};
TX.puff = function () {
  return cached('puff', () => {
    const S = 64, c = makeCanvas(S, S), g = c.getContext('2d');
    const gr = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
    gr.addColorStop(0, 'rgba(255,255,255,0.95)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.5)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, S, S);
    return canvasTex(c, {});
  });
};

// 加速带箭头
TX.boost = function () {
  return cached('boost', () => {
    const W = 64, H = 128, c = makeCanvas(W, H), g = c.getContext('2d');
    g.clearRect(0, 0, W, H);
    g.fillStyle = 'rgba(10,14,24,0.55)'; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 2; i++) {
      const y = i * 64;
      const gr = g.createLinearGradient(0, y, 0, y + 64);
      gr.addColorStop(0, '#fff36b'); gr.addColorStop(1, '#ff7a00');
      g.fillStyle = gr;
      g.beginPath(); g.moveTo(6, y + 56); g.lineTo(W / 2, y + 22); g.lineTo(W - 6, y + 56); g.lineTo(W - 6, y + 38); g.lineTo(W / 2, y + 4); g.lineTo(6, y + 38); g.closePath(); g.fill();
    }
    const t = canvasTex(c, { repeatT: true });
    t.flipY = false;
    return t;
  });
};

// 弯道导向牌
TX.chevron = function () {
  return cached('chevron', () => {
    const W = 128, H = 64, c = makeCanvas(W, H), g = c.getContext('2d');
    g.fillStyle = '#e01e1e'; g.fillRect(0, 0, W, H);
    g.fillStyle = '#ffffff';
    for (let i = 0; i < 3; i++) { const x = 10 + i * 38; g.beginPath(); g.moveTo(x, 8); g.lineTo(x + 20, 8); g.lineTo(x + 40, 32); g.lineTo(x + 20, 56); g.lineTo(x, 56); g.lineTo(x + 20, 32); g.closePath(); g.fill(); }
    return canvasTex(c, {});
  });
};

TX.checker = function () {
  return cached('checker', () => {
    const S = 64, c = makeCanvas(S, S), g = c.getContext('2d');
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { g.fillStyle = (x + y) % 2 ? '#111' : '#f4f4f4'; g.fillRect(x * 16, y * 16, 16, 16); }
    return canvasTex(c, { repeat: true });
  });
};

TX.crowd = function () {
  return cached('crowd', () => {
    const W = 1024, H = 256, c = makeCanvas(W, H), g = c.getContext('2d');
    const rnd = mulberry32(77);
    g.fillStyle = '#23262c'; g.fillRect(0, 0, W, H);
    const rows = 12, rh = H / rows;
    const shirts = ['#e63946', '#f1faee', '#a8dadc', '#457b9d', '#ffb703', '#fb8500', '#ffffff', '#2ec4b6', '#ff006e', '#6d597a', '#3d5a80', '#8d99ae', '#264653', '#e76f51', '#1d3557', '#f2cc8f'];
    const skins = ['#f1c27d', '#e0ac69', '#c68642', '#8d5524', '#ffdbac', '#f5d0b0'];
    for (let y = 0; y < rows; y++) {
      const y0 = y * rh;
      // 台阶
      g.fillStyle = y % 2 ? '#2b2f37' : '#262a31'; g.fillRect(0, y0, W, rh);
      g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(0, y0 + rh - 3, W, 3);
      // 座椅色带
      for (let x = 0; x < W; x += 13) { g.fillStyle = 'rgba(120,140,170,0.12)'; g.fillRect(x + 3, y0 + rh - 6, 8, 4); }
      for (let x = 4; x < W;) {
        const step = 10 + Math.floor(rnd() * 7);
        if (rnd() < 0.12) { x += step; continue; }
        const cx = x + 5, bw = 8 + rnd() * 4, bh = rh * (0.66 + rnd() * 0.16);
        const col = shirts[Math.floor(rnd() * shirts.length)];
        const sk = skins[Math.floor(rnd() * skins.length)];
        // 阴影
        g.fillStyle = 'rgba(0,0,0,0.35)'; g.beginPath(); g.ellipse(cx + 1, y0 + rh - 4, bw * 0.62, 3.2, 0, 0, TAU); g.fill();
        // 上身
        g.fillStyle = col; g.beginPath(); g.ellipse(cx, y0 + rh - 4 - bh * 0.5, bw * 0.5, bh * 0.5, 0, 0, TAU); g.fill();
        // 手臂（举手/侧伸）
        if (rnd() < 0.14) { g.fillStyle = col; g.fillRect(cx + (rnd() < 0.5 ? -bw * 0.5 - 2 : bw * 0.5 - 1), y0 + rh - bh - 3, 2.4, bh * 0.7); g.fillStyle = sk; g.fillRect(cx + (rnd() < 0.5 ? -bw * 0.5 - 2.4 : bw * 0.5 - 1.4), y0 + rh - bh - 6, 3, 3.4); }
        // 头
        const hy = y0 + rh - bh - 2.2;
        g.fillStyle = sk; g.beginPath(); g.arc(cx, hy, 3.8, 0, TAU); g.fill();
        // 头发/帽子
        g.fillStyle = rnd() < 0.5 ? '#1f1c1a' : (rnd() < 0.5 ? '#3b2a1e' : col); g.beginPath(); g.arc(cx, hy - 1.1, 3.9, Math.PI, TAU); g.fill();
        if (rnd() < 0.10) { g.fillStyle = '#d62828'; g.beginPath(); g.arc(cx, hy - 1.4, 4.2, Math.PI, TAU); g.fill(); }
        x += step;
      }
    }
    // 整体压暗与渐变
    const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, 'rgba(0,0,0,0.18)'); gr.addColorStop(1, 'rgba(0,0,0,0.05)');
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
    return canvasTex(c, { repeat: true, aniso: 4 });
  });
};

// 广告牌（虚构品牌）
TX.ads = function () {
  return cached('ads', () => {
    const defs = [
      { bg: ['#ff7a00', '#e02e00'], fg: '#ffffff', t1: 'GALEFORCE', t2: '疾风狂飙 · 极速之选' },
      { bg: ['#00b4ff', '#0047b3'], fg: '#ffffff', t1: 'NITRO+', t2: '氮气能量饮料' },
      { bg: ['#111111', '#2b2b2b'], fg: '#ffd60a', t1: 'APEX', t2: '赛用轮胎 · 抓地之王' },
      { bg: ['#e63946', '#9d0208'], fg: '#ffffff', t1: 'TURBO COLA', t2: '涡轮可乐 劲爽加倍' },
      { bg: ['#2ec4b6', '#0b7a75'], fg: '#ffffff', t1: 'AERO', t2: '全合成 racing 机油' },
      { bg: ['#7209b7', '#3a0ca3'], fg: '#ffd60a', t1: 'DRIFT KING', t2: '漂移大师赛' },
      { bg: ['#f8f9fa', '#ced4da'], fg: '#d00000', t1: '疾风赛道', t2: 'GALE CIRCUIT' },
      { bg: ['#ffb703', '#fb8500'], fg: '#14213d', t1: 'RALLY PRO', t2: '越野装备专家' },
    ];
    return defs.map((d) => {
      const W = 512, H = 256, c = makeCanvas(W, H), g = c.getContext('2d');
      const gr = g.createLinearGradient(0, 0, W, H);
      gr.addColorStop(0, d.bg[0]); gr.addColorStop(1, d.bg[1]);
      g.fillStyle = gr; g.fillRect(0, 0, W, H);
      g.globalAlpha = 0.16; g.fillStyle = '#fff';
      for (let i = 0; i < 7; i++) { g.beginPath(); g.moveTo(W * 0.45 + i * 46, H); g.lineTo(W * 0.62 + i * 46, H); g.lineTo(W * 0.9 + i * 46, 0); g.lineTo(W * 0.73 + i * 46, 0); g.closePath(); g.fill(); }
      g.globalAlpha = 1;
      g.fillStyle = d.fg; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.font = 'italic 900 ' + (d.t1.length > 9 ? 70 : 92) + 'px "Arial Black", "Microsoft YaHei", sans-serif';
      g.fillText(d.t1, W / 2, H * 0.42);
      g.font = '700 34px "Microsoft YaHei", "PingFang SC", sans-serif';
      g.fillText(d.t2, W / 2, H * 0.76);
      g.strokeStyle = 'rgba(255,255,255,0.55)'; g.lineWidth = 6; g.strokeRect(8, 8, W - 16, H - 16);
      return canvasTex(c, { aniso: 4 });
    });
  });
};

// 横幅文字
TX.banner = function (text, bg, fg, sub) {
  return cached('banner_' + text + bg + fg, () => {
    const W = 512, H = 96, c = makeCanvas(W, H), g = c.getContext('2d');
    g.fillStyle = bg; g.fillRect(0, 0, W, H);
    for (let x = 0; x < W; x += 16) for (let y = 0; y < 2; y++) { g.fillStyle = (x / 16 + y) % 2 ? '#111' : '#f4f4f4'; g.fillRect(x, y * 12, 16, 12); g.fillRect(x, H - 24 + y * 12, 16, 12); }
    g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = 'italic 900 46px "Arial Black", "Microsoft YaHei", sans-serif';
    g.fillText(text, W / 2, H / 2 + 2);
    if (sub) { g.font = '700 18px "Microsoft YaHei", sans-serif'; g.textAlign = 'right'; g.fillText(sub, W - 14, H / 2 + 2); }
    return canvasTex(c, { aniso: 4 });
  });
};

// ===== road signs (procedural canvas, no external assets) =====
TX.signSpeed = function (limit) {
  return cached('signSpeed' + limit, () => {
    const S = 256, c = makeCanvas(S, S), g = c.getContext('2d');
    g.clearRect(0, 0, S, S);
    g.beginPath(); g.arc(S / 2, S / 2, S * 0.47, 0, TAU); g.fillStyle = '#f4f4f2'; g.fill();
    g.lineWidth = S * 0.085; g.strokeStyle = '#d21f2c'; g.beginPath(); g.arc(S / 2, S / 2, S * 0.42, 0, TAU); g.stroke();
    g.fillStyle = '#111'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '700 ' + Math.round(S * 0.42) + 'px "Barlow Condensed","Arial Narrow",sans-serif'; g.fillText(String(limit || 80), S / 2, S * 0.52);
    return canvasTex(c, { aniso: 4 });
  });
};
TX.signWarn = function () {
  return cached('signWarn', () => {
    const S = 256, c = makeCanvas(S, S), g = c.getContext('2d');
    g.clearRect(0, 0, S, S);
    g.save(); g.translate(S / 2, S / 2); g.rotate(Math.PI / 4);
    g.fillStyle = '#f7c600'; g.fillRect(-S * 0.3, -S * 0.3, S * 0.6, S * 0.6);
    g.strokeStyle = '#141414'; g.lineWidth = S * 0.035; g.strokeRect(-S * 0.3, -S * 0.3, S * 0.6, S * 0.6);
    g.restore();
    g.strokeStyle = '#141414'; g.lineWidth = S * 0.085; g.lineCap = 'round';
    g.beginPath(); g.moveTo(S * 0.36, S * 0.70); g.bezierCurveTo(S * 0.36, S * 0.44, S * 0.64, S * 0.44, S * 0.64, S * 0.30); g.stroke();
    g.beginPath(); g.moveTo(S * 0.51, S * 0.42); g.lineTo(S * 0.64, S * 0.25); g.lineTo(S * 0.77, S * 0.42); g.stroke();
    return canvasTex(c, { aniso: 4 });
  });
};
TX.signDir = function (name, en) {
  return cached('signDir:' + name, () => {
    const W = 768, H = 192, c = makeCanvas(W, H), g = c.getContext('2d');
    g.fillStyle = '#147a44'; g.fillRect(0, 0, W, H);
    g.strokeStyle = '#f2f4f0'; g.lineWidth = 8; g.strokeRect(8, 8, W - 16, H - 16);
    g.fillStyle = '#fff'; g.textAlign = 'left'; g.textBaseline = 'middle';
    g.font = '700 84px "Barlow Condensed","Microsoft YaHei","PingFang SC",sans-serif'; g.fillText(name, 42, H * 0.42);
    g.font = '700 32px "Barlow Condensed","Arial",sans-serif'; g.fillStyle = 'rgba(255,255,255,.88)'; g.fillText(en || '', 46, H * 0.79);
    g.font = '700 110px "Arial",sans-serif'; g.textAlign = 'right'; g.fillStyle = '#fff'; g.fillText('\u2192', W - 40, H * 0.5);
    return canvasTex(c, { aniso: 8 });
  });
};

TX.street = function (name, en) {
  return cached('street:' + name, () => {
    const W = 512, H = 112, c = makeCanvas(W, H), g = c.getContext('2d');
    g.fillStyle = '#0f5ea8'; g.fillRect(0, 0, W, H);
    g.strokeStyle = '#f2f5f8'; g.lineWidth = 6; g.strokeRect(5, 5, W - 10, H - 10);
    g.fillStyle = '#fff'; g.textAlign = 'left'; g.textBaseline = 'middle';
    g.font = '700 46px "Barlow Condensed","Microsoft YaHei","PingFang SC",sans-serif'; g.fillText(name, 22, 42);
    g.font = '700 22px "Barlow Condensed","Arial",sans-serif'; g.fillStyle = 'rgba(255,255,255,.85)'; g.fillText(en || '', 24, 82);
    return canvasTex(c, { aniso: 4 });
  });
};

TX.bird = null;
TX.ember = function () {
  return cached('ember', () => {
    const S = 64, c = makeCanvas(S, S), g = c.getContext('2d');
    const gr = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
    gr.addColorStop(0, 'rgba(255,240,200,1)'); gr.addColorStop(0.35, 'rgba(255,150,60,0.9)');
    gr.addColorStop(0.7, 'rgba(255,80,20,0.35)'); gr.addColorStop(1, 'rgba(255,40,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, S, S);
    return canvasTex(c, { aniso: 1 });
  });
};

TX.flare = function () {
  return cached('flare', () => {
    const S = 256, c = makeCanvas(S, S), g = c.getContext('2d');
    g.clearRect(0, 0, S, S);
    const gr = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
    gr.addColorStop(0, 'rgba(255,250,235,1)'); gr.addColorStop(0.12, 'rgba(255,240,200,0.95)');
    gr.addColorStop(0.3, 'rgba(255,205,130,0.45)'); gr.addColorStop(0.6, 'rgba(255,170,90,0.14)'); gr.addColorStop(1, 'rgba(255,150,70,0)');
    g.fillStyle = gr; g.fillRect(0, 0, S, S);
    // 十字星芒
    g.save(); g.translate(S / 2, S / 2); g.globalCompositeOperation = 'lighter';
    for (let q = 0; q < 2; q++) {
      const lg = g.createLinearGradient(-S / 2, 0, S / 2, 0);
      lg.addColorStop(0, 'rgba(255,220,170,0)'); lg.addColorStop(0.5, 'rgba(255,245,220,0.7)'); lg.addColorStop(1, 'rgba(255,220,170,0)');
      g.fillStyle = lg; g.save(); g.rotate(q * Math.PI / 2); g.fillRect(-S / 2, -5, S, 10); g.restore();
    }
    g.restore();
    return canvasTex(c, { aniso: 1 });
  });
};

TX.shopSign = function (idx) {
  return cached('shopSign' + idx, () => {
    const NAMES = [['CAFE', '\u5496\u5561'], ['PIZZA', '\u62ab\u8428'], ['BOOKS', '\u4e66\u5e97'], ['BAKERY', '\u9762\u5305'], ['FLOWER', '\u82b1\u5e97'], ['MARKET', '\u8d85\u5e02'], ['BANK', '\u94f6\u884c'], ['HOTEL', '\u9152\u5e97'], ['RAMEN', '\u62c9\u9762'], ['BIKES', '\u5355\u8f66'], ['SUSHI', '\u5bff\u53f8'], ['PHARMACY', '\u836f\u623f'], ['TOYS', '\u6a21\u578b'], ['COFFEE', '\u5496\u5561'], ['DINER', '\u9910\u5385'], ['SHOES', '\u978b\u5e97']];
    const BG = ['#1b1f27', '#7a1f1f', '#14432e', '#123a5e', '#3a2a55', '#8a5a12', '#5a1414', '#0f4c5c', '#22252b'];
    const ACC = ['#ffd166', '#f4f1ea', '#7fe0b0', '#8fd3ff', '#f7a8c4', '#ffe2a8', '#ff6b6b', '#9be7ff', '#ffb703'];
    const nm = NAMES[idx % NAMES.length], bg = BG[idx % BG.length], ac = ACC[(idx * 3 + 1) % ACC.length];
    const W = 512, H = 128, c = makeCanvas(W, H), g = c.getContext('2d');
    g.fillStyle = bg; g.fillRect(0, 0, W, H);
    g.strokeStyle = ac; g.lineWidth = 7; g.strokeRect(7, 7, W - 14, H - 14);
    g.fillStyle = ac; g.textBaseline = 'middle'; g.textAlign = 'left';
    g.font = '700 62px "Barlow Condensed","Arial Narrow",sans-serif'; g.fillText(nm[0], 30, H / 2 + 2);
    g.textAlign = 'right'; g.font = '700 40px "Microsoft YaHei","PingFang SC",sans-serif'; g.fillText(nm[1], W - 32, H / 2 + 4);
    return canvasTex(c, { aniso: 4 });
  });
};

TX.mote = function () {
  return cached('mote', () => {
    const S = 32, c = makeCanvas(S, S), g = c.getContext('2d');
    const gr = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
    gr.addColorStop(0, 'rgba(255,255,255,0.95)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.5)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, S, S);
    return canvasTex(c, { aniso: 1 });
  });
};
