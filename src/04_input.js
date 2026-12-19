// ============================================================================
// 04_input.js — 键盘 / 触屏 / 手柄输入
// ============================================================================
'use strict';

G.Input = class {
  constructor() {
    this.key = {}; this.touch = {}; this.pad = {};
    this.state = { throttle: 0, brake: 0, steer: 0, hand: 0, nitro: 0 };
    this.steer = 0; this.events = []; this.enabled = true;
    const nav = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab'];
    addEventListener('keydown', (e) => {
      if (e.repeat) return;
      this.key[e.code] = true;
      this.events.push(e.code);
      if (nav.includes(e.code) && !e.target.closest('input,select')) e.preventDefault();
      if (e.code === 'KeyH') { const h = document.getElementById('hud'); if (h && !h.classList.contains('hidden')) document.body.classList.toggle('nohud'); }
    });
    addEventListener('keyup', (e) => { this.key[e.code] = false; });
    addEventListener('blur', () => { this.key = {}; this.touch = {}; });
    // 触屏按钮：带 data-k 的元素
    for (const el of document.querySelectorAll('[data-k]')) {
      const k = el.dataset.k, on = (v) => { this.touch[k] = v; el.classList.toggle('on', v); };
      el.addEventListener('pointerdown', (e) => { e.preventDefault(); el.setPointerCapture(e.pointerId); on(true); });
      el.addEventListener('pointerup', () => on(false));
      el.addEventListener('pointercancel', () => on(false));
      el.addEventListener('lostpointercapture', () => on(false));
    }
  }
  // 一次性按键事件（每帧取走）
  take(code) { const i = this.events.indexOf(code); if (i < 0) return false; this.events.splice(i, 1); return true; }
  clearEvents() { this.events.length = 0; }

  read(dt) {
    const k = this.key, t = this.touch, s = this.state;
    let gas = (k.KeyW || k.ArrowUp || t.gas) ? 1 : 0;
    let brake = (k.KeyS || k.ArrowDown || t.brake) ? 1 : 0;
    let left = (k.KeyA || k.ArrowLeft || t.left) ? 1 : 0, right = (k.KeyD || k.ArrowRight || t.right) ? 1 : 0;
    let hand = (k.Space || t.drift) ? 1 : 0, nitro = (k.ShiftLeft || k.ShiftRight || k.KeyN || t.nitro) ? 1 : 0;
    // 手柄
    const pads = navigator.getGamepads ? navigator.getGamepads() : null;
    this.pad.active = false;
    for (const p of pads) {
      if (!p || !p.connected) continue;
      const ax = p.axes[0] || 0, b = p.buttons;
      if (Math.abs(ax) > 0.12) { left = ax < -0.12 ? -ax : 0; right = ax > 0.12 ? ax : 0; }
      if (b[7]) gas = Math.max(gas, b[7].value); if (b[0]) gas = Math.max(gas, 1);
      if (b[6]) brake = Math.max(brake, b[6].value); if (b[2]) brake = Math.max(brake, 1);
      if (b[5] || b[4]) hand = 1; if (b[1] || b[3]) nitro = 1;
      this.pad.active = true;
      for (const [i, code] of [[9, 'Escape'], [8, 'KeyR'], [3, 'KeyC'], [12, 'KeyR']]) if (b[i] && b[i].pressed && !this.pad['b' + i]) this.events.push(code);
      this.pad.b9 = !!(b[9] && b[9].pressed); this.pad.b8 = !!(b[8] && b[8].pressed); this.pad.b3 = !!(b[3] && b[3].pressed); this.pad.b12 = !!(b[12] && b[12].pressed);
      break;
    }
    if (!this.enabled) { gas = brake = hand = nitro = left = right = 0; }
    const target = right - left;
    // 转向渐变：打方向快、回正更快
    const rate = (target === 0 || target * this.steer < 0) ? 9 : (Math.abs(target) > 0.5 ? 5.5 : 8);
    this.steer = damp(this.steer, target, rate, dt);
    if (Math.abs(this.steer) < 0.002) this.steer = 0;
    s.throttle = gas; s.brake = brake; s.steer = this.steer; s.hand = hand; s.nitro = nitro;
    // 手动换挡边沿：E / Q（触屏为升档 / 降档按钮）
    const upK = (k.KeyE || t.up) ? 1 : 0, dnK = (k.KeyQ || t.down) ? 1 : 0;
    s.up = upK && !this._pu; s.down = dnK && !this._pd; this._pu = upK; this._pd = dnK;
    return s;
  }
};
