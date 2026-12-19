// ============================================================================
// 09_fx.js — 特效：粒子（烟尘/火花/水花）/ 胎痕 / 速度线 / 镜头震动
// ============================================================================
'use strict';

G.FX = class {
  constructor(world) {
    this.world = world;
    this.max = Math.round(520 * world.q.particles);
    this.pos = new Float32Array(this.max * 3); this.col = new Float32Array(this.max * 3);
    this.aux = new Float32Array(this.max * 3);          // size, alpha, - 
    this.vel = new Float32Array(this.max * 3); this.life = new Float32Array(this.max); this.t0 = new Float32Array(this.max);
    this.grow = new Float32Array(this.max); this.a0 = new Float32Array(this.max); this.grav = new Float32Array(this.max);
    this.n = 0; this.shake = 0; this.flash = 0;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aux', new THREE.BufferAttribute(this.aux, 3).setUsage(THREE.DynamicDrawUsage));
    this.mat = new THREE.ShaderMaterial({
      uniforms: { map: { value: G.A.sprite('smoke_puff.png') } },
      vertexShader: 'attribute vec3 aux; varying vec3 vC; varying float vA; void main(){ vC = color; vA = aux.y; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = aux.x * 700.0 / max(1.0, -mv.z); gl_Position = projectionMatrix * mv; }',
      fragmentShader: 'uniform sampler2D map; varying vec3 vC; varying float vA; void main(){ vec4 t = texture2D(map, gl_PointCoord); gl_FragColor = vec4(vC, t.a * vA); if (gl_FragColor.a < 0.01) discard; }',
      vertexColors: true, transparent: true, depthWrite: false,
    });
    this.points = new THREE.Points(g, this.mat); this.points.frustumCulled = false; this.points.renderOrder = 6;
    world.scene.add(this.points); this.geo = g;

    // 火花（加色混合）
    this.smax = 160; this.sn = 0;
    this.spos = new Float32Array(this.smax * 3); this.svel = new Float32Array(this.smax * 3); this.sl = new Float32Array(this.smax);
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(this.spos, 3).setUsage(THREE.DynamicDrawUsage));
    this.spark = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xffc25a, size: 0.1, map: TX.glow(), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    this.spark.frustumCulled = false; this.spark.renderOrder = 7; world.scene.add(this.spark); this.sgeo = sg;

    // 胎痕：环形复用的四边形条带
    this.mn = Math.round(700 * world.q.particles); this.mi = 0;
    const mp = new Float32Array(this.mn * 18), mc = new Float32Array(this.mn * 18);
    const mi = new Uint32Array(this.mn * 6);
    for (let k = 0; k < this.mn; k++) { const b = k * 6, v = k * 4; mi.set([b, b + 2, b + 1, b, b + 3, b + 2], b); }
    const mg = new THREE.BufferGeometry();
    mg.setAttribute('position', new THREE.BufferAttribute(mp, 3).setUsage(THREE.DynamicDrawUsage));
    mg.setAttribute('color', new THREE.BufferAttribute(mc, 3).setUsage(THREE.DynamicDrawUsage));
    mg.setIndex(new THREE.BufferAttribute(mi, 1));
    this.marks = new THREE.Mesh(mg, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
    this.marks.frustumCulled = false; this.marks.renderOrder = 3; world.scene.add(this.marks);
    this.mgeo = mg; this.mp = mp; this.mc = mc; this.mlast = new Map();
  }

  emit(x, y, z, vx, vy, vz, r, g, b, size, life, grow, grav, alpha) {
    const k = this.n < this.max ? this.n++ : Math.floor(Math.random() * this.max);
    this.pos.set([x, y, z], k * 3); this.vel.set([vx, vy, vz], k * 3); this.col.set([r, g, b], k * 3);
    this.life[k] = life; this.t0[k] = 0; this.a0[k] = (alpha || 0.5) + Math.random() * 0.2; this.grow[k] = grow || 0; this.grav[k] = grav || 0;
    this.aux[k * 3] = size;
  }
  sparks(x, y, z, nx, nz, n) {
    for (let k = 0; k < n; k++) {
      const j = this.sn < this.smax ? this.sn++ : Math.floor(Math.random() * this.smax);
      const a = Math.random() * TAU, sp = 4 + Math.random() * 9;
      this.spos.set([x, y + 0.3, z], j * 3);
      this.svel.set([nx * sp * 0.5 + Math.cos(a) * sp * 0.5, 2 + Math.random() * 6, nz * sp * 0.5 + Math.sin(a) * sp * 0.5], j * 3);
      this.sl[j] = 0.35 + Math.random() * 0.3;
    }
  }
  // 胎痕：每辆车的左右后轮各记录上一点
  mark(car, dt) {
    const B = car.vis.spec, sh = Math.sin(car.h), ch = Math.cos(car.h);
    const strong = car.drifting || car.inp.hand > 0.5 ? 1 : (car.inp.brake > 0.5 && car.vF > 12 ? 0.4 : 0);
    const rx = -ch, rz = sh, ml = car._ml || (car._ml = [null, null]);
    const on = strong > 0 && car.surf !== 2 && car.vF > 3;
    for (let q = 0; q < 2; q++) {
      const sd = q ? -1 : 1, w = 0.11 * rx, wz = 0.11 * rz;
      const x = car.x + sh * car.vis.dims.axB + rx * sd * (B.W / 2 - 0.16), z = car.z + ch * car.vis.dims.axB + rz * sd * (B.W / 2 - 0.16);
      const y = car.y + 0.045, last = ml[q];
      if (on && last && Math.hypot(x - last[0], z - last[1]) < 4) {
        const i = this.mi % this.mn; this.mi++;
        this.mp.set([last[0] - last[2], last[3], last[1] - last[4], last[0] + last[2], last[3], last[1] + last[4], x - w, y, z - wz, x + w, y, z + wz], i * 18);
        const c = 0.04 * strong; this.mc.set([c, c, c, c, c, c, c, c, c, c, c, c], i * 18);
      }
      ml[q] = on ? [x, z, w, y, wz] : null;
    }
    this.mgeo.attributes.position.needsUpdate = true; this.mgeo.attributes.color.needsUpdate = true;
  }

  update(dt, cam) {
    // 粒子
    for (let k = 0; k < this.n; k++) {
      this.t0[k] += dt;
      if (this.t0[k] >= this.life[k]) { const l = this.n - 1; if (k !== l) { this.pos.copyWithin(k * 3, l * 3, l * 3 + 3); this.vel.copyWithin(k * 3, l * 3, l * 3 + 3); this.col.copyWithin(k * 3, l * 3, l * 3 + 3); this.life[k] = this.life[l]; this.t0[k] = this.t0[l]; this.a0[k] = this.a0[l]; this.grow[k] = this.grow[l]; this.grav[k] = this.grav[l]; this.aux[k * 3] = this.aux[l * 3]; } this.n--; k--; continue; }
      const f = this.t0[k] / this.life[k], i = k * 3;
      this.vel[i + 1] += this.grav[k] * dt;
      this.pos[i] += this.vel[i] * dt; this.pos[i + 1] += this.vel[i + 1] * dt; this.pos[i + 2] += this.vel[i + 2] * dt;
      this.aux[i] += this.grow[k] * dt; this.aux[i + 1] = this.a0[k] * (1 - f);
    }
    this.geo.setDrawRange(0, this.n);
    for (const k of ['position', 'color', 'aux']) this.geo.attributes[k].needsUpdate = true;
    // 火花
    for (let k = 0; k < this.sn; k++) {
      this.sl[k] -= dt;
      if (this.sl[k] <= 0) { const l = this.sn - 1; if (k !== l) { this.spos.copyWithin(k * 3, l * 3, l * 3 + 3); this.svel.copyWithin(k * 3, l * 3, l * 3 + 3); this.sl[k] = this.sl[l]; } this.sn--; k--; continue; }
      const i = k * 3; this.svel[i + 1] -= 22 * dt;
      this.spos[i] += this.svel[i] * dt; this.spos[i + 1] += this.svel[i + 1] * dt; this.spos[i + 2] += this.svel[i + 2] * dt;
      if (this.spos[i + 1] < this.world.heightAt(this.spos[i], this.spos[i + 2]) + 0.05) { this.spos[i + 1] = this.world.heightAt(this.spos[i], this.spos[i + 2]) + 0.05; this.svel[i + 1] *= -0.4; }
    }
    this.sgeo.setDrawRange(0, this.sn); this.sgeo.attributes.position.needsUpdate = true;
    // 镜头震动衰减
    this.shake = Math.max(0, this.shake - dt * 2.2);
    this.flash = Math.max(0, this.flash - dt * 3);
  }
  addShake(v) { this.shake = Math.min(1.4, this.shake + v); }

  // 每帧：根据车辆状态生成烟尘 / 火花 / 水花
  cars(race, dt) {
    const W = this.world, snow = W.def.weather === 'snow', wet = W.weather.wet > 0.5, B = W.biome;
    const rate = W.q.particles;
    for (const c of race.cars) {
      if (c.t.out && c.t.outT > 0.5) continue;
      const sp = c.speed; if (sp < 2) continue;
      this.mark(c, dt);
      let n = 0;
      if (c.surf === 2) n = (c.drifting ? 2 : 1.0) * dt * 22 * rate;
      else if (c.drifting) n = 1.7 * dt * 22 * rate;
      else if (c.inp.brake > 0.7 && c.vF > 22 && Math.random() < 0.35) n = 0.5 * dt * 22 * rate;
      if (wet && sp > 14) n += dt * 30 * rate * (c.surf === 2 ? 0.5 : 1.1);
      const cnt = Math.floor(n) + (Math.random() < n % 1 ? 1 : 0);
      for (let k = 0; k < cnt; k++) {
        const bx = c.x - Math.sin(c.h) * c.vis.dims.axB * -1, bz = c.z - Math.cos(c.h) * c.vis.dims.axB * -1;
        const ox = (Math.random() - 0.5) * 1.8, oz = (Math.random() - 0.5) * 1.8, j = (Math.random() - 0.5) * 2;
        if (c.surf === 2) { const r = hexRgb(B.detail === 'snow' ? 0xf4f8fc : (B.detail === 'grass' ? mixHex(B.verge, B.sand, 0.5) : B.sand)), k2 = 0.72 + Math.random() * 0.2; this.emit(bx + ox, c.y + 0.2, bz + oz, -c.vx * 0.12 + j, 0.7 + Math.random() * 0.7, -c.vz * 0.12 + j, r[0] * k2, r[1] * k2, r[2] * k2, 0.3, 0.6 + Math.random() * 0.4, 0.9, 0.25, 0.22); }
        else if (wet) this.emit(bx + ox, c.y + 0.15, bz + oz, -c.vx * 0.2 + j, 2.2 + Math.random() * 2, -c.vz * 0.2 + j, 0.78, 0.84, 0.92, 0.16, 0.32, 0.9, -9, 0.3);
        else { const g2 = 0.58 + Math.random() * 0.1; this.emit(bx + ox, c.y + 0.2, bz + oz, -c.vx * 0.08 + j, 0.6 + Math.random() * 0.6, -c.vz * 0.08 + j, g2, g2, g2 + 0.02, 0.3, 0.8 + Math.random() * 0.45, 1.2, 0.22, 0.26); }
      }
      if (c.scrape > 6 && Math.random() < 0.7) {
        const tr = W.track, sd = sign(c._p.lat);
        this.sparks(c.x + tr.rx[c.i] * sd * 0.9, c.y + 0.3, c.z + tr.rz[c.i] * sd * 0.9, -tr.rx[c.i] * sd, -tr.rz[c.i] * sd, 3);
      }
    }
  }
  dispose() {
    this.world.scene.remove(this.points, this.spark, this.marks);
    this.geo.dispose(); this.mat.dispose(); this.sgeo.dispose(); this.spark.material.dispose(); this.mgeo.dispose(); this.marks.material.dispose();
  }
};
