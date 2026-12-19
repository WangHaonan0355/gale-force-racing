// ============================================================================
// 03_audio.js — 全程序化音频：引擎 / 胎噪 / 撞击 / 提示音 / 背景音乐
// ============================================================================
'use strict';

const midiHz = (m) => 440 * Math.pow(2, (m - 69) / 12);

G.Audio = class {
  constructor() { this.ctx = null; this.on = true; this.muted = false; this.timer = null; this.mode = ''; }

  init() {
    if (this.ctx || !(window.AudioContext || window.webkitAudioContext)) return;
    const ctx = (this.ctx = new (window.AudioContext || window.webkitAudioContext)());
    this.comp = ctx.createDynamicsCompressor(); this.comp.threshold.value = -14; this.comp.ratio.value = 6;
    this.master = ctx.createGain(); this.master.connect(this.comp); this.comp.connect(ctx.destination);
    this.sfx = ctx.createGain(); this.music = ctx.createGain(); this.sfx.connect(this.master); this.music.connect(this.master);
    // 白噪声缓冲
    const len = ctx.sampleRate * 2, buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.noiseBuf = buf;
    // 引擎：双锯齿 + 副低音 + 排气噪声
    const mk = (type, f) => { const o = ctx.createOscillator(); o.type = type; o.frequency.value = f; o.start(); return o; };
    this.engF = ctx.createBiquadFilter(); this.engF.type = 'lowpass'; this.engF.Q.value = 1.2;
    this.engG = ctx.createGain(); this.engG.gain.value = 0; this.engF.connect(this.engG); this.engG.connect(this.sfx);
    this.oA = mk('sawtooth', 90); this.oB = mk('sawtooth', 91); this.oSub = mk('square', 45);
    for (const [o, g] of [[this.oA, 0.5], [this.oB, 0.4], [this.oSub, 0.5]]) { const gg = ctx.createGain(); gg.gain.value = g; o.connect(gg); gg.connect(this.engF); }
    // 噪声通道：排气 / 轮胎 / 风噪
    const noise = ctx.createBufferSource(); noise.buffer = buf; noise.loop = true; noise.start();
    const chan = (type, f, q) => { const fl = ctx.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q; const g = ctx.createGain(); g.gain.value = 0; noise.connect(fl); fl.connect(g); g.connect(this.sfx); return g; };
    this.exhG = chan('bandpass', 140, 0.8); this.skidG = chan('bandpass', 900, 3); this.windG = chan('lowpass', 600, 0.5);
    // 氮气
    const ns = ctx.createBufferSource(); ns.buffer = buf; ns.loop = true; ns.start();
    this.nitroF = ctx.createBiquadFilter(); this.nitroF.type = 'bandpass'; this.nitroF.frequency.value = 1600; this.nitroF.Q.value = 1.5;
    this.nitroG = ctx.createGain(); this.nitroG.gain.value = 0; ns.connect(this.nitroF); this.nitroF.connect(this.nitroG); this.nitroG.connect(this.sfx);
    // 真实引擎循环音（OpenGameArt CC0）
    this.ENGINE_FILES = ['engine_0.wav', 'engine_1.wav', 'engine_2.wav', 'engine_3.wav', 'engine_4.wav', 'engine_5.wav'];
    this.engBufs = null; this.engSrc = null; this.engSampG = ctx.createGain(); this.engSampG.gain.value = 0; this.engSampG.connect(this.engF);
    this.crashBuf = null; this.tracks = {}; this.musicEl = null; this.musicKind = '';
    this.applyVolume();
    this.loadSamples();
  }
  async loadSamples() {
    const ctx = this.ctx; if (!ctx || this._loading) return; this._loading = true;
    try {
      const bufs = await Promise.all(this.ENGINE_FILES.map((f) => G.A.audioBuf(ctx, 'audio/' + f).catch(() => null)));
      this.engBufs = bufs.filter(Boolean); if (this.engBufs.length) this.startEngineSample();
    } catch (e) { /* 无素材时用合成引擎声 */ }
    try { this.crashBuf = await G.A.audioBuf(ctx, 'audio/crash.ogg'); } catch (e) {}
    this._loading = false;
  }
  startEngineSample() {
    const ctx = this.ctx; if (!ctx || !this.engBufs || this.engSrc) return;
    const s = ctx.createBufferSource(); s.buffer = this.engBufs[0]; s.loop = true; s.connect(this.engSampG); s.start();
    this.engSrc = s;
  }
  resume() { this.init(); if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume(); }
  applyVolume() {
    if (!this.ctx) return;
    const s = G.save.settings, t = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(this.muted ? 0 : s.master, t, 0.05);
    this.music.gain.setTargetAtTime(s.music * 0.42, t, 0.05);
    if (this.musicEl) this.musicEl.volume = Math.min(1, s.music * 0.5 * (this.muted ? 0 : s.master));
    this.sfx.gain.setTargetAtTime(s.sfx, t, 0.05);
  }
  toggleMute() { this.muted = !this.muted; this.applyVolume(); return this.muted; }

  // 单音：freq → slide（可选）
  tone(freq, dur, type, vol, slide, when, bus) {
    if (!this.ctx) return;
    const c = this.ctx, t = when || c.currentTime, o = c.createOscillator(), g = c.createGain();
    o.type = type || 'sine'; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, slide), t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol || 0.2, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(bus || this.sfx); o.start(t); o.stop(t + dur + 0.02);
  }
  burst(dur, vol, freq, type, q, when) {
    if (!this.ctx) return;
    const c = this.ctx, t = when || c.currentTime, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noiseBuf; f.type = type || 'lowpass'; f.frequency.value = freq; f.Q.value = q || 0.7;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(this.sfx); s.start(t, Math.random()); s.stop(t + dur + 0.02);
  }

  // ------------------------------------------------------------ 每帧更新的持续音
  engine(v, throttle, boost, slip, drifting, off, rpmN) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, kmh = v * 3.6, T = [0, 42, 78, 118, 162, 212, 420];
    let g = 0; while (g < 5 && kmh > T[g + 1]) g++;
    let f = (kmh - T[g]) / (T[g + 1] - T[g]);
    const rpm = (rpmN != null ? clamp01(rpmN) * 0.94 + 0.06 : 0.16 + clamp01(f) * 0.84) + Math.sin(performance.now() * 0.02) * 0.004;   // 真实转速驱动音高
    const base = (46 + rpm * 128) * (boost ? 1.1 : 1);
    this.oA.frequency.setTargetAtTime(base * 2, t, 0.04);
    this.oB.frequency.setTargetAtTime(base * 2.03, t, 0.04);
    this.oSub.frequency.setTargetAtTime(base, t, 0.04);
    this.engF.frequency.setTargetAtTime(240 + rpm * 1500 + throttle * 1100, t, 0.06);
    if (this.engSrc) {
      this.engSrc.playbackRate.setTargetAtTime(0.62 + rpm * 1.55 + (boost ? 0.28 : 0), t, 0.05);
      this.engSampG.gain.setTargetAtTime((0.05 + throttle * 0.24 + rpm * 0.12) * (v > 0.3 || throttle > 0 ? 1 : 0) * (boost ? 1.15 : 1), t, 0.06);
      this.engG.gain.setTargetAtTime(0, t, 0.08);
    } else this.engG.gain.setTargetAtTime((0.05 + throttle * 0.17 + rpm * 0.1) * (v > 0.3 || throttle > 0 ? 1 : 0), t, 0.06);
    this.exhG.gain.setTargetAtTime(throttle * rpm * 0.16, t, 0.08);
    this.skidG.gain.setTargetAtTime(drifting ? clamp(Math.abs(slip) * 0.09, 0, 0.26) : off && v > 6 ? 0.05 : 0, t, 0.05);
    this.windG.gain.setTargetAtTime(Math.pow(clamp01(v / 75), 2) * 0.3, t, 0.1);
    this.nitroG.gain.setTargetAtTime(boost ? 0.2 : 0, t, 0.05);
    if (boost) this.nitroF.frequency.setTargetAtTime(1200 + Math.random() * 900, t, 0.05);
  }
  quiet() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    for (const g of [this.engG, this.exhG, this.skidG, this.windG, this.nitroG, this.engSampG]) g.gain.setTargetAtTime(0, t, 0.1);
  }

  // ------------------------------------------------------------ 一次性音效
  hit(strength) {
    const k = clamp(strength / 12, 0.15, 1);
    if (this.crashBuf && this.ctx) { try { const s = this.ctx.createBufferSource(), g = this.ctx.createGain(); s.buffer = this.crashBuf; s.playbackRate.value = 0.85 + Math.random() * 0.3; g.gain.value = 0.55 * k; s.connect(g); g.connect(this.sfx); s.start(); } catch (e) {} }
    this.tone(90, 0.22, 'sine', 0.5 * k, 38); this.burst(0.18, 0.4 * k, 900, 'lowpass');
  }
  scrape() { this.burst(0.12, 0.16, 2600, 'bandpass', 4); }
  bump() { this.tone(120, 0.09, 'sine', 0.25, 60); this.burst(0.06, 0.15, 1500, 'lowpass'); }
  boostPad() { this.tone(220, 0.35, 'sawtooth', 0.16, 900); this.burst(0.3, 0.2, 3000, 'bandpass', 1); }
  nearMiss() { this.burst(0.22, 0.22, 2200, 'bandpass', 2); }
  click() { this.tone(760, 0.05, 'square', 0.06, 620); }
  confirm() { this.tone(660, 0.07, 'square', 0.08); this.tone(990, 0.1, 'square', 0.08, 0, this.ctx && this.ctx.currentTime + 0.07); }
  beep(go) { go ? this.tone(880, 0.5, 'square', 0.12) : this.tone(440, 0.14, 'square', 0.11); }
  chime(good) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, notes = good ? [72, 76, 79, 84] : [67, 72];
    notes.forEach((n, i) => this.tone(midiHz(n), 0.22, 'triangle', 0.14, 0, t + i * 0.08));
  }
  bank() { if (!this.ctx) return; const t = this.ctx.currentTime; [76, 83, 88].forEach((n, i) => this.tone(midiHz(n), 0.12, 'square', 0.07, 0, t + i * 0.05)); }
  bad() { this.tone(220, 0.3, 'sawtooth', 0.14, 110); }
  siren(near) { if (!this.ctx || !near) return; const t = this.ctx.currentTime; this.tone(720, 0.32, 'triangle', 0.05, 960, t); this.tone(960, 0.32, 'triangle', 0.05, 720, t + 0.34); }

  // ------------------------------------------------------------ 背景音乐（程序化排序器）
  //和弦进行：Am – F – C – G
  startMusic(kind) {
    this.want = kind;
    // 真实 CC0 音乐（OpenGameArt）：菜单 cool_highway，比赛随机几首
    let real = false;
    try {
      if (this.musicEl && this.musicKind === kind && !this.musicEl.paused) return;
      if (!this.musicEl) { this.musicEl = new Audio(); this.musicEl.loop = true; this.musicEl.preload = 'auto'; }
      const RACE = ['music_pure_raceway.ogg', 'music_cool_climax.ogg', 'music_pure_climax.ogg', 'music_virtual_rush.mp3'];
      const file = kind === 'menu' ? 'music_cool_highway.ogg' : RACE[Math.floor(Math.random() * RACE.length)];
      this.musicKind = kind;
      this.musicEl.src = G.A.audioURL(file); this.musicEl.volume = 0; this.musicEl.currentTime = 0;
      this.applyVolume();
      const p = this.musicEl.play();
      if (p && p.then) p.then(() => this.applyVolume()).catch(() => { this.musicKind = ''; });
      real = true;
    } catch (e) { /* 回退到程序化音乐 */ }
    if (real) { if (this.timer) { clearInterval(this.timer); this.timer = null; } this.mode = ''; return; }   // 有真实音乐就不再启动程序化音乐
    if (!this.ctx) return;
    if (this.mode === kind && this.timer) return;
    this.stopMusic(); this.mode = kind;
    this.tempo = kind === 'race' ? 128 : 92; this.step = 0; this.nextT = this.ctx.currentTime + 0.08; this.sirenT = 0;
    this.timer = setInterval(() => this.schedule(), 90);
  }
  stopMusic() { if (this.timer) clearInterval(this.timer); this.timer = null; this.mode = ''; if (this.musicEl) { this.musicEl.pause(); this.musicEl = null; this.musicKind = ''; } }
  schedule() {
    const c = this.ctx; if (!c || c.state !== 'running') return;
    const eighth = 60 / this.tempo / 2;
    while (this.nextT < c.currentTime + 0.22) { this.playStep(this.step, this.nextT); this.nextT += eighth; this.step = (this.step + 1) % 64; }
  }
  playStep(s, t) {
    const race = this.mode === 'race', bar = (s >> 3) % 4, i = s & 7, out = this.music;
    const roots = [45, 41, 48, 43], r = roots[bar], chord = [r, r + (bar === 0 ? 3 : 4), r + 7];
    const note = (m, dur, type, vol, cut) => {
      const c = this.ctx, o = c.createOscillator(), g = c.createGain(), f = c.createBiquadFilter();
      o.type = type; o.frequency.value = midiHz(m); f.type = 'lowpass'; f.frequency.value = cut || 4000;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(f); f.connect(g); g.connect(out); o.start(t); o.stop(t + dur + 0.02);
    };
    // 底鼓 / 军鼓 / 踩镲
    if (race && (i & 1) === 0) { this.tone(150, 0.13, 'sine', 0.5, 42, t, out); }
    if (race && (i === 2 || i === 6)) { const c = this.ctx, src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); src.buffer = this.noiseBuf; f.type = 'bandpass'; f.frequency.value = 1900; f.Q.value = 0.8; g.gain.setValueAtTime(0.16, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12); src.connect(f); f.connect(g); g.connect(out); src.start(t, Math.random()); src.stop(t + 0.14); }
    if (race && (i & 1) === 1) { const c = this.ctx, src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); src.buffer = this.noiseBuf; f.type = 'highpass'; f.frequency.value = 8000; g.gain.setValueAtTime(0.05, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.04); src.connect(f); f.connect(g); g.connect(out); src.start(t, Math.random()); src.stop(t + 0.05); }
    // 贝斯
    if ((i & 1) === 0) note(r - 12 + (i === 6 ? 7 : 0), race ? 0.22 : 0.4, 'sawtooth', 0.2, 260);
    else if (race && i === 3) note(r - 5, 0.1, 'sawtooth', 0.1, 260);
    // 琶音
    if (race || (i & 1) === 0) {
      const arp = [chord[0] + 12, chord[1] + 12, chord[2] + 12, chord[0] + 24], m = arp[(s * 3 + bar) % 4];
      note(m + 12, race ? 0.16 : 0.5, 'triangle', race ? 0.05 : 0.07, 3000);
    }
    // 铺底和弦
    if (i === 0) for (const m of chord) note(m + 12, 60 / this.tempo * 3.8, 'sawtooth', race ? 0.018 : 0.03, 900);
  }
};
