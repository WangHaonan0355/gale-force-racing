// ============================================================================
// 12_ui.js — 界面：主菜单 / 玩法与赛道选择 / 车库 / 设置 / 锦标赛 / 结算
// ============================================================================
'use strict';

G.UI = class {
  constructor(app) {
    this.app = app; this.view = 'boot'; this.locked = false; this.champ = null; this.backTo = 'menu';
    try { Object.assign(this, { setup: Object.assign({ mode: 'quick', track: 'stadium', laps: 3, diff: 1, rivals: 5, cup: 'c1' }, JSON.parse(localStorage.getItem('galeforce_setup_v1') || '{}')) }); } catch (e) { this.setup = { mode: 'quick', track: 'stadium', laps: 3, diff: 1, rivals: 5, cup: 'c1' }; }
    document.addEventListener('click', (e) => { const b = e.target.closest('[data-act]'); if (b && !this.locked) { this.app.audio.resume(); this.app.audio.click(); this.act(b.dataset.act, b.dataset.v, b); } });
    addEventListener('keydown', (e) => this.key(e));
    this.bindSettings();
  }
  // 赛道长度估算（控制点折线）
  estLen(t) { let L = 0; for (let i = 0; i < t.points.length; i++) { const a = t.points[i], b = t.points[(i + 1) % t.points.length]; L += Math.hypot(b[0] - a[0], b[1] - a[1]); } return Math.round(L / 50) * 50; }
  saveSetup() { try { localStorage.setItem('galeforce_setup_v1', JSON.stringify(this.setup)); } catch (e) { /* ignore */ } }
  lock(on) { this.locked = !!on; }
  show(id) { for (const s of document.querySelectorAll('.screen')) s.classList.toggle('on', s.id === 'scr-' + id); this.view = id; }
  $(id) { return document.getElementById(id); }
  note(html) { const d = document.createElement('div'); d.className = 'toast'; d.style.cssText = 'position:fixed;top:76px;left:50%;transform:translateX(-50%);z-index:90'; d.innerHTML = html; document.body.appendChild(d); setTimeout(() => d.remove(), 2200); }

  // ------------------------------------------------------------ 事件分发
  act(a, v, b) {
    const S = G.save, sp = this.setup;
    switch (a) {
      case 'view': return this.goto(v);
      case 'back': return this.backFromSettings();
      case 'mode': sp.mode = v; this.saveSetup(); this.renderMenu(); break;
      case 'track': sp.track = v; this.saveSetup(); this.renderMenu(); this.app.loadWorld(v).then(() => { if (this.view === 'menu') this.app.showPreview(S.car, S.paint[S.car] || G.carById(S.car).colors[0], G.skinById((S.skin && S.skin[S.car]) || 'stock')); }); break;
      case 'laps': sp.laps = +v; this.saveSetup(); this.renderMenu(); break;
      case 'diff': sp.diff = +v; this.saveSetup(); this.renderMenu(); break;
      case 'rivals': sp.rivals = +v; this.saveSetup(); this.renderMenu(); break;
      case 'cup': sp.cup = v; this.saveSetup(); this.renderMenu(); break;
      case 'start': return this.start();
      case 'car': this.gIdx = G.CARS.findIndex((c) => c.id === v); return this.renderGarage(true);
      case 'poster': return this.app.makePoster();
    case 'career': { const m = G.CAREER[+v]; if (!m || +v !== (G.save.career.done | 0)) return; this.app.startRace(Object.assign({}, m.race, { career: +v })); break; }
    case 'duel': { const dy = G.ensureDaily(); if (dy.duel >= 4) return; const TR = ['coast', 'city', 'canyon', 'snow']; this.app.startRace({ mode: 'quick', track: TR[dy.duel % 4], laps: 2, rivals: 1, diff: Math.min(4, 1 + dy.duel), duel: true }); break; }
    case 'taskclaim': { const t = G.ensureDaily().tasks.find((x) => x.id === v); if (t && t.prog >= t.target && !t.got) { t.got = 1; G.save.coins += t.reward; G.persist(); this.app.audio.chime(true); this.renderCareer(); } break; }
    case 'trans': { G.save.settings.trans = v; G.persist(); document.body.classList.toggle('manual', v === 'manual'); this.renderSettings(); break; }
    case 'assist': { G.save.settings.assist = +v; G.persist(); this.renderSettings(); break; }
    case 'abs': { G.save.settings.abs = G.save.settings.abs === false; G.persist(); this.renderSettings(); break; }
    case 'esp': { G.save.settings.esp = G.save.settings.esp === false; G.persist(); this.renderSettings(); break; }
    case 'car-step': this.gIdx = (this.gIdx + +v + G.CARS.length) % G.CARS.length; return this.renderGarage(true);
      case 'paint': { const d = G.CARS[this.gIdx]; S.paint[d.id] = +v; if (!S.skin) S.skin = {}; S.skin[d.id] = 'stock'; G.persist(); return this.renderGarage(true); }
      case 'upg': return this.buyUpgrade(v);
      case 'skin': return this.buySkin(v);
      case 'buy': return this.buyCar();
      case 'qc': S.settings.quality = v; G.persist(); this.app.resize(); this.afterSetting(true); break;
      case 'cam': S.settings.camera = +v; G.persist(); this.renderSettings(); break;
      case 'unit': S.settings.unit = v; G.persist(); this.renderSettings(); break;
      case 'shake': S.settings.shake = !S.settings.shake; G.persist(); this.renderSettings(); break;
      case 'reset': return this.resetSave(b);
      case 'pause': return this.pauseAct(v);
      case 'res': return this.resultAct(v);
    }
  }
  goto(v) {
    if (v === 'garage') { this.gIdx = G.CARS.findIndex((c) => c.id === G.save.car); this.show('garage'); this.renderGarage(true); }
    else if (v === 'career') { this.show('career'); this.renderCareer(); }
    else if (v === 'settings' || v === 'help') { if (this.view !== 'pause') this.backTo = this.view === 'result' ? 'menu' : this.view; this.show(v); if (v === 'settings') this.renderSettings(); }
    else if (v === 'menu') { this.app.toMenu(); }
  }

  key(e) {
    if (e.target && e.target.closest && e.target.closest('input')) return;
    const k = e.code, v = this.view;
    if (v === 'menu') {
      const n = G.MODES.length, cols = innerWidth > 1100 ? 3 : 2; let i = G.MODES.findIndex((m) => m.id === this.setup.mode);
      if (k === 'ArrowRight' || k === 'ArrowDown') i = (i + (k === 'ArrowRight' ? 1 : cols)) % n;
      else if (k === 'ArrowLeft' || k === 'ArrowUp') i = (i + n - (k === 'ArrowLeft' ? 1 : cols)) % n;
      else if (k === 'Enter' || k === 'Space') { e.preventDefault(); return this.start(); }
      else return;
      e.preventDefault(); this.setup.mode = G.MODES[i].id; this.saveSetup(); this.renderMenu();
    } else if (v === 'garage') {
      if (k === 'ArrowLeft') this.act('car-step', -1); else if (k === 'ArrowRight') this.act('car-step', 1);
      else if (k === 'Escape') this.goto('menu');
      else if (k === 'Enter') { const d = G.CARS[this.gIdx]; if (!G.save.owned[d.id]) this.buyCar(); else this.act('buy'); }
      else return;
      e.preventDefault();
    } else if (v === 'career') { if (k === 'Escape') { e.preventDefault(); this.goto('menu'); } }
    else if (v === 'settings' || v === 'help') { if (k === 'Escape') { e.preventDefault(); this.backFromSettings(); } }
    else if (v === 'result') { if (k === 'Enter') { e.preventDefault(); this.resultPrimary(); } }
  }

  // ------------------------------------------------------------ 主菜单
  record(m) {
    const S = G.save, t = this.setup.track;
    switch (m) {
      case 'quick': return '胜场 ' + S.stats.wins;
      case 'champ': return '★ ' + (S.stars || 0) + ' · 奖杯 ' + Object.values(S.cups).filter((c) => c.won).length + ' / ' + G.CUPS.length;
      case 'time': { const b = S.bestLap[t]; return b ? '最佳圈速 ' + fmtTime(b) : '暂无记录'; }
      case 'drift': return S.drift[t] ? '最高分 ' + fmtNum(S.drift[t]) : '暂无记录';
      case 'elim': return S.elim[t] ? '冠军 ' + S.elim[t] + ' 次' : '暂无记录';
      case 'rush': return S.rush[t] ? '最多检查点 ' + S.rush[t] : '暂无记录';
      case 'pursuit': return '逃脱 ' + Object.values(S.pursuit).reduce((a, b) => a + b, 0) + ' 次';
    }
    return '';
  }
  renderMenu() {
    const S = G.save, sp = this.setup;
    this.$('m-coins').textContent = fmtNum(S.coins);
    this.$('m-rank-t').textContent = G.rankInfo((S.rank || { pts: 0 }).pts).cur.name;
    const car = G.carById(S.car); this.$('m-car').textContent = '车库 · ' + car.name;
    this.$('modes').innerHTML = G.MODES.map((m, i) => '<button class="tile' + (m.id === sp.mode ? ' on' : '') + '" data-act="mode" data-v="' + m.id + '"><span class="no">0' + (i + 1) + '</span><div class="en">' + m.en + '</div><h3>' + m.name + '</h3><p>' + m.desc + '</p><span class="rec">' + this.record(m.id) + '</span></button>').join('');
    this.renderSetup();
  }
  renderSetup() {
    const S = G.save, sp = this.setup, m = sp.mode, tr = G.trackById(sp.track), html = [];
    const chip = (act, v, on, label, small, cls) => '<button class="chip ' + (cls || '') + (on ? ' on' : '') + '" data-act="' + act + '" data-v="' + v + '">' + label + (small ? '<small>' + small + '</small>' : '') + '</button>';
    const stars = (n) => '★'.repeat(n) + '☆'.repeat(4 - n);
    if (m === 'champ') {
      const won = S.stars || 0;   // 星数：锦标赛分站前三名得 3 / 2 / 1 星
      html.push('<div><h4>锦标赛 · 分站前三名得 3 / 2 / 1 星，攒星解锁（现有 ★ ' + won + '）</h4><div class="cups">' + G.CUPS.map((c) => {
        const st = S.cups[c.id] || {}, open = won >= c.need, on = sp.cup === c.id;
        const state = st.won ? '已夺冠' : st.stage > 0 ? '第 ' + (st.stage + 1) + ' / ' + c.races.length + ' 站' : open ? '可报名' : '需 ★ ' + c.need + ' 解锁';
        return '<button class="cup' + (on ? ' on' : '') + (open ? '' : ' lock') + '" data-act="cup" data-v="' + c.id + '"><span class="medal">' + (st.won ? '✓' : c.id.slice(1)) + '</span><span><b>' + c.name + '</b><small>' + c.races.length + ' 站 · ' + c.cars + ' 辆车 · 奖金 ' + fmtNum(c.reward) + '</small></span><span class="st">' + state + '</span></button>';
      }).join('') + '</div></div>');
      const cup = G.CUPS.find((c) => c.id === sp.cup), open = won >= cup.need;
      html.push('<div class="start-line"><div class="sum"><span>' + cup.races.map((r) => G.trackById(r).name).join(' → ') + '</span></div><button class="btn pri big" data-act="start"' + (open ? '' : ' disabled') + '>' + ((S.cups[cup.id] || {}).stage > 0 && !(S.cups[cup.id] || {}).won ? '继续锦标赛' : '开始锦标赛') + ' ▸</button></div>');
    } else {
      html.push('<div><h4>选择赛道</h4><div class="chips">' + G.TRACKS.map((t) => chip('track', t.id, t.id === sp.track, t.name, stars(t.diff) + ' · ' + G.BIOMES[t.biome].name + ' · 约 ' + this.estLen(t) + ' m', 'trk')).join('') + '</div></div>');
      if (m === 'quick' || m === 'elim') {
        if (m === 'quick') html.push('<div><h4>圈数</h4><div class="chips">' + [2, 3, 4, 5].map((n) => chip('laps', n, n === sp.laps, n + ' 圈')).join('') + '</div></div>');
        html.push('<div><h4>对手</h4><div class="chips">' + [3, 5, 7, 9].map((n) => chip('rivals', n, n === sp.rivals, n + ' 辆')).join('') + '</div>');
        html.push('<h4 style="margin-top:12px">对手强度</h4><div class="chips">' + G.DIFFS.map((d, i) => chip('diff', i, i === sp.diff, d.name)).join('') + '</div></div>');
      }
      const info = { time: ['计时赛', '独自跑 3 圈，与自己的幽灵车竞速，冲击金牌圈速'], drift: ['漂移赛', '限时 90 秒，甩尾得分，连击越长倍率越高'], rush: ['检查点', '在车流中穿梭，每过一个检查点续 9 秒'], pursuit: ['追缉', '甩开警车围堵 70 秒即算逃脱，被贴身会累积通缉热度'] }[m] || ['快速比赛', '自选赛道、圈数与对手，跑完 ' + sp.laps + ' 圈按名次发奖'];
      html.push('<div><h4>' + info[0] + '</h4><p style="color:var(--dim);font-size:13px;line-height:1.6">' + tr.desc + '。' + info[1] + '。</p></div>');
      html.push('<div class="start-line"><div class="sum"><span>' + tr.name + ' · 约 ' + this.estLen(tr) + ' m</span><span>' + tr.en + '</span></div><button class="btn pri big" data-act="start">开始比赛 ▸</button></div>');
    }
    const foot = html.filter((x) => x.indexOf('start-line') >= 0).join('');
    this.$('setup').innerHTML = '<div class="setup-body">' + html.filter((x) => x.indexOf('start-line') < 0).join('') + '</div>' + foot;
  }
  start() {
    const sp = this.setup, base = { track: sp.track, diff: sp.diff };
    const o = { quick: Object.assign({ mode: 'quick', laps: sp.laps, rivals: sp.rivals }, base), elim: Object.assign({ mode: 'elim', laps: 99, rivals: sp.rivals }, base),
      time: { mode: 'time', track: sp.track, laps: 3 }, drift: { mode: 'drift', track: sp.track, duration: 90 },
      rush: { mode: 'rush', track: sp.track, duration: 30, rivals: 11 }, pursuit: { mode: 'pursuit', track: sp.track, survive: 70, rivals: 3 } }[sp.mode];
    if (o) this.app.startRace(o); else this.champStart();
  }

  // ------------------------------------------------------------ 锦标赛
  champStart() {
    const cup = G.CUPS.find((c) => c.id === this.setup.cup), S = G.save;
    let st = S.cups[cup.id];
    if (!st || st.won || st.stage >= cup.races.length) { st = S.cups[cup.id] = { stage: 0, pts: {}, won: false }; }
    this.champ = cup; G.persist();
    this.app.startRace({ mode: 'champ', track: cup.races[st.stage], laps: cup.laps, rivals: cup.cars - 1, diff: cup.diff });
  }
  champAfterRace(result, race) {
    const cup = this.champ, S = G.save, st = S.cups[cup.id];
    for (const c of race.order) { const p = G.POINTS[c.rank - 1] || 0; st.pts[c.name] = (st.pts[c.name] || 0) + p; }
    if (result.pos <= 3) { S.stars = (S.stars || 0) + (4 - result.pos); result.lines.push(['分站前三 · 星 +' + (4 - result.pos), 0]); }
    st.stage++;
    st.final = st.stage >= cup.races.length;
    if (st.final) {
      const best = Object.entries(st.pts).sort((a, b) => b[1] - a[1]);
      st.won = best[0][0] === '你'; st.rewarded = true;
      if (st.won) { S.coins += cup.reward; }
    }
    G.persist();
  }

  // ------------------------------------------------------------ 车库
  renderGarage(preview) {
    const S = G.save, list = G.CARS, d = list[this.gIdx];
    this.$('g-coins').textContent = fmtNum(S.coins);
    this.$('carlist').innerHTML = list.map((c, i) => '<button class="crow' + (i === this.gIdx ? ' on' : '') + '" data-act="car" data-v="' + c.id + '"><span class="sw" style="background:' + hexCss(S.paint[c.id] || c.colors[0]) + '"></span><span><b>' + c.name + '</b><small>' + c.cls + '</small></span><span class="pr' + (S.owned[c.id] ? ' own' : '') + '">' + (S.owned[c.id] ? '已拥有' : fmtNum(c.price)) + '</span></button>').join('');
    this.$('gp-name').textContent = d.name; this.$('gp-en').textContent = d.en;
    const paint = S.paint[d.id] || d.colors[0], owned = !!S.owned[d.id], u = S.upg[d.id] || {};
    const bar = (label, v) => '<div class="stat"><span>' + label + '</span><span class="tk"><i style="width:' + Math.min(100, v * 10) + '%"></i></span><b>' + v.toFixed(1) + '</b></div>';
    // 实际性能（含改装）→ 相对基础属性换算成 0–10 的展示值
    const st2 = G.carStats(d.id), baseSt = G.raceStats(d);
    const show = (cur, base, k) => d.stats[k] * cur / base;
    let h = '<div class="sect"><h4>性能（含改装）</h4>' + bar('极速', show(st2.vmax, baseSt.vmax, 'spd')) + bar('加速', show(st2.acc, baseSt.acc, 'acc')) + bar('操控', show(st2.grip, baseSt.grip, 'han')) + bar('氮气', show(st2.nitroPow, baseSt.nitroPow, 'nit')) + '</div>';
    // 皮肤列表
    const curSkin = (S.skin && S.skin[d.id]) || 'stock';
    h += '<div class="sect"><h4>豪车皮肤</h4><div class="chips skins">' + G.SKINS.map((k) => {
      const own = !!((S.skins || {})[k.id]), on = curSkin === k.id;
      const sw = k.paint != null ? hexCss(k.paint) : hexCss(paint), ac = k.accent != null ? hexCss(k.accent) : '#333';
      return '<button class="chip skin' + (on ? ' on' : '') + '" data-act="skin" data-v="' + k.id + '"><i style="background:linear-gradient(135deg,' + sw + ' 55%,' + ac + ' 55%)"></i>' + k.name + '<small>' + (on ? '使用中' : own ? '已拥有' : fmtNum(k.price)) + '</small></button>';
    }).join('') + '</div></div>';
    // 原厂颜色（仅原厂漆皮肤可见效果）
    if (curSkin === 'stock') h += '<div class="sect"><h4>原厂车漆</h4><div class="paints">' + d.colors.map((c) => '<button class="paint' + (c === paint ? ' on' : '') + '" style="background:' + hexCss(c) + '" data-act="paint" data-v="' + c + '" aria-label="' + hexCss(c) + '"></button>').join('') + '</div></div>';
    // 五类改装
    h += '<div class="sect"><h4>改装升级（每项 5 级）</h4>' + G.UPGRADES.map((up) => {
      const lv = u[up.id] || 0, cost = G.upgCost(lv, up.id), full = lv >= G.UPG_MAX;
      return '<div class="upg"><span>' + up.name + '</span><span class="pips">' + [0, 1, 2, 3, 4].map((i) => '<i class="' + (i < lv ? 'on' : '') + '"></i>').join('') + '</span><small>' + up.desc + '</small><button class="btn" data-act="upg" data-v="' + up.id + '"' + (!owned || full || S.coins < cost ? ' disabled' : '') + '>' + (full ? '已满级' : fmtNum(cost)) + '</button></div>';
    }).join('') + '</div>';
    h += '<button class="btn pri big act" data-act="buy">' + (owned ? (S.car === d.id ? '当前座驾' : '选用这辆车') : '购买 · ' + fmtNum(d.price)) + '</button>';
    this.$('garage-side').innerHTML = h;
    if (preview) this.app.showPreview(d.id, paint, G.skinById(curSkin));
  }
  buyCar() {
    const S = G.save, d = G.CARS[this.gIdx];
    if (!S.owned[d.id]) {
      if (S.coins < d.price) return this.note('金币不足，去赢几场比赛吧');
      S.coins -= d.price; S.owned[d.id] = true; this.app.audio.confirm(); this.note('已购入 <b>' + d.name + '</b>');
    }
    S.car = d.id; G.persist(); this.app.audio.confirm(); this.renderGarage(false);
  }
  buyUpgrade(k) {
    const S = G.save, d = G.CARS[this.gIdx], u = S.upg[d.id] || (S.upg[d.id] = {}), lv = u[k] || 0, cost = G.upgCost(lv, k);
    if (!S.owned[d.id] || lv >= G.UPG_MAX || S.coins < cost) return;
    S.coins -= cost; u[k] = lv + 1; G.persist(); this.app.audio.confirm(); this.note(d.name + ' · ' + G.upgById(k).name + ' 升到 Lv.' + (lv + 1)); this.renderGarage(false);
  }
  buySkin(id) {
    const S = G.save, d = G.CARS[this.gIdx], k = G.skinById(id);
    if (!S.skins) S.skins = { stock: true };
    if (!S.skin) S.skin = {};
    if (S.skin[d.id] === id) return;
    if (!S.skins[id]) {
      if (S.coins < k.price) return this.note('金币不足，去赢几场比赛吧');
      S.coins -= k.price; S.skins[id] = true; this.note('已解锁皮肤 <b>' + k.name + '</b>');
    }
    S.skin[d.id] = id; G.persist(); this.app.audio.confirm(); this.renderGarage(true);
  }

  // ------------------------------------------------------------ 车手之路（生涯 / 每日任务 / 段位）
  renderCareer() {
    const S = G.save; S.rank = S.rank || { pts: 0 }; S.career = S.career || { done: 0 };
    const dy = G.ensureDaily(), rk = G.rankInfo(S.rank.pts);
    this.$('c-rank').textContent = rk.cur.name + ' · ' + S.rank.pts + ' 分';
    this.$('c-coins').textContent = fmtNum(S.coins);
    this.$('career-rank').innerHTML = '<div class="kicker" style="font-size:11px;letter-spacing:.32em;color:var(--cy)">段位 RANK</div><h3 style="color:' + rk.cur.c + '">' + rk.cur.name + '</h3><div style="font-size:13px;color:var(--dim)">排位分 ' + fmtNum(S.rank.pts) + (rk.next ? ' · 距离「' + rk.next.name + '」还差 ' + fmtNum(rk.need) + ' 分' : ' · 已到顶') + '</div><div class="rb"><i style="width:' + Math.round(rk.got * 100) + '%"></i></div><div style="font-size:12px;color:var(--dim);line-height:1.7">快速比赛 / 锦标赛 / 淘汰赛按名次加减排位分；计时赛、漂移赛也能拿到少量分数。</div>';
    let th = '<div class="kicker" style="font-size:11px;letter-spacing:.32em;color:var(--cy)">每日任务 DAILY · ' + dy.d + '</div>';
    for (const t of dy.tasks) {
      const done = t.prog >= t.target, pct = Math.round(clamp01(t.prog / t.target) * 100);
      th += '<div class="trow"><span style="min-width:118px">' + t.name + '</span><span class="bar2"><i style="width:' + pct + '%"></i></span><span style="min-width:66px;text-align:right;color:var(--dim)">' + Math.min(t.prog, t.target) + '/' + t.target + '</span>' + (t.got ? '<span style="color:var(--lm);min-width:62px;text-align:right">已领取</span>' : done ? '<button class="btn pri" data-act="taskclaim" data-v="' + t.id + '" style="min-width:62px">领取 +' + t.reward + '</button>' : '<span style="color:var(--gd);min-width:62px;text-align:right">+' + t.reward + '</span>') + '</div>';
    }
    th += '<div class="trow"><span style="flex:1">今日对决（1v1，每天 4 场）<small style="color:var(--dim);margin-left:6px">' + dy.duel + '/4</small></span>' + (dy.duel >= 4 ? '<span style="color:var(--lm)">今日已打完</span>' : '<button class="btn pri" data-act="duel">开始对决 ▸</button>') + '</div>';
    this.$('career-tasks').innerHTML = th;
    let lh = '<div class="kicker" style="font-size:11px;letter-spacing:.32em;color:var(--cy)">生涯 CAREER · ' + Math.min(S.career.done, G.CAREER.length) + '/' + G.CAREER.length + '</div>';
    G.CAREER.forEach((m, i) => {
      const done = i < S.career.done, cur = i === S.career.done, lock = i > S.career.done;
      const tr = G.trackById(m.race.track), mode = G.MODES.find((x) => x.id === m.race.mode);
      lh += '<button class="mrow' + (cur ? ' on' : '') + (done ? ' done' : '') + (lock ? ' lock' : '') + '" data-act="career" data-v="' + i + '"' + (lock ? ' disabled' : '') + '><span class="no">' + (done ? '✓' : ('0' + (i + 1)).slice(-2)) + '</span><span class="tx"><b>' + m.name + '</b><small>' + (mode ? mode.name : '') + ' · ' + (tr ? tr.name : '') + ' · 目标：' + G.careerGoalText(m.goal) + (m.tip ? ' · ' + m.tip : '') + '</small></span><span class="rw">' + (done ? '已完成' : '+' + fmtNum(m.reward)) + '</span></button>';
    });
    this.$('career-list').innerHTML = lh;
  }

  // ------------------------------------------------------------ 设置
  renderSettings() {
    const S = G.save.settings;
    const chip = (act, v, on, label) => '<button class="chip' + (on ? ' on' : '') + '" data-act="' + act + '" data-v="' + v + '">' + label + '</button>';
    this.$('s-quality').innerHTML = [['auto', '自动'], ['low', '低'], ['medium', '中'], ['high', '高'], ['ultra', '极致']].map(([v, n]) => chip('qc', v, S.quality === v, n)).join('');
    this.$('s-trans').innerHTML = [['auto', '自动'], ['manual', '手动 E/Q']].map(([v, n]) => chip('trans', v, (S.trans || 'auto') === v, n)).join('');
    this.$('s-assist').innerHTML = [['0', '关闭'], ['1', '标准'], ['2', '强']].map(([v, n]) => chip('assist', v, (S.assist | 0) === +v, n)).join('');
    this.$('s-abs').classList.toggle('on', S.abs !== false);
    this.$('s-esp').classList.toggle('on', S.esp !== false);
    this.$('s-camera').innerHTML = ['近追', '远追', '车头'].map((n, i) => chip('cam', i, (S.camera | 0) === i, n)).join('');
    this.$('s-unit').innerHTML = [['kmh', 'km/h'], ['mph', 'mph']].map(([v, n]) => chip('unit', v, S.unit === v, n)).join('');
    this.$('s-shake').classList.toggle('on', !!S.shake);
    for (const k of ['master', 'music', 'sfx']) { const el = this.$('s-' + k); el.value = S[k]; el.nextElementSibling.textContent = Math.round(S[k] * 100); }
    const s = G.save.stats;
    this.$('s-prog').textContent = '比赛 ' + s.races + ' 场 · 胜 ' + s.wins + ' 场 · 里程 ' + Math.round(s.dist) + ' km · 车辆 ' + Object.keys(G.save.owned).length + '/' + G.CARS.length;
    const rb = this.$('s-reset'); rb.textContent = '重置存档'; rb.dataset.arm = '';
  }
  afterSetting(rebuild) {
    if (rebuild) this.app.loadWorld(this.app.worldTrack).then(() => { if (this.app.state === 'menu') this.app.showPreview(G.save.car, G.save.paint[G.save.car] || G.carById(G.save.car).colors[0], G.skinById((G.save.skin && G.save.skin[G.save.car]) || 'stock')); });
  }
  bindSettings() {
    for (const k of ['master', 'music', 'sfx']) {
      const el = this.$('s-' + k);
      el.addEventListener('input', () => { G.save.settings[k] = +el.value; el.nextElementSibling.textContent = Math.round(el.value * 100); this.app.audio.applyVolume(); });
      el.addEventListener('change', () => G.persist());
    }
  }
  resetSave(b) {
    if (!b.dataset.arm) { b.dataset.arm = '1'; b.textContent = '再点一次确认清空'; setTimeout(() => { b.textContent = '重置存档'; b.dataset.arm = ''; }, 2500); return; }
    const q = G.save.settings.quality; G.resetSave(); G.save.settings.quality = q; G.persist();
    document.body.classList.toggle('manual', G.save.settings.trans === 'manual');
    this.app.audio.confirm(); this.note('存档已重置'); this.renderSettings();
  }
  backFromSettings() {
    if (this.backTo === 'pause') { this.show('pause'); }
    else this.goto(this.backTo || 'menu');
  }

  // ------------------------------------------------------------ 暂停 / 结算 / 积分榜
  pauseAct(v) {
    if (v === 'resume') this.app.pause(false);
    else if (v === 'restart') this.app.restart();
    else if (v === 'settings') { this.backTo = 'pause'; this.show('settings'); this.renderSettings(); }
    else if (v === 'quit') this.app.quitToMenu();
  }
  showResult(r, race) {
    let btns = '';
    if (r.champ) {
      this.champAfterRace(r, race);
      btns = '<button class="btn pri big" data-act="res" data-v="standings">查看积分榜 ▸</button>';
    } else btns = '<button class="btn pri big" data-act="res" data-v="retry">再来一次</button>';
    btns += '<button class="btn big" data-act="res" data-v="menu">返回菜单</button>';
    this.$('r-kicker').textContent = (race.world.def.name + ' · ' + G.MODES.find((m) => m.id === race.mode).name);
    this.$('r-title').textContent = r.title;
    const best = G.save.bestLap[race.world.def.id];
    const cells = [];
    if (r.pos && race.mode !== 'rush' && race.mode !== 'pursuit') cells.push(['名次', 'P' + r.pos]);
    if (r.bestLap) cells.push(['最快圈速', fmtTime(r.bestLap)]);
    if (r.time && race.laps < 90) cells.push(['总用时', fmtTime(r.time)]);
    if (race.mode === 'drift') cells.push(['漂移得分', fmtNum(race.score)]);
    if (race.mode === 'rush') cells.push(['检查点', String(race.cpCount)]);
    if (race.mode === 'pursuit') cells.push(['通缉热度', Math.round(race.bounty) + '']);
    cells.push(['金币', '+' + fmtNum(r.coins)]);
    this.$('r-grid').innerHTML = cells.map(([a, b]) => '<div><small>' + a + '</small><b>' + b + '</b></div>').join('');
    this.$('r-lines').innerHTML = (r.lines || []).filter((l) => l[1] > 0).map((l) => '<div>' + l[0] + '<span>+' + fmtNum(l[1]) + '</span></div>').join('') + (r.rankDelta != null ? '<div>排位分<span style="color:var(--fg)">' + (r.rankDelta >= 0 ? '+' : '') + r.rankDelta + ' · ' + G.rankInfo((G.save.rank || { pts: 0 }).pts).cur.name + '</span></div>' : '') + (r.careerMsg ? '<div style="color:var(--cy)">' + r.careerMsg + '</div>' : '') + (r.duelMsg ? '<div style="color:var(--cy)">' + r.duelMsg + '</div>' : '') + (r.taskMsg ? '<div style="color:var(--gd);font-size:12px">' + r.taskMsg + '</div>' : '') + '<div>当前金币<span style="color:var(--fg)">' + fmtNum(G.save.coins) + '</span></div>';
    this.$('r-laps').innerHTML = r.laps && r.laps.length ? '单圈：' + r.laps.map((t, i) => (t === Math.min(...r.laps) ? '<b>' + fmtTime(t) + '</b>' : fmtTime(t)).replace(/^/, '<span style="opacity:.55">' + (i + 1) + '</span> ')).join(' · ') + (best ? '　赛道纪录 ' + fmtTime(best) : '') : '';
    this.$('r-btns').innerHTML = btns;
    this.show('result');
    this.app.hud.show(false);
    this.app.audio.startMusic('menu');
  }
  resultPrimary() { const b = this.$('r-btns').querySelector('[data-act="res"]'); if (b) b.click(); }
  resultAct(v) {
    if (v === 'retry') this.app.restart();
    else if (v === 'menu') this.app.quitToMenu();
    else if (v === 'standings') this.showStandings();
    else if (v === 'next') this.champStart();
  }
  showStandings() {
    const cup = this.champ, st = G.save.cups[cup.id];
    const rows = Object.entries(st.pts).sort((a, b) => b[1] - a[1]);
    this.$('st-title').textContent = cup.name + ' · 积分榜';
    this.$('st-kicker').textContent = st.final ? '最终结果' : '第 ' + st.stage + ' / ' + cup.races.length + ' 站结束';
    this.$('st-table').innerHTML = '<tr><th>#</th><th>车手</th><th>积分</th></tr>' + rows.map(([n, p], i) => '<tr class="' + (n === '你' ? 'me' : '') + '"><td>' + (i + 1) + '</td><td>' + n + '</td><td class="num">' + p + '</td></tr>').join('');
    let btns, note = '';
    if (st.final) {
      if (st.won) { note = '<p style="margin-top:12px;color:var(--gd)">你赢得了 <b>' + cup.name + '</b>，奖金 <b>' + fmtNum(cup.reward) + '</b> 已入账。</p>'; btns = '<button class="btn pri big" data-act="res" data-v="menu">返回菜单 ▸</button>'; }
      else { note = '<p style="margin-top:12px;color:var(--dim)">本局冠军是 <b>' + rows[0][0] + '</b>。再战一届吧。</p>'; btns = '<button class="btn pri big" data-act="res" data-v="next">再战一届</button><button class="btn big" data-act="res" data-v="menu">返回菜单</button>'; }
    } else btns = '<button class="btn pri big" data-act="res" data-v="next">下一站 · ' + G.trackById(cup.races[st.stage]).name + ' ▸</button><button class="btn big" data-act="res" data-v="menu">返回菜单</button>';
    this.$('st-btns').innerHTML = btns + note;
    this.show('standings');
  }
};
