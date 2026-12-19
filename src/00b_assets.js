// ============================================================================
// 00b_assets.js — 真实素材加载：贴图 / HDRI / GLB 模型 / 音频
//   网页版用 assets-bin.js 里的 base64（file:// 下无需 fetch），安卓版可直接读 assets 目录
// ============================================================================
'use strict';

G.A = {
  base: 'assets/',
  binPrefix: 'assets/',
  loader: null,
  _bins: {},
  _tex: {},
  // 原始 base64：单文件 HTML 内嵌块（id="AB|rel"）按需读取；或 window.__ASSETS_BIN
  raw(rel) {
    if (!this._raw) this._raw = {};
    if (this._raw[rel]) return this._raw[rel];
    let t = window.__ASSETS_BIN && window.__ASSETS_BIN[rel];
    if (!t) {
      const el = document.getElementById('AB|' + rel);
      if (el) { t = el.textContent.trim(); el.textContent = ''; el.remove(); }
    }
    if (t) this._raw[rel] = t;
    return t || null;
  },
  _b64(buf) { const s = atob(buf), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u.buffer; },
  // 二进制资源：优先用 window.__ASSETS_BIN（页面内置），其次 fetch 相对路径（安卓 WebView / http）
  async bin(rel) {
    if (this._bins[rel]) return this._bins[rel];
    const t = this.raw(rel);
    if (t) { const b = this._b64(t); this._raw[rel] = null; return (this._bins[rel] = b); }
    return new Promise((res, rej) => {
      const x = new XMLHttpRequest(); x.open('GET', this.base + rel, true); x.responseType = 'arraybuffer';
      x.onload = () => { if (x.status === 200 || x.status === 0) res((this._bins[rel] = x.response)); else rej(new Error('asset ' + rel + ' ' + x.status)); };
      x.onerror = () => rej(new Error('asset ' + rel + ' load error')); x.send();
    });
  },
  async text(rel) { return new TextDecoder().decode(await this.bin(rel)); },
  texLoader() { if (!this.loader) this.loader = new THREE.TextureLoader(); return this.loader; },
  _pend() { return this._p || (this._p = { n: 0, done: 0, cbs: [] }); },
  _track(tex, rel, mime) { const P = this._pend(); P.n++; const hit = () => { P.done++; const cbs = P.cbs; P.cbs = []; for (const f of cbs) if (P.done >= P.n) f(); };
    // 同一文件可能被不同 repeat 复用多次：缓存 data URL，只解一次 base64
    this._urls = this._urls || {};
    let url = this._urls[rel];
    if (!url) {
      const b = this.raw(rel);
      url = b ? ('data:' + mime + ';base64,' + b) : (this.base + rel);
      this._urls[rel] = url; this._raw[rel] = null;
    }
    this.texLoader().load(url, (t) => { tex.image = t.image; tex.needsUpdate = true; hit(); }, undefined, () => hit());
  },
  // 等全部贴图就绪（加载界面进度用）
  whenIdle() {
    const P = this._pend();
    return new Promise((res) => { if (P.done >= P.n) res(); else P.cbs.push(res); });
  },
  progress() { const P = this._pend(); return P.n ? P.done / P.n : 1; },
  // 单张贴图（按 name + repeat 缓存）
  tex(name, suffix, srgb, repeat) {
    // 中/低画质用 1K 颜色贴图档，降低手机显存占用
    const qn = (G.app && G.app.qualityName) ? G.app.qualityName() : 'high';
    const dir = (suffix === '_d' && (qn === 'low' || qn === 'medium')) ? 'tex1k/' : 'tex/';
    const key = dir + name + suffix + '@' + (repeat ? repeat.join(',') : '1,1');
    if (this._tex[key]) return this._tex[key];
    const t = new THREE.Texture();
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    if (repeat) t.repeat.set(repeat[0], repeat[1]);
    this._track(t, dir + name + suffix + '.jpg', 'image/jpeg');
    return (this._tex[key] = t);
  },
  // 写实面片贴图（透明 PNG，来自真实模型的离屏渲染）
  sprite(name) {
    const key = 'sprite:' + name;
    if (this._tex[key]) return this._tex[key];
    const t = new THREE.Texture();
    t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.anisotropy = 4;
    this._track(t, 'sprites/' + name, 'image/png');
    return (this._tex[key] = t);
  },
  imageURL(rel, mime) {
    this._imgUrls = this._imgUrls || {};
    if (this._imgUrls[rel]) return this._imgUrls[rel];
    const b = this.raw(rel);
    const u = b ? ('data:' + (mime || 'image/jpeg') + ';base64,' + b) : (this.base + rel);
    return (this._imgUrls[rel] = u);
  },
  audioURL(file) {
    const rel = 'audio/' + file, b = this.raw(rel);
    if (b) { const u = Uint8Array.from(atob(b), (c) => c.charCodeAt(0)); this._raw[rel] = null; return URL.createObjectURL(new Blob([u])); }
    return this.base + rel;
  },
  async loadHDR(name) {
    const L = new THREE.RGBELoader(); L.setDataType(THREE.HalfFloatType);
    const buf = await this.bin('hdri/' + name + '.hdr');
    const d = L.parse(buf);
    const t = new THREE.DataTexture(d.data, d.width, d.height, THREE.RGBAFormat, d.type);
    t.colorSpace = THREE.LinearSRGBColorSpace; t.minFilter = t.magFilter = THREE.LinearFilter; t.generateMipmaps = false; t.flipY = true;
    t.mapping = THREE.EquirectangularReflectionMapping; t.needsUpdate = true;
    return t;
  },
  // GLB（单文件）：解析出 scene
  async loadGLB(rel) {
    const buf = await this.bin(rel);
    const L = new THREE.GLTFLoader();
    if (THREE.DRACOLoader) { try { const d = new THREE.DRACOLoader(); d.setDecoderPath(this.base + 'draco/'); L.setDRACOLoader(d); } catch (e) {} }
    return new Promise((res, rej) => L.parse(buf, '', (g) => res(g), rej));
  },
  // 音频解码
  async audioBuf(ctx, rel) {
    const buf = await this.bin(rel);
    return new Promise((res, rej) => { try { ctx.decodeAudioData(buf.slice(0), (b) => res(b), (e) => rej(e || new Error('decode'))); } catch (e) { rej(e); } });
  },
};
