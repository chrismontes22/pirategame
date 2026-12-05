// Cinematic post-processing. The game still renders with Canvas 2D into #game; every frame that
// image is uploaded to a WebGL2 texture and redrawn into an overlay canvas with bloom, a filmic
// tone curve, restrained saturation, split toning, film grain and (when hurt) a little chromatic
// fringing. Input events still reach #game (the overlay ignores the pointer). If WebGL2 is not
// available the overlay hides itself and the plain 2D canvas shows through.
//
// Chromium copies the 2D canvas into the texture on the GPU, but Firefox (and possibly other browsers)
// reads the whole frame back to the CPU first: ~25 ms a frame for a Retina-sized canvas, which drops
// the game to ~30 fps. So the copy is timed for a few frames after startup and after every resize; if
// it is slow, `slow` is set and the renderer shows the plain canvas with a CSS colour grade instead.
const PROBE_SKIP = 8;        // frames ignored after a (re)size: first uploads allocate and warm up
const PROBE_FRAMES = 12;     // frames timed; their median decides
const SLOW_UPLOAD_MS = 6;    // Chromium: ~0.5 ms. Firefox: 10-35 ms depending on canvas size
const VS = `#version 300 es
out vec2 vUv;
void main() { vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2)); vUv = p; gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0); }`;

const FS_BRIGHT = `#version 300 es
precision highp float;
in vec2 vUv; out vec4 o;
uniform sampler2D uSrc; uniform vec2 uTexel; uniform float uThr;
vec3 tap(vec2 uv) { return texture(uSrc, vec2(uv.x, 1.0 - uv.y)).rgb; }
void main() {
  vec3 c = (tap(vUv + uTexel * vec2(-1.0, -1.0)) + tap(vUv + uTexel * vec2(1.0, -1.0)) + tap(vUv + uTexel * vec2(-1.0, 1.0)) + tap(vUv + uTexel * vec2(1.0, 1.0))) * 0.25;
  float b = max(c.r, max(c.g, c.b));
  o = vec4(c * smoothstep(uThr, uThr + 0.3, b), 1.0);
}`;

const FS_BLUR = `#version 300 es
precision highp float;
in vec2 vUv; out vec4 o;
uniform sampler2D uTex; uniform vec2 uDir;
void main() {
  vec3 c = texture(uTex, vUv).rgb * 0.227;
  c += (texture(uTex, vUv + uDir * 1.38).rgb + texture(uTex, vUv - uDir * 1.38).rgb) * 0.316;
  c += (texture(uTex, vUv + uDir * 3.23).rgb + texture(uTex, vUv - uDir * 3.23).rgb) * 0.070;
  o = vec4(c, 1.0);
}`;

const FS_FINAL = `#version 300 es
precision highp float;
precision highp int;
in vec2 vUv; out vec4 o;
uniform sampler2D uSrc, uBloom;
uniform vec2 uRes; uniform float uTime, uBloomK, uSat, uContrast, uGrain, uAberr, uExposure;
uniform vec3 uShadow, uHigh;
uint hash(uvec2 p) { uint h = p.x * 0x8da6b343u ^ p.y * 0xd8163841u; h = (h ^ (h >> 13u)) * 0x5bd1e995u; return h ^ (h >> 15u); }
vec3 src(vec2 uv) { return texture(uSrc, vec2(uv.x, 1.0 - uv.y)).rgb; }
void main() {
  vec2 uv = vUv;
  vec3 c;
  vec2 d = (uv - 0.5);
  float ab = uAberr * 0.004 + 0.0007;
  c.r = src(uv + d * ab).r; c.g = src(uv).g; c.b = src(uv - d * ab).b;
  c *= uExposure;
  c += texture(uBloom, uv).rgb * uBloomK;
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = mix(vec3(l), c, uSat);
  c += uShadow * (1.0 - smoothstep(0.0, 0.45, l)) + uHigh * smoothstep(0.45, 1.0, l);
  vec3 cc = clamp(c, 0.0, 1.0);
  c = mix(c, cc * cc * (3.0 - 2.0 * cc), uContrast);
  // soft shoulder so bright emissives roll off instead of clipping flat
  c = c / (1.0 + max(c - 0.85, 0.0) * 0.8);
  uvec2 px = uvec2(gl_FragCoord.xy) + uvec2(uint(uTime * 60.0) * 1973u, uint(uTime * 60.0) * 9277u);
  float n = float(hash(px) & 0xffffu) / 65535.0 - 0.5;
  c += n * uGrain * (0.6 + 0.4 * (1.0 - l));
  o = vec4(c, 1.0);
}`;

export const GRADES = {
  shores: { sat: 1.18, contrast: 0.28, shadow: [-0.022, 0.012, 0.036], high: [0.036, 0.018, -0.012], bloom: 0.48, thr: 0.70, grain: 0.022, exposure: 1.08 },
  cove: { sat: 1.14, contrast: 0.26, shadow: [-0.024, 0.020, 0.045], high: [0.010, 0.026, 0.024], bloom: 0.56, thr: 0.64, grain: 0.026, exposure: 1.12 },
  caldera: { sat: 1.20, contrast: 0.30, shadow: [0.022, -0.006, 0.018], high: [0.042, 0.018, -0.018], bloom: 0.52, thr: 0.68, grain: 0.024, exposure: 1.08 },
};

export class PostFX {
  constructor(src) {
    this.src = src;
    this.enabled = false;
    this.grade = GRADES.shores;
    this.aberr = 0;
    this.slow = false;       // the canvas copy is too slow in this browser (see top of file)
    this._probe = [];
    this._probeSkip = PROBE_SKIP;
    try { this._init(); this.enabled = true; } catch (err) {
      console.warn('post-processing unavailable:', err.message || err);
      if (this.canvas) this.canvas.style.display = 'none';
    }
  }

  _init() {
    const c = this.canvas = document.createElement('canvas');
    c.id = 'post';
    c.setAttribute('aria-hidden', 'true');
    c.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;pointer-events:none;';
    this.src.after(c);
    const gl = this.gl = c.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, premultipliedAlpha: false, powerPreference: 'high-performance' });
    if (!gl) throw new Error('no webgl2');
    const sh = (type, s) => { const x = gl.createShader(type); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x)); return x; };
    const prog = (fs) => { const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p)); const u = {}; const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(p, i); u[a.name] = gl.getUniformLocation(p, a.name); } return { p, u }; };
    this.pBright = prog(FS_BRIGHT); this.pBlur = prog(FS_BLUR); this.pFinal = prog(FS_FINAL);
    const tex = () => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); return t; };
    this._tex = tex;
    this.tSrc = tex();
    this.rt = [0, 1].map(() => { const t = tex(); const f = gl.createFramebuffer(); return { t, f, w: 0, h: 0 }; });
    c.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.enabled = false; c.style.display = 'none'; });
  }

  _size(w, h) {
    const gl = this.gl, c = this.canvas;
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    const bw = Math.max(16, w >> 2), bh = Math.max(16, h >> 2);
    for (const r of this.rt) {
      if (r.w === bw && r.h === bh) continue;
      r.w = bw; r.h = bh;
      gl.bindTexture(gl.TEXTURE_2D, r.t);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, bw, bh, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.bindFramebuffer(gl.FRAMEBUFFER, r.f);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, r.t, 0);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  setGrade(id) { this.grade = GRADES[id] || GRADES.shores; }

  /** CSS filter approximating the current grade, for the plain canvas when the full chain is too slow. */
  cssGrade() {
    const G = this.grade;
    if (G._css) return G._css;
    // exposure is a plain multiply; the shader's S-curve is about 1 + 0.5 * contrast steep at mid-grey,
    // a linear CSS contrast() clips the ends sooner, so it gets a little less
    return (G._css = `brightness(${G.exposure}) saturate(${G.sat}) contrast(${(1 + G.contrast * 0.35).toFixed(3)})`);
  }

  _timeUpload(ms) {
    if (this._probeSkip > 0) { this._probeSkip--; return; }
    if (this._probe.length >= PROBE_FRAMES) return;
    this._probe.push(ms);
    if (this._probe.length < PROBE_FRAMES) return;
    const s = [...this._probe].sort((a, b) => a - b), med = s[s.length >> 1];
    if (med > SLOW_UPLOAD_MS) {
      this.slow = true;
      console.info(`post-processing: copying the canvas takes ${med.toFixed(1)} ms a frame in this browser; using the lightweight colour grade instead`);
    }
  }

  /** Presents the 2D canvas through the post chain. t: seconds (grain animation). */
  render(t) {
    if (!this.enabled) return;
    const gl = this.gl, src = this.src, w = src.width, h = src.height, G = this.grade;
    this._size(w, h);
    gl.bindTexture(gl.TEXTURE_2D, this.tSrc);
    // immutable storage allocated once per size; each frame only copies the pixels into it
    if (this._srcW !== w || this._srcH !== h) {
      if (this._srcW) { gl.deleteTexture(this.tSrc); this.tSrc = this._tex(); gl.bindTexture(gl.TEXTURE_2D, this.tSrc); }
      gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, w, h);
      this._srcW = w; this._srcH = h;
      this._probe.length = 0; this._probeSkip = PROBE_SKIP;   // the copy cost depends on the canvas size
    }
    const t0 = performance.now();
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, src);
    this._timeUpload(performance.now() - t0);
    const [A, B] = this.rt;
    // bright pass, quarter resolution
    gl.bindFramebuffer(gl.FRAMEBUFFER, A.f); gl.viewport(0, 0, A.w, A.h);
    gl.useProgram(this.pBright.p);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.tSrc);
    gl.uniform1i(this.pBright.u.uSrc, 0);
    gl.uniform2f(this.pBright.u.uTexel, 1 / w, 1 / h);
    gl.uniform1f(this.pBright.u.uThr, G.thr);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    // separable blur, twice for a wide soft glow
    gl.useProgram(this.pBlur.p);
    gl.uniform1i(this.pBlur.u.uTex, 0);
    for (let i = 0; i < 2; i++) {
      const s = i + 1;
      gl.bindFramebuffer(gl.FRAMEBUFFER, B.f); gl.bindTexture(gl.TEXTURE_2D, A.t);
      gl.uniform2f(this.pBlur.u.uDir, s / A.w, 0); gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.bindFramebuffer(gl.FRAMEBUFFER, A.f); gl.bindTexture(gl.TEXTURE_2D, B.t);
      gl.uniform2f(this.pBlur.u.uDir, 0, s / A.h); gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    // composite and grade
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, w, h);
    const u = this.pFinal.u;
    gl.useProgram(this.pFinal.p);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.tSrc); gl.uniform1i(u.uSrc, 0);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, A.t); gl.uniform1i(u.uBloom, 1);
    gl.uniform2f(u.uRes, w, h);
    gl.uniform1f(u.uTime, t % 1000);
    gl.uniform1f(u.uBloomK, G.bloom);
    gl.uniform1f(u.uSat, G.sat);
    gl.uniform1f(u.uContrast, G.contrast);
    gl.uniform1f(u.uGrain, G.grain);
    gl.uniform1f(u.uExposure, G.exposure);
    gl.uniform1f(u.uAberr, this.aberr);
    gl.uniform3fv(u.uShadow, G.shadow);
    gl.uniform3fv(u.uHigh, G.high);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.activeTexture(gl.TEXTURE0);
  }

  setVisible(on) { if (this.canvas) this.canvas.style.display = on && this.enabled ? 'block' : 'none'; }
}
