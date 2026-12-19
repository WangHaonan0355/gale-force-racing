// ============================================================================
// 08_physics.js — 街机式车辆物理：纵向 / 侧向抓地 / 漂移 / 护栏 / 氮气
// ============================================================================
'use strict';

G.Vehicle = class {
  constructor(world, def, paint, st, skin) {
    this.world = world; this.def = def; this.st = st;
    this.vis = G.createCar(def, paint, skin);
    this.x = 0; this.z = 0; this.h = 0; this.vx = 0; this.vz = 0;
    this.steer = 0; this.driftGrip = 1; this.nitro = 1; this.boosting = false;
    this.vF = 0; this.vR = 0; this.speed = 0; this.accel = 0; this.yaw = 0;
    this.lat = 0; this.s = 0; this.i = 0; this.hint = -1; this.surf = 0;
    this.drifting = false; this.driftAngle = 0; this.impact = 0; this.scrape = 0;
    this.dist = 0; this.onBoost = 0; this.lastBoost = -1; this.spin = 0; this.placeT = 0;
    this._p = { i: 0, s: 0, lat: 0, along: 0 };
    this.inp = { throttle: 0, brake: 0, steer: 0, hand: 0, nitro: 0 };
    this.rpm = 950; this.rpmN = 0.12; this.gear = 1; this.manual = false; this.shiftT = 0;
  }
  place(s, lat) {
    const tr = this.world.track, o = {};
    tr.posAt(s, lat, o);
    this.x = o.x; this.z = o.z; this.h = o.h; this.vx = this.vz = 0; this.vF = this.vR = 0;
    this.steer = 0; this.driftGrip = 1; this.hint = -1; this.dist = s; this.placeT = 0.3;
    this.project(); this.sync(0);
  }
  project() { return this.world.track.project(this.x, this.z, this.hint, this._p); }

  step(dt, inp) {
    const tr = this.world.track, st = this.st, W = this.world;
    this.inp = inp; this.impact = 0; this.scrape = 0;
    const inUp = inp.up, inDown = inp.down; inp.up = 0; inp.down = 0;   // 换挡边沿只消费一次（物理有两个子步）
    const sh0 = Math.sin(this.h), ch0 = Math.cos(this.h);
    let vF = this.vx * sh0 + this.vz * ch0, vR = -this.vx * ch0 + this.vz * sh0;
    const p = this._p, sp = Math.abs(vF);

    // 路面：0 沥青 1 路肩石 2 路外
    const off = Math.abs(p.lat) > tr.hw;
    const onIce = tr.ice[p.i] && !off;
    const gripBase = st.grip * W.weather.grip * (onIce ? 0.5 : 1) * (off ? lerp(0.6, 0.92, st.offroad) : 1);
    const AS = G.save.settings;
    const hb = inp.hand > 0.5 && sp > 5;
    this.driftGrip = damp(this.driftGrip, hb ? 0.3 : 1, hb ? 9 : 4, dt);
    // ABS：刹车时保留更多转向抓地
    const brakeGrip = 1 - (AS.abs === false ? 0.45 : 0.08) * inp.brake * clamp01(sp / 20);

    // 氮气
    const boost = inp.nitro > 0.5 && this.nitro > 0.02 && inp.throttle > 0.1 && vF > 3;
    this.boosting = boost;
    if (boost) this.nitro = Math.max(0, this.nitro - dt / st.nitroDur);
    const vmax = st.vmax * (boost ? 1.3 : 1) * (off ? lerp(0.6, 0.86, st.offroad) : 1);
    this.kick = damp(this.kick || 0, this.onBoost > 0 ? 1 : 0, 4, dt);
    this.onBoost = Math.max(0, this.onBoost - dt);

    // —— 变速箱：6 档 + 手动/自动 + 转速扭矩曲线（E 升档 / Q 降档） ——
    const GEAR_TOP = [0.17, 0.31, 0.47, 0.64, 0.82, 1.0], RPM_MAX = 8000, RPM_MIN = 950;
    const gtop = (g) => Math.max(9, st.vmax * (g <= 0 ? 0.16 : GEAR_TOP[g - 1]));
    if (vF < -0.8) this.gear = 0; else if (this.gear < 1) this.gear = 1;
    this.shiftT = Math.max(0, this.shiftT - dt);
    if (this.manual) {
      if (inUp && this.gear < 6) { this.gear++; this.shiftT = 0.16; this.kick = 0.5; }
      if (inDown && this.gear > 1) { this.gear--; this.shiftT = 0.14; this.kick = 0.4; }
    } else if (this.shiftT <= 0) {
      if (this.gear < 6 && vF > gtop(this.gear) * 0.94 && inp.throttle > 0.1) { this.gear++; this.shiftT = 0.15; this.kick = 0.45; }
      else if (this.gear > 1 && vF < gtop(this.gear - 1) * 0.8) { this.gear--; this.shiftT = 0.12; }
    }
    const gTop = gtop(this.gear), gPrev = this.gear > 1 ? gtop(this.gear - 1) : 0;
    const rn = clamp01((Math.abs(vF) - gPrev * 0.8) / Math.max(1, gTop - gPrev * 0.8));
    const rpmT = RPM_MIN + rn * (RPM_MAX - RPM_MIN) + (inp.throttle > 0.2 ? 250 : 0);
    this.rpm = damp(this.rpm, clamp(rpmT, 900, RPM_MAX + 200), 11, dt);
    this.rpmN = clamp01(this.rpm / RPM_MAX);
    const torque = 0.62 + 0.85 * this.rpmN - 0.48 * this.rpmN * this.rpmN;
    const gfac = Math.min(2.4, st.vmax / gTop * 0.92);
    // 纵向受力
    let a = 0;
    if (inp.throttle > 0) {
      const cut = this.shiftT > 0 ? 0.35 : (this.rpm > RPM_MAX ? 0.15 : 1);
      a += st.acc * inp.throttle * torque * gfac * cut * (vF >= 0 ? Math.max(0.06, 1 - Math.pow(clamp01(vF / vmax), 3.4)) : 1.5);
    }
    if (inp.throttle < 0.05 && Math.abs(vF) > 1) a -= sign(vF) * (0.35 + this.rpmN * 0.9);   // 发动机制动
    if (boost) a += st.nitroPow * (1 - 0.5 * clamp01(vF / vmax));
    if (inp.brake > 0) { if (vF > 0.6) a -= 17 * inp.brake; else if (inp.throttle === 0 && vF > -13) a -= st.acc * 0.5 * inp.brake; }
    a -= vF * 0.012 + vF * Math.abs(vF) * (off ? 0.0022 : 0.00013) * (onIce ? 0.3 : 1);
    if (hb) a -= vF * 0.05;
    a -= 9.8 * tr.slope[p.i] * (ch0 * tr.tz[p.i] + sh0 * tr.tx[p.i]);
    const vF0 = vF;
    vF += a * dt;
    if (vF0 > 0 && vF < 0 && inp.throttle === 0) vF = 0;
    this.accel = (vF - vF0) / Math.max(dt, 1e-4);

    // 横摆：低速灵活，高速受侧向抓地力限制；手刹可突破限制进入漂移
    const maxSteer = lerp(0.6, 0.17, clamp01(sp / 62)) * (AS.assist === 2 ? 0.85 : AS.assist === 0 ? 1.07 : 1);   // 转向辅助
    this.steer = damp(this.steer, inp.steer * maxSteer, inp.steer ? 7.5 : 11, dt);
    const wb = this.vis.dims.axF - this.vis.dims.axB;
    // 漂移：拉手刹瞬间车头可以多转，侧滑角增大后收敛到稳定漂移姿态（约 20°）
    const beta = Math.abs(this.driftAngle);
    const yawMax = (gripBase / Math.max(sp, 4)) * (hb ? 1 + 0.95 * clamp01(1 - beta / 0.42) : 1.06);
    let yaw = -vF * Math.tan(this.steer) / wb;   // 车头朝 +z 时右方是 -x，所以右打方向为负
    if (vF < 0) yaw *= 0.8;
    yaw = clamp(yaw, -yawMax, yawMax);
    this.yaw = yaw;
    const dh = yaw * dt;
    this.h += dh;
    const cd = Math.cos(dh), sd = Math.sin(dh);
    const nF = vF * cd + vR * sd, nR = vR * cd - vF * sd;
    vF = nF; vR = nR;
    // 轮胎消耗侧向速度
    const g = gripBase * this.driftGrip * brakeGrip * dt;
    const lin = (hb ? 1.4 : 2.6) * dt;
    const slide = Math.abs(vR);
    vR -= sign(vR) * Math.min(slide, g + slide * lin);
    vF -= Math.abs(vR) * (off ? 0.5 : 0.1) * dt;   // 侧滑损失速度
    this.driftAngle = Math.atan2(vR, Math.abs(vF) + 0.1);
    // ESP 车身稳定：方向盘不打手刹时，甩尾会被拉回来
    if (AS.esp !== false && !hb) {
      const da = Math.abs(this.driftAngle);
      if (da > 0.14) vR *= Math.max(0.8, 1 - clamp01((da - 0.14) * 1.8) * dt * 5.2);
    }
    this.drifting = Math.abs(vR) > 2.6 && Math.abs(vF) > 6;

    // 积分位置
    const sh = Math.sin(this.h), ch = Math.cos(this.h);
    this.vx = vF * sh - vR * ch; this.vz = vF * ch + vR * sh;
    this.x += this.vx * dt; this.z += this.vz * dt;

    // 护栏
    const d = this.vis.dims;
    this.project();
    const lim = tr.cw[p.i] - d.hw * 0.86 - 0.12;
    if (Math.abs(p.lat) > lim && this.placeT <= 0) {
      const sd2 = sign(p.lat), nx = tr.rx[p.i] * sd2, nz = tr.rz[p.i] * sd2, over = Math.abs(p.lat) - lim;
      this.x -= nx * over; this.z -= nz * over;
      const vn = this.vx * nx + this.vz * nz;
      if (vn > 0) {
        this.vx -= nx * vn * 1.22; this.vz -= nz * vn * 1.22;
        const scrub = 1 - clamp(vn * 0.035, 0, 0.3);
        this.vx *= scrub; this.vz *= scrub;
        this.impact = vn;
        const fwd = (vF * (sh * tr.tx[p.i] + ch * tr.tz[p.i])) >= 0 ? 1 : -1;
        this.h += wrapAngle(tr.hd[p.i] * fwd + (fwd < 0 ? PI : 0) - this.h) * 0.1;
      }
      const vt = this.vx * tr.tx[p.i] + this.vz * tr.tz[p.i];
      this.scrape = Math.abs(vt);
      vF = this.vx * sh + this.vz * ch; vR = -this.vx * ch + this.vz * sh;
      this.project();
    }
    // 路外颠簸减速
    if (off) { const k = 1 - dt * 0.9 * (1.15 - st.offroad * 0.6); this.vx *= k; this.vz *= k; }

    this.vF = vF; this.vR = vR;
    this.speed = Math.hypot(this.vx, this.vz);
    this.s = p.s; this.i = p.i; this.lat = p.lat; this.surf = tr.surfaceAt(p.i, p.lat);
    this.placeT = Math.max(0, this.placeT - dt);
    this.p = p;
  }

  // 画面同步：位置 / 姿态 / 车轮 / 尾灯 / 氮气焰
  sync(dt) {
    const tr = this.world.track, p = this._p, v = this.vis, r = v.root, inp = this.inp;
    this.y = tr.heightAt(p.i, p.along, p.lat);
    r.position.set(this.x, this.y, this.z);
    const rel = Math.cos(this.h - tr.hd[p.i]);
    r.rotation.order = 'YXZ';
    r.rotation.y = this.h;
    r.rotation.x = -Math.atan(tr.slope[p.i] * rel);
    r.rotation.z = Math.atan(tr.bank[p.i]) * rel;
    const bp = clamp(-this.accel * 0.0045, -0.05, 0.045), br = clamp(-this.yaw * this.vF * 0.0042, -0.07, 0.07);
    v.body.rotation.x = damp(v.body.rotation.x, bp, 7, dt);
    v.body.rotation.z = damp(v.body.rotation.z, br, 7, dt);
    v.body.position.y = (this.surf === 2 || this.surf === 1) && this.speed > 4 ? Math.sin(performance.now() * 0.05) * 0.02 * (this.surf === 2 ? 1 : 0.5) : 0;
    this.spin += (this.vF * dt) / v.dims.r;
    for (const w of v.wheels) { w.spin.rotation.x = this.spin; if (w.front && w.pivot) w.pivot.rotation.y = -this.steer * 1.15; }
    v.setBrake(inp.brake > 0.1 || (inp.hand > 0.5 && this.speed > 3));
    const fl = this.boosting;
    for (const f of v.flames) { f.visible = fl; if (fl) f.scale.set(0.8 + Math.random() * 0.5, 0.8 + Math.random() * 0.5, 0.55 + Math.random() * 0.9 + this.kick * 0.5); }
    if (v.beacon) { const t = performance.now() * 0.012, on = this.blink !== false; v.beacon[0].color.setHex(on && Math.sin(t) > 0 ? 0xff2030 : 0x3a0508); v.beacon[1].color.setHex(on && Math.sin(t) <= 0 ? 0x2a6bff : 0x08102f); }
  }

  // 回到赛道
  rescue() {
    const tr = this.world.track, hw = tr.hw;
    this.place(this._p.s, clamp(this._p.lat, -hw + 1.2, hw - 1.2));
  }
  giveBoost(amount) { this.onBoost = 0.6; this.nitro = Math.min(1, this.nitro + (amount || 0.4)); }
};
