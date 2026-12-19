// ============================================================================
// 11_hud.js �?比赛�?��显示：�?�度�?/ �?�� / 圈�??/ 名�? / 小地�?/ 提示
// ============================================================================
'use strict';

G.HUD = class {
  constructor() {
    const $ = (id) => document.getElementById(id);
    this.el = { hud: $('hud'), pos: $('h-pos'), posN: $('h-pos-n'), lap: $('h-lap'), lapN: $('h-lap-n'), blkLap: $('blk-lap'), blkPos: $('blk-pos'),
      blkExtra: $('blk-extra'), extra: $('h-extra'), extraL: $('h-extra-l'), cur: $('h-cur'), last: $('h-last'), best: $('h-best'),
      spd: $('h-spd'), unit: $('h-unit'), gear: $('h-gear'), gSpeed: $('g-speed'), gNitro: $('g-nitro'), gRpm: $('g-rpm'),
      msg: $('center-msg'), toasts: $('toasts'), drift: $('drift-box'), dScore: $('d-score'), dMult: $('d-mult'), wrong: $('wrong'), vig: $('vig'), flash: $('flash'),
      map: $('minimap'), stand: $('standings') };
    this.el.map.getContext('2d').scale(2, 2);
    this.cache = {}; this.mapBase = null; this.standT = 0; this.extraMode = '';
  }
  show(on) { this.el.hud.classList.toggle('hidden', !on); if (on) this.cache = {}; }
  set(key, el, val) { if (this.cache[key] === val) return; this.cache[key] = val; el.textContent = val; }
  fmtT(ms) { return fmtTime(ms); }

  // 按玩法配�?HUD 区块
  setup(race) {
    const e = this.el, m = race.mode, solo = m === 'time' || m === 'drift';
    e.blkLap.classList.toggle('hidden', !race.laps || m === 'elim');
    e.blkPos.classList.toggle('hidden', m === 'rush' || m === 'pursuit');
    e.blkExtra.classList.remove('hidden');
    this.extraMode = m;
    e.extraL.textContent = { rush: '剩余时间', pursuit: '逃脱倒计时', elim: '淘汰倒计时', drift: '剩余时间' }[m] || '比赛用时';
    if (m === 'time') { e.blkExtra.classList.add('hidden'); }
    e.hud.querySelector('.hud-tr').classList.toggle('hidden', !(race.laps > 0 || m === 'time'));
    e.stand.classList.toggle('hidden', m === 'rush' || m === 'pursuit' || solo);
    this.buildMap(race.world);
  }

  // 小地图底图（每个赛道�?���?次）
  buildMap(world) {
    const tr = world.track, S = 168, pad = 12, c = document.createElement('canvas');
    c.width = c.height = S * 2; const g = c.getContext('2d'); g.scale(2, 2);
    const w = tr.bbox.maxX - tr.bbox.minX, h = tr.bbox.maxZ - tr.bbox.minZ, k = (S - pad * 2) / Math.max(w, h);
    this.mapFn = (x, z) => [pad + (x - tr.bbox.minX) * k + ((S - pad * 2) - w * k) / 2, pad + (z - tr.bbox.minZ) * k + ((S - pad * 2) - h * k) / 2];
    g.beginPath();
    for (let i = 0; i <= tr.n; i += 3) { const p = this.mapFn(tr.x[i % tr.n], tr.z[i % tr.n]); if (i === 0) g.moveTo(p[0], p[1]); else g.lineTo(p[0], p[1]); }
    g.lineJoin = 'round'; g.strokeStyle = 'rgba(0,0,0,.75)'; g.lineWidth = 9; g.stroke();
    g.strokeStyle = 'rgba(255,255,255,.5)'; g.lineWidth = 5; g.stroke();
    g.strokeStyle = 'rgba(255,255,255,.16)'; g.lineWidth = 1.5; g.stroke();
    const s0 = this.mapFn(tr.x[0], tr.z[0]);
    g.fillStyle = '#fff'; g.fillRect(s0[0] - 3, s0[1] - 3, 6, 6);
    this.mapBase = c;
  }

  update(race, P, dt) {
    const e = this.el, S = G.save.settings, mph = S.unit === 'mph', mult = mph ? 2.237 : 3.6;
    const kmh = Math.abs(P.vF) * 3.6;
    const spd = Math.round(Math.abs(P.vF) * mult);
    this.set('spd', e.spd, String(spd));
    this.set('unit', e.unit, mph ? 'MPH' : 'KM/H');
    const gear = P.gear || 1;
    this.set('gear', e.gear, (P.vF < -0.5 || gear <= 0) ? 'R' : String(gear));
    const frac = clamp01(Math.abs(P.vF) / (P.st.vmax * 1.32));
    const off = 396 * (1 - frac);
    if (Math.abs((this.cache.off || 0) - off) > 0.6) { this.cache.off = off; e.gSpeed.style.strokeDashoffset = off.toFixed(0); }
    e.gSpeed.style.stroke = frac > 0.93 ? '#ffd60a' : '';
    const nit = 156 * (1 - P.nitro); if (Math.abs((this.cache.nit || 0) - nit) > 0.6) { this.cache.nit = nit; e.gNitro.style.strokeDashoffset = nit.toFixed(0); e.gNitro.style.opacity = P.nitro > 0.02 ? 1 : 0.25; }
    const rpm = P.rpmN != null ? clamp(P.rpmN, 0.05, 1) : 0.2;
    const ro = 156 * (1 - clamp01(rpm, 0.05, 1)); if (Math.abs((this.cache.rpm || 0) - ro) > 0.8) { this.cache.rpm = ro; e.gRpm.style.strokeDashoffset = ro.toFixed(0); }
    e.vig.style.opacity = P.boosting ? 0.9 : 0;
    // 高�??/ �?��速度线（Canvas 叠加�?
    const sf = e.sfx || (e.sfx = document.getElementById('speedfx')), sp2 = Math.abs(P.vF);
    const inten = clamp((sp2 - 38) / 34, 0, 1) * 0.55 + (P.boosting ? 0.55 : 0);
    if (inten > 0.04) {
      if (!this.sfCtx) { this.sfCtx = sf.getContext('2d'); addEventListener('resize', () => { this.sfW = 0; }); }
      const W2 = sf.clientWidth || 1280, H2 = sf.clientHeight || 720;
      if (this.sfW !== W2 || this.sfH !== H2) { this.sfW = W2; this.sfH = H2; sf.width = W2; sf.height = H2; }
      const g = this.sfCtx; g.clearRect(0, 0, W2, H2);
      const cx2 = W2 / 2, cy2 = H2 / 2, R2 = Math.hypot(cx2, cy2), N2 = Math.round(26 + inten * 40);
      g.lineCap = 'round';
      for (let k = 0; k < N2; k++) {
        const a = Math.random() * TAU, r0 = R2 * (0.52 + Math.random() * 0.3), r1 = r0 + R2 * (0.08 + Math.random() * 0.22 * inten);
        g.strokeStyle = P.boosting && Math.random() < 0.5 ? 'rgba(140,235,255,' + (0.10 + Math.random() * 0.28 * inten).toFixed(2) + ')' : 'rgba(255,255,255,' + (0.05 + Math.random() * 0.22 * inten).toFixed(2) + ')';
        g.lineWidth = 1 + Math.random() * 2.2;
        g.beginPath(); g.moveTo(cx2 + Math.cos(a) * r0, cy2 + Math.sin(a) * r0); g.lineTo(cx2 + Math.cos(a) * r1, cy2 + Math.sin(a) * r1); g.stroke();
      }
      sf.style.opacity = 1;
      if (!this.sfClear) { this.sfClear = true; }
      this.sfOn = true;
    } else if (this.sfOn) { this.sfOn = false; sf.style.opacity = 0; }

    if (race.laps) {
      this.set('pos', e.pos, String(P.rank || 1)); this.set('posN', e.posN, '/' + race.cars.filter((c) => !c.t.out).length);
      this.set('lap', e.lap, String(Math.min(race.laps, Math.max(1, P.t.lap)))); this.set('lapN', e.lapN, '/' + race.laps);
      const best = G.save.bestLap[race.world.def.id];
      this.set('cur', e.cur, P.t.lap > 0 && !P.t.finished ? fmtTime(race.time - P.t.lapStart) : '--:--.---');
      this.set('last', e.last, fmtTime(P.t.lastLap || null));
      const bb = P.t.bestLap || best;
      this.set('best', e.best, bb ? fmtTime(bb) : '--:--.---');
    }
    // 玩法专属信息
    if (this.extraMode !== 'time') {
      let txt = '';
      if (this.extraMode === 'rush' || this.extraMode === 'pursuit' || this.extraMode === 'drift') txt = race.timer < 0 ? '0:00' : Math.floor(race.timer / 60) + ':' + String(Math.floor(race.timer % 60)).padStart(2, '0');
      else if (this.extraMode === 'elim') txt = Math.max(0, race.elimT).toFixed(1);
      else txt = fmtTime(race.time);
      this.set('extra', e.extra, txt);
      e.blkExtra.classList.toggle('alert', (this.extraMode === 'rush' || this.extraMode === 'pursuit') && race.timer < 8);
      if (this.extraMode === 'pursuit') { e.extra.style.color = race.busted > 0.6 ? '#ff3b5c' : ''; e.extraL.textContent = '逃脱倒计时 · 通缉 ' + Math.round(race.busted * 100) + '%'; }
    }
    // 漂移计分
    if (this.extraMode === 'drift') {
      e.drift.classList.toggle('on', race.chain > 5);
      if (race.chain > 5) { this.set('dScore', e.dScore, fmtNum(race.score + race.chain * race.mult)); this.set('dMult', e.dMult, '×' + race.mult.toFixed(1)); }
    } else e.drift.classList.remove('on');
    e.wrong.classList.toggle('hidden', !race.wrongWay);
    // 名�?列表（每 0.25 秒刷新）
    this.standT -= dt;
    if (this.standT <= 0 && race.order && !e.stand.classList.contains('hidden')) {
      this.standT = 0.25;
      const lead = race.order[0], html = [];
      race.order.slice(0, 6).forEach((c, k) => {
        let gap = '';
        if (k > 0) gap = c.t.finished ? fmtTime(c.t.finishTime) : '+' + Math.round(lead.t.dist - c.t.dist) + 'm';
        html.push('<div class="' + (c.player ? 'me' : '') + '"><em>' + (k + 1) + '</em>' + c.name + '<u>' + gap + '</u></div>');
      });
      if (e.stand.innerHTML !== html.join('')) e.stand.innerHTML = html.join('');
    }
    this.drawMap(race, P);
  }

  drawMap(race, P) {
    const g = this.el.map.getContext('2d');
    g.clearRect(0, 0, 168, 168);
    if (this.mapBase) g.drawImage(this.mapBase, 0, 0, 168, 168);
    for (const c of race.cars) {
      if (c.player || (c.t.out && c.t.outT > 0.6)) continue;
      const p = this.mapFn(c.x, c.z);
      g.beginPath(); g.arc(p[0], p[1], c.role === 'cop' ? 3.4 : 2.6, 0, TAU);
      g.fillStyle = c.role === 'cop' ? (Math.sin(performance.now() * 0.012) > 0 ? '#ff3b5c' : '#4a8cff') : c.role === 'traffic' ? '#ffd60a' : 'rgba(255,255,255,.85)';
      g.fill();
    }
    const p = this.mapFn(P.x, P.z);
    g.save(); g.translate(p[0], p[1]); g.rotate(Math.atan2(Math.sin(P.h), Math.cos(P.h)));
    g.beginPath(); g.moveTo(0, -6); g.lineTo(4.4, 5); g.lineTo(0, 2.6); g.lineTo(-4.4, 5); g.closePath();
    g.fillStyle = '#35e0ff'; g.shadowColor = '#35e0ff'; g.shadowBlur = 8; g.fill(); g.restore();
  }

  message(big, sub, red) {
    const e = this.el.msg;
    e.innerHTML = '<div class="big">' + big + '</div>' + (sub ? '<div class="sub' + (red ? ' red' : '') + '">' + sub + '</div>' : '');
    e.style.animation = 'none'; void e.offsetWidth; e.style.animation = 'pop .95s ease-out forwards';
  }
  toast(html, cls, ms) {
    const d = document.createElement('div'); d.className = 'toast ' + (cls || ''); d.innerHTML = html;
    this.el.toasts.appendChild(d); setTimeout(() => d.remove(), ms || 2250);
    while (this.el.toasts.children.length > 3) this.el.toasts.firstChild.remove();
  }
  flash(a) { const f = this.el.flash; f.style.transition = 'none'; f.style.opacity = a; void f.offsetWidth; f.style.transition = 'opacity .35s'; f.style.opacity = 0; }
  clear() { this.el.msg.innerHTML = ''; this.el.toasts.innerHTML = ''; this.el.drift.classList.remove('on'); this.el.vig.style.opacity = 0; if (this.el.sfx) this.el.sfx.style.opacity = 0; this.sfOn = false; }
};

