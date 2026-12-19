// ============================================================================
// 13_main.js — 主程序：渲染器 / 镜头 / 状态机 / 世界加载 / 比赛生命周期
// ============================================================================
'use strict';

const APP = (G.app = {
  state: 'boot', paused: false, world: null, worldTrack: '', race: null, fx: null, preview: null, lastOpts: null,
  camPos: new THREE.Vector3(0, 5, -10), look: new THREE.Vector3(), focus: new THREE.Vector3(), fov: 62, resScale: 1, fpsAcc: 0, fpsN: 0, fpsT: 0,

  init() {
    const canvas = document.getElementById('gl');
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping; this.renderer.toneMappingExposure = 1.0;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.cam = new THREE.PerspectiveCamera(62, 1, 0.3, 9000);
    this.input = new G.Input(); this.audio = new G.Audio(); this.hud = new G.HUD(); this.ui = new G.UI(this);
    if (matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window) document.body.classList.add('touch');
    // 旧存档迁移：驾驶辅助字段默认值
    { const st = G.save.settings; if (st.trans == null) st.trans = 'auto'; if (st.assist == null) st.assist = 1; if (st.abs == null) st.abs = true; if (st.esp == null) st.esp = true; }
    document.body.classList.toggle('manual', G.save.settings.trans === 'manual');
    addEventListener('resize', () => this.resize());
    const wake = () => { this.audio.resume(); if (this.audio.want && !this.audio.timer) this.startMusic(this.audio.want); };
    addEventListener('pointerdown', wake); addEventListener('keydown', wake);
    document.addEventListener('visibilitychange', () => { if (document.hidden && this.state === 'race' && !this.paused && !this.race.over) this.pause(true); });
    this.gpu = (() => { try { const gl = this.renderer.getContext(), e = gl.getExtension('WEBGL_debug_renderer_info'); return e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : ''; } catch (e) { return ''; } })();
    if (G.Post) this.post = new G.Post(this.renderer);
    this.resize();
    this.worldReady = (async () => {
      try { if (G.loadCarModels) await G.loadCarModels(); } catch (e) { console.warn('car model load failed', e && e.message); }
      try { await this.loadWorld(G.trackById(this.ui.setup.track).id, true); } catch (e) { console.warn('boot world failed', e && e.message); }
      try { this.toMenu(true); } catch (e) { console.warn('toMenu failed', e && e.message); }
      this.showGate();
    })();
    this.bindOverlays();
    this.last = performance.now();
    requestAnimationFrame((t) => this.frame(t));
  },

  // ------------------------------------------------------------ 浮层：点击开始 / 新手引导 / 车库海报
  bindOverlays() {
    try {
      const ba = document.getElementById('boot-art'); if (ba) ba.src = G.A.imageURL('splash.jpg');
      const ga = document.getElementById('gate-art'); if (ga) ga.src = G.A.imageURL('splash.jpg');
    } catch (e) {}
    const gate = document.getElementById('gate');
    if (gate) {
      const close = () => { if (gate.classList.contains('hidden')) return; gate.classList.add('hidden'); this.audio.resume(); if (this.audio.want) this.startMusic(this.audio.want); };
      gate.addEventListener('pointerdown', close);
      gate.addEventListener('keydown', close);
    }
    const tut = document.getElementById('tut'), tutOk = document.getElementById('tut-ok');
    if (tutOk) tutOk.addEventListener('click', (e) => { e.stopPropagation(); if (tut) tut.classList.add('hidden'); G.save.tut = 1; G.persist(); this.audio.resume(); this.audio.click(); });
    const pc = document.getElementById('poster-close'); if (pc) pc.addEventListener('click', () => document.getElementById('poster').classList.add('hidden'));
    const ps = document.getElementById('poster-save'); if (ps) ps.addEventListener('click', () => this.savePoster());
  },
  showGate() { const g = document.getElementById('gate'); if (g) g.classList.remove('hidden'); },
  hideTut() { const t = document.getElementById('tut'); if (t) t.classList.add('hidden'); const p = document.getElementById('poster'); if (p) p.classList.add('hidden'); document.body.classList.remove('nohud'); },
  showTut() { const t = document.getElementById('tut'); if (t) t.classList.remove('hidden'); },
  showIntro() {
    const race = this.race; if (!race) return;
    const tr = G.trackById(this.worldTrack || '');
    const MODE = { quick: '快速对决', champ: '锦标赛', time: '计时赛', drift: '漂移挑战', elim: '淘汰赛', rush: '检查点冲刺', pursuit: '追缉逃脱' };
    const box = document.getElementById('intro'); if (!box) return;
    const k = document.getElementById('intro-kicker'), t = document.getElementById('intro-title'), e = document.getElementById('intro-en'), b = document.getElementById('intro-badge');
    if (k) k.textContent = MODE[race.mode] || '比赛';
    if (t) t.textContent = (tr && tr.name) || '';
    if (e) e.textContent = (tr && tr.en) || '';
    const nc = race.cars ? race.cars.length : 1, md = race.mode;
    let badge;
    if (md === 'elim') badge = '淘汰赛 · 活到最后';
    else if (md === 'rush') badge = '在车流中抢检查点';
    else if (md === 'pursuit') badge = '甩开警车 ' + Math.round(race.timer || 70) + ' 秒';
    else if (md === 'drift') badge = '限时 ' + Math.round(race.timer || 90) + ' 秒甩尾得分';
    else badge = ((race.laps || (tr && tr.laps) || 3) + ' 圈') + (nc > 1 ? ' · ' + nc + ' 车同场' : '');
    if (b) b.textContent = badge;
    box.classList.add('show');
    clearTimeout(this._introT); this._introT = setTimeout(() => box.classList.remove('show'), 5200);   // 正常会在 GO 时收起，这里只是兜底
  },
  // ------------------------------------------------------------ 赛后成长结算（段位 / 每日任务 / 生涯）
  progressAfterRace(r) {
    const S = G.save, o = this.lastOpts || {}, mode = r.mode || o.mode || 'quick';
    S.rank = S.rank || { pts: 0 }; S.career = S.career || { done: 0 };
    // 排位分（类似巅峰极速的段位分）
    let d = 0;
    if (mode === 'quick' || mode === 'champ' || mode === 'elim') {
      const table = [0, 35, 22, 12, 4, -8, -14, -20, -26, -30, -34];
      d = Math.round((table[Math.min(10, r.pos || 6)] ?? -8) * (0.8 + 0.25 * (o.diff || 0)));
    } else if (mode === 'pursuit') d = r.escape ? 18 : -8;
    else if (mode === 'rush') d = Math.min(30, Math.round((r.cp || 0) * 2));
    else if (mode === 'drift') d = Math.min(30, Math.round((r.score || 0) / 600));
    if (d) { S.rank.pts = Math.max(0, S.rank.pts + d); r.rankDelta = d; }
    // 每日任务
    const dy = G.ensureDaily();
    const inc = (id, n) => { const t = dy.tasks.find((x) => x.id === id); if (t && t.prog < t.target) { t.prog = Math.min(t.target, t.prog + n); if (t.prog >= t.target) this._taskDone = true; } };
    inc('races', 1);
    if ((r.pos === 1 && (mode === 'quick' || mode === 'champ')) || (mode === 'elim' && r.elimWin)) inc('wins', 1);
    if (r.pos && r.pos <= 3 && mode !== 'time') inc('top3', 1);
    if (r.score) inc('drift', Math.round(r.score));
    // 今日对决（1v1，每天 4 场）
    if (o.duel && r.pos === 1 && dy.duel < 4) { dy.duel++; S.coins += 600; r.lines.push(['今日对决胜利', 600]); r.duelMsg = '今日对决 ' + dy.duel + '/4'; }
    // 生涯任务
    const ci = o.career;
    if (ci != null) {
      const m = G.CAREER[ci];
      if (m && ci === S.career.done) {
        if (G.careerMet(m, r)) {
          S.career.done = ci + 1; S.coins += m.reward; r.lines.push(['生涯「' + m.name + '」达成', m.reward]);
          r.careerMsg = '生涯任务达成 · 已解锁「' + ((G.CAREER[ci + 1] && G.CAREER[ci + 1].name) || '全部完成') + '」';
        } else r.careerMsg = '生涯目标未达成：' + G.careerGoalText(m.goal) + '（可以再来一次）';
      }
    }
    if (this._taskDone) { this._taskDone = false; r.taskMsg = '有每日任务可领取奖励了（菜单 → 车手之路）'; }
    G.persist();
  },
  makePoster() {
    const def = G.CARS[this.ui.gIdx] || G.carById(G.save.car);
    if (!def || !this.world) return;
    this._shotCb = (gl) => this.composePoster(gl, def);
  },
  composePoster(gl, def) {
    const W = 1080, H = 1440, c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d');
    const bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#0c0f16'); bg.addColorStop(1, '#06070b'); g.fillStyle = bg; g.fillRect(0, 0, W, H);
    const imgH = 840, sw = gl.width || 1, sh = gl.height || 1, sc = Math.max(W / sw, imgH / sh), dw = sw * sc, dh = sh * sc;
    g.drawImage(gl, (W - dw) / 2, (imgH - dh) / 2 - 10, dw, dh);
    const fade = g.createLinearGradient(0, imgH - 300, 0, imgH + 190); fade.addColorStop(0, 'rgba(8,10,15,0)'); fade.addColorStop(0.62, 'rgba(8,10,15,.82)'); fade.addColorStop(1, 'rgba(8,10,15,1)');
    g.fillStyle = fade; g.fillRect(0, imgH - 300, W, 500);
    g.fillStyle = 'rgba(255,255,255,.95)'; g.font = '400 30px "Russo One","Arial Black",sans-serif'; g.fillText('GALE FORCE', 54, 78);
    g.fillStyle = 'rgba(159,232,255,.92)'; g.font = '700 22px "Barlow Condensed",Arial,sans-serif'; g.fillText('疾风赛车 · 车库海报', 54, 112);
    const skin = (G.skinById && G.skinById((G.save.skin && G.save.skin[def.id]) || 'stock')) || { name: '' };
    g.fillStyle = '#9fe8ff'; g.font = '700 27px "Barlow Condensed",Arial,sans-serif'; g.fillText((def.cls || '赛车') + ' · ' + (skin.name || '原厂漆'), 54, 966);
    g.fillStyle = '#ffffff'; g.font = '400 86px "Russo One","Arial Black",sans-serif'; g.fillText(def.name || '', 50, 1062);
    g.fillStyle = 'rgba(255,255,255,.62)'; g.font = '700 32px "Barlow Condensed",Arial,sans-serif'; g.fillText(def.en || '', 54, 1104);
    const LB = { spd: '极速', acc: '加速', han: '操控', nit: '氮气' }; let y = 1170;
    for (const k of ['spd', 'acc', 'han', 'nit']) {
      const v = clamp((def.stats[k] || 0) / 10, 0, 1);
      g.fillStyle = 'rgba(255,255,255,.76)'; g.font = '700 25px "Barlow Condensed",Arial,sans-serif'; g.fillText(LB[k], 54, y + 8);
      this._rr(g, 158, y - 8, 520, 13, 6.5); g.fillStyle = 'rgba(255,255,255,.13)'; g.fill();
      const gr = g.createLinearGradient(158, 0, 678, 0); gr.addColorStop(0, '#35e0ff'); gr.addColorStop(1, '#b6ff3c'); g.fillStyle = gr;
      this._rr(g, 158, y - 8, Math.max(14, 520 * v), 13, 6.5); g.fill();
      g.fillStyle = 'rgba(255,255,255,.9)'; g.font = '700 26px "Barlow Condensed",Arial,sans-serif'; g.fillText((def.stats[k] || 0).toFixed(1), 694, y + 9);
      y += 46;
    }
    g.fillStyle = 'rgba(255,255,255,.38)'; g.font = '600 22px "Barlow Condensed",Arial,sans-serif'; g.fillText('GALE FORCE · 疾风赛车 · ' + new Date().toLocaleDateString('zh-CN'), 54, H - 44);
    this._posterURL = c.toDataURL('image/png');
    const img = document.getElementById('poster-img'); if (img) img.src = this._posterURL;
    const box = document.getElementById('poster'); if (box) box.classList.remove('hidden');
  },
  _rr(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); },
  savePoster() {
    if (!this._posterURL) return;
    try {
      if (window.GF && window.GF.savePoster) { window.GF.savePoster(this._posterURL.split(',')[1]); return; }
      const a = document.createElement('a'); a.href = this._posterURL; a.download = 'GALE_FORCE_poster.png'; document.body.appendChild(a); a.click(); a.remove();
      if (this.hud) this.hud.toast('海报已保存（浏览器下载）', 'cy');
    } catch (e) { if (this.hud) this.hud.toast('保存失败：长按图片也可保存', 'rd'); }
  },

  qualityName() {
    const q = G.save.settings.quality;
    if (q !== 'auto') return q;
    if (/swiftshader|llvmpipe|software|basic render/i.test(this.gpu)) return 'low';
    // 按设备内存/核心数自动分档（借鉴《巅峰极速》按可用内存选择画质档位的做法）
    const mem = navigator.deviceMemory || 0, cores = navigator.hardwareConcurrency || 0;
    const phone = document.body.classList.contains('touch') || /android|iphone|ipad|mobile/i.test(navigator.userAgent);
    if (phone) {
      if ((mem && mem <= 3) || (!mem && cores && cores <= 4)) return 'low';
      return 'medium';   // 手机默认中等画质
    }
    if (mem && mem <= 4) return 'medium';
    return 'high';
  },
  resize() {
    const w = innerWidth, h = innerHeight, q = G.QUALITY[this.qualityName()];
    this.basePR = Math.min(devicePixelRatio || 1, q.pr >= 1.5 ? 2 : 1.5) * (q.pr < 1 ? q.pr : 1);
    this.renderer.setPixelRatio(this.basePR * this.resScale);
    this.renderer.setSize(w, h, false);
    if (this.post) { const qn = this.qualityName(); this.post.setSize(w, h); this.post.setQuality(qn === 'low' ? 0 : (qn === 'medium' || this.resScale < 0.75) ? 1 : 2); }
    this.cam.aspect = w / h; this.cam.updateProjectionMatrix();
  },

  loading(on, p, text) {
    const el = document.getElementById('loading');
    el.classList.toggle('on', !!on);
    document.getElementById('ld-fill').style.width = Math.round((p || 0) * 100) + '%';
    document.getElementById('ld-txt').textContent = text ? '正在' + text + '…' : '';
    document.getElementById('boot-tip').textContent = text ? '正在' + text + '…' : '';
    document.getElementById('boot-fill').style.width = Math.round((p || 0) * 100) + '%';
  },

  // 加载（或复用）某条赛道的场景
  async loadWorld(trackId, keepQuiet) {
    if (this.world && this.worldTrack === trackId && this.world.q === G.QUALITY[this.qualityName()]) return this.world;
    this.ui.lock(true);
    if (!keepQuiet) this.loading(true, 0.02, '勘测赛道');
    this.disposeRace(); this.disposePreview();
    if (this.fx) { this.fx.dispose(); this.fx = null; }
    if (this.world) { this.world.dispose(); this.world = null; }
    await new Promise((r) => setTimeout(r, 20));
    const world = new G.World(G.trackById(trackId), { quality: this.qualityName(), renderer: this.renderer });
    this.renderer.toneMappingExposure = 1.0;   // 世界重建时先复位，HDRI 加载后会按天空亮度重设
    this.worldTrack = trackId;
    await world.build((p, label) => this.loading(true, p, label));
    this.loading(true, 0.97, '载入贴图');
    try { await G.A.whenIdle(); } catch (e) {}
    try { world.scene.environment = world.envMap; } catch (e) { /* 环境贴图可选 */ }
    this.world = world;
    this.buildWeather();
    this.loading(false);
    this.ui.lock(false);
    return world;
  },

  // 雨 / 雪：围绕镜头的粒子盒
  buildWeather() {
    const w = this.world.weather;
    this.precip = null;
    if (!w.rain && !w.snow) return;
    const n = w.snow ? 1400 : 1800, pos = new Float32Array(n * 3), seed = new Float32Array(n);
    for (let i = 0; i < n; i++) { pos.set([(Math.random() - 0.5) * 70, Math.random() * 26 - 4, (Math.random() - 0.5) * 70], i * 3); seed[i] = 0.5 + Math.random(); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
    const m = new THREE.PointsMaterial({ size: w.snow ? 0.17 : 0.07, map: TX.glow(), color: w.snow ? 0xffffff : 0xa9c6e8, transparent: true, opacity: w.snow ? 0.85 : 0.55, depthWrite: false, toneMapped: false });
    this.precip = { pts: new THREE.Points(g, m), pos, n, seed, snow: !!w.snow };
    this.precip.pts.frustumCulled = false; this.precip.pts.renderOrder = 8;
    this.world.scene.add(this.precip.pts);
  },
  updateWeather(dt, c) {
    const p = this.precip; if (!p) return;
    const fall = p.snow ? 3.2 : 26, a = p.pos;
    for (let i = 0; i < p.n; i++) {
      const k = i * 3;
      a[k + 1] -= fall * p.seed[i] * dt;
      if (p.snow) { a[k] += Math.sin(performance.now() * 0.001 + i) * dt * 1.2; a[k + 2] += Math.cos(performance.now() * 0.0013 + i * 1.7) * dt * 1.2; }
      // 相对镜头包裹
      for (const [j, r] of [[0, 35], [2, 35]]) { const d = a[k + j] - (j ? c.z : c.x); if (d > r) a[k + j] -= r * 2; else if (d < -r) a[k + j] += r * 2; }
      if (a[k + 1] < c.y - 6) { a[k + 1] += 28; a[k] = c.x + (Math.random() - 0.5) * 70; a[k + 2] = c.z + (Math.random() - 0.5) * 70; }
    }
    p.pts.geometry.attributes.position.needsUpdate = true;
  },

  // ------------------------------------------------------------ 菜单 / 车库的展示车
  showPreview(carId, paint, skin) {
    this.disposePreview();
    if (!this.world) return;
    const def = G.carById(carId), v = G.createCar(def, paint, skin), tr = this.world.track, a = {};
    tr.posAt(tr.length * 0.14, -1.5, a);
    v.root.position.set(a.x, a.y, a.z); v.root.rotation.y = a.h;
    this.world.scene.add(v.root);
    this.preview = { vis: v, a }; this.previewAt = performance.now();
  },
  disposePreview() { if (this.preview) { this.world.scene.remove(this.preview.vis.root); this.preview.vis.dispose(); this.preview = null; } },

  toMenu(first) {
    this.hideTut();
    this.disposeRace();
    this.state = 'menu'; this.paused = false; this.input.enabled = false;
    this.hud.show(false);
    this.ui.show('menu'); this.ui.renderMenu();
    const def = G.carById(G.save.car);
    this.showPreview(def.id, G.save.paint[def.id] || def.colors[0], G.skinById((G.save.skin && G.save.skin[def.id]) || 'stock'));
    this.startMusic('menu');
  },
  startMusic(kind) { this.audio.want = kind; this.audio.startMusic(kind); },

  // ------------------------------------------------------------ 比赛
  async startRace(opts) {
    this.ui.lock(true);
    await this.loadWorld(opts.track);
    this.disposeRace(); this.disposePreview();
    this.lastOpts = Object.assign({}, opts);
    if (!opts.seed) opts.seed = 1 + ((Math.random() * 1e9) | 0);   // 每场随机对手/涂装序列
    const race = (this.race = new G.Race(this.world, opts));
    race.onEvent = (e) => this.onRaceEvent(e);
    this.fx = new G.FX(this.world);
    this.hud.setup(race); this.hud.clear(); this.hud.show(true);
    this.showIntro();   // count 事件在构造函数里就发过了，这里补一次入场字幕
    this.hideTut();
    this.ui.show(null); this.ui.lock(false);
    this.state = 'race'; this.paused = false; this.resultsAt = 0; this.scrapeT = 0; this.sirenT = 0;
    this.input.enabled = true; this.input.clearEvents(); this.input.steer = 0;
    this.camSnap(race);
    this.startMusic('race');
    if (!G.save.tut) setTimeout(() => { if (this.state === 'race' && !this.paused) this.showTut(); }, 420);
    if (!G.save.seen.tips) { G.save.seen.tips = 1; G.persist(); this.hud.toast('<b>W</b> 油门 · <b>S</b> 刹车 · <b>空格</b> 手刹漂移 · <b>Shift</b> 氮气 · <b>C</b> 切换视角', 'cy', 7000); }
    // 夜间车头灯
    const P = race.player, night = this.world.night;
    this.lights = [];
    for (const sd of [1, -1]) {
      const s = new THREE.SpotLight(0xfff2d0, night > 0.25 ? 420 : 0, 120, 0.5, 0.55, 1.1);
      s.position.set(sd * 0.62, 0.72, P.vis.dims.hL - 0.3);
      const tg = new THREE.Object3D(); tg.position.set(sd * 1.2, -0.3, 34);
      P.vis.root.add(s, tg); s.target = tg; this.lights.push(s, tg);
    }
  },
  disposeRace() {
    if (this.race) { this.race.dispose(); this.race = null; }
    if (this.fx) { this.fx.dispose(); this.fx = null; }
    if (this.lights) { for (const l of this.lights) l.parent && l.parent.remove(l); this.lights = null; }
  },
  pause(on) {
    if (this.state !== 'race' || this.race.over) return;
    this.paused = on; this.input.enabled = !on;
    this.ui.show(on ? 'pause' : null);
    if (on) this.audio.quiet(); else this.input.clearEvents();
  },
  quitToMenu() { this.loadWorld(this.worldTrack).then(() => this.toMenu()); },
  restart() { this.startRace(this.lastOpts); },

  onRaceEvent(e) {
    const P = this.race && this.race.player;
    switch (e.type) {
      case 'count': this.hud.message('', '准备发车'); this.showIntro(); break;
      case 'beep': this.audio.beep(false); this.hud.message(String(e.n), ''); break;
      case 'go': this.audio.beep(true); this.hud.message('GO!', ''); { const ib = document.getElementById('intro'); if (ib) ib.classList.remove('show'); } break;
      case 'hit': this.audio.hit(e.strength); this.hud.flash(clamp(e.strength / 40, 0.08, 0.3)); this.fx.addShake(clamp(e.strength / 14, 0.15, 0.9)); if (e.strength > 5) this.fx.sparks(e.x, P.y, e.z, 0, 0, 10); break;
      case 'boost': this.audio.boostPad(); break;
      case 'lap': this.audio.chime(e.best); this.hud.toast((e.best ? '<b>新纪录</b> · ' : '第 ' + (e.lap - 1) + ' 圈 · ') + '<b>' + fmtTime(e.t) + '</b>', e.best ? '' : 'cy'); break;
      case 'cp': this.audio.chime(true); this.hud.toast('检查点 <b>+9 秒</b>', 'cy'); break;
      case 'near': this.audio.nearMiss(); this.hud.toast('擦身而过 <b>+150</b>'); break;
      case 'bank': this.audio.bank(); this.hud.toast('漂移入账 <b>+' + fmtNum(e.pts) + '</b>'); break;
      case 'lost': this.audio.bad(); this.hud.toast('撞墙，漂移中断', 'rd'); break;
      case 'elim': this.audio.bad(); this.hud.toast(e.player ? '你被淘汰了' : e.name + ' 被淘汰', 'rd'); break;
      case 'toast': this.hud.toast(e.text); break;
      case 'finish': this.finish(e.result); break;
    }
  },
  finish(res) {
    this.hideTut();
    try { this.progressAfterRace(res); } catch (e) { console.warn('progress', e && e.message); }
    const win = res.pos === 1 || /冠军|金牌|幸存|成功|银牌/.test(res.title) || this.race.escaped || this.race.elimWin;
    this.audio.chime(!!win); this.audio.quiet(); this.hud.message(win ? 'FINISH' : 'FINISH', win ? '干得漂亮' : '比赛结束', !win);
    this.resultsAt = performance.now() + 1500; this.pendingResult = res;
  },

  // ------------------------------------------------------------ 镜头
  camSnap(race) { const P = race.player; this.camPos.set(P.x - Math.sin(P.h) * 15, P.y + 6.5, P.z - Math.cos(P.h) * 15); this.look.set(P.x, P.y + 1, P.z); this.fov = 58; },
  updateCam(dt) {
    const race = this.race, P = race.player, cam = this.cam, mode = G.save.settings.camera | 0;
    const sh = Math.sin(P.h), ch = Math.cos(P.h), v = P.speed, up = P.boosting ? 1 : 0;
    let fovT = 60 + clamp01(v / 72) * 15 + (P.boosting ? 9 : 0) + (P.kick || 0) * 7;
    if (race.over && performance.now() > this.resultsAt - 400) {
      // 结算：环绕镜头
      const t = (performance.now() - this.resultsAt) * 0.001, a = t * 0.35 + 0.6, d = 8.5 + Math.min(t, 3) * 1.2;
      const tx = P.x + Math.cos(a) * d, tz = P.z + Math.sin(a) * d, ty = Math.max(P.y + 2.6, this.world.heightAt(tx, tz) + 1.2);
      this.camPos.x = damp(this.camPos.x, tx, 3, dt); this.camPos.y = damp(this.camPos.y, ty, 3, dt); this.camPos.z = damp(this.camPos.z, tz, 3, dt);
      this.look.x = damp(this.look.x, P.x, 6, dt); this.look.y = damp(this.look.y, P.y + 0.7, 6, dt); this.look.z = damp(this.look.z, P.z, 6, dt);
      fovT = 46;
    } else if (mode === 2) {
      // 车头视角
      const s = P.vis.dims.hL - 0.55, x = P.x + sh * s, z = P.z + ch * s, y = P.y + 1.18;
      this.camPos.set(x, y, z);
      this.look.set(x + sh * 14, y - 0.25 + (P.y - (this.lastPY || y)) * 30, z + ch * 14); this.lastPY = P.y;
      fovT = 70 + clamp01(v / 72) * 14 + (P.boosting ? 10 : 0);
    } else {
      // 追尾视角：漂移时镜头偏向实际运动方向，看得见甩尾
      const dir = Math.abs(P.driftAngle) > 0.08 ? -clamp(P.driftAngle * 0.9, -0.5, 0.5) : 0;
      const fx = sh * Math.cos(dir) - ch * Math.sin(dir), fz = ch * Math.cos(dir) + sh * Math.sin(dir);
      const far = mode === 1, back = (far ? 8.6 : 5.9) + v * 0.042, h = (far ? 3.3 : 2.3) + v * 0.011;
      let tx = P.x - fx * back, tz = P.z - fz * back, ty = P.y + h;
      if (race.phase === 'count') {
        // 发车演出（CarStartSequence 思路）：低机位车头 3/4 特写，沿车身绕到追尾位
        const t = easeInOutCubic(clamp01(1 - race.count / 3.9));
        const a = 0.72 + (Math.PI - 0.72) * Math.pow(t, 0.85), r = lerp(6.6, back, t);
        this.camPos.x = P.x + Math.sin(P.h + a) * r; this.camPos.z = P.z + Math.cos(P.h + a) * r;
        this.camPos.y = Math.max(P.y + lerp(1.05, h, t), this.world.heightAt(this.camPos.x, this.camPos.z) + 0.6);
      } else {
        const k = 7.5;
        this.camPos.x = damp(this.camPos.x, tx, k, dt); this.camPos.y = damp(this.camPos.y, ty, k * 0.9, dt); this.camPos.z = damp(this.camPos.z, tz, k, dt);
      }
      this.camPos.y = Math.max(this.camPos.y, this.world.heightAt(this.camPos.x, this.camPos.z) + 0.7);
      const la = 9 + v * 0.1;
      if (race.phase === 'count') {
        const t2 = easeInOutCubic(clamp01(1 - race.count / 3.9));
        this.look.x = damp(this.look.x, P.x + sh * la * t2, 8, dt);
        this.look.y = damp(this.look.y, P.y + lerp(0.68, 1.05, t2), 8, dt);
        this.look.z = damp(this.look.z, P.z + ch * la * t2, 8, dt);
      } else {
        this.look.x = damp(this.look.x, P.x + sh * la + (-ch) * P.steer * 2.2, 10, dt);
        this.look.y = damp(this.look.y, P.y + 1.05, 8, dt);
        this.look.z = damp(this.look.z, P.z + ch * la + sh * P.steer * 2.2, 10, dt);
      }
    }
    this.fov = damp(this.fov, fovT, 5, dt);
    cam.fov = this.fov; cam.updateProjectionMatrix();
    const sk = G.save.settings.shake ? (this.fx ? this.fx.shake * this.fx.shake : 0) + up * 0.05 + (P.surf === 2 && v > 8 ? 0.12 : 0) : 0;
    cam.position.set(this.camPos.x + (Math.random() - 0.5) * sk * 0.5, this.camPos.y + (Math.random() - 0.5) * sk * 0.4, this.camPos.z + (Math.random() - 0.5) * sk * 0.5);
    cam.lookAt(this.look);
    this.focus.set(P.x, P.y, P.z);
  },
  updateCamMenu(dt) {
    if (!this.preview) return;
    const a = this.preview.a, t = performance.now() * 0.001, garage = this.ui.view === 'garage';
    const ang = t * (garage ? 0.12 : 0.1) + 2.2, d = garage ? 8.6 : 7.6;
    const tr = this.world.track, right = [tr.rx[0], tr.rz[0]];
    const tx = a.x + Math.cos(ang) * d, tz = a.z + Math.sin(ang) * d;
    this.camPos.x = damp(this.camPos.x, tx, 3, dt); this.camPos.z = damp(this.camPos.z, tz, 3, dt);
    this.camPos.y = damp(this.camPos.y, Math.max(a.y + (garage ? 2.3 : 2.3), this.world.heightAt(tx, tz) + 0.8), 3, dt);
    // 主菜单：注视点左移，让展示车出现在画面右侧的空当
    let fx2 = a.x - this.camPos.x, fz2 = a.z - this.camPos.z; const fl = Math.hypot(fx2, fz2) || 1; fx2 /= fl; fz2 /= fl;
    const off = garage ? 0 : 3.6;
    this.look.x = damp(this.look.x, a.x + fz2 * off, 5, dt); this.look.y = damp(this.look.y, a.y + 0.55, 5, dt); this.look.z = damp(this.look.z, a.z - fx2 * off, 5, dt);
    this.fov = damp(this.fov, garage ? 36 : 46, 3, dt);
    this.cam.fov = this.fov; this.cam.updateProjectionMatrix();
    this.cam.position.copy(this.camPos); this.cam.lookAt(this.look);
    this.focus.set(a.x, a.y, a.z);
  },

  // ------------------------------------------------------------ 主循环
  frame(t) {
    requestAnimationFrame((tt) => this.frame(tt));
    let dt = Math.min(0.05, (t - this.last) / 1000); this.last = t;
    // 自适应分辨率：帧率低则降像素比，富余则回升
    this.fpsAcc += dt; this.fpsN++;
    if (this.fpsAcc > 2.5) {
      const fps = this.fpsN / this.fpsAcc; this.fpsAcc = 0; this.fpsN = 0;
      if (this.state === 'race' && fps < 42 && this.resScale > 0.55) { this.resScale = Math.max(0.55, this.resScale - 0.15); this.resize(); }
      else if (fps > 57 && this.resScale < 1) { this.resScale = Math.min(1, this.resScale + 0.07); this.resize(); }
    }
    const inp = this.input.read(dt);
    if (this.state === 'race' && this.race && this.world) {
      const race = this.race, P = race.player;
      if (this.input.take('Escape') || this.input.take('KeyP')) this.pause(!this.paused);
      if (this.input.take('KeyM')) this.hud.toast(this.audio.toggleMute() ? '已静音' : '声音开启');
      if (!this.paused) {
        if (!race.over) {
          if (this.input.take('KeyC')) { const s = G.save.settings; s.camera = ((s.camera | 0) + 1) % 3; G.persist(); this.hud.toast(['近追镜头', '远追镜头', '车头镜头'][s.camera], 'cy'); }
          if (this.input.take('KeyR') && race.phase === 'run') { P.rescue(); this.hud.toast('已回到赛道'); }
        }
        if (this.input.take('Enter') && race.over && performance.now() > this.resultsAt) this.ui.resultPrimary();
        race.update(dt, inp);
        this.fx.cars(race, dt); this.fx.update(dt, this.cam);
        this.updateCam(dt);
        this.hud.update(race, P, dt);
        this.audio.engine(P.speed, inp.throttle, P.boosting, P.vR, P.drifting, P.surf === 2, P.rpmN);
        if (P.scrape > 6) { this.scrapeT -= dt; if (this.scrapeT <= 0) { this.audio.scrape(); this.scrapeT = 0.14; } }
        if (race.mode === 'pursuit') { this.sirenT -= dt; if (this.sirenT <= 0) { this.sirenT = 1.5; for (const c of race.cars) if (c.role === 'cop' && Math.hypot(c.x - P.x, c.z - P.z) < 70) { this.audio.siren(true); break; } } }
        G.save.stats.dist += P.speed * dt / 1000; G.save.stats.topSpeed = Math.max(G.save.stats.topSpeed, P.speed * 3.6);
        if (this.pendingResult && performance.now() > this.resultsAt) { const r = this.pendingResult; this.pendingResult = null; this.ui.showResult(r, race); }
      } else this.audio.quiet();
      this.world.update(dt, this.cam, this.focus);
    } else if (this.state === 'menu' && this.world) {
      this.audio.quiet();
      this.updateCamMenu(dt);
      this.world.update(dt, this.cam, this.focus);
    }
    if (this.world) { this.updateWeather(dt, this.cam.position); if (this.post) this.post.render(this.world.scene, this.cam, dt); else this.renderer.render(this.world.scene, this.cam); }
    if (this._shotCb) { const cb = this._shotCb; this._shotCb = null; try { cb(this.renderer.domElement); } catch (e) { console.warn('shot failed', e && e.message); } }
  },
});

addEventListener('DOMContentLoaded', () => APP.init());
