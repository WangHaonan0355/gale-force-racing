// ============================================================================
// 05c_pbr.js — 真实 PBR 贴图材质（素材：Poly Haven CC0，2K）
//   G.PBR.tex(name) → { map, normalMap, roughMap }；G.PBR.ground(opts)；G.PBR.surface(name, opts)
// ============================================================================
'use strict';

const PBR = (G.PBR = {});
const PBR_GROUND_OPTS = {};

PBR.tex = function (name, repeat) {
  const t = (PBR._t = PBR._t || {});
  const r = repeat || [1, 1], key = name + '@' + r.join(',');
  if (t[key]) return t[key];
  const map = G.A.tex(name, '_d', true, r), normalMap = G.A.tex(name, '_n', false, r), roughMap = G.A.tex(name, '_r', false, r);
  return (t[key] = { map, normalMap, roughMap });
};

PBR.surface = function (name, opts) {
  opts = opts || {};
  const t = PBR.tex(name, opts.repeat || [1, 1]);
  const m = new THREE.MeshStandardMaterial({
    map: t.map, normalMap: t.normalMap, roughnessMap: opts.roughMap === false ? null : t.roughMap,
    roughness: opts.roughness == null ? 0.9 : opts.roughness, metalness: opts.metalness || 0,
    color: opts.color == null ? 0xffffff : opts.color,
  });
  m.normalScale.setScalar(opts.nscale == null ? 1 : opts.nscale);
  return m;
};

// 大面积地形：世界坐标混合 base（地面）/ rock（陡坡）/ low（低洼沙地）
PBR.ground = function (opts) {
  opts = opts || {};
  const o = Object.assign({ scale: 0.14, rockScale: 0.085, nscale: 1, rock: 'rock', base: 'grass', low: null, lowY: -2, lowRange: 3, tint: null, tintB: [1, 1, 1], tintR: [1, 1, 1], tintL: [1, 1, 1] }, opts);
  const tb = PBR.tex(o.base), tr = PBR.tex(o.rock), tl = o.low ? PBR.tex(o.low) : tb;
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 });
  if (o.tint) mat.color.setHex(o.tint);
  mat.customProgramCacheKey = () => 'pbrg' + JSON.stringify(o);
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.tB = { value: tb.map }; sh.uniforms.nB = { value: tb.normalMap };
    sh.uniforms.tR = { value: tr.map }; sh.uniforms.nR = { value: tr.normalMap };
    sh.uniforms.tL = { value: tl.map }; sh.uniforms.nL = { value: tl.normalMap };
    sh.uniforms.uLowY = { value: o.lowY }; sh.uniforms.uLowR = { value: o.lowRange };
    sh.uniforms.uScale = { value: o.scale }; sh.uniforms.uRScale = { value: o.rockScale }; sh.uniforms.uLowScale = { value: o.scale * 1.1 };
    sh.uniforms.uNScale = { value: 1.15 * o.nscale }; sh.uniforms.uUseLow = { value: o.low ? 1 : 0 };
    sh.uniforms.uRA = { value: o.rockA == null ? 0.93 : o.rockA }; sh.uniforms.uRB = { value: o.rockB == null ? 0.66 : o.rockB };
    sh.uniforms.uTintB = { value: new THREE.Vector3(o.tintB[0], o.tintB[1], o.tintB[2]) }; sh.uniforms.uTintR = { value: new THREE.Vector3(o.tintR[0], o.tintR[1], o.tintR[2]) }; sh.uniforms.uTintL = { value: new THREE.Vector3(o.tintL[0], o.tintL[1], o.tintL[2]) };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWP; varying vec3 vWN;')
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nvWN = normalize(mat3(modelMatrix) * objectNormal);')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWP = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec3 vWP; varying vec3 vWN;
uniform sampler2D tB, nB, tR, nR, tL, nL;
uniform float uLowY, uLowR, uScale, uRScale, uLowScale, uNScale, uUseLow, uRA, uRB;
uniform vec3 uTintB, uTintR, uTintL;
float pbrHash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float pbrNoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(pbrHash(i), pbrHash(i+vec2(1.,0.)), f.x), mix(pbrHash(i+vec2(0.,1.)), pbrHash(i+vec2(1.,1.)), f.x), f.y); }
vec3 pbrTN(vec3 wN, vec2 uv, vec3 t, vec2 uv2, vec3 t2, vec2 uv3, vec3 t3) {
  // 世界空间法线扰动：用世界法线构造切线基
  vec3 T = normalize(cross(vec3(0.0, 1.0, 0.0), wN) + vec3(1e-4, 0.0, 0.0)); vec3 B = cross(wN, T);
  return T * t.x + B * t.y + wN * t.z;
}`)
      .replace('#include <map_fragment>', `{
  vec3 wn = normalize(vWN);
  float slope = smoothstep(uRA, uRB, wn.y);
  float lowW = uUseLow > 0.5 ? 1.0 - smoothstep(uLowY, uLowY + uLowR, vWP.y) : 0.0;
  float wR = clamp(slope, 0.0, 1.0); float wL = clamp(lowW, 0.0, 1.0) * (1.0 - wR);
  float wB = max(0.001, 1.0 - wR - wL); float ws = wB + wR + wL;
  // 地面层：双尺度 + 细节层，打破平铺感
  vec2 uvB = vWP.xz * uScale, uvB2 = uvB * 0.31 + vec2(1.7, 4.3), uvB3 = uvB * 4.3 + vWP.xz * 0.02;
  vec3 b1 = texture2D(tB, uvB).rgb, b2 = texture2D(tB, uvB2).rgb, b3 = texture2D(tB, uvB3).rgb;
  float pn = pbrNoise(vWP.xz * 0.021 + vec2(3.7, 1.9));
  vec3 colB = mix(b1, b2, 0.32 + 0.26 * pn) * (0.80 + 0.40 * b3.g);
  vec3 colL = texture2D(tL, vWP.xz * uLowScale).rgb;
  // 陡坡：三平面投影，避免立面拉伸
  vec3 tw = pow(abs(wn), vec3(4.0)); tw /= (tw.x + tw.y + tw.z + 1e-4);
  vec3 rX = texture2D(tR, vWP.zy * uRScale).rgb, rY = texture2D(tR, vWP.xz * uRScale).rgb, rZ = texture2D(tR, vWP.xy * uRScale).rgb;
  vec3 colR = rX * tw.x + rY * tw.y + rZ * tw.z;
  colR *= 0.84 + 0.32 * pbrNoise(vWP.xz * 0.06 + vec2(1.3, 7.1));
  vec3 c = (colB * uTintB * wB + colR * uTintR * wR + colL * uTintL * wL) / ws;
  float macro = pbrNoise(vWP.xz * 0.045) * 0.55 + pbrNoise(vWP.xz * 0.011) * 0.45;
  diffuseColor.rgb *= c * (0.78 + 0.44 * macro);
}`)
      .replace('#include <normal_fragment_maps>', `{
  vec3 wn = normalize(vWN);
  vec3 T = normalize(cross(vec3(0.0, 1.0, 0.0), wn) + vec3(1e-4, 0.0, 0.0)); vec3 B = cross(wn, T);
  float slope = smoothstep(uRA, uRB, wn.y);
  float lowW = uUseLow > 0.5 ? 1.0 - smoothstep(uLowY, uLowY + uLowR, vWP.y) : 0.0;
  float wR = clamp(slope, 0.0, 1.0); float wL = clamp(lowW, 0.0, 1.0) * (1.0 - wR); float wB = max(0.001, 1.0 - wR - wL); float ws = wB + wR + wL;
  vec3 nBc = texture2D(nB, vWP.xz * uScale).xyz * 2.0 - 1.0;
  vec3 nB2 = texture2D(nB, vWP.xz * uScale * 3.7 + vec2(0.13, 0.57)).xyz * 2.0 - 1.0;
  nBc = normalize(vec3(nBc.xy + nB2.xy * 0.5, nBc.z));
  vec3 nLc = texture2D(nL, vWP.xz * uLowScale).xyz * 2.0 - 1.0;
  vec3 nRc = texture2D(nR, vWP.xz * uRScale).xyz * 2.0 - 1.0;
  vec3 mapN = normalize((nBc * wB + nRc * wR + nLc * wL) / ws);
  mapN.xy *= uNScale;
  vec3 viewN = normalize((viewMatrix * vec4(T * mapN.x + B * mapN.y + wn * mapN.z, 0.0)).xyz);
  normal = viewN;
}`);
  };
  return mat;
};
