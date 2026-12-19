// ============================================================================
// 09b_post.js — 后期光影（纯手写，无第三方库）
//   管线：场景 → HDR(MSAA 4x) 离屏 → 亮度提取/降采样 → 高斯模糊 ×2 轮 → ACES 色调映射
//         + 电影调色 → LDR → FXAA + 暗角 + 胶片颗粒 → 屏幕
//   用法：const post = new G.Post(renderer); post.setSize(w, h); post.setQuality(0|1|2);
//         post.render(scene, camera, dt);   // 替代 renderer.render(scene, camera)
// ============================================================================
'use strict';

const POST_VS = 'varying vec2 vUv; void main(){ vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }';

// 与 three 内置 ACESFilmicToneMapping 相同的拟合（Stephen Hill），保证 level 0 / 1+ 画面基调一致
const POST_ACES = `
vec3 postRRT(vec3 v){ vec3 a = v * (v + 0.0245786) - 0.000090537; vec3 b = v * (0.983729 * v + 0.4329510) + 0.238081; return a / b; }
vec3 postACES(vec3 c, float e){
  c = min(c, vec3(60.0)) * (e / 0.6);
  const mat3 IN = mat3(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777);
  const mat3 OUT = mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602);
  c = IN * c; c = postRRT(c); c = OUT * c;
  return clamp(c, 0.0, 1.0);
}`;

const POST_SRGB = 'vec3 postSRGB(vec3 c){ return mix(c * 12.92, 1.055 * pow(c, vec3(0.41666)) - 0.055, step(vec3(0.0031308), c)); }';

// 亮度提取（软阈值，阈值按 HDR 亮度）+ 4 点降采样（在 POST_THRESH 下启用阈值）
const POST_FS_TAPS4 = `
uniform sampler2D tSrc; uniform vec2 uTexel; uniform float uThresh; uniform float uKnee; varying vec2 vUv;
vec3 postTap(vec2 o){
  vec3 c = texture2D(tSrc, vUv + o * uTexel).rgb;
  #ifdef POST_THRESH
    c = min(c, vec3(5.0));            // 高光限幅：防止 100+ 的镜面反射把整片区域冲白
    float mx = max(c.r, max(c.g, c.b));
    float l = (dot(c, vec3(0.2126, 0.7152, 0.0722)) + mx) * 0.5;
    float s = clamp(l - uThresh + uKnee, 0.0, 2.0 * uKnee);
    s = s * s / (4.0 * uKnee + 1e-4);
    c *= max(s, l - uThresh) / max(l, 1e-4);
  #endif
  return c;
}
void main(){ gl_FragColor = vec4((postTap(vec2(-0.5, -0.5)) + postTap(vec2(0.5, -0.5)) + postTap(vec2(-0.5, 0.5)) + postTap(vec2(0.5, 0.5))) * 0.25, 1.0); }`;

// 可分离高斯模糊（5 次采样，利用双线性过滤等效 9 抽头）
const POST_FS_BLUR = `
uniform sampler2D tSrc; uniform vec2 uDir; varying vec2 vUv;
void main(){
  vec3 c = texture2D(tSrc, vUv).rgb * 0.2270270270;
  c += (texture2D(tSrc, vUv + uDir * 1.3846153846).rgb + texture2D(tSrc, vUv - uDir * 1.3846153846).rgb) * 0.3162162162;
  c += (texture2D(tSrc, vUv + uDir * 3.2307692308).rgb + texture2D(tSrc, vUv - uDir * 3.2307692308).rgb) * 0.0702702703;
  gl_FragColor = vec4(c, 1.0);
}`;

// 合成：HDR + 泛光 → ACES → 调色（饱和度 / 阴影偏青 / 高光偏暖 / 对比度）→ sRGB（LDR 中间缓冲）
const POST_FS_COMP = `
uniform sampler2D tSrc; uniform float uExposure; varying vec2 vUv;
#ifdef POST_BLOOM
uniform sampler2D tBloom; uniform float uBloom;
#endif
${POST_ACES}
${POST_SRGB}
void main(){
  vec3 c = texture2D(tSrc, vUv).rgb;
  #ifdef POST_BLOOM
    c += texture2D(tBloom, vUv).rgb * uBloom;
  #endif
  c = postACES(c, uExposure);
  c = postSRGB(clamp(c, 0.0, 1.0));                            // 先转 sRGB 显示空间，调色都在这里做
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = mix(vec3(l), c, 1.10);                                   // 饱和度 +10%
  float sh = 1.0 - smoothstep(0.0, 0.35, l);                   // 暗部权重（相对量）
  c *= mix(vec3(1.0), vec3(0.94, 0.98, 1.05), sh);             // 暗部略偏冷（乘法，不改变亮度层次）
  c *= mix(vec3(1.0), vec3(1.02, 1.0, 0.97), smoothstep(0.55, 1.0, l)); // 高光略暖
  c = clamp((c - 0.5) * 1.05 + 0.5, 0.0, 1.0);                 // 对比度 +5%
  gl_FragColor = vec4(c, 1.0);
}`;

// 最终输出：FXAA（在 LDR 上做抗锯齿）→ 暗角 → 胶片颗粒 → 屏幕
const POST_FS_FINAL = `
uniform sampler2D tSrc; uniform vec2 uTexel; uniform float uAspect; uniform float uTime; uniform float uVig; uniform float uGrain; varying vec2 vUv;
float postLum(vec3 c){ return dot(c, vec3(0.299, 0.587, 0.114)); }
float postHash(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
void main(){
  // ---- FXAA（Timothy Lottes 算法，常见简化版）
  vec3 rgbM = texture2D(tSrc, vUv).rgb;
  vec3 rgbNW = texture2D(tSrc, vUv + vec2(-1.0, -1.0) * uTexel).rgb;
  vec3 rgbNE = texture2D(tSrc, vUv + vec2( 1.0, -1.0) * uTexel).rgb;
  vec3 rgbSW = texture2D(tSrc, vUv + vec2(-1.0,  1.0) * uTexel).rgb;
  vec3 rgbSE = texture2D(tSrc, vUv + vec2( 1.0,  1.0) * uTexel).rgb;
  float lM = postLum(rgbM), lNW = postLum(rgbNW), lNE = postLum(rgbNE), lSW = postLum(rgbSW), lSE = postLum(rgbSE);
  float lMin = min(lM, min(min(lNW, lNE), min(lSW, lSE)));
  float lMax = max(lM, max(max(lNW, lNE), max(lSW, lSE)));
  vec2 dir = vec2(-((lNW + lNE) - (lSW + lSE)), ((lNW + lSW) - (lNE + lSE)));
  float dirReduce = max((lNW + lNE + lSW + lSE) * 0.25 * 0.125, 1.0 / 128.0);
  dir = clamp(dir / (min(abs(dir.x), abs(dir.y)) + dirReduce), -8.0, 8.0) * uTexel;
  vec3 rgbA = 0.5 * (texture2D(tSrc, vUv + dir * (1.0 / 3.0 - 0.5)).rgb + texture2D(tSrc, vUv + dir * (2.0 / 3.0 - 0.5)).rgb);
  vec3 rgbB = rgbA * 0.5 + 0.25 * (texture2D(tSrc, vUv - dir * 0.5).rgb + texture2D(tSrc, vUv + dir * 0.5).rgb);
  float lB = postLum(rgbB);
  vec3 c = (lB < lMin || lB > lMax) ? rgbA : rgbB;
  // ---- 暗角（圆形，模拟镜头暗角）
  vec2 p = (vUv - 0.5) * vec2(uAspect, 1.0);
  float d = length(p) / (0.5 * length(vec2(uAspect, 1.0)));
  c *= 1.0 - uVig * smoothstep(0.2, 1.0, d);
  // ---- 胶片颗粒（24fps 跳动，暗部稍明显）
  float f = floor(uTime * 24.0);
  vec2 gp = gl_FragCoord.xy + vec2(fract(f * 0.7548776666) * 1913.0, fract(f * 0.5698402909) * 1081.0);
  c += (postHash(gp) - 0.5) * uGrain * (0.55 + 0.45 * (1.0 - postLum(c)));
  gl_FragColor = vec4(c, 1.0);
}`;

const POST_FS_LITE = `
uniform sampler2D tSrc; uniform float uExposure; uniform float uAspect; uniform float uTime; uniform float uVig; uniform float uGrain; varying vec2 vUv;
${POST_ACES}
${POST_SRGB}
float postLum(vec3 c){ return dot(c, vec3(0.299, 0.587, 0.114)); }
float postHash(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
void main(){
  vec3 c = postACES(texture2D(tSrc, vUv).rgb, uExposure);
  c = postSRGB(clamp(c, 0.0, 1.0));
  float l = postLum(c);
  c = mix(vec3(l), c, 1.10);
  float sh = 1.0 - smoothstep(0.0, 0.35, l);
  c *= mix(vec3(1.0), vec3(0.94, 0.98, 1.05), sh);
  c *= mix(vec3(1.0), vec3(1.02, 1.0, 0.97), smoothstep(0.55, 1.0, l));
  c = clamp((c - 0.5) * 1.05 + 0.5, 0.0, 1.0);
  vec2 p = (vUv - 0.5) * vec2(uAspect, 1.0);
  c *= 1.0 - uVig * smoothstep(0.2, 1.0, length(p) / (0.5 * length(vec2(uAspect, 1.0))));
  float f = floor(uTime * 24.0);
  vec2 gp = gl_FragCoord.xy + vec2(fract(f * 0.7548776666) * 1913.0, fract(f * 0.5698402909) * 1081.0);
  c += (postHash(gp) - 0.5) * uGrain * (0.55 + 0.45 * (1.0 - postLum(c)));
  gl_FragColor = vec4(c, 1.0);
}`;

const POST_FS_FINAL_NOAA = `
uniform sampler2D tSrc; varying vec2 vUv;
void main(){ gl_FragColor = vec4(texture2D(tSrc, vUv).rgb, 1.0); }`;

function POST_material(frag, uniforms, defines) {
  return new THREE.ShaderMaterial({ uniforms, vertexShader: POST_VS, fragmentShader: frag, defines: defines || null, depthTest: false, depthWrite: false, blending: THREE.NoBlending, toneMapped: false });
}
const POST_RT_OPTS = { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false, stencilBuffer: false };

G.Post = class {
  constructor(renderer) {
    this.r = renderer;
    this.gl = renderer.getContext();
    this.gl2 = !!renderer.capabilities.isWebGL2;
    this.level = 2;          // 0 关闭 / 1 轻量 / 2 完整
    this.ok = true;          // false = 不支持，render 退化为直接渲染
    this.ready = false;      // 帧缓冲是否已验证可用
    this.ldr = false;        // true = 浮点渲染目标不可用，改用 8 位缓冲
    this.pw = 0; this.ph = 0;
    this.time = 0;
    this.bloomStrength = 0.22; this.vignette = 0.18; this.grain = 0.02;
    this.rtScene = null; this.rtHalf = null; this.rtA = null; this.rtB = null; this.rtLdr = null;

    // 全屏三角形（一次 drawcall 铺满屏幕）
    this.geo = new THREE.BufferGeometry();
    this.geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    this.quad = new THREE.Mesh(this.geo, null); this.quad.frustumCulled = false;
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.scene = new THREE.Scene(); this.scene.add(this.quad);

    const V2 = () => new THREE.Vector2();
    this.uBright = { tSrc: { value: null }, uTexel: { value: V2() }, uThresh: { value: 1 }, uKnee: { value: 0.5 } };
    this.uDown = { tSrc: { value: null }, uTexel: { value: V2() }, uThresh: { value: 0 }, uKnee: { value: 1 } };
    this.uBlur = { tSrc: { value: null }, uDir: { value: V2() } };
    this.uComp = { tSrc: { value: null }, uExposure: { value: 1 }, tBloom: { value: null }, uBloom: { value: 0 } };
    this.uFinal = { tSrc: { value: null }, uTexel: { value: V2() }, uAspect: { value: 1 }, uTime: { value: 0 }, uVig: { value: this.vignette }, uGrain: { value: this.grain } };
    this.mBright = POST_material(POST_FS_TAPS4, this.uBright, { POST_THRESH: '' });
    this.mDown = POST_material(POST_FS_TAPS4, this.uDown);
    this.mBlur = POST_material(POST_FS_BLUR, this.uBlur);
    this.mComp = POST_material(POST_FS_COMP, this.uComp, { POST_BLOOM: '' });
    this.mComp1 = POST_material(POST_FS_COMP, this.uComp);
    this.mFinal = POST_material(POST_FS_FINAL, this.uFinal);
    this.mCopy = POST_material(POST_FS_FINAL_NOAA, { tSrc: { value: null } });
    this.uLite = { tSrc: { value: null }, uExposure: { value: 1 }, uAspect: { value: 1 }, uTime: { value: 0 }, uVig: { value: this.vignette }, uGrain: { value: this.grain } };
    this.mLite = POST_material(POST_FS_LITE, this.uLite);
  }

  // 像素尺寸 = CSS 尺寸 × renderer.getPixelRatio()；尺寸变化时重建并释放旧缓冲
  setSize(w, h) {
    const pr = this.r.getPixelRatio() || 1;
    const pw = Math.max(2, Math.round(w * pr)), ph = Math.max(2, Math.round(h * pr));
    if (pw === this.pw && ph === this.ph && this.rtScene) return;
    this.pw = pw; this.ph = ph;
    this.alloc();
  }

  setQuality(level) {
    const n = +level || 0;
    this.level = n < 0.5 ? 0 : n < 1.5 ? 1 : 2;
  }

  alloc() {
    this.freeTargets();
    if (!this.ok) return;
    const type = this.ldr ? THREE.UnsignedByteType : THREE.HalfFloatType, o = POST_RT_OPTS;
    const w = this.pw, h = this.ph, hw = Math.max(1, w >> 1), hh = Math.max(1, h >> 1), qw = Math.max(1, w >> 2), qh = Math.max(1, h >> 2);
    this.rtScene = new THREE.WebGLRenderTarget(w, h, Object.assign({ type, depthBuffer: true, samples: this.gl2 ? 2 : 0 }, o));
    this.rtHalf = new THREE.WebGLRenderTarget(hw, hh, Object.assign({ type, depthBuffer: false }, o));
    this.rtA = new THREE.WebGLRenderTarget(qw, qh, Object.assign({ type, depthBuffer: false }, o));
    this.rtB = new THREE.WebGLRenderTarget(qw, qh, Object.assign({ type, depthBuffer: false }, o));
    this.rtLdr = new THREE.WebGLRenderTarget(w, h, Object.assign({ type: THREE.UnsignedByteType, depthBuffer: false }, o));
    this.qw = qw; this.qh = qh; this.hw = hw; this.hh = hh;
    this.ready = false;
  }

  freeTargets() {
    for (const k of ['rtScene', 'rtHalf', 'rtA', 'rtB', 'rtLdr']) { if (this[k]) { this[k].dispose(); this[k] = null; } }
  }

  // 真正绑一次帧缓冲，确认该格式可渲染（WebGL2 缺 EXT_color_buffer_float / WebGL1 缺半浮点支持时会失败）
  check(rt) {
    const r = this.r, gl = this.gl;
    try {
      r.setRenderTarget(rt);
      const good = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
      r.setRenderTarget(null);
      return good;
    } catch (e) { try { r.setRenderTarget(null); } catch (e2) { /* ignore */ } return false; }
  }

  probe() {
    this.ready = true;
    if (!this.ldr && this.gl2 && !this.gl.getExtension('EXT_color_buffer_float')) { this.ldr = true; this.alloc(); }
    let good = false;
    for (let tryLdr = 0; tryLdr < 2; tryLdr++) {
      good = this.check(this.rtScene) && this.check(this.rtA) && this.check(this.rtLdr);
      if (good || this.ldr) break;
      this.ldr = true; this.alloc(); this.ready = true;   // 半浮点不可用：降为 8 位缓冲再试一次
    }
    if (!good) {
      this.ok = false; this.freeTargets();
      console.warn('G.Post: 浮点/离屏渲染目标不可用，后期已关闭，改为直接渲染');
    }
    return good;
  }

  pass(mat, target, tex) {
    this.quad.material = mat;
    if (tex) mat.uniforms.tSrc.value = tex;
    this.r.setRenderTarget(target);
    this.r.render(this.scene, this.cam);
  }

  // 替代 renderer.render(scene, camera)；dt 为帧间隔（秒），用于颗粒动画
  render(scene, camera, dt) {
    const r = this.r;
    if (!this.ok || this.level === 0 || !this.rtScene) { r.render(scene, camera); return; }
    if (!this.ready && !this.probe()) { r.render(scene, camera); return; }
    this.time += dt > 0 && dt < 1 ? dt : 1 / 60;
    const full = this.level === 2, uF = this.uFinal, uB = this.uBlur;
    const ac = r.autoClear, ar = r.info.autoReset;
    try {
      r.info.autoReset = false; r.info.reset();
      r.setRenderTarget(this.rtScene); r.render(scene, camera);
      r.autoClear = false;
      if (full) {
        /* 软阈值已在上方统一设置 */
        this.uBright.uTexel.value.set(1 / this.pw, 1 / this.ph); this.uBright.uThresh.value = 2.0; this.uBright.uKnee.value = 0.6;
        this.pass(this.mBright, this.rtHalf, this.rtScene.texture);
        this.uDown.uTexel.value.set(1 / this.hw, 1 / this.hh);
        this.pass(this.mDown, this.rtA, this.rtHalf.texture);
        for (let i = 0; i < 2; i++) {
          const rad = i ? 2.5 : 1.0;
          uB.uDir.value.set(rad / this.qw, 0); this.pass(this.mBlur, this.rtB, this.rtA.texture);
          uB.uDir.value.set(0, rad / this.qh); this.pass(this.mBlur, this.rtA, this.rtB.texture);
        }
        this.uComp.tBloom.value = this.rtA.texture; this.uComp.uBloom.value = this.ldr ? this.bloomStrength * 0.5 : this.bloomStrength;
      }
      this.uComp.uExposure.value = r.toneMappingExposure || 1;
      if (full) {
        this.pass(this.mComp, this.rtLdr, this.rtScene.texture);
        r.autoClear = ac;
        uF.uTexel.value.set(1 / this.pw, 1 / this.ph); uF.uAspect.value = this.pw / this.ph; uF.uTime.value = this.time;
        this.pass(this.mFinal, null, this.rtLdr.texture);
      } else {
        // 轻量档：单遍合成直接输出
        this.uLite.uExposure.value = r.toneMappingExposure || 1; this.uLite.uAspect.value = this.pw / this.ph; this.uLite.uTime.value = this.time;
        this.pass(this.mLite, null, this.rtScene.texture);
        r.autoClear = ac;
      }
    } catch (e) {
      this.ok = false;
      try { this.freeTargets(); } catch (e2) { /* ignore */ }
      console.warn('G.Post: 后期管线出错，已退化为直接渲染', e);
    } finally {
      r.autoClear = ac; r.info.autoReset = ar;
      try { r.setRenderTarget(null); } catch (e) { /* ignore */ }
    }
    if (!this.ok) { try { r.render(scene, camera); } catch (e) { /* ignore */ } }
  }

  dispose() {
    this.freeTargets();
    this.scene.remove(this.quad);
    for (const m of [this.mBright, this.mDown, this.mBlur, this.mComp, this.mComp1, this.mFinal, this.mCopy, this.mLite]) m.dispose();
    this.geo.dispose();
    this.ok = false;
  }
};
