// ============================================================================
// 10_race.js — 赛事：发车 / 圈数与检查点 / AI 车手 / 车辆碰撞 / 7 种玩法规则
// ============================================================================
'use strict';

const RIVAL_NAMES = ['凯子', '小陆', 'Vera', '老周', 'Nico', '林夕', 'Duke', '苏打', 'Rex', '桃子', 'Kira', '阿蛮'];
const ZERO_INP = { throttle: 0, brake: 0, steer: 0, hand: 0, nitro: 0 };

// 不含改装的基础性能
G.raceStats = function (def) {
  const c = def.stats;
  return {
    vmax: 50 + c.spd * 4.2, acc: 5.5 + c.acc * 0.75, grip: 11 + c.han * 0.8,
    nitroPow: 9 + c.nit * 0.5, nitroDur: 2.2 + c.nit * 0.25, mass: def.mass || 1200, offroad: def.offroad || 0.6,
  };
};

G.Race = class {
  // o: { mode, laps, rivals, diff, duration, survive, seed }
  constructor(world, o) {
    this.world = world; this.o = o; this.mode = o.mode; this.tr = world.track;
    this.time = 0; this.phase = 'count'; this.count = o.skipCount ? 0.01 : 3.9; this.light = 0;
    this.cars = []; this.onEvent = null; this.result = null; this.over = false;
    this.player = null; this.ghost = null; this.contact = 0; this.nearMiss = 0;
    this.laps = o.laps || 0; this.timer = o.duration || 0; this.score = 0; this.chain = 0; this.mult = 1;
    this.busted = 0; this.elimT = 25; this.cpNext = 0; this.cpCount = 0; this.bounty = 0;
    this.slowmo = 0; this.rec = []; this.recT = 0; this.alive = 0; this.wrongWay = false; this.wrongT = 0;
    this.setup(o.seed || 1);
  }

  setup(seed) {
    const tr = this.tr, L = tr.length, hw = tr.hw, rnd = mulberry32(seed), o = this.o;
    const pdef = G.carById(G.save.car), upg = G.save.upg[pdef.id] || {};
    const pst = G.applyUpgrades(G.raceStats(pdef), upg);
    const pskin = G.skinById((G.save.skin && G.save.skin[pdef.id]) || 'stock');
    const add = (def, paint, st, role, name, skin) => {
      const car = new G.Vehicle(this.world, def, paint, st, skin);
      car.role = role; car.name = name; car.player = role === 'player';
      car.t = { lap: 0, gate: 0, dist: 0, s: 0, lapStart: 0, lastLap: 0, bestLap: 0, laps: [], finished: false, finishTime: 0, out: false, outT: 0, passed: false };
      car.ai = { skill: 1, avoid: 0, stuck: 0, wrong: 0, nitroT: 0, wait: rnd() * 2, profile: null, slow: 1 };
      this.world.scene.add(car.vis.root);
      this.cars.push(car);
      return car;
    };
    const rival = (k, role) => {
      const def = G.CARS[Math.floor(rnd() * G.CARS.length)];
      const st = Object.assign({}, pst);
      st.vmax *= 0.965 + rnd() * 0.07; st.grip *= 0.97 + rnd() * 0.06;
      const skin = rnd() < 0.65 ? G.SKINS[1 + Math.floor(rnd() * (G.SKINS.length - 1))] : G.skinById('stock');
      return add(def, def.colors[Math.floor(rnd() * def.colors.length)], st, role, RIVAL_NAMES[k % RIVAL_NAMES.length], skin);
    };
    if (this.mode === 'time' || this.mode === 'drift') {
      this.player = add(pdef, G.save.paint[pdef.id] || pdef.colors[0], pst, 'player', '你', pskin);
      this.player.place(4, 0);
    } else if (this.mode === 'rush') {
      this.player = add(pdef, G.save.paint[pdef.id] || pdef.colors[0], pst, 'player', '你', pskin);
      this.player.place(4, 0);
      this.timer = o.duration || 30;
      for (let k = 0; k < (o.rivals || 11); k++) { const c = rival(k, 'traffic'); c.ai.slow = 0.36 + rnd() * 0.2; c.place(70 + k * 42, (rnd() - 0.5) * (hw * 1.3)); }
    } else if (this.mode === 'pursuit') {
      this.player = add(pdef, G.save.paint[pdef.id] || pdef.colors[0], pst, 'player', '你', pskin);
      this.player.place(10, 0);
      for (let k = 0; k < (o.rivals || 3); k++) { const c = add(G.carById('interceptor'), 0x14213d, Object.assign({}, pst, { vmax: pst.vmax * (0.99 + k * 0.015) }), 'cop', '警车 ' + (k + 1)); c.ai.skill = 1.012; c.place(L - 34 - k * 10, (k % 2 ? 1 : -1) * hw * 0.4); }
      this.timer = o.survive || 70;
    } else {
      const n = o.rivals || 5, order = [];
      for (let k = 0; k < n; k++) order.push(rival(k, 'rival'));
      // 玩家排在末位发车
      const all = order.concat([null]);
      all.forEach((c, k) => {
        const s = L - 14 - Math.floor(k / 2) * 7.5, lat = (k % 2 ? 1 : -1) * hw * 0.42;
        if (c) c.place(s, lat); else { this.player = add(pdef, G.save.paint[pdef.id] || pdef.colors[0], pst, 'player', '你', pskin); this.player.place(s, lat); }
      });
      const D = G.DIFFS[o.diff || 0];
      for (const c of this.cars) {
        if (c.player) continue;
        c.ai.skill = D.ai * (0.95 + rnd() * 0.1) * (this.mode === 'elim' ? 0.975 : 1); c.ai.aggr = D.aggr; this.rubber = D.rubber;
      }
      this.alive = this.cars.length;
    }
    for (const c of this.cars) { c.t.s = c._p.s; c.t.dist = c._p.s - (c._p.s > L / 2 ? L : 0); c.sync(0); }
    this.rubber = this.rubber || 1;
    // 计时赛幽灵：上一次最佳圈速的回放
    if (this.player) this.player.manual = (G.save.settings.trans || 'auto') === 'manual';
    if (this.mode === 'time') this.makeGhost();
    this.world.setStartLights(0, false);
    this.emit({ type: 'count', n: 4 });
  }

  emit(e) { if (this.onEvent) this.onEvent(e); }

  makeGhost() {
    const gh = G.save.ghost[this.tr.def.id];
    if (this.mode !== 'time' || !gh || !gh.rec || gh.rec.length < 3) return;
    const g = G.createCar(G.carById(G.save.car), 0x9fd8ff), mats = [];
    g.root.traverse((m) => { if (m.isMesh) { m.material = (Array.isArray(m.material) ? m.material : [m.material]).map((x) => { const c = x.clone(); c.transparent = true; c.opacity = 0.38; c.depthWrite = false; mats.push(c); return c; }); if (m.material.length === 1) m.material = m.material[0]; } if (m.isSprite) m.visible = false; });
    g.root.visible = false; this.world.scene.add(g.root);
    this.ghost = { vis: g, rec: gh.rec, mats };
  }

  // ------------------------------------------------------------ AI 车手
  aiThink(car, dt) {
    const tr = this.tr, p = car._p, o = car.ai, inp = car.inpAI || (car.inpAI = { throttle: 0, brake: 0, steer: 0, hand: 0, nitro: 0 });
    const v = Math.max(car.vF, 0), wb = car.vis.dims.axF - car.vis.dims.axB;
    if (!o.profile) { const pr = G.speedProfile(tr, car.st.grip * 0.97, car.st.vmax, 14, 1); o.profile = Float32Array.from(pr, (x) => x * o.skill); }
    const role = car.role, P = this.player;
    //  rubber banding：落后太多提速，领先太多收油
    let vT = o.profile[p.i];
    if (role === 'rival' && P) {
      const g = P.t.dist - car.t.dist;
      if (g > 90) vT *= 1 + 0.05 * this.rubber; else if (g < -140) vT *= 1 - 0.06 * this.rubber;
    }
    if (role === 'traffic') vT *= o.slow;
    if (car.t.out) vT = 0;
    // 目标点：行车线 + 避让；警车贴近时锁定玩家
    const look = 9 + v * 0.5, ia = (p.i + Math.round(look / tr.ds)) % tr.n;
    let lat = tr.line[ia];
    if (role === 'cop' && P) {
      const g = this.tr.gap(P._p.s, p.s);
      if (g > 0 && g < 70) lat = lerp(lat, P._p.lat, 0.35 + (1 - g / 70) * 0.6);
      if (g > 30) vT *= 1.05; else if (g < 14) vT *= 0.98;   // 追不上时提速，贴太近时收油
    }
    lat = clamp(lat + o.avoid, -(tr.cw[ia] - 1.7), tr.cw[ia] - 1.7);
    const tp = this._tp || (this._tp = {});
    tr.posAt(p.s + look, lat, tp);
    const alpha = wrapAngle(Math.atan2(tp.x - car.x, tp.z - car.z) - car.h);
    const delta = Math.atan2(2 * wb * Math.sin(alpha), look);
    const maxSteer = lerp(0.6, 0.17, clamp01(Math.abs(car.vF) / 62));
    inp.steer = clamp(-delta / maxSteer + car.driftAngle * 0.7, -1, 1);
    // 油门 / 刹车
    let thr = 0, brk = 0;
    if (car.t.out || this.phase === 'count') { thr = 0; brk = 0; inp.hand = 1; }
    else if (v < vT - 1.5) thr = 1; else if (v < vT) thr = 0.4; else brk = clamp((v - vT) * 0.28, 0, 1);
    // 氮气：直道上偶尔使用
    o.nitroT -= dt;
    if (o.nitroT < 0 && v > 18 && car.nitro > 0.6) {
      let straight = true; for (let q = 4; q < 70; q += 6) if (Math.abs(tr.k[(p.i + q) % tr.n]) > 0.0045) { straight = false; break; }
      if (straight) { o.nitroT = 1.6 + Math.random() * 1.5; inp.nitro = 1; } else { o.nitroT = 0.4; inp.nitro = 0; }
    } else if (o.nitroT < 0 || car.nitro < 0.05) inp.nitro = 0;
    // 避让前车
    o.scan = (o.scan || 0) - dt;
    if (o.scan < 0) {
      o.scan = 0.08; let best = null, bd = 26;
      for (const c of this.cars) {
        if (c === car || c.t.out) continue;
        const g = this.tr.gap(c._p.s, p.s);
        if (g > -2 && g < bd && Math.abs(c._p.lat - p.lat) < 3) { bd = g; best = c; }
      }
      if (best) {
        const side = tr.line[ia] > best._p.lat ? 1 : -1;
        o.avoid = clamp(best._p.lat + side * 3.6 - tr.line[ia], -tr.hw + 1, tr.hw - 1);
        if (bd < 10 && v > best.vF + 1) o.brakeHold = 0.12;
      } else o.avoid *= 0.7;
    }
    if (o.brakeHold > 0) { o.brakeHold -= dt; brk = Math.max(brk, 0.5); }
    inp.throttle = thr; inp.brake = brk; inp.hand = this.phase === 'count' ? 1 : 0;
    // 卡住 / 逆行：救回赛道
    if (this.phase === 'run' && !car.t.out) {
      const wrong = v > 4 && (Math.sin(car.h) * tr.tx[p.i] + Math.cos(car.h) * tr.tz[p.i]) < -0.2;
      o.wrong = wrong ? o.wrong + dt : 0; o.stuck = v < 1.3 ? o.stuck + dt : 0;
      if (o.stuck > 3 || o.wrong > 3) { car.rescue(); o.stuck = 0; o.wrong = 0; }
    }
    return inp;
  }

  // ------------------------------------------------------------ 每帧
  update(dt, input) {
    const tr = this.tr, P = this.player;
    this.contact = 0; this.hitWall = 0; this.nearMiss = 0;
    if (this.phase === 'count') {
      this.count -= dt;
      const n = Math.ceil(this.count - 0.9);
      if (n !== this.light) { this.light = n; this.world.setStartLights(n, false); if (n > 0 && n < 4) this.emit({ type: 'beep', n }); }
      if (this.count <= 0.9) { this.phase = 'run'; this.world.setStartLights(5, true); this.emit({ type: 'go' }); }
    } else this.time += dt * 1000;   // 毫秒

    // 输入 → 物理（两个子步）
    for (const c of this.cars) {
      let inp;
      if (c.player) inp = (this.phase === 'run' && !this.playerDone) ? input : (this.playerDone ? this.aiThink(c, dt) : ZERO_INP);
      else inp = this.aiThink(c, dt);
      c.step(dt / 2, inp); c.step(dt / 2, inp);
    }
    this.collide();
    for (const c of this.cars) { this.progress(c, dt); c.sync(dt); }
    this.ranks();
    if (P) {
      this.hitWall = P.impact; if (P.impact > 2.5 || this.contact > 2.5) this.emit({ type: 'hit', strength: Math.max(P.impact, this.contact), x: P.x, z: P.z });
      this.wrongWay = P.vF > 5 && (Math.sin(P.h) * tr.tx[P.i] + Math.cos(P.h) * tr.tz[P.i]) < -0.25;
    }
    // 加速带
    for (const b of this.world.boosts) for (const c of this.cars) {
      if (Math.abs(tr.gap(c._p.s, b.s)) < b.len / 2 && Math.abs(c._p.lat - b.lat) < b.hw && c.vF > 3 && c.lastBoost !== b) { c.lastBoost = b; this.padBoost(c); }
    }
    if (this.mode === 'rush') this.ruleRush(dt);
    else if (this.mode === 'pursuit') this.rulePursuit(dt);
    else if (this.mode === 'elim') this.ruleElim(dt);
    else if (this.mode === 'drift') this.ruleDrift(dt);
    else if (this.mode === 'time') this.ruleTime(dt);
    // 淘汰赛：被淘汰的车辆淡出
    for (const c of this.cars) if (c.t.out && !c.player) { c.t.outT += dt; c.vis.root.scale.setScalar(Math.max(0.001, 1 - c.t.outT * 0.8)); if (c.t.outT > 1.4) c.vis.root.visible = false; }
    if (this.playerDone) { this.doneT = (this.doneT || 0) + dt; }
  }

  padBoost(car) {
    const k = clamp(car.vF / 8, 0, 1);
    car.vx += Math.sin(car.h) * 7 * k; car.vz += Math.cos(car.h) * 7 * k;
    car.giveBoost(0.35);
    if (car.player) this.emit({ type: 'boost' });
  }

  collide() {
    const cs = this.cars;
    for (let a = 0; a < cs.length; a++) for (let b = a + 1; b < cs.length; b++) {
      const A = cs[a], B = cs[b];
      if (A.t.out && A.t.outT > 1) continue;
      if (B.t.out && B.t.outT > 1) continue;
      if (Math.abs(A.x - B.x) > 6.5 || Math.abs(A.z - B.z) > 6.5) continue;
      const fax = Math.sin(A.h), faz = Math.cos(A.h), fbx = Math.sin(B.h), fbz = Math.cos(B.h);
      const mA = A.st.mass, mB = B.st.mass, wA = mB / (mA + mB), wB = mA / (mA + mB);
      for (const oa of [1.2, -1.2]) for (const ob of [1.2, -1.2]) {
        const dx = B.x + fbx * ob - (A.x + fax * oa), dz = B.z + fbz * ob - (A.z + faz * oa), d2 = dx * dx + dz * dz, R = 1.86;
        if (d2 < R * R && d2 > 1e-6) {
          const d = Math.sqrt(d2), nx = dx / d, nz = dz / d, pen = R - d;
          A.x -= nx * pen * wA; A.z -= nz * pen * wA; B.x += nx * pen * wB; B.z += nz * pen * wB;
          const vn = (A.vx - B.vx) * nx + (A.vz - B.vz) * nz;
          if (vn > 0) {
            const j = vn * 0.6;
            A.vx -= nx * j; A.vz -= nz * j; B.vx += nx * j; B.vz += nz * j;
            if (A.player || B.player) this.contact = Math.max(this.contact, vn);
            if (vn > 2) { A.h += (hash2(a, b, 3) - 0.5) * 0.04; B.h -= (hash2(b, a, 3) - 0.5) * 0.04; }
          }
        }
      }
    }
  }

  // 圈数 / 检查点 / 名次
  progress(car, dt) {
    const tr = this.tr, t = car.t, s = car._p.s, d = clamp(tr.gap(s, t.s), -30, 30);
    t.s = s; t.dist += d;
    if (d <= 0 || d > 40) return;
    const onTrack = Math.abs(car._p.lat) < tr.cw[car.i];
    const crossed = (gs) => { const g0 = tr.gap(gs, s - d); return g0 >= -1e-3 && g0 < d - 1e-3; };
    const gates = this.world.gates;
    if (this.laps) {
      if (crossed(0) && onTrack) {
        if (t.lap === 0 || t.gate >= gates.length) {
          if (t.lap > 0) {
            const lt = this.time - t.lapStart;
            t.lastLap = lt; t.laps.push(lt); if (!t.bestLap || lt < t.bestLap) t.bestLap = lt;
            if (car.player) this.onPlayerLap(lt, t.lap);
          }
          t.lapStart = this.time; t.lap++;
          if (t.lap > this.laps) { t.finished = true; t.finishTime = this.time; if (car.player) this.onPlayerFinish(); }
        }
        t.gate = 0;
      }
      for (let k = 0; k < gates.length; k++) {
        if (t.gate === k && crossed(gates[k].s) && onTrack) { t.gate++; if (car.player) this.emit({ type: 'gate', idx: k }); }
      }
    }
    return;
  }
  ranks() {
    const order = this.cars.slice().sort((a, b) => {
      if (a.t.finished && b.t.finished) return a.t.finishTime - b.t.finishTime;
      if (a.t.finished !== b.t.finished) return a.t.finished ? -1 : 1;
      if (a.t.out !== b.t.out) return a.t.out ? 1 : -1;
      return b.t.dist - a.t.dist;
    });
    order.forEach((c, k) => { c.rank = k + 1; });
    this.order = order;
  }

  rankText() { return this.player.rank + '/' + this.cars.filter((c) => !c.t.out).length; }

  onPlayerLap(lt, lapNo) {
    const id = this.tr.def.id;
    if (this.mode === 'time') {
      // 幽灵：记录更快的一圈
      if (!G.save.ghost[id] || lt < G.save.ghost[id].t) {
        G.save.ghost[id] = { t: lt, rec: this.rec };
        if (this.ghost) { this.ghost.rec = this.rec; } else this.makeGhost();   // 刷新自己的幽灵，下一圈立即同场竞速
      }
      this.rec = []; this.recT = 0;
    }
    const best = G.save.bestLap[id];
    if (!best || lt < best) { G.save.bestLap[id] = lt; this.emit({ type: 'lap', t: lt, best: true, lap: lapNo }); }
    else this.emit({ type: 'lap', t: lt, best: false, lap: lapNo });
  }

  onPlayerFinish() {
    if (this.over) return;
    this.over = true; this.phase = 'over'; this.playerDone = true; this.doneT = 0;
    const P = this.player, pos = P.rank, n = this.cars.length, lines = [];
    let coins = 0, title = '', sub = '';
    if (this.mode === 'time') {
      const ref = this.refLap(), lt = P.t.bestLap || 1e9;
      const medal = lt <= ref * 1065 ? 2 : lt <= ref * 1150 ? 1 : 0;
      title = ['完成计时', '银牌圈速', '金牌圈速'][medal]; sub = '最快单圈 ' + fmtTime(lt);
      coins = [500, 900, 1500][medal]; lines.push([['铜牌', '银牌', '金牌'][medal] + '评价', coins]);
      G.save.bestRace[this.tr.def.id + ':time'] = Math.min(G.save.bestRace[this.tr.def.id + ':time'] || 1e9, lt);
    } else if (this.mode === 'drift') {
      title = '漂移结束'; sub = '总分 ' + fmtNum(this.score);
      coins = Math.floor(this.score / 45); lines.push(['漂移得分', coins]);
      if (this.score > (G.save.drift[this.tr.def.id] || 0)) { G.save.drift[this.tr.def.id] = Math.floor(this.score); lines.push(['新纪录', 300]); coins += 300; }
    } else if (this.mode === 'rush') {
      title = '时间耗尽'; sub = '通过 ' + this.cpCount + ' 个检查点';
      coins = this.cpCount * 120 + Math.floor(this.score / 25); lines.push(['检查点 × ' + this.cpCount, this.cpCount * 120]);
      if (this.cpCount > (G.save.rush[this.tr.def.id] || 0)) { G.save.rush[this.tr.def.id] = this.cpCount; lines.push(['新纪录', 400]); coins += 400; }
    } else if (this.mode === 'pursuit') {
      const win = this.escaped;
      title = win ? '成功逃脱' : '被逮捕'; sub = win ? '你在围追堵截中全身而退' : '警车将你逼停';
      coins = Math.floor(this.bounty) + (win ? 2000 : 0); lines.push([win ? '逃脱奖励' : '悬赏奖金', coins]);
      if (win) { G.save.pursuit[this.tr.def.id] = (G.save.pursuit[this.tr.def.id] || 0) + 1; lines.push(['累计逃脱 ' + G.save.pursuit[this.tr.def.id] + ' 次', 0]); }
    } else if (this.mode === 'elim') {
      const win = this.elimWin;
      title = win ? '最后的幸存者' : '被淘汰'; sub = win ? '你活到了最后' : '名次 第 ' + pos + ' 名';
      coins = win ? 2200 : 200 + 120 * (n - pos); lines.push([win ? '冠军奖励' : '存活奖励', coins]);
      if (win) G.save.elim[this.tr.def.id] = (G.save.elim[this.tr.def.id] || 0) + 1;
    } else {
      title = pos === 1 ? '冠军！' : ['夺冠', '获得亚军', '获得季军', '完成比赛'][Math.min(3, pos - 1)];
      sub = '第 ' + pos + ' 名 / 共 ' + n + ' 辆车';
      coins = [0, 1800, 1200, 800, 500, 350][Math.min(5, pos)] || 200;
      if (pos === 1) G.save.stats.wins++;
      lines.push(['名次奖励', coins]);
      const pts = G.POINTS[pos - 1] || 0;
      if (this.mode === 'champ' && pts) lines.push(['积分 +' + pts, pts * 100]);
      if (this.mode === 'champ') coins += pts * 100;
    }
    const id = this.tr.def.id, bt = P.t.bestLap;
    if (bt && (!G.save.bestRace[id] || bt < G.save.bestRace[id])) { G.save.bestRace[id] = bt; }
    G.save.stats.races++; G.save.coins += coins;
    this.result = { pos, n, coins, lines, title, sub, bestLap: bt, time: P.t.finishTime, laps: P.t.laps.slice(), champ: this.mode === 'champ', points: G.POINTS[pos - 1] || 0, score: this.score, cp: this.cpCount, escape: !!this.escaped, elimWin: !!this.elimWin, mode: this.mode };
    this.emit({ type: 'finish', result: this.result });
    G.persist();
  }

  // 金牌圈速参考：按抓地极限跑完一圈的理论时间
  refLap() {
    const tr = this.tr, st = this.player.st, v = G.speedProfile(tr, st.grip, st.vmax, 14, 1);
    let t = 0; for (let i = 0; i < tr.n; i++) t += tr.ds / v[i];
    return t * 1.02 + 2.2;
  }

  // ------------------------------------------------------------ 各玩法规则
  ruleTime(dt) {
    const P = this.player;
    this.recT += dt;
    if (this.recT >= 0.1 && P.t.lap > 0 && !P.t.finished) { this.recT = 0; this.rec.push([+(this.time - P.t.lapStart).toFixed(1), +P.x.toFixed(1), +P.z.toFixed(1), +P.h.toFixed(3)]); }
    const g = this.ghost;
    if (g && P.t.lap > 0 && !P.t.finished) {
      const lt = this.time - P.t.lapStart, rec = g.rec; g.vis.root.visible = true;
      let k = 0; while (k < rec.length - 2 && rec[k + 1][0] <= lt) k++;
      const a = rec[k], b = rec[k + 1], f = clamp01((lt - a[0]) / Math.max(0.01, b[0] - a[0]));
      const x = lerp(a[1], b[1], f), z = lerp(a[2], b[2], f);
      g.vis.root.position.set(x, this.world.heightAt(x, z), z); g.vis.root.rotation.y = a[3] + wrapAngle(b[3] - a[3]) * f;
    } else if (g) g.vis.root.visible = false;
  }

  ruleDrift(dt) {
    const P = this.player;
    this.timer -= dt;
    if (P.drifting && !P.t.finished) {
      this.chain += Math.abs(P.driftAngle) * P.speed * dt * 14;
      this.idle = 0;
      this.mult = Math.min(5, 1 + Math.floor(this.chain / 600) * 0.5);
    } else if (this.chain > 0) {
      this.idle = (this.idle || 0) + dt;
      if (this.idle > 1.1) { this.score += this.chain * this.mult; this.emit({ type: 'bank', pts: Math.floor(this.chain * this.mult), mult: this.mult }); this.chain = 0; }
    }
    if (P.impact > 4 && this.chain > 0) { this.emit({ type: 'lost' }); this.chain = 0; this.idle = 0; }
    if (this.timer <= 0 && !this.over) this.onPlayerFinish();
  }

  ruleElim(dt) {
    this.elimT -= dt;
    const alive = this.cars.filter((c) => !c.t.out);
    if (this.elimT <= 0) {
      this.elimT = 18;
      let last = null;
      for (const c of alive) if (!last || c.t.dist < last.t.dist) last = c;
      if (last && alive.length > 1) {
        last.t.out = true; this.emit({ type: 'elim', name: last.name, player: last.player });
        if (last.player) { this.elimWin = false; last.t.out = true; this.onPlayerFinish(); }
        else if (alive.length === 2 && this.player && !this.player.t.out) { this.elimWin = true; this.onPlayerFinish(); }
      }
    }
  }

  ruleRush(dt) {
    const P = this.player, tr = this.tr, gates = this.world.gates.concat([{ s: 0 }]);
    this.timer -= dt;
    const want = gates[this.cpNext % gates.length], g = tr.gap(want.s, P._p.s);
    if (g > -2 && g < 1.5 && Math.abs(P._p.lat) < tr.cw[P.i]) {
      this.cpNext++; this.cpCount++; this.timer = Math.min(40, this.timer + 9); this.emit({ type: 'cp', n: this.cpCount });
    }
    // 车流：擦身而过 + 远距离循环生成
    for (const c of this.cars) {
      if (c.player) continue;
      const d = tr.gap(c._p.s, P._p.s);
      if (!c.t.passed && d < -0.5 && d > -6 && Math.abs(c._p.lat - P._p.lat) < 3.2 && P.speed > 14) {
        c.t.passed = true; this.score += 150; this.nearMiss = 1; P.giveBoost(0.12); this.emit({ type: 'near' });
      }
      if (d > 90) c.t.passed = false;
      if (d > 320 || d < -420) { c.place(P._p.s + 260 + Math.random() * 160, (Math.random() - 0.5) * tr.hw * 1.3); c.t.s = c._p.s; c.t.passed = false; }
    }
    if (this.timer <= 0 && !this.over) this.onPlayerFinish();
  }

  rulePursuit(dt) {
    const P = this.player, tr = this.tr;
    this.timer -= dt;
    let near = 0, closest = 1e9;
    for (const c of this.cars) {
      if (c.player) continue;
      const d = Math.hypot(c.x - P.x, c.z - P.z); closest = Math.min(closest, d);
      if (d < 10) near++;
      c.blink = true;
    }
    if (near) { this.busted += dt * (0.045 + 0.05 * Math.min(near, 2)); this.bounty += dt * 40; }
    else this.busted -= dt * (closest > 40 ? 0.22 : 0.09);
    this.busted = clamp(this.busted, 0, 1);
    this.bounty += P.speed * dt * 1.2;
    // 增援
    if (this.time > 28000 && !this.wave2) { this.wave2 = true; this.spawnCop(); this.emit({ type: 'toast', text: '增援警车加入追捕！' }); }
    if (this.time > 52000 && !this.wave3) { this.wave3 = true; this.spawnCop(); this.emit({ type: 'toast', text: '前方设卡，小心拦截！' }); }
    if (this.busted >= 1) { this.escaped = false; P.t.out = true; this.onPlayerFinish(); }
    else if (this.timer <= 0) { this.escaped = true; this.onPlayerFinish(); }
  }
  spawnCop() {
    const P = this.player, st = Object.assign({}, P.st), tr = this.tr;
    const c = new G.Vehicle(this.world, G.carById('interceptor'), 0x14213d, st);
    c.role = 'cop'; c.name = '警车'; c.t = { lap: 0, gate: 0, dist: 0, s: 0, lapStart: 0, lastLap: 0, bestLap: 0, laps: [], finished: false, finishTime: 0, out: false, outT: 0, passed: false };
    c.ai = { skill: 1.012, avoid: 0, stuck: 0, wrong: 0, nitroT: 1, profile: null, slow: 1 };
    c.place(P._p.s + 240, 0); c.t.s = c._p.s;
    this.world.scene.add(c.vis.root); this.cars.push(c);
  }

  dispose() {
    for (const c of this.cars) { this.world.scene.remove(c.vis.root); c.vis.dispose(); }
    if (this.ghost) { this.world.scene.remove(this.ghost.vis.root); this.ghost.vis.dispose(); }
    this.cars.length = 0;
  }
};
