// ============================================================================
// 02_core.js — 命名空间 / 数学工具 / 随机与噪声 / 配置数据 / 存档
// ============================================================================
'use strict';
const G = (typeof window !== 'undefined' ? window : globalThis).G = { version: '1.0.0' };

// ---------------------------------------------------------------- 数学工具
const PI = Math.PI, TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const lerp = (a, b, t) => a + (b - a) * t;
const smoothstep = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const damp = (cur, target, rate, dt) => target + (cur - target) * Math.exp(-rate * dt);
const wrapAngle = (a) => { a = (a + PI) % TAU; if (a < 0) a += TAU; return a - PI; };
const sign = (v) => (v < 0 ? -1 : 1);
const easeOutCubic = (t) => 1 - Math.pow(1 - clamp01(t), 3);
const easeInOutCubic = (t) => { t = clamp01(t); return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };
const easeOutBack = (t) => { t = clamp01(t); const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); };

// ---------------------------------------------------------------- 随机与噪声
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function hash2(ix, iz, seed) {
  let h = Math.imul(ix | 0, 374761393) ^ Math.imul(iz | 0, 668265263) ^ Math.imul((seed | 0) + 1013, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
function vnoise(x, z, seed) {
  const ix = Math.floor(x), iz = Math.floor(z);
  const fx = x - ix, fz = z - iz;
  const u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz, seed), b = hash2(ix + 1, iz, seed), c = hash2(ix, iz + 1, seed), d = hash2(ix + 1, iz + 1, seed);
  return lerp(lerp(a, b, u), lerp(c, d, u), v);
}
function fbm(x, z, oct, seed) {
  let s = 0, a = 0.5, f = 1, n = 0;
  for (let i = 0; i < oct; i++) { s += a * vnoise(x * f, z * f, seed + i * 17); n += a; a *= 0.5; f *= 2.03; }
  return s / n;
}

// ---------------------------------------------------------------- 格式化
function fmtTime(ms) {
  if (ms == null || !isFinite(ms) || ms < 0) return '--:--.---';
  ms = Math.round(ms);
  const m = Math.floor(ms / 60000), s = Math.floor((ms % 60000) / 1000), r = ms % 1000;
  return m + ':' + String(s).padStart(2, '0') + '.' + String(r).padStart(3, '0');
}
function fmtNum(n) { return Math.round(n).toLocaleString('en-US'); }
function hexCss(hex) { return '#' + hex.toString(16).padStart(6, '0'); }
function hexRgb(hex) { return [((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255]; }
function mixHex(a, b, t) {
  const A = hexRgb(a), B = hexRgb(b);
  const r = Math.round(lerp(A[0], B[0], t) * 255), g = Math.round(lerp(A[1], B[1], t) * 255), bl = Math.round(lerp(A[2], B[2], t) * 255);
  return (r << 16) | (g << 8) | bl;
}

// ---------------------------------------------------------------- 事件总线
const _ev = {};
G.on = (name, fn) => { (_ev[name] = _ev[name] || []).push(fn); };
G.emit = (name, a, b, c) => { const l = _ev[name]; if (l) for (let i = 0; i < l.length; i++) l[i](a, b, c); };

// ---------------------------------------------------------------- 画质 / 天气 / 时段
G.QUALITY = {
  low:    { name: '低',   pr: 0.8, shadow: 0,    trees: 0.45, particles: 0.5, aniso: 2,  cell: 14, grass: 0 },
  medium: { name: '中',   pr: 1.0, shadow: 1024, trees: 0.75, particles: 0.8, aniso: 4,  cell: 11, grass: 0.5 },
  high:   { name: '高',   pr: 1.0, shadow: 2048, trees: 1.0,  particles: 1.0, aniso: 8,  cell: 9,  grass: 1 },
  ultra:  { name: '极致', pr: 1.5, shadow: 2048, trees: 1.4,  particles: 1.3, aniso: 16, cell: 8,  grass: 1 },
};
G.QUALITY_ORDER = ['low', 'medium', 'high', 'ultra'];

G.WEATHERS = {
  clear: { name: '晴',   fogMul: 1.0,  grip: 1.0,  wet: 0,   rain: 0,   snow: 0,   lightning: 0 },
  rain:  { name: '雨',   fogMul: 0.55, grip: 0.86, wet: 1,   rain: 1,   snow: 0,   lightning: 0 },
  storm: { name: '雷暴', fogMul: 0.45, grip: 0.80, wet: 1,   rain: 1.6, snow: 0,   lightning: 1 },
  snow:  { name: '雪',   fogMul: 0.5,  grip: 0.84, wet: 0.3, rain: 0,   snow: 1,   lightning: 0 },
  fog:   { name: '雾',   fogMul: 0.28, grip: 0.95, wet: 0.2, rain: 0,   snow: 0,   lightning: 0 },
};

// 时段预设：天空渐变 / 太阳 / 雾 / 环境光
G.TIMES = {
  day:      { hdr: 'day', name: '白天', top: 0x2a78d8, hor: 0xa9d8f5, bot: 0xdcefff, sun: 0xfff2cf, sunDir: [0.5, 0.75, 0.3],   sunI: 2.7, hemiSky: 0xd6ecff, hemiGnd: 0x8f8a6a, hemiI: 1.15, fog: 0xc4e2f5, stars: 0,    cloud: 0xffffff, cloudA: 0.85, expo: 1.0,  night: 0 },
  sunset:   { hdr: 'dusk', name: '黄昏', top: 0x2b3f8c, hor: 0xff9e5e, bot: 0xffd9a0, sun: 0xffb066, sunDir: [-0.75, 0.17, 0.4], sunI: 2.4, hemiSky: 0xffc9a0, hemiGnd: 0x6a5548, hemiI: 0.95, fog: 0xf0b48a, stars: 0.15, cloud: 0xffb48a, cloudA: 0.9,  expo: 1.0,  night: 0.3 },
  dusk:     { hdr: 'dusk', name: '傍晚', top: 0x141a4a, hor: 0xb0507a, bot: 0xf09a6a, sun: 0xff8a5a, sunDir: [-0.8, 0.07, 0.45], sunI: 1.5, hemiSky: 0x8a78c8, hemiGnd: 0x40384a, hemiI: 1.05, fog: 0x7a5a86, stars: 0.5,  cloud: 0xc0708a, cloudA: 0.7,  expo: 1.05, night: 0.65 },
  night:    { hdr: 'night', name: '夜晚', top: 0x05081c, hor: 0x1a2452, bot: 0x232c5c, sun: 0xa8c4ff, sunDir: [0.4, 0.6, -0.5],   sunI: 1.05, hemiSky: 0x5a70c0, hemiGnd: 0x24243a, hemiI: 1.2,  fog: 0x141c3c, stars: 1,    cloud: 0x2a3460, cloudA: 0.5,  expo: 1.15, night: 1 },
  dawn:     { hdr: 'day', name: '清晨', top: 0x4a6fb8, hor: 0xffc9b0, bot: 0xffe6d0, sun: 0xffd2a8, sunDir: [0.8, 0.15, -0.35], sunI: 1.9, hemiSky: 0xc8d8f8, hemiGnd: 0x70705a, hemiI: 1.0,  fog: 0xe6d2cc, stars: 0.1,  cloud: 0xffd8c8, cloudA: 0.8,  expo: 1.0,  night: 0.2 },
  overcast: { hdr: 'day', name: '阴天', top: 0x8fa3b8, hor: 0xc9d3dc, bot: 0xdfe6ec, sun: 0xe8eef5, sunDir: [0.3, 0.8, 0.2],    sunI: 1.5, hemiSky: 0xdfe8f0, hemiGnd: 0x808890, hemiI: 1.25, fog: 0xc6d0da, stars: 0,    cloud: 0xb8c2cc, cloudA: 1,    expo: 0.95, night: 0 },
};

// ---------------------------------------------------------------- 地貌（Biome）
G.BIOMES = {
  coast:   { name: '海岸', g1: 0x5fa046, g2: 0x86bf52, g3: 0xb7c56c, rock: 0x8f8a7c, sand: 0xead9a2, hill: 16,  mount: 150, rough: 0.55, water: { level: -4,  color: 0x1f8fd0, deep: 0x0b4a8a }, barrier: 'fence',    verge: 0x7fb04f, lamps: 0.5, road: 0x33363c, detail: 'grass' },
  forest:  { name: '森林', g1: 0x3f7a3a, g2: 0x2f6a36, g3: 0x6a9a45, rock: 0x6f7468, sand: 0xcdbf8a, hill: 30,  mount: 170, rough: 0.8,  water: { level: -3,  color: 0x2f7f8c, deep: 0x174a5a }, barrier: 'log',      verge: 0x4f8a3c, lamps: 0,   road: 0x30333a, detail: 'grass' },
  city:    { name: '都市', g1: 0xa2a6ab, g2: 0xb4b8bc, g3: 0x8f9398, rock: 0x8e9399, sand: 0xa0a4a8, hill: 0,   mount: 0,   rough: 0.0,  water: null, barrier: 'concrete', verge: 0x9aa0a6, lamps: 1,   road: 0x34373c, detail: 'concrete' },
  desert:  { name: '峡谷', g1: 0xc9803f, g2: 0xd99a52, g3: 0xb86a35, rock: 0x9a4f2c, sand: 0xe2b877, hill: 22,  mount: 190, rough: 0.9,  water: null, barrier: 'guardrail', verge: 0xcf8e4a, lamps: 0.4, road: 0x39393c, detail: 'sand' },
  snow:    { name: '雪原', g1: 0xeef3f8, g2: 0xdfe8f2, g3: 0xf8fbfd, rock: 0x6c7684, sand: 0xd6dde6, hill: 26,  mount: 220, rough: 0.75, water: { level: -3,  color: 0x9fd0e8, deep: 0x5a9cc0 }, barrier: 'snowbank', verge: 0xe9f0f6, lamps: 0.4, road: 0x3a4048, detail: 'snow' },
  volcano: { name: '火山', g1: 0x2e2a2c, g2: 0x3a3234, g3: 0x241f22, rock: 0x1c181a, sand: 0x4a3c38, hill: 24,  mount: 200, rough: 1.0,  water: { level: -5,  color: 0xff5a10, deep: 0xb01a00, lava: 1 }, barrier: 'rock',     verge: 0x352e30, lamps: 0.6, road: 0x25262b, detail: 'rock' },
  stadium: { name: '赛场', g1: 0x58a548, g2: 0x6cb852, g3: 0x4c9844, rock: 0x8a8f86, sand: 0xd8c890, hill: 5,   mount: 60,  rough: 0.25, water: null, barrier: 'concrete', verge: 0x62a84c, lamps: 0.6, road: 0x2f3238, detail: 'grass' },
};

// ---------------------------------------------------------------- 车辆
G.CARS = [
  { id: 'gale',       name: '疾风 S1',    en: 'GALE S1',       cls: '跑车',   model: 'coupe', tpl: 'concept',   price: 0,      mass: 1200, stats: { spd: 5, acc: 5, han: 6, nit: 5 }, colors: [0xe5383b, 0x1d7dfa, 0xf2f2f2, 0xffb703, 0x2ec4b6, 0x222831] },
  { id: 'blaze',      name: '烈焰 GT',   en: 'BLAZE GT',      cls: '肌肉车', model: 'muscle', tpl: 'concept',  price: 8000,   mass: 1500, stats: { spd: 7, acc: 6, han: 4, nit: 6 }, colors: [0xff6b00, 0x111111, 0x8d0801, 0xf4d35e, 0x3a86ff, 0x6a994e] },
  { id: 'sandfox',    name: '沙狐 拉力', en: 'SANDFOX RALLY', cls: '拉力',   model: 'rally', tpl: 'concept',   price: 12000,  mass: 1150, offroad: 0.95, stats: { spd: 5, acc: 6, han: 7, nit: 5 }, colors: [0xf4f1de, 0x2a9d8f, 0xe76f51, 0x264653, 0xe9c46a, 0x9d4edd] },
  { id: 'leopard',    name: '雪豹 4x4',   en: 'SNOW LEOPARD',  cls: '越野',   model: 'suv', tpl: 'concept',     price: 15000,  mass: 2100, offroad: 1.0,  stats: { spd: 6, acc: 5, han: 5, nit: 7 }, colors: [0x4a5759, 0xdad7cd, 0xbc4749, 0x386641, 0x1d3557, 0xf2cc8f] },
  { id: 'arrow',      name: '银箭 1955',  en: 'SILVER ARROW',  cls: '古典',   model: 'classic', tpl: 'ferrari', price: 22000,  mass: 950,  stats: { spd: 6, acc: 5, han: 7, nit: 8 }, colors: [0xc0c5ce, 0xa4161a, 0x1b4332, 0x1d3557, 0xe9ecef, 0x6c757d] },
  { id: 'night',      name: '暗夜 V12',   en: 'NIGHT V12',     cls: '超跑',   model: 'super', tpl: 'ferrari',   price: 32000,  mass: 1350, stats: { spd: 8, acc: 7, han: 7, nit: 6 }, colors: [0x10002b, 0x5a189a, 0xff006e, 0x00b4d8, 0xf72585, 0xe0e1dd] },
  { id: 'thunder',    name: '雷霆 R1',    en: 'THUNDER R1',    cls: '方程式', model: 'formula', price: 45000,  mass: 800,  stats: { spd: 8, acc: 9, han: 10, nit: 4 }, colors: [0xd00000, 0x0077b6, 0xffba08, 0x38b000, 0x9d0208, 0xf8f9fa] },
  { id: 'phantom',    name: '幻影 X',     en: 'PHANTOM X',     cls: 'Hyper',  model: 'hyper', tpl: 'ferrari',   price: 65000,  mass: 1300, stats: { spd: 9, acc: 8, han: 8, nit: 7 }, colors: [0xf8f9fa, 0x0b132b, 0x00f5d4, 0xff5400, 0x7209b7, 0x3a0ca3] },
  { id: 'interceptor', name: '拦截者',    en: 'INTERCEPTOR',   cls: '警用',   model: 'police', tpl: 'ferrari',  price: 85000,  mass: 1700, stats: { spd: 8, acc: 8, han: 7, nit: 7 }, colors: [0x14213d, 0xfca311, 0xffffff, 0x111111, 0x7f1d1d, 0x1f2937] },
  { id: 'valkyrie',   name: '女武神',     en: 'VALKYRIE',      cls: '终极',   model: 'hyper2', tpl: 'ferrari',  price: 130000, mass: 1250, stats: { spd: 10, acc: 9, han: 9, nit: 9 }, colors: [0xffd60a, 0x001d3d, 0xe63946, 0x80ed99, 0xf72585, 0xffffff] },
  { id: 'scuderia',   name: '红鬃赛车',   en: 'SCUDERIA',      cls: '旗舰',   model: 'hyper', tpl: 'ferrari',   price: 165000, mass: 1320, stats: { spd: 9, acc: 9, han: 9, nit: 8 }, colors: [0xd90429, 0x111111, 0xf5f3f0, 0xffb703, 0x2b2d42, 0x0077b6] },
  { id: 'stradale',   name: '街霸 Strale', en: 'STRADALE',     cls: '赛道',   model: 'super', tpl: 'ferrari',   price: 210000, mass: 1280, stats: { spd: 10, acc: 10, han: 9, nit: 9 }, colors: [0xf5c211, 0x0b0b0d, 0xe5383b, 0x1d7dfa, 0x2ec4b6, 0xf2f2f2] },
];
G.carById = (id) => G.CARS.find((c) => c.id === id) || G.CARS[0];

// ---------------------------------------------------------------- 改装（5 类 × 5 级）
G.UPGRADES = [
  { id: 'eng',   name: '发动机', desc: '极速 +2.5% · 加速 +3%',        base: 1800 },
  { id: 'turbo', name: '涡轮',   desc: '加速 +4% · 氮气动力 +2%',      base: 1500 },
  { id: 'tire',  name: '轮胎',   desc: '抓地力 +3%',                  base: 1600 },
  { id: 'susp',  name: '悬挂',   desc: '抓地力 +1.5% · 越野 +0.1',     base: 1300 },
  { id: 'nit',   name: '氮气',   desc: '氮气动力与容量 +8%',            base: 1700 },
];
G.upgById = (id) => G.UPGRADES.find((u) => u.id === id) || G.UPGRADES[0];
G.UPG_MAX = 5;
G.upgCost = (level, id) => Math.round(((id ? G.upgById(id).base : 1500)) * Math.pow(level + 1, 1.7) / 100) * 100;
// 基础性能 + 改装等级 → 实际物理参数
G.applyUpgrades = function (base, u) {
  u = u || {};
  const e = u.eng || 0, t = u.turbo || 0, ti = u.tire || 0, su = u.susp || 0, ni = u.nit || 0;
  return {
    vmax: base.vmax * (1 + 0.025 * e),
    acc: base.acc * (1 + 0.03 * e + 0.04 * t),
    grip: base.grip * (1 + 0.03 * ti + 0.015 * su),
    nitroPow: base.nitroPow * (1 + 0.02 * t + 0.08 * ni),
    nitroDur: base.nitroDur * (1 + 0.08 * ni),
    mass: base.mass, offroad: Math.min(1, (base.offroad || 0.6) + 0.1 * su),
  };
};
// 根据基础属性 + 改装等级计算物理参数
G.carStats = function (id) {
  const c = G.carById(id), s = c.stats;
  return G.applyUpgrades({
    vmax: 50 + s.spd * 4.2, acc: 5.5 + s.acc * 0.75, grip: 11 + s.han * 0.8,
    nitroPow: 9 + s.nit * 0.5, nitroDur: 2.2 + s.nit * 0.25, mass: c.mass || 1200, offroad: c.offroad || 0.6,
  }, G.save.upg[id] || {});
};

// ---------------------------------------------------------------- 赛道（控制点：x, z, y）
G.TRACKS = [
  {
    id: 'stadium', name: '疾风竞技场', en: 'GALE ARENA', biome: 'stadium', time: 'day', weather: 'clear', laps: 3, width: 9.5, diff: 1,
    desc: '短小精悍的环形赛道，新手练手首选', boosts: [0.16, 0.55],
    points: [[0, 0, 0], [150, 0, 0], [300, 0, 0], [400, -30, 0], [450, -120, 0], [420, -220, 0], [330, -270, 0], [230, -250, 0], [160, -200, 0], [100, -230, 0], [20, -280, 0], [-80, -260, 0], [-130, -170, 0], [-130, -60, 0], [-80, 0, 0]],
  },
  {
    id: 'coast', name: '碧海环线', en: 'AZURE COAST', biome: 'coast', time: 'day', weather: 'clear', laps: 3, width: 8.5, diff: 1,
    desc: '阳光、沙滩与海风，宽阔流畅的滨海公路', boosts: [0.1, 0.42, 0.72],
    points: [[140, 0, 0], [322, 0, 0], [504, 0, 0], [658, -35, 1.5], [763, -140, 5], [784, -280, 10], [714, -406, 15], [588, -462, 19], [462, -448, 20], [350, -504, 18], [224, -588, 15], [70, -616, 13], [-70, -560, 10], [-140, -434, 8], [-154, -280, 5], [-126, -140, 2.5], [-56, -42, 0], [42, 0, 0]],
  },
  {
    id: 'forest', name: '翡翠森林', en: 'EMERALD FOREST', biome: 'forest', time: 'dawn', weather: 'fog', laps: 3, width: 8, diff: 2,
    desc: '晨雾弥漫的林间山道，发卡弯与隧道考验技术', boosts: [0.08, 0.5, 0.86],
    tunnel: [[3, 5]], bridge: [[13, 15], [16, 18]],
    points: [[80, 0, 0], [220, 0, 0], [360, -10, 2], [460, -80, 6], [500, -200, 11], [470, -320, 16], [380, -390, 19], [300, -380, 18], [270, -300, 15], [255, -220, 12], [210, -175, 11], [160, -215, 12], [150, -300, 15], [100, -370, 17], [10, -400, 17], [-80, -370, 15], [-120, -260, 11], [-110, -140, 6], [-60, -40, 2], [10, 0, 0]],
  },
  {
    id: 'city', name: '天际都市', en: 'SKYLINE CITY', biome: 'city', time: 'day', weather: 'clear', laps: 3, width: 8.5, diff: 2,
    desc: '晴空下的玻璃幕墙与林荫大道，现代都市的街谷快线', boosts: [0.12, 0.4, 0.62, 0.9],
    tunnel: [[12, 14]],
    points: [[100, 0, 0], [300, 0, 0], [500, 0, 0], [600, -30, 0], [640, -130, 0], [640, -300, 0], [600, -400, 0], [500, -440, 0], [380, -440, 0], [300, -420, 0], [275, -330, 0], [270, -230, 0], [230, -165, 0], [150, -165, 0], [95, -230, 0], [90, -330, 0], [50, -420, 0], [-60, -440, 0], [-130, -400, 0], [-160, -300, 0], [-160, -150, 0], [-120, -40, 0], [-30, 0, 0]],
  },
  {
    id: 'canyon', name: '赤焰峡谷', en: 'CRIMSON CANYON', biome: 'desert', time: 'sunset', weather: 'clear', laps: 3, width: 8, diff: 3,
    desc: '落日余晖中的连续发卡弯，从台地一路俯冲', boosts: [0.1, 0.36, 0.6, 0.84],
    points: [[100, 0, 0], [300, 0, 0], [480, 10, 2], [600, -50, 8], [660, -180, 16], [640, -340, 26], [560, -470, 36], [420, -540, 44], [250, -560, 50], [90, -560, 54], [-40, -530, 56], [-100, -470, 52], [-50, -410, 48], [60, -400, 44], [130, -350, 40], [60, -300, 36], [-60, -290, 32], [-140, -240, 27], [-70, -180, 22], [50, -170, 17], [120, -120, 12], [40, -70, 7], [-60, -80, 4], [-150, -50, 2], [-150, 10, 0], [-50, 15, 0]],
  },
  {
    id: 'snow', name: '极寒雪峰', en: 'FROST PEAK', biome: 'snow', time: 'overcast', weather: 'snow', laps: 3, width: 8, diff: 3,
    desc: '冰湖直道暗藏杀机，雪山发卡弯考验胆量', boosts: [0.2, 0.6, 0.85],
    ice: [[0, 2]],
    points: [[0, 0, 0], [250, 0, 0], [500, 0, 0], [640, -40, 4], [700, -160, 10], [680, -300, 18], [600, -420, 26], [480, -480, 32], [340, -485, 36], [230, -480, 38], [185, -440, 38], [230, -400, 36], [330, -400, 34], [390, -360, 32], [340, -320, 30], [220, -320, 28], [100, -330, 26], [0, -300, 24], [-70, -220, 20], [-90, -110, 12], [-60, -20, 3]],
  },
  {
    id: 'volcano', name: '熔岩炼狱', en: 'MAGMA CORE', biome: 'volcano', time: 'dusk', weather: 'clear', laps: 3, width: 8, diff: 4,
    desc: '穿梭于火山与熔岩之间，连续 S 弯令人窒息', boosts: [0.1, 0.3, 0.55, 0.8],
    tunnel: [[10, 12]], bridge: [[15, 17]],
    points: [[0, 0, 0], [200, 0, 0], [380, -10, 2], [520, -70, 6], [590, -190, 12], [570, -330, 18], [480, -430, 24], [350, -470, 28], [230, -460, 30], [190, -370, 28], [240, -300, 24], [340, -290, 20], [390, -220, 16], [350, -140, 12], [240, -120, 10], [120, -150, 10], [20, -200, 12], [-100, -160, 10], [-150, -70, 4], [-110, -10, 0]],
  },
];
G.trackById = (id) => G.TRACKS.find((t) => t.id === id) || G.TRACKS[0];

G.DIFFS = [
  { name: '新手', ai: 0.84, aggr: 0.4, rubber: 1.0 },
  { name: '普通', ai: 0.92, aggr: 0.6, rubber: 0.8 },
  { name: '困难', ai: 0.985, aggr: 0.8, rubber: 0.5 },
  { name: '大师', ai: 1.04, aggr: 1.0, rubber: 0.25 },
];
G.POINTS = [25, 18, 15, 12, 10, 8, 6, 4, 2, 1, 0, 0];

G.CUPS = [
  { id: 'c1', name: '青铜杯', en: 'BRONZE CUP',   diff: 0, cars: 6,  laps: 2, races: ['stadium', 'coast', 'forest'],                need: 0,  reward: 3000 },
  { id: 'c2', name: '白银杯', en: 'SILVER CUP',   diff: 1, cars: 8,  laps: 3, races: ['forest', 'city', 'canyon'],                  need: 3,  reward: 6000 },
  { id: 'c3', name: '黄金杯', en: 'GOLD CUP',     diff: 2, cars: 8,  laps: 3, races: ['canyon', 'snow', 'city'],                    need: 8,  reward: 12000 },
  { id: 'c4', name: '白金杯', en: 'PLATINUM CUP', diff: 2, cars: 10, laps: 3, races: ['snow', 'volcano', 'coast', 'city'],         need: 15, reward: 20000 },
  { id: 'c5', name: '钻石杯', en: 'DIAMOND CUP',  diff: 3, cars: 12, laps: 4, races: ['volcano', 'snow', 'canyon', 'city'],        need: 22, reward: 40000 },
];

G.MODES = [
  { id: 'champ',   name: '锦标赛',   en: 'CHAMPIONSHIP',    desc: '连续多场积分赛，争夺奖杯与奖金' },
  { id: 'quick',   name: '快速比赛', en: 'QUICK RACE',      desc: '自选赛道、圈数与对手强度' },
  { id: 'time',    name: '计时赛',   en: 'TIME TRIAL',      desc: '与自己的幽灵车竞速，冲击金牌圈速' },
  { id: 'drift',   name: '漂移赛',   en: 'DRIFT ATTACK',    desc: '用最华丽的甩尾征服每一个弯道' },
  { id: 'elim',    name: '淘汰赛',   en: 'ELIMINATION',     desc: '每隔一段时间淘汰最后一名，活到最后' },
  { id: 'rush',    name: '检查点',   en: 'CHECKPOINT RUSH', desc: '在车流中穿梭，抵达检查点续命' },
  { id: 'pursuit', name: '追缉',     en: 'HOT PURSUIT',     desc: '甩开警车围堵，不要被逮捕' },
];

// ---------------------------------------------------------------- 生涯 / 段位 / 每日任务（对标巅峰极速的成长线）
G.CAREER = [
  { name: '城市起步',   race: { mode: 'quick', track: 'stadium', laps: 2, rivals: 3, diff: 0 }, goal: { k: 'finish' },            reward: 600,  tip: '熟悉油门、刹车与转向' },
  { name: '海岸巡航',   race: { mode: 'quick', track: 'coast',   laps: 2, rivals: 3, diff: 0 }, goal: { k: 'pos', v: 3 },        reward: 800,  tip: '学会在直道用氮气' },
  { name: '甩尾入门',   race: { mode: 'drift', track: 'stadium', duration: 90 },                  goal: { k: 'score', v: 6000 },   reward: 900,  tip: '拉手刹入弯，反打方向' },
  { name: '翡翠森林',   race: { mode: 'quick', track: 'forest',  laps: 2, rivals: 5, diff: 1 }, goal: { k: 'pos', v: 3 },        reward: 1100, tip: '发卡弯前提前减速' },
  { name: '幽灵对手',   race: { mode: 'time',  track: 'coast',   laps: 2 },                       goal: { k: 'finish' },           reward: 1000, tip: '计时赛：追逐自己的最佳圈' },
  { name: '都市争锋',   race: { mode: 'elim',  track: 'city',    laps: 99, rivals: 5, diff: 1 }, goal: { k: 'elim' },            reward: 1500, tip: '淘汰赛：别做最后一名' },
  { name: '峡谷狂飙',   race: { mode: 'quick', track: 'canyon',  laps: 2, rivals: 5, diff: 2 }, goal: { k: 'pos', v: 2 },        reward: 1600, tip: '高速弯：轻踩刹车' },
  { name: '检查点冲刺', race: { mode: 'rush',  track: 'city',    duration: 45, rivals: 11 },     goal: { k: 'cp', v: 8 },         reward: 1400, tip: '在车流中穿梭续命' },
  { name: '甩开警车',   race: { mode: 'pursuit', track: 'coast', survive: 70, rivals: 3 },       goal: { k: 'escape' },           reward: 1700, tip: '别让警车贴身追尾' },
  { name: '雪峰漂移',   race: { mode: 'drift', track: 'snow',    duration: 90 },                  goal: { k: 'score', v: 9000 },   reward: 1800, tip: '雪地抓地力更低，动作要轻' },
  { name: '熔岩之王',   race: { mode: 'quick', track: 'volcano', laps: 2, rivals: 7, diff: 3 }, goal: { k: 'pos', v: 1 },        reward: 2600, tip: '冠军才算过关' },
  { name: '终极对决',   race: { mode: 'quick', track: 'city',    laps: 2, rivals: 7, diff: 4 }, goal: { k: 'pos', v: 1 },        reward: 4000, tip: '车手之路的最后一关' },
];
G.careerGoalText = function (g) {
  switch (g.k) { case 'finish': return '完成比赛'; case 'pos': return '获得前 ' + g.v + ' 名'; case 'score': return '漂移得分 ≥ ' + fmtNum(g.v); case 'elim': return '赢得淘汰赛'; case 'cp': return '通过 ' + g.v + ' 个检查点'; case 'escape': return '成功逃脱追捕'; }
  return '';
};
G.careerMet = function (m, r) {
  const g = m.goal;
  switch (g.k) { case 'finish': return true; case 'pos': return r.pos <= g.v; case 'score': return (r.score || 0) >= g.v; case 'elim': return !!r.elimWin; case 'cp': return (r.cp || 0) >= g.v; case 'escape': return !!r.escape; }
  return false;
};
G.RANKS = [
  { p: 0, name: '青铜', c: '#c98b5a' }, { p: 250, name: '白银', c: '#c9d2dc' }, { p: 650, name: '黄金', c: '#ffd24a' },
  { p: 1200, name: '铂金', c: '#7fe3e0' }, { p: 2000, name: '钻石', c: '#8fb6ff' }, { p: 3200, name: '大师', c: '#ff8fd6' },
  { p: 4800, name: '极速车神', c: '#ff5a3c' },
];
G.rankInfo = function (pts) {
  let i = 0; for (let k = 0; k < G.RANKS.length; k++) if (pts >= G.RANKS[k].p) i = k;
  const cur = G.RANKS[i], next = G.RANKS[i + 1];
  const span = next ? next.p - cur.p : 1, got = next ? clamp01((pts - cur.p) / span) : 1;
  return { i, cur, next, got, need: next ? next.p - pts : 0 };
};
G.todayStr = function () { const d = new Date(); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); };
G.ensureDaily = function () {
  const S = G.save;
  if (!S.daily || S.daily.d !== G.todayStr()) {
    S.daily = { d: G.todayStr(), tasks: [
      { id: 'races', name: '完成 3 场比赛', target: 3, prog: 0, reward: 800, got: 0 },
      { id: 'wins', name: '赢得 2 场比赛', target: 2, prog: 0, reward: 1200, got: 0 },
      { id: 'top3', name: '进入前 3 名 2 次', target: 2, prog: 0, reward: 900, got: 0 },
      { id: 'drift', name: '累计漂移得分 6000', target: 6000, prog: 0, reward: 700, got: 0 },
    ], duel: 0 };
    G.persist();
  }
  return S.daily;
};

// ---------------------------------------------------------------- 存档
const SAVE_KEY = 'galeforce_racing_save_v1';
function defaultSave() {
  return {
    v: 1, coins: 2500, car: 'gale', owned: { gale: true }, upg: {}, paint: {}, skins: { stock: true }, skin: {},
    cups: {}, bestLap: {}, bestRace: {}, ghost: {}, drift: {}, rush: {}, pursuit: {}, elim: {},
    stats: { races: 0, wins: 0, dist: 0, drift: 0, topSpeed: 0, air: 0, nearMiss: 0 },
    settings: { quality: 'auto', master: 0.8, music: 0.55, sfx: 0.9, shake: true, unit: 'kmh', camera: 0, trans: 'auto', assist: 1, abs: true, esp: true },
    seen: {}, tut: 0, rank: { pts: 0 }, career: { done: 0 }, daily: null,
  };
}
function mergeSave(def, d) {
  for (const k in d) {
    if (d[k] && typeof d[k] === 'object' && !Array.isArray(d[k]) && def[k] && typeof def[k] === 'object') mergeSave(def[k], d[k]);
    else def[k] = d[k];
  }
  return def;
}
G.loadSave = function () {
  const def = defaultSave();
  try {
    const raw = (typeof localStorage !== 'undefined') && localStorage.getItem(SAVE_KEY);
    if (raw) mergeSave(def, JSON.parse(raw));
  } catch (e) { /* 忽略损坏的存档 */ }
  if (!G.carById(def.car) || !def.owned[def.car]) def.car = 'gale';
  // 旧存档迁移：轮胎改装键 han → tire；皮肤默认已拥有原厂漆
  for (const k in def.upg) { const u = def.upg[k]; if (u && u.han) { u.tire = Math.max(u.tire || 0, u.han); delete u.han; } }
  if (!def.skins) def.skins = {}; def.skins.stock = true; if (!def.skin) def.skin = {};
  return def;
};
G.persist = function () {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(G.save)); } catch (e) { /* 无痕模式等 */ }
};
G.resetSave = function () { G.save = defaultSave(); G.persist(); };
G.save = G.loadSave();
