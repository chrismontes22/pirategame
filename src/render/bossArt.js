// =============================================================================
// Pirate Invasion: Cursed Tides  -  boss sprites (Canvas 2D, pre-rendered)
// -----------------------------------------------------------------------------
// BOSS_ART[id] = { size, frames, draw(ctx, frame) }   (same contract as ENEMY_ART;
// enemyArt.js merges these entries into its registry, so this module must
// never import enemyArt.js)
//   * ctx origin = centre of a size x size box in world units, y down; the
//     art faces RIGHT (the engine mirrors); ground contact near y = +size*0.40;
//     no ground shadow (the engine draws it)
//   * frames are baked once into the atlas, so detail is cheap; the alpha
//     stays clean (no soft halos outside the silhouette) because the white
//     hit flash is made from it, and the engine draws boss glows itself
//   * look: grounded dark fantasy. Matte form shading lit from the upper-left,
//     cool desaturated shadows, no ink outlines (only a thin darker edge of the
//     local colour), weathered muted colour; saturation is kept for small
//     emissive accents (cursed teal, embers, molten seams)
//   * no shadowBlur, no filter
// =============================================================================

const TAU = Math.PI * 2;
const KEY = '#fff5dc';     // warm heroic key light (upper-left)
const SHADE = '#121828';   // rich deep shadow
const DEEP = '#09070f';    // comic ink occlusion
const LX = -0.63, LY = -0.78;                 // screen direction toward the key light
const L3 = norm3(-0.5, -0.62, 0.6);           // key light in 3D (z = toward the camera)

function norm3(x, y, z) { const l = Math.hypot(x, y, z); return [x / l, y / l, z / l]; }

/* ------------------------------ colour maths ------------------------------ */
const _rgb = new Map();
function rgb(c) {
  let v = _rgb.get(c);
  if (v) return v;
  let h = String(c || '#000000');
  if (h.charAt(0) === '#') h = h.slice(1);
  if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
  const n = parseInt(h.slice(0, 6), 16);
  v = isNaN(n) ? [0, 0, 0] : [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  _rgb.set(c, v);
  return v;
}
function hex(r, g, b) { return '#' + ((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1); }
function mix(a, b, t) {
  const A = rgb(a), B = rgb(b);
  return hex(Math.round(A[0] + (B[0] - A[0]) * t), Math.round(A[1] + (B[1] - A[1]) * t), Math.round(A[2] + (B[2] - A[2]) * t));
}
function desat(c, k) {
  const A = rgb(c), l = Math.round(A[0] * 0.3 + A[1] * 0.59 + A[2] * 0.11);
  return mix(c, hex(l, l, l), k);
}
function rgba(c, a) {
  const A = rgb(c);
  return 'rgba(' + A[0] + ',' + A[1] + ',' + A[2] + ',' + a + ')';
}
const clamp01 = (v) => (v > 1 ? 1 : v > 0 ? v : 0);
// one material = a small ramp: deep, shadow, base, lit, high
function tone(c) {
  const s = mix(desat(c, 0.3), SHADE, 0.5);
  return { b: c, l: mix(c, KEY, 0.2), h: mix(c, KEY, 0.42), s: s, d: mix(s, DEEP, 0.55) };
}
function ramp(T, v) {
  if (v < 0.3) return mix(T.d, T.s, v / 0.3);
  if (v < 0.6) return mix(T.s, T.b, (v - 0.3) / 0.3);
  if (v < 0.86) return mix(T.b, T.l, (v - 0.6) / 0.26);
  return mix(T.l, T.h, (v - 0.86) / 0.14);
}
// wrapped (soft, matte) diffuse term for a surface normal
function lambert(nx, ny, nz) {
  return clamp01((nx * L3[0] + ny * L3[1] + nz * L3[2] + 0.32) / 1.32);
}
// molten colour: 0 = dull red, 1 = white-hot
function molten(t) {
  t = clamp01(t);
  return t < 0.5 ? mix('#6e1a0a', '#f2621a', t / 0.5) : mix('#f2621a', '#ffd98e', (t - 0.5) / 0.5);
}

/* ---------------------------------- rng ---------------------------------- */
// seeded, so every frame of a sprite gets the same texture and details
function rng(seed) {
  let a = seed | 0;
  return function () {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ------------------------------ path helpers ------------------------------ */
function ell(ctx, x, y, rx, ry, rot) { ctx.beginPath(); ctx.ellipse(x, y, Math.max(0.05, rx), Math.max(0.05, ry), rot || 0, 0, TAU); }
function circ(ctx, x, y, r) { ctx.beginPath(); ctx.arc(x, y, Math.max(0.05, r), 0, TAU); }
function poly(ctx, pts) {
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath();
}
function polyline(ctx, pts) {
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
}
// smooth curve through points (Catmull-Rom); an optional 3rd value per point scales its tangent (0 = corner)
function smooth(ctx, pts, closed) {
  const n = pts.length;
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  const last = closed ? n : n - 1;
  for (let i = 0; i < last; i++) {
    const p1 = pts[i], p2 = pts[(i + 1) % n];
    const p0 = closed ? pts[(i - 1 + n) % n] : pts[Math.max(0, i - 1)];
    const p3 = closed ? pts[(i + 2) % n] : pts[Math.min(n - 1, i + 2)];
    const k1 = (p1[2] === undefined ? 1 : p1[2]) / 6, k2 = (p2[2] === undefined ? 1 : p2[2]) / 6;
    ctx.bezierCurveTo(p1[0] + (p2[0] - p0[0]) * k1, p1[1] + (p2[1] - p0[1]) * k1,
      p2[0] - (p3[0] - p1[0]) * k2, p2[1] - (p3[1] - p1[1]) * k2, p2[0], p2[1]);
  }
  if (closed) ctx.closePath();
}
function lin(ctx, x0, y0, x1, y1, stops) {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  for (let i = 0; i < stops.length; i++) g.addColorStop(stops[i][0], stops[i][1]);
  return g;
}
function stroke(ctx, w, col) {
  ctx.lineWidth = w; ctx.strokeStyle = col; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.stroke();
}
// crisp dark comic ink edge for unmistakable boss readability
function edge(ctx, col, w, a) {
  ctx.lineWidth = Math.max(0.85, (w || 0.65) * 1.45); ctx.lineJoin = 'round';
  ctx.strokeStyle = 'rgba(11,8,16,' + (a === undefined ? 0.86 : Math.min(0.95, a * 1.35)) + ')';
  ctx.stroke();
}
// run fn with source-atop: it can only re-colour pixels already drawn (alpha untouched)
function atop(ctx, fn) {
  ctx.save(); ctx.globalCompositeOperation = 'source-atop';
  fn();
  ctx.restore();
}

/* ------------------------------ grain texture ----------------------------- */
let _fine = null, _mottle = null;
const _pats = new WeakMap();
function noiseCanvas(N, fn) {
  let c;
  if (typeof OffscreenCanvas !== 'undefined') c = new OffscreenCanvas(N, N);
  else { c = document.createElement('canvas'); c.width = c.height = N; }
  const g = c.getContext('2d');
  const img = g.createImageData(N, N), d = img.data;
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const v = fn(x, y), i = (y * N + x) * 4;
      if (v >= 0) { d[i] = 255; d[i + 1] = 240; d[i + 2] = 214; d[i + 3] = Math.min(255, v * 255); }
      else { d[i] = 8; d[i + 1] = 10; d[i + 2] = 16; d[i + 3] = Math.min(255, -v * 255); }
    }
  }
  g.putImageData(img, 0, 0);
  return c;
}
function valueNoise(r, G, N) {
  const grid = [];
  for (let i = 0; i < G * G; i++) grid.push(r() * 2 - 1);
  const at = (i, j) => grid[(((j % G) + G) % G) * G + (((i % G) + G) % G)];
  return (x, y) => {
    const fx = (x / N) * G, fy = (y / N) * G, x0 = Math.floor(fx), y0 = Math.floor(fy);
    let tx = fx - x0, ty = fy - y0;
    tx = tx * tx * (3 - 2 * tx); ty = ty * ty * (3 - 2 * ty);
    const a = at(x0, y0), b = at(x0 + 1, y0), c = at(x0, y0 + 1), d = at(x0 + 1, y0 + 1);
    return a + (b - a) * tx + (c - a) * ty + (a - b - c + d) * tx * ty;
  };
}
function makeFine() {
  const r = rng(0x51ed27);
  return noiseCanvas(128, () => (r() - 0.5) * 1.5);
}
function makeMottle() {
  const r = rng(0x9a3c11), N = 128;
  const n1 = valueNoise(r, 8, N), n2 = valueNoise(r, 16, N), n3 = valueNoise(r, 32, N);
  return noiseCanvas(N, (x, y) => n1(x, y) * 0.55 + n2(x, y) * 0.35 + n3(x, y) * 0.25 + (r() - 0.5) * 0.18);
}
function pattern(ctx, kind) {
  let m = _pats.get(ctx);
  if (!m) { m = {}; _pats.set(ctx, m); }
  if (m[kind] !== undefined) return m[kind];
  let p = null;
  try {
    if (kind === 'fine') { if (!_fine) _fine = makeFine(); p = ctx.createPattern(_fine, 'repeat'); }
    else { if (!_mottle) _mottle = makeMottle(); p = ctx.createPattern(_mottle, 'repeat'); }
  } catch (e) { p = null; }
  m[kind] = p;
  return p;
}
// grain over the current path: lightens / darkens what is there, never adds alpha
function tex(ctx, kind, a, scale) {
  const p = pattern(ctx, kind);
  if (!p || a <= 0) return;
  if (p.setTransform && typeof DOMMatrix !== 'undefined') {
    const s = scale || 0.45;
    p.setTransform(new DOMMatrix([s, 0, 0, s, kind === 'fine' ? 0 : 17, kind === 'fine' ? 0 : 41]));
  }
  ctx.save();
  ctx.globalCompositeOperation = 'source-atop';
  ctx.globalAlpha = a; ctx.fillStyle = p; ctx.fill();
  ctx.restore();
}

/* ------------------------------ form shading ------------------------------ */
// matte shading of a rounded mass: deep base, then shadow, mid and lit layers,
// each a softened copy of the shape shrunk toward the key light
function mass(ctx, build, cx, cy, r, T, o) {
  o = o || {};
  const lx = o.light ? o.light[0] : LX, ly = o.light ? o.light[1] : LY;
  ctx.save();
  build(); ctx.fillStyle = T.d; ctx.fill(); ctx.clip();
  const layers = o.layers || [[T.s, 1.0, 0.05], [T.b, 0.9, 0.16], [T.l, 0.66, 0.32]];
  if (o.hi) layers.push([T.h, 0.36, 0.48]);
  const soft = 4;
  for (let li = 0; li < layers.length; li++) {
    const L = layers[li];
    ctx.fillStyle = L[0];
    for (let k = 0; k < soft; k++) {
      const s = L[1] * (1.08 - (0.16 * k) / (soft - 1));
      ctx.save();
      ctx.translate(cx + lx * L[2] * r, cy + ly * L[2] * r);
      ctx.scale(s, s);
      ctx.translate(-cx, -cy);
      build();
      ctx.restore();
      ctx.globalAlpha = 0.42;
      ctx.fill();
      ctx.globalAlpha = 1;
    }
  }
  if (o.ao) {   // occlusion toward the lower edge: [from, to, alpha] in units of r below cy
    const g = ctx.createLinearGradient(0, cy + r * o.ao[0], 0, cy + r * o.ao[1]);
    g.addColorStop(0, rgba(DEEP, 0)); g.addColorStop(1, rgba(DEEP, o.ao[2]));
    ctx.fillStyle = g; ctx.fillRect(cx - r * 3, cy - r * 3, r * 6, r * 6);
  }
  ctx.restore();
}
// coloured band along the edges facing away from (dx, dy): rim light / occlusion
function rim(ctx, build, dx, dy, col) {
  ctx.save();
  build(); ctx.clip();
  ctx.translate(dx, dy); build(); ctx.translate(-dx, -dy);
  ctx.rect(-500, -500, 1000, 1000);
  ctx.fillStyle = col; ctx.fill('evenodd');
  ctx.restore();
}
// a cloth fold: dark crease with a lit ridge on its light side
function fold(ctx, pts, T, w, a) {
  ctx.save();
  smooth(ctx, pts, false); stroke(ctx, w, rgba(T.d, a));
  ctx.translate(-w * 0.5, -w * 0.4);
  smooth(ctx, pts, false); stroke(ctx, w * 0.55, rgba(T.l, a * 0.55));
  ctx.restore();
}

/* --------------------------------- tubes ---------------------------------- */
// spine points [x, y, width] -> edges (A = +normal side) and unit normals
function edges(pts) {
  const n = pts.length, A = [], B = [], N = [];
  for (let i = 0; i < n; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
    let tx = b[0] - a[0], ty = b[1] - a[1];
    const l = Math.hypot(tx, ty) || 1; tx /= l; ty /= l;
    const w = pts[i][2] / 2;
    N.push([-ty, tx]);
    A.push([pts[i][0] - ty * w, pts[i][1] + tx * w]);
    B.push([pts[i][0] + ty * w, pts[i][1] - tx * w]);
  }
  return { A, B, N };
}
function tubePath(ctx, pts, E, tipK, baseK) {
  const n = pts.length, e = pts[n - 1], e0 = pts[n - 2], s = pts[0], s1 = pts[1];
  const ex = e[0] - e0[0], ey = e[1] - e0[1], el = Math.hypot(ex, ey) || 1;
  const sx = s[0] - s1[0], sy = s[1] - s1[1], sl = Math.hypot(sx, sy) || 1;
  const out = E.A.slice();
  out.push([e[0] + (ex / el) * e[2] * tipK, e[1] + (ey / el) * e[2] * tipK]);
  for (let i = n - 1; i >= 0; i--) out.push(E.B[i]);
  out.push([s[0] + (sx / sl) * s[2] * baseK, s[1] + (sy / sl) * s[2] * baseK]);
  smooth(ctx, out, true);
}
// cylinder shading: one cross gradient per segment (quads overlap to hide seams)
function tubeShade(ctx, pts, T) {
  const n = pts.length;
  // extend one point past each end so caps get shaded too
  const ext = (a, b) => [a[0] + (a[0] - b[0]) * 1.2, a[1] + (a[1] - b[1]) * 1.2, a[2]];
  const P = [ext(pts[0], pts[1])].concat(pts, [ext(pts[n - 1], pts[n - 2])]);
  const W = edges(P.map((q) => [q[0], q[1], q[2] * 1.3 + 0.8]));
  for (let i = 0; i < P.length - 1; i++) {
    const j = i + 1, j2 = Math.min(P.length - 1, i + 2);
    poly(ctx, [W.A[i], [W.A[j][0] + (W.A[j2][0] - W.A[j][0]) * 0.45, W.A[j][1] + (W.A[j2][1] - W.A[j][1]) * 0.45],
      [W.B[j][0] + (W.B[j2][0] - W.B[j][0]) * 0.45, W.B[j][1] + (W.B[j2][1] - W.B[j][1]) * 0.45], W.B[i]]);
    let nx = W.N[i][0] + W.N[j][0], ny = W.N[i][1] + W.N[j][1];
    const nl = Math.hypot(nx, ny) || 1; nx /= nl; ny /= nl;
    const mx = (P[i][0] + P[j][0]) / 2, my = (P[i][1] + P[j][1]) / 2, hw = (P[i][2] + P[j][2]) / 4 + 0.01;
    const g = ctx.createLinearGradient(mx + nx * hw, my + ny * hw, mx - nx * hw, my - ny * hw);
    for (let k = 0; k <= 6; k++) {
      const u = 1 - k / 3, z = Math.sqrt(Math.max(0, 1 - u * u));
      g.addColorStop(k / 6, ramp(T, lambert(u * nx, u * ny, z)));
    }
    ctx.fillStyle = g; ctx.fill();
  }
}
function tube(ctx, pts, T, o) {
  o = o || {};
  const E = edges(pts);
  const tip = o.tip === undefined ? 0.5 : o.tip, base = o.base === undefined ? 0.3 : o.base;
  ctx.save();
  tubePath(ctx, pts, E, tip, base); ctx.fillStyle = T.s; ctx.fill(); ctx.clip();
  tubeShade(ctx, pts, T);
  if (o.inside) o.inside(E);
  ctx.restore();
  tubePath(ctx, pts, E, tip, base);
  const tx = o.tex === undefined ? 0.25 : o.tex;
  if (tx > 0) { tex(ctx, 'mottle', tx, 0.45); tex(ctx, 'fine', tx * 0.5, 0.45); }
  edge(ctx, T.b, 0.5, 0.45);
  return E;
}
// straight limb segment a -> b with a gentle belly
function seg(ctx, a, b, w0, w1, T, o) {
  const pts = [];
  for (let i = 0; i <= 5; i++) {
    const t = i / 5;
    pts.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, (w0 + (w1 - w0) * t) * (1 + 0.1 * Math.sin(Math.PI * t))]);
  }
  return tube(ctx, pts, T, o);
}
// a band along one side of a tube, between fractions u0..u1 of the half width
function bandPath(ctx, pts, E, sg, u0, u1) {
  const a = [], b = [];
  for (let i = 0; i < pts.length; i++) {
    const c = pts[i], N = E.N[i], hw = c[2] / 2;
    a.push([c[0] + N[0] * sg * u0 * hw, c[1] + N[1] * sg * u0 * hw]);
    b.push([c[0] + N[0] * sg * u1 * hw, c[1] + N[1] * sg * u1 * hw]);
  }
  smooth(ctx, a.concat(b.reverse()), true);
}
function offsetLine(pts, E, sg, u) {
  return pts.map((c, i) => [c[0] + E.N[i][0] * sg * u * c[2] / 2, c[1] + E.N[i][1] * sg * u * c[2] / 2]);
}
// spine of a writhing arm
function armSpine(x, y, ang, len, n, curl, wave, phase, w0, w1, pw) {
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    pts.push([x, y, w1 + (w0 - w1) * Math.pow(1 - t, 0.9)]);
    const a = ang + curl * Math.pow(t, pw || 2.3) + wave * Math.sin(phase + t * 4.6) * t;
    x += (Math.cos(a) * len) / n; y += (Math.sin(a) * len) / n;
  }
  return pts;
}

/* ----------------------------- shared materials --------------------------- */
const BASALT = tone('#36302d');   // cooled lava crust
const FLESH = tone('#54261f');    // raw underside of the kraken's arms
const ROCK = tone('#3b3633');
const BONE = tone('#a9a18f');     // barnacle plates, teeth
const KELP = tone('#3a4128');
const BRASS = tone('#8a7547');    // tarnished
const VERD = '#58867a';           // verdigris
const CURSE = '#7af2cf';          // cursed teal pinpoint

// a glowing fissure: scorched lip, red body, hot core
function crack(ctx, pts, w, heat) {
  polyline(ctx, pts);
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.lineWidth = w * 2.3; ctx.strokeStyle = rgba('#140a08', 0.6); ctx.stroke();
  ctx.lineWidth = w * 1.35; ctx.strokeStyle = molten(0.22 + heat * 0.22); ctx.stroke();
  ctx.lineWidth = w * 0.55; ctx.strokeStyle = molten(0.62 + heat * 0.36); ctx.stroke();
}

// kraken arm: basalt crust with molten seams across its back, raw flesh and
// ember-lit suckers along the inner (concave) edge
function arm(ctx, pts, o) {
  const T = o.T || BASALT, F = o.F || FLESH, sg = o.inner || 1, heat = o.heat === undefined ? 0.5 : o.heat;
  const R = rng(o.seed || 1);
  const n = pts.length;
  const E = edges(pts);
  const base = o.base === undefined ? 0.2 : o.base;
  ctx.save();
  tubePath(ctx, pts, E, 0.7, base); ctx.fillStyle = T.s; ctx.fill(); ctx.clip();
  tubeShade(ctx, pts, T);
  tubePath(ctx, pts, E, 0.7, base); tex(ctx, 'mottle', 0.4, 0.45); tex(ctx, 'fine', 0.16, 0.45);
  // crust plates split by glowing seams across the back
  for (let i = 3; i < n - 3; i += 4) {
    const c = pts[i], N = E.N[i], hw = c[2] / 2;
    if (hw < 1.6) break;
    const t = [N[1], -N[0]];
    const cps = [];
    for (let k = 0; k <= 4; k++) {
      const u = -sg * (1.25 - k * 0.27);
      const j = (R() - 0.5) * hw * 0.7 + (k - 2) * hw * 0.12;
      cps.push([c[0] + N[0] * u * hw + t[0] * j, c[1] + N[1] * u * hw + t[1] * j]);
    }
    ctx.save(); ctx.translate(-t[0] * 0.55, -t[1] * 0.55);
    polyline(ctx, cps); stroke(ctx, Math.max(0.3, hw * 0.1), rgba(T.h, 0.22));
    ctx.restore();
    crack(ctx, cps, Math.max(0.25, hw * 0.075), heat * (0.4 + R() * 0.5));
  }
  // underside band
  ctx.save();
  bandPath(ctx, pts, E, sg, 0.22, 1.5); ctx.clip();
  tubeShade(ctx, pts, F);
  bandPath(ctx, pts, E, sg, 0.22, 1.5); tex(ctx, 'fine', 0.18, 0.45);
  ctx.restore();
  // crust lip overhanging the flesh
  const lip = offsetLine(pts, E, sg, 0.22).slice(0, n - 1);
  smooth(ctx, lip, false); stroke(ctx, 0.8, rgba(T.d, 0.65));
  // suckers
  for (let i = o.suckFrom || 2; i < n - 2; i += 2) {
    const c = pts[i], N = E.N[i], hw = c[2] / 2;
    const r = Math.max(0.3, c[2] * 0.15);
    const x = c[0] + N[0] * sg * hw * 0.66, y = c[1] + N[1] * sg * hw * 0.66;
    const ang = Math.atan2(-N[0], N[1]);
    ell(ctx, x, y, r, r * 0.62, ang); ctx.fillStyle = F.l; ctx.fill();
    ell(ctx, x + N[0] * sg * r * 0.12, y + N[1] * sg * r * 0.12, r * 0.68, r * 0.38, ang); ctx.fillStyle = '#1a0b09'; ctx.fill();
    if ((i >> 1) % 2 === 0 && r > 0.45) { circ(ctx, x, y, r * 0.22); ctx.fillStyle = molten(0.45 + heat * 0.45); ctx.fill(); }
  }
  ctx.restore();
  tubePath(ctx, pts, E, 0.7, base);
  edge(ctx, T.b, 0.5, 0.5);
  return E;
}

// an upheaved slab of broken ground: lit top face, dark broken face
function slab(ctx, x, y, w, h, tilt, R, T, hot) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(tilt);
  const j = () => (R() - 0.5) * w * 0.2;
  const top = [[-w / 2 + j(), 0], [-w * 0.32 + j(), -h + j() * 0.5], [w * 0.34 + j(), -h * 0.86 + j() * 0.5], [w / 2 + j(), 0.3]];
  const th = Math.max(1.1, h * 0.42);
  poly(ctx, [top[0], top[3], [w * 0.44, th], [w * 0.08, th + 0.5], [-w * 0.42, th * 0.9]]);
  ctx.fillStyle = hot ? lin(ctx, 0, 0, 0, th, [[0, mix(T.d, '#a8360e', 0.45)], [1, mix(T.d, '#f06a1c', 0.6)]]) : T.d;
  ctx.fill();
  poly(ctx, top);
  ctx.fillStyle = lin(ctx, -w / 2, -h, w / 2, 0.3, [[0, T.l], [0.55, T.b], [1, T.s]]); ctx.fill();
  tex(ctx, 'mottle', 0.35, 0.45); tex(ctx, 'fine', 0.2, 0.45);
  polyline(ctx, [top[0], top[1], top[2]]); stroke(ctx, 0.35, rgba(T.h, 0.55));
  poly(ctx, top); edge(ctx, T.b, 0.4, 0.5);
  ctx.restore();
}

// an acorn barnacle: a squat cone of fused plates with a dark opening
function barnacle(ctx, x, y, r, R) {
  ctx.save(); ctx.translate(x, y); ctx.rotate((R() - 0.5) * 0.6);
  atop(ctx, () => { ell(ctx, r * 0.3, r * 0.42, r * 1.2, r * 0.85); ctx.fillStyle = 'rgba(8,8,12,0.38)'; ctx.fill(); });
  const wall = () => {
    ctx.beginPath(); ctx.moveTo(-r, r * 0.3);
    ctx.bezierCurveTo(-r * 1.02, -r * 0.3, -r * 0.62, -r * 0.78, 0, -r * 0.8);
    ctx.bezierCurveTo(r * 0.62, -r * 0.78, r * 1.02, -r * 0.3, r, r * 0.3);
    ctx.bezierCurveTo(r * 0.7, r * 0.78, -r * 0.7, r * 0.78, -r, r * 0.3);
    ctx.closePath();
  };
  wall(); ctx.fillStyle = lin(ctx, -r, -r, r, r, [[0, BONE.l], [0.45, BONE.b], [1, BONE.d]]); ctx.fill();
  ctx.save(); wall(); ctx.clip();
  ctx.beginPath();
  for (let k = -2; k <= 2; k++) { const x0 = k * r * 0.3; ctx.moveTo(x0 * 0.5, -r * 0.42); ctx.lineTo(x0 * 1.25, r * 0.62); }
  stroke(ctx, r * 0.09, rgba(BONE.d, 0.5));
  ctx.restore();
  wall(); tex(ctx, 'fine', 0.25, 0.45);
  ell(ctx, -r * 0.04, -r * 0.42, r * 0.5, r * 0.3); ctx.fillStyle = BONE.l; ctx.fill();
  ell(ctx, -r * 0.01, -r * 0.4, r * 0.34, r * 0.18); ctx.fillStyle = '#1b1816'; ctx.fill();
  ctx.beginPath(); ctx.moveTo(-r * 0.22, -r * 0.41); ctx.lineTo(r * 0.2, -r * 0.39); stroke(ctx, r * 0.07, rgba(BONE.s, 0.9));
  wall(); edge(ctx, BONE.s, 0.3, 0.5);
  ctx.restore();
}
function barnacles(ctx, cx, cy, rx, ry, n, r0, r1, R) {
  const list = [];
  for (let i = 0; i < n; i++) {
    const a = R() * TAU, d = Math.sqrt(R());
    list.push([cx + Math.cos(a) * d * rx, cy + Math.sin(a) * d * ry, r0 + (r1 - r0) * R() * (1 - d * 0.5)]);
  }
  list.sort((a, b) => a[1] - b[1]);
  for (const b of list) barnacle(ctx, b[0], b[1], b[2], R);
}

// a hanging strand of kelp
function kelp(ctx, x, y, ang, len, w, phase, T) {
  T = T || KELP;
  const pts = [];
  let px = x, py = y;
  const n = 10;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    pts.push([px, py, Math.max(0.3, w * (1 - t * 0.75) * (0.8 + 0.35 * Math.sin(i * 1.9 + phase)))]);
    const a = ang + Math.sin(phase + t * 5) * 0.32 * t;
    px += (Math.cos(a) * len) / n; py += (Math.sin(a) * len) / n;
  }
  const E = edges(pts);
  tubePath(ctx, pts, E, 0.5, 0.2);
  ctx.fillStyle = lin(ctx, x, y, px, py, [[0, T.b], [0.6, T.s], [1, T.d]]); ctx.fill();
  tex(ctx, 'mottle', 0.35, 0.45);
  edge(ctx, T.b, 0.35, 0.5);
  const g = offsetLine(pts, E, 1, -0.45).slice(1, n - 2);
  smooth(ctx, g, false); stroke(ctx, 0.3, rgba(T.h, 0.35));
}

// a run of iron chain links
function chain(ctx, pts, s, T) {
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1];
    const x = (a[0] + b[0]) / 2, y = (a[1] + b[1]) / 2, ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
    ctx.save(); ctx.translate(x, y); ctx.rotate(ang);
    if (i % 2) {
      ell(ctx, 0, 0, s * 0.78, s * 0.2); ctx.fillStyle = T.s; ctx.fill();
      ctx.beginPath(); ctx.moveTo(-s * 0.6, -s * 0.06); ctx.lineTo(s * 0.6, -s * 0.06); stroke(ctx, s * 0.1, rgba(T.l, 0.6));
    } else {
      ell(ctx, 0, 0, s * 0.7, s * 0.42); stroke(ctx, s * 0.24, T.s);
      ctx.beginPath(); ctx.ellipse(0, 0, s * 0.7, s * 0.42, 0, Math.PI * 1.05, Math.PI * 1.75); stroke(ctx, s * 0.12, rgba(T.l, 0.75));
    }
    ctx.restore();
  }
}
// tarnished brass button
function button(ctx, x, y, r) {
  circ(ctx, x, y, r); ctx.fillStyle = lin(ctx, x - r, y - r, x + r, y + r, [[0, BRASS.l], [0.5, BRASS.b], [1, BRASS.d]]); ctx.fill();
  circ(ctx, x + r * 0.25, y + r * 0.2, r * 0.45); ctx.fillStyle = rgba(VERD, 0.55); ctx.fill();
  circ(ctx, x - r * 0.35, y - r * 0.35, r * 0.22); ctx.fillStyle = rgba('#f4e6c0', 0.55); ctx.fill();
}

/* ============================ KRAKEN TENTACLE ============================ */
// bursts out of the caldera floor through a ring of upheaved crust
function drawTentacle(ctx, f) {
  const p = (f / 4) * TAU;
  const R = rng(4242);
  const gy = 21;
  const heat = 0.55 + 0.25 * Math.sin(p);
  // molten pit
  ctx.save(); ctx.translate(0, gy); ctx.scale(1, 0.36);
  circ(ctx, 0, 0, 17.5);
  const g = ctx.createRadialGradient(0, 0, 1, 0, 0, 17.5);
  g.addColorStop(0, '#ffc66a'); g.addColorStop(0.2, '#ec641c'); g.addColorStop(0.48, '#6e1c0c'); g.addColorStop(0.78, '#2a1511'); g.addColorStop(1, '#1d1513');
  ctx.fillStyle = g; ctx.fill();
  ctx.restore();
  // back rim of upheaved slabs, their broken faces lit by the pit
  for (let i = 0; i < 7; i++) {
    const a = Math.PI * (1.04 + i * 0.153);
    slab(ctx, Math.cos(a) * 16.5, gy + Math.sin(a) * 5.6 + 1, 5.2 + R() * 3.4, 1.8 + R() * 2.2, Math.cos(a) * -0.35 + (R() - 0.5) * 0.3, R, ROCK, true);
  }
  // the arm
  const n = 24, len = 57;
  const lean = 0.07 * Math.sin(p), curl = 3.3 + 0.34 * Math.sin(p + 1.1);
  const pts = [];
  let x = -1.5, y = gy + 3;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    pts.push([x, y, 1.0 + 12.6 * Math.pow(1 - t, 0.9)]);
    const a = -Math.PI / 2 - 0.16 + lean + 0.22 * Math.sin(p + t * 4.4) * t + curl * Math.pow(t, 2.5);
    x += (Math.cos(a) * len) / n; y += (Math.sin(a) * len) / n;
  }
  arm(ctx, pts, { inner: 1, heat: heat, seed: 77, base: 0 });
  // pit light on the arm's root
  atop(ctx, () => {
    ctx.fillStyle = lin(ctx, 0, gy - 9, 0, gy + 2, [[0, 'rgba(240,100,28,0)'], [1, 'rgba(240,100,28,0.55)']]);
    ctx.fillRect(-9, gy - 9, 18, 11);
  });
  // front rim
  for (let i = 0; i < 6; i++) {
    const a = Math.PI * (0.12 + i * 0.152);
    slab(ctx, Math.cos(a) * 16, gy + Math.sin(a) * 5.0 + 1.5, 5.6 + R() * 3.4, 1.4 + R() * 1.6, Math.cos(a) * 0.3 + (R() - 0.5) * 0.3, R, ROCK, false);
  }
  // flung grit and embers
  for (let i = 0; i < 4; i++) {
    const k = (f + i) % 4, sd = i % 2 ? 1 : -1;
    const cx = sd * (9 + i * 2.2 + k * 1.3), cy = gy - 4 - k * 4.6 - i;
    const s = 1.5 - k * 0.22;
    poly(ctx, [[cx - s, cy + s * 0.4], [cx - s * 0.2, cy - s * 0.9], [cx + s, cy - s * 0.2], [cx + s * 0.5, cy + s * 0.8]]);
    ctx.fillStyle = k < 2 ? ROCK.b : ROCK.s; ctx.fill();
    circ(ctx, -sd * (6 + i * 3 + k), gy - 7 - k * 5.2 - i * 1.5, 0.5 - k * 0.07);
    ctx.fillStyle = molten(0.95 - k * 0.15); ctx.fill();
  }
}

/* ============================ CAPTAIN BARNACLE ============================ */
const SHELL = tone('#5c3025');    // oxblood-rust carapace
const LEG = tone('#512c23');
const LEGB = tone('#3e2722');
const CLAW = tone('#633428');
const TIP = tone('#1f1816');
const NAVY = tone('#343846');     // faded captain's coat
const HATC = tone('#3a3430');
const WOOD = tone('#675b4c');     // salt-greyed timber
const IRON = tone('#5c3c2b');     // rusted iron

function crabLeg(ctx, hip, knee, ankle, foot, T) {
  seg(ctx, hip, knee, 7.2, 5.8, T, { tip: 0.35, base: 0.35 });
  const dx = knee[0] - hip[0], dy = knee[1] - hip[1], L = Math.hypot(dx, dy) || 1;
  const tx = dx / L, ty = dy / L;
  let nx = -ty, ny = tx;
  if (ny > 0) { nx = -nx; ny = -ny; }
  for (let k = 1; k <= 4; k++) {   // spines along the crest
    const t = k / 5, x = hip[0] + dx * t + nx * 2.6, y = hip[1] + dy * t + ny * 2.6;
    poly(ctx, [[x - tx * 0.8, y - ty * 0.8], [x + nx * 1.7 + tx * 0.6, y + ny * 1.7 + ty * 0.6], [x + tx * 0.8, y + ty * 0.8]]);
    ctx.fillStyle = T.l; ctx.fill();
  }
  atop(ctx, () => { circ(ctx, knee[0], knee[1], 2.6); ctx.fillStyle = 'rgba(8,8,12,0.42)'; ctx.fill(); });
  seg(ctx, knee, ankle, 5.0, 3.9, T, { tip: 0.35, base: 0.35 });
  atop(ctx, () => { circ(ctx, ankle[0], ankle[1], 2.0); ctx.fillStyle = 'rgba(8,8,12,0.42)'; ctx.fill(); });
  seg(ctx, ankle, foot, 3.6, 0.6, T, { tip: 0.9, base: 0.35 });
}

// a crab claw in its own frame: x runs toward the fingertips. Returns a
// local -> world mapper so details can be placed on it afterwards.
function claw(ctx, x, y, ang, L, H, F, open, T, Tt, flip) {
  const c = Math.cos(ang), s = Math.sin(ang), fy = flip ? -1 : 1;
  const llx = LX * c + LY * s, lly = (-LX * s + LY * c) * fy;
  const toWorld = (u, v) => [x + c * u - s * v * fy, y + s * u + c * v * fy];
  ctx.save(); ctx.translate(x, y); ctx.rotate(ang); ctx.scale(1, fy);
  const tipDark = (build, x0, x1) => atop(ctx, () => {
    build(); ctx.fillStyle = lin(ctx, x0, 0, x1, 0, [[0, rgba(Tt.b, 0)], [0.35, rgba(Tt.b, 0.75)], [1, rgba(Tt.d, 0.97)]]); ctx.fill();
  });
  // fixed finger
  const pollex = () => smooth(ctx, [[L * 0.72, 0], [L + F * 0.45, -H * 0.04], [L + F, -H * 0.12, 0], [L + F * 0.86, H * 0.1], [L + F * 0.45, H * 0.3], [L * 0.82, H * 0.46]], true);
  mass(ctx, pollex, L + F * 0.4, H * 0.12, F * 0.6, T, { light: [llx, lly] });
  tipDark(pollex, L * 0.85, L + F);
  pollex(); tex(ctx, 'mottle', 0.4, 0.45); edge(ctx, T.b, 0.5, 0.5);
  // movable finger
  ctx.save(); ctx.translate(L * 0.86, -H * 0.24); ctx.rotate(-open);
  const co = Math.cos(open), so = Math.sin(open);
  const dl = [llx * co - lly * so, llx * so + lly * co];
  const dact = () => smooth(ctx, [[-L * 0.08, -H * 0.12], [F * 0.45, -H * 0.24], [F * 1.04, -H * 0.02, 0], [F * 0.9, H * 0.1], [F * 0.45, H * 0.14], [-L * 0.05, H * 0.22]], true);
  mass(ctx, dact, F * 0.4, 0, F * 0.6, T, { light: dl });
  tipDark(dact, 0, F * 1.04);
  dact(); tex(ctx, 'mottle', 0.4, 0.45); edge(ctx, T.b, 0.5, 0.5);
  ctx.restore();
  // palm
  const palm = () => smooth(ctx, [[-L * 0.06, -H * 0.3], [L * 0.25, -H * 0.5], [L * 0.7, -H * 0.52], [L * 0.98, -H * 0.3], [L * 1.02, H * 0.18], [L * 0.8, H * 0.5], [L * 0.3, H * 0.52], [-L * 0.06, H * 0.32]], true);
  mass(ctx, palm, L * 0.45, 0, L * 0.6, T, { light: [llx, lly] });
  palm(); tex(ctx, 'mottle', 0.35, 0.45); tex(ctx, 'fine', 0.14, 0.45);
  ctx.save(); palm(); ctx.clip();
  const R = rng(Math.round(L * 97));
  for (let i = 0; i < L * 2.4; i++) {
    const u = R() * L, v = (R() - 0.5) * H * 0.95, r = 0.3 + R() * 0.55;
    circ(ctx, u - llx * r * 0.45, v - lly * r * 0.45, r); ctx.fillStyle = rgba(T.d, 0.45); ctx.fill();
    circ(ctx, u + llx * r * 0.25, v + lly * r * 0.25, r * 0.7); ctx.fillStyle = rgba(T.l, 0.4); ctx.fill();
  }
  ctx.restore();
  palm(); edge(ctx, T.b, 0.55, 0.5);
  circ(ctx, L * 0.86, -H * 0.24, H * 0.08); ctx.fillStyle = T.d; ctx.fill();
  ctx.restore();
  return toWorld;
}

// a battered tricorn, seen from the front and above: crown behind two cocked-up
// front flaps that meet in a point, the rear flap rising behind the crown
function tricorn(ctx, x, y, s, tilt) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(tilt); ctx.scale(s, s);
  const T = HATC;
  // rear flap (we see its inner face)
  const rear = () => smooth(ctx, [[-12.5, -3, 0], [-6, -7.5], [1, -9.2], [8, -8.2], [12.5, -5, 0], [6, -4], [-6, -2.5]], true);
  rear(); ctx.fillStyle = lin(ctx, 0, -10, 0, -2, [[0, T.b], [1, T.d]]); ctx.fill();
  tex(ctx, 'mottle', 0.3, 0.45);
  rear(); edge(ctx, T.b, 0.4, 0.5);
  // crown
  const crown = () => ell(ctx, 0, -2.5, 7.2, 5.4, -0.08);
  mass(ctx, crown, 0, -2.5, 7, T, { layers: [[T.s, 1, 0.05], [T.b, 0.86, 0.2], [mix(T.b, T.l, 0.4), 0.55, 0.36]] });
  crown(); tex(ctx, 'mottle', 0.35, 0.45); tex(ctx, 'fine', 0.15, 0.45);
  // front flaps (outer faces): the left one faces the light
  const lf = () => smooth(ctx, [[-14, -2, 0], [-7, 1.2], [1.5, 6.5, 0], [0.6, 0.2], [-7, -4.6]], true);
  const rf = () => smooth(ctx, [[14, -4.5, 0], [8, -0.4], [1.5, 6.5, 0], [2.6, 0], [8.6, -6]], true);
  rf(); ctx.fillStyle = lin(ctx, 2, 0, 14, -4, [[0, T.s], [1, T.d]]); ctx.fill(); tex(ctx, 'mottle', 0.3, 0.45);
  rf(); edge(ctx, T.b, 0.4, 0.5);
  lf(); ctx.fillStyle = lin(ctx, -14, -2, 2, 6, [[0, T.l], [0.6, T.b], [1, T.s]]); ctx.fill(); tex(ctx, 'mottle', 0.3, 0.45);
  lf(); edge(ctx, T.b, 0.4, 0.5);
  // frayed, tarnished lace along the upturned edges
  ctx.save(); ctx.setLineDash([3, 0.8, 1.4, 1.1]);
  smooth(ctx, [[-14, -2], [-7, -4.6], [0.6, 0.2], [1.5, 6.5]], false); stroke(ctx, 0.55, rgba(BRASS.s, 0.85));
  smooth(ctx, [[14, -4.5], [8.6, -6], [2.6, 0], [1.5, 6.5]], false); stroke(ctx, 0.55, rgba(BRASS.s, 0.7));
  ctx.restore();
  // a ragged tear in the left flap
  poly(ctx, [[-10.5, -3.4], [-8.6, -2.2], [-9.6, -1.0]]); ctx.fillStyle = T.d; ctx.fill();
  ctx.restore();
}

// the ragged remains of a captain's coat thrown over the back of the shell
function coatDrape(ctx, cx, cy, p, R) {
  const sw = Math.sin(p) * 0.9;
  const pts = [[cx - 8, cy - 26, 0.5], [cx - 17, cy - 28], [cx - 28, cy - 24], [cx - 36, cy - 14], [cx - 41, cy - 2]];
  for (let i = 0; i <= 6; i++) {
    const t = i / 6, long = i % 2 === 1;
    pts.push([cx - 43 + 20 * t, cy + 4 + t * 5 + (long ? 5 + R() * 5 : R() * 2) + sw * (1 - t) * (long ? 1.5 : 0.6), long ? 0.3 : 0]);
  }
  pts.push([cx - 21, cy + 2], [cx - 18, cy - 9], [cx - 13, cy - 19, 0.6]);
  const build = () => smooth(ctx, pts, true);
  atop(ctx, () => { ctx.translate(1.5, 2); build(); ctx.fillStyle = 'rgba(8,8,12,0.4)'; ctx.fill(); });
  mass(ctx, build, cx - 27, cy - 10, 20, NAVY, { ao: [0.3, 1.4, 0.55] });
  ctx.save(); build(); ctx.clip();
  fold(ctx, [[cx - 16, cy - 25], [cx - 22, cy - 10], [cx - 25, cy + 8]], NAVY, 1.3, 0.55);
  fold(ctx, [[cx - 24, cy - 26], [cx - 31, cy - 12], [cx - 33, cy + 9]], NAVY, 1.5, 0.6);
  fold(ctx, [[cx - 31, cy - 21], [cx - 38, cy - 6], [cx - 39, cy + 9]], NAVY, 1.1, 0.5);
  for (let i = 0; i < 6; i++) {   // salt stains
    ell(ctx, cx - 38 + R() * 20, cy - 8 + R() * 20, 2 + R() * 4, 1 + R() * 2, R() * 3);
    ctx.fillStyle = rgba('#b9b09c', 0.08 + R() * 0.1); ctx.fill();
  }
  ctx.restore();
  build(); tex(ctx, 'fine', 0.18, 0.45); tex(ctx, 'mottle', 0.3, 0.45);
  build(); edge(ctx, NAVY.b, 0.5, 0.55);
  // braid along the opening and its buttons
  const brd = [[cx - 21, cy + 2], [cx - 18, cy - 9], [cx - 13, cy - 19], [cx - 8, cy - 26]];
  smooth(ctx, brd, false); stroke(ctx, 1.3, rgba(BRASS.s, 0.9));
  ctx.save(); ctx.setLineDash([2.5, 1.5]); smooth(ctx, brd, false); stroke(ctx, 0.45, rgba(BRASS.l, 0.6)); ctx.restore();
  button(ctx, cx - 19.2, cy - 3, 1.1); button(ctx, cx - 16.4, cy - 11.5, 1.1); button(ctx, cx - 12, cy - 19.5, 1.0);
  // a sodden epaulette, its bullion fringe hanging
  ctx.save(); ctx.translate(cx - 29, cy - 21); ctx.rotate(-0.6); ctx.scale(0.8, 0.8);
  for (let i = 0; i < 8; i++) {
    const u = -4 + i * 1.15;
    ctx.beginPath(); ctx.moveTo(u, 1.2); ctx.quadraticCurveTo(u - 0.4, 3, u - 0.2 + sw * 0.3, 4.8 + (i % 3) * 0.5);
    stroke(ctx, 0.7, i % 2 ? BRASS.d : BRASS.s);
  }
  ell(ctx, 0, 0, 4.8, 2.3); ctx.fillStyle = lin(ctx, -4, -2, 4, 2, [[0, BRASS.b], [0.5, BRASS.s], [1, BRASS.d]]); ctx.fill();
  ell(ctx, 1.2, 0.6, 2.2, 1.0); ctx.fillStyle = rgba(VERD, 0.35); ctx.fill();
  ell(ctx, 0, 0, 4.8, 2.3); edge(ctx, BRASS.b, 0.4, 0.6);
  ctx.restore();
}

// a broken ship's plank wedged into the shell
function plank(ctx, x0, y0, x1, y1, w, R) {
  const L = Math.hypot(x1 - x0, y1 - y0), a = Math.atan2(y1 - y0, x1 - x0);
  const ca = Math.cos(a), sa = Math.sin(a);
  const shape = [[0, -w / 2], [L * 0.4, -w / 2], [L - 1.2, -w / 2 + 0.2], [L + 0.6, -w * 0.18], [L - 1.4, w * 0.05], [L + 0.3, w * 0.3], [L - 2.4, w / 2], [L * 0.5, w / 2], [0.8, w / 2], [-1.4, w * 0.22], [0.6, 0.1], [-0.9, -w * 0.3]];
  ctx.save(); ctx.translate(x0, y0); ctx.rotate(a);
  const ox = 1.3 * ca + 1.8 * sa, oy = -1.3 * sa + 1.8 * ca;
  atop(ctx, () => { ctx.translate(ox, oy); poly(ctx, shape); ctx.fillStyle = 'rgba(8,8,12,0.45)'; ctx.fill(); });
  ctx.save(); ctx.translate(0, 1.3); poly(ctx, shape); ctx.fillStyle = WOOD.d; ctx.fill(); ctx.restore();
  poly(ctx, shape); ctx.fillStyle = lin(ctx, 0, -w / 2, 0, w / 2, [[0, WOOD.l], [0.5, WOOD.b], [1, WOOD.s]]); ctx.fill();
  tex(ctx, 'mottle', 0.4, 0.45); tex(ctx, 'fine', 0.4, 0.45);
  ctx.save(); poly(ctx, shape); ctx.clip();
  for (let i = 0; i < 6; i++) {
    const v = -w / 2 + ((i + 0.5) * w) / 6 + (R() - 0.5) * 0.5;
    ctx.beginPath(); ctx.moveTo(-2, v);
    ctx.bezierCurveTo(L * 0.3, v + (R() - 0.5) * 1.2, L * 0.6, v + (R() - 0.5) * 1.2, L + 2, v + (R() - 0.5));
    stroke(ctx, 0.3, rgba(WOOD.d, 0.55));
  }
  ctx.restore();
  for (const u of [L * 0.22, L * 0.62]) {
    for (const v of [-w * 0.25, w * 0.25]) {
      ctx.beginPath(); ctx.moveTo(u, v); ctx.lineTo(u - 1.6 * sa, v + 1.6 * ca); stroke(ctx, 0.55, rgba(IRON.b, 0.45));
      circ(ctx, u, v, 0.45); ctx.fillStyle = IRON.d; ctx.fill();
    }
  }
  poly(ctx, shape); edge(ctx, WOOD.b, 0.45, 0.5);
  ctx.restore();
}

function crabEye(ctx, x0, y0, x1, y1, w, T, look) {
  seg(ctx, [x0, y0], [x1, y1 + 1], w * 1.15, w * 0.9, T, { tip: 0.2, base: 0.3 });
  ell(ctx, x1, y1 - 0.4, w * 0.78, w * 0.95, 0.15);
  ctx.fillStyle = lin(ctx, x1 - w, y1 - w, x1 + w, y1 + w, [[0, '#3a302c'], [0.5, '#1d1715'], [1, '#0e0b0b']]); ctx.fill();
  circ(ctx, x1 + look, y1 - 0.2, 0.62); ctx.fillStyle = CURSE; ctx.fill();
  circ(ctx, x1 + look, y1 - 0.2, 0.26); ctx.fillStyle = '#e8fff6'; ctx.fill();
  ell(ctx, x1 - w * 0.35, y1 - w * 0.55, w * 0.22, w * 0.13, -0.5); ctx.fillStyle = 'rgba(240,236,225,0.5)'; ctx.fill();
}

function mouthparts(ctx, x, y, f) {
  const sh = [0, 0.5, 0, -0.5][f];
  for (let i = -2; i <= 2; i++) {
    const px = x + i * 2.6, w = 3.2 - Math.abs(i) * 0.3, h = 6 - Math.abs(i) * 1.1, d = i % 2 ? sh : -sh;
    smooth(ctx, [[px - w / 2, y - h / 2], [px + w / 2, y - h / 2], [px + w * 0.55, y + h * 0.3], [px, y + h / 2 + d], [px - w * 0.55, y + h * 0.3]], true);
    ctx.fillStyle = lin(ctx, px - w, y - h / 2, px + w, y + h / 2, [[0, mix(SHELL.s, '#7a6458', 0.3)], [0.5, SHELL.d], [1, mix(SHELL.d, DEEP, 0.5)]]); ctx.fill();
    edge(ctx, SHELL.s, 0.4, 0.6);
  }
  // a rope of slime
  ctx.beginPath(); ctx.moveTo(x + 1, y + 3); ctx.quadraticCurveTo(x + 1.6, y + 6 + sh, x + 0.8, y + 8.5 + sh);
  stroke(ctx, 0.6, 'rgba(190,200,180,0.55)');
}

function drawBarnacle(ctx, f) {
  const p = (f / 4) * TAU;
  const R = rng(1301);
  const bob = -Math.abs(Math.sin(p)) * 1.3;
  const cx = -2, cy = 4 + bob;
  const SH = [[0, -27], [20, -25], [34, -16], [41, -4], [40, 6], [34, 14], [18, 19], [0, 21], [-18, 19], [-34, 14], [-40, 6], [-41, -4], [-34, -16], [-20, -25]]
    .map((q) => [cx + q[0] * 0.88, cy + q[1] * 0.95]);
  const shellPath = () => smooth(ctx, SH, true);
  // walking legs, alternating gait
  for (let side = -1; side <= 1; side += 2) {
    for (let i = 2; i >= 0; i--) {
      const ph = p + (i % 2 ? Math.PI : 0) + (side > 0 ? Math.PI : 0);
      const sw = Math.cos(ph) * 2.6 * side, lift = Math.max(0, Math.sin(ph)) * 3.4;
      const hip = [cx + side * (24 + i * 3), cy + 12 - i * 9];
      const knee = [cx + side * (43 + i * 3), cy + 4 - i * 11 - lift * 0.5];
      const ankle = [cx + side * (52 + i * 2.5) + sw * 0.5, cy + 20 - i * 12 - lift * 0.8];
      const foot = [cx + side * (48 + i * 5) + sw, 51 - i * 6.5 - lift];
      crabLeg(ctx, hip, knee, ankle, foot, i === 2 ? LEGB : LEG);
    }
  }
  atop(ctx, () => { ctx.translate(3, 8); shellPath(); ctx.fillStyle = 'rgba(8,8,12,0.5)'; ctx.fill(); });
  // front face of the shell with the mouthparts
  ctx.save(); ctx.translate(0, 8); shellPath(); ctx.restore();
  ctx.fillStyle = lin(ctx, 0, cy + 12, 0, cy + 30, [[0, SHELL.s], [1, SHELL.d]]); ctx.fill();
  tex(ctx, 'mottle', 0.45, 0.45);
  ctx.save(); ctx.translate(0, 8); shellPath(); ctx.restore(); edge(ctx, SHELL.s, 0.5, 0.5);
  mouthparts(ctx, cx + 12, cy + 25, f);
  // carapace
  mass(ctx, shellPath, cx - 3, cy - 5, 36, SHELL, { ao: [0.2, 0.7, 0.4] });
  shellPath(); tex(ctx, 'mottle', 0.35, 0.5); tex(ctx, 'fine', 0.14, 0.45);
  ctx.save(); shellPath(); ctx.clip();
  for (let i = 0; i < 9; i++) {
    ell(ctx, cx - 30 + R() * 60, cy - 22 + R() * 22, 3 + R() * 6, 2 + R() * 3, R() * 3);
    ctx.fillStyle = rgba('#b3a892', 0.06 + R() * 0.1); ctx.fill();
  }
  const groove = (pts) => {
    smooth(ctx, pts, false); stroke(ctx, 1.2, rgba(SHELL.d, 0.6));
    ctx.save(); ctx.translate(0.55, 0.65); smooth(ctx, pts, false); stroke(ctx, 0.5, rgba(SHELL.l, 0.35)); ctx.restore();
  };
  groove([[cx - 16, cy - 17], [cx - 9, cy - 8], [cx - 10, cy + 4], [cx - 15, cy + 12]]);
  groove([[cx + 14, cy - 17], [cx + 8, cy - 8], [cx + 9, cy + 4], [cx + 14, cy + 12]]);
  groove([[cx - 9, cy - 8], [cx, cy - 6.5], [cx + 8, cy - 8]]);
  groove([[cx - 25, cy - 5], [cx - 33, cy + 2]]); groove([[cx + 23, cy - 5], [cx + 31, cy + 2]]);
  for (let i = 0; i < 120; i++) {
    const a = R() * TAU, d = Math.sqrt(R());
    const x = cx + Math.cos(a) * d * 34, y = cy - 3 + Math.sin(a) * d * 21, r = 0.3 + R() * 0.6;
    circ(ctx, x + r * 0.35, y + r * 0.45, r); ctx.fillStyle = rgba(SHELL.d, 0.4); ctx.fill();
    circ(ctx, x - r * 0.2, y - r * 0.25, r * 0.65); ctx.fillStyle = rgba(SHELL.l, 0.22); ctx.fill();
  }
  const gash = [[cx + 15, cy + 7], [cx + 21, cy], [cx + 26, cy - 2], [cx + 32, cy - 9]];
  polyline(ctx, gash); stroke(ctx, 0.9, rgba(SHELL.d, 0.75));
  ctx.save(); ctx.translate(0.6, 0.8); polyline(ctx, gash); stroke(ctx, 0.5, rgba(BONE.b, 0.4)); ctx.restore();
  for (let i = 0; i < 6; i++) {
    ctx.beginPath(); ctx.arc(cx - 18 + R() * 22, cy - 20 + R() * 10, 1.5 + R() * 2, Math.PI * 1.1, Math.PI * 1.5);
    stroke(ctx, 0.4, 'rgba(250,244,228,0.3)');
  }
  ctx.restore();
  shellPath(); edge(ctx, SHELL.b, 0.6, 0.5);
  // serrated teeth along the front corners of the shell
  for (const side of [-1, 1]) {
    for (let k = 0; k < 4; k++) {
      const t = (k + 0.5) / 4, x = cx + side * (41 - 7 * t), y = cy - 4 + 18 * t;
      poly(ctx, [[x - side * 0.4, y - 2], [x + side * 3.2, y - 0.6], [x - side * 0.2, y + 2]]);
      ctx.fillStyle = side < 0 ? SHELL.b : SHELL.s; ctx.fill(); edge(ctx, SHELL.b, 0.3, 0.5);
    }
  }
  // wreckage and growth
  plank(ctx, cx + 15, cy - 30, cx + 43, cy - 14, 5.2, R);
  const ch = [];
  for (let i = 0; i <= 18; i++) { const t = i / 18; ch.push([cx + 38 + Math.sin(t * Math.PI) * 4 + t * 1, cy - 16 + t * 30]); }
  chain(ctx, ch, 1.8, IRON);
  barnacles(ctx, cx + 24, cy - 6, 9, 6, 10, 1.3, 2.9, R);
  barnacles(ctx, cx - 26, cy + 9, 6, 4, 6, 1.1, 2.2, R);
  barnacles(ctx, cx + 4, cy - 23, 6, 3, 5, 1.0, 1.9, R);
  barnacles(ctx, cx + 28, cy - 24, 5, 2.5, 4, 0.9, 1.6, R);
  kelp(ctx, cx + 34, cy + 9, 1.8, 14, 2.4, p, KELP);
  kelp(ctx, cx + 29, cy + 15, 1.6, 10, 2.0, p + 1.3, KELP);
  coatDrape(ctx, cx, cy, p, R);
  kelp(ctx, cx - 20, cy - 27, 2.3, 16, 2.2, p + 2.1, KELP);
  tricorn(ctx, cx + 8, cy - 12, 1.35, -0.12);
  // eyes on stalks
  const es = [0, 0.4, 0, -0.4][f];
  crabEye(ctx, cx + 6, cy + 18, cx + 5 + es, cy + 4, 3.0, CLAW, 0.5);
  crabEye(ctx, cx + 20, cy + 17, cx + 22 - es, cy + 2.5, 3.2, CLAW, 0.6);
  // lesser claw
  const o2 = [0.38, 0.22, 0.08, 0.24][f];
  seg(ctx, [cx - 22, cy + 19], [cx - 34, cy + 25], 6.6, 6.4, LEG);
  seg(ctx, [cx - 34, cy + 25], [cx - 38, cy + 15], 6.4, 6.0, CLAW);
  claw(ctx, cx - 38, cy + 16, -2.2, 13, 11, 15, o2 + 0.1, CLAW, TIP, true);
  // the great crusher claw, raised
  const o1 = [0.1, 0.32, 0.5, 0.28][f], lift = [0, -1.2, -2, -1][f];
  seg(ctx, [cx + 22, cy + 20], [cx + 35, cy + 27], 9.5, 10, LEG);
  seg(ctx, [cx + 35, cy + 27], [cx + 38, cy + 17 + lift], 10, 9.4, CLAW);
  const w = claw(ctx, cx + 37, cy + 18 + lift, -0.95, 23, 22, 25, o1 + 0.12, CLAW, TIP, false);
  for (const q of [[8, 4], [12, 7], [6, 8], [16, 3], [11, 1], [19, 6]]) { const b = w(q[0], q[1]); barnacle(ctx, b[0], b[1], 1.2 + R() * 0.9, R); }
  kelp(ctx, cx + 36, cy + 24, 1.75, 9, 1.8, p + 2.6, KELP);
}

/* =========================== THE DROWNED ADMIRAL ========================== */
const COAT = tone('#252c38');     // waterlogged naval blue, near black
const FACING = tone('#87857a');   // sea-stained white facings
const SKIN = tone('#5c6a65');     // drowned grey-green
const SASH = tone('#562827');
const HATB = tone('#1b1f25');
const STEEL = tone('#7c8588');
const HAIR = tone('#4c5352');
const GHOST = '#86ead8';          // cold ghost-light
const MIST = '#4a807e';

function lantern(ctx, x, y, a, p) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(a);
  ctx.beginPath(); ctx.arc(0, 1.7, 1.5, Math.PI, 0); stroke(ctx, 0.45, IRON.s);
  poly(ctx, [[-2.8, 3.6], [2.8, 3.6], [1.7, 1.8], [-1.7, 1.8]]); ctx.fillStyle = lin(ctx, -2, 0, 2, 0, [[0, IRON.l], [1, IRON.d]]); ctx.fill();
  const g = ctx.createRadialGradient(-0.2, 7.2, 0.2, 0, 7, 4.2);
  g.addColorStop(0, '#eafff9'); g.addColorStop(0.3, GHOST); g.addColorStop(0.75, '#2f7672'); g.addColorStop(1, '#1d3f3e');
  ctx.fillStyle = g; ctx.fillRect(-2.6, 3.6, 5.2, 7.2);
  ctx.fillStyle = IRON.d;
  for (const bx of [-2.8, -0.25, 2.3]) ctx.fillRect(bx, 3.4, 0.5, 7.6);
  ctx.fillRect(-2.9, 3.3, 5.8, 0.7); ctx.fillRect(-2.9, 10.4, 5.8, 0.9);
  poly(ctx, [[-2.2, 11.3], [2.2, 11.3], [1.2, 12.6], [-1.2, 12.6]]); ctx.fillStyle = IRON.s; ctx.fill();
  ctx.restore();
}

function sabre(ctx, x, y, a, L) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(a);
  const blade = () => {
    ctx.beginPath(); ctx.moveTo(1.6, -1.0);
    ctx.quadraticCurveTo(L * 0.55, -1.3, L, -2.4);
    ctx.quadraticCurveTo(L * 0.55, 1.3, 1.6, 1.05);
    ctx.closePath();
  };
  blade(); ctx.fillStyle = lin(ctx, 0, -1.4, 0, 1.3, [[0, STEEL.l], [0.45, STEEL.b], [1, STEEL.d]]); ctx.fill();
  tex(ctx, 'mottle', 0.3, 0.45);
  ctx.beginPath(); ctx.moveTo(3, -0.35); ctx.quadraticCurveTo(L * 0.5, -0.6, L * 0.78, -1.3); stroke(ctx, 0.35, rgba(STEEL.d, 0.7));
  for (const q of [[L * 0.3, 0.3], [L * 0.52, -0.2], [L * 0.6, 0.4]]) { circ(ctx, q[0], q[1], 0.35); ctx.fillStyle = 'rgba(110,62,36,0.55)'; ctx.fill(); }
  // cold ghost-light along the edge
  ctx.beginPath(); ctx.moveTo(2.4, 0.95); ctx.quadraticCurveTo(L * 0.55, 1.05, L - 0.6, -2.1);
  stroke(ctx, 1.0, rgba(GHOST, 0.5)); stroke(ctx, 0.35, '#d8fff6');
  blade(); edge(ctx, STEEL.b, 0.35, 0.5);
  // grip and guard plate
  ctx.beginPath(); ctx.moveTo(-4.8, 0); ctx.lineTo(1.2, 0); stroke(ctx, 1.7, '#2a2220');
  ell(ctx, 1.5, 0, 0.8, 2.0); ctx.fillStyle = BRASS.s; ctx.fill();
  circ(ctx, -5.2, 0, 0.95); ctx.fillStyle = BRASS.b; ctx.fill();
  ctx.restore();
}
function knuckleBow(ctx, x, y, a) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(a);
  ctx.beginPath(); ctx.moveTo(1.6, 1.4); ctx.bezierCurveTo(1.2, 4.6, -4.6, 4.6, -5.1, 0.8);
  stroke(ctx, 0.75, BRASS.s);
  ctx.beginPath(); ctx.moveTo(1.2, 2.4); ctx.bezierCurveTo(0.6, 4.0, -3.6, 4.1, -4.4, 2.0);
  stroke(ctx, 0.3, rgba(BRASS.l, 0.7));
  ctx.restore();
}
function epaulette(ctx, x, y, s, rot, sw) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.scale(s, s);
  for (let i = 0; i < 9; i++) {
    const u = -4.2 + i * 1.05;
    ctx.beginPath(); ctx.moveTo(u, 1); ctx.quadraticCurveTo(u - 0.2, 3, u + sw * 0.3, 4.6 + (i % 3) * 0.6);
    stroke(ctx, 0.7, i % 2 ? BRASS.d : BRASS.s);
  }
  ell(ctx, 0, 0, 4.8, 2.2); ctx.fillStyle = lin(ctx, -4, -2, 4, 2, [[0, BRASS.b], [0.45, BRASS.s], [1, BRASS.d]]); ctx.fill();
  tex(ctx, 'mottle', 0.35, 0.45);
  ell(ctx, 1.4, 0.5, 2.0, 0.9); ctx.fillStyle = rgba(VERD, 0.45); ctx.fill();
  ell(ctx, 0, 0, 4.8, 2.2); edge(ctx, BRASS.b, 0.35, 0.6);
  ctx.restore();
}
function bicorne(ctx, x, y, p, R) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(-0.05);
  const T = HATB;
  const shape = () => {
    ctx.beginPath(); ctx.moveTo(-15, 0);
    ctx.bezierCurveTo(-11, -11, 12, -16, 18, -1.5);
    ctx.quadraticCurveTo(15, 0.3, 12, 0.3);
    ctx.quadraticCurveTo(1, 3.6, -15, 0);
    ctx.closePath();
  };
  mass(ctx, shape, 2, -5, 13, T);
  shape(); tex(ctx, 'mottle', 0.2, 0.45); tex(ctx, 'fine', 0.1, 0.45);
  ctx.beginPath(); ctx.moveTo(-10, -5.5); ctx.quadraticCurveTo(2, -12.5, 14, -4.6); stroke(ctx, 0.55, rgba(T.h, 0.3));
  ctx.save(); ctx.setLineDash([3.5, 1.0, 1.5, 1.2]);
  ctx.beginPath(); ctx.moveTo(-14, -0.6); ctx.bezierCurveTo(-10.4, -10.3, 11.4, -14.8, 17, -1.8); stroke(ctx, 0.75, rgba(BRASS.s, 0.85));
  ctx.restore();
  circ(ctx, 5, -4.4, 2.3); ctx.fillStyle = lin(ctx, 3, -6.5, 7, -2, [[0, SASH.l], [1, SASH.d]]); ctx.fill();
  ctx.beginPath(); ctx.moveTo(5, -6.8); ctx.lineTo(5.6, -0.6); stroke(ctx, 0.8, BRASS.s);
  circ(ctx, 5.2, -4.4, 0.75); ctx.fillStyle = BRASS.b; ctx.fill();
  barnacle(ctx, -7, -3.0, 0.9, R);
  shape(); edge(ctx, T.b, 0.45, 0.5);
  kelp(ctx, -14.5, -0.2, 1.95, 11, 1.5, p);
  ctx.restore();
}

function drawAdmiral(ctx, f) {
  const p = (f / 4) * TAU;
  const R = rng(2207);
  const bob = Math.sin(p) * 1.4;
  ctx.translate(0, bob - 2);
  // spectral tatters streaming behind and below
  for (let i = 0; i < 7; i++) {
    const t = i / 6;
    const x0 = -15 + t * 30, y0 = 13 + Math.abs(t - 0.45) * 5;
    const pts = armSpine(x0, y0, 1.72 + (1 - t) * 0.3 + (R() - 0.5) * 0.2, 20 + R() * 12 + (1 - t) * 8, 10, 0.55 + R() * 0.3, 0.35, p + i * 1.3, 6.5 + R() * 2, 0.5, 1.6);
    const E = edges(pts), end = pts[pts.length - 1];
    tubePath(ctx, pts, E, 0.6, 0.3);
    ctx.fillStyle = lin(ctx, x0, y0, end[0], end[1], [[0, rgba(COAT.s, 0.95)], [0.3, rgba(mix(COAT.s, MIST, 0.45), 0.72)], [0.7, rgba(MIST, 0.28)], [1, rgba(MIST, 0)]]);
    ctx.fill();
  }
  kelp(ctx, -6, 14, 1.95, 22, 2.0, p + 0.7);
  kelp(ctx, 4, 15, 1.75, 16, 1.6, p + 2.2);
  // far arm and its lantern of ghost-fire
  tube(ctx, [[-6, -23, 6.6], [-12, -15, 6.1], [-17, -8, 5.5], [-19.5, -3, 5.1]], COAT);
  polyline(ctx, [[-22, -4.4], [-17, -2.6]]); stroke(ctx, 1.6, BRASS.s);
  // coat skirts
  const sk = Math.sin(p + 0.6) * 1.0;
  const skirt = () => smooth(ctx, [[-11, -7], [11, -7], [15, 3], [17.5, 15 + sk * 0.3, 0], [13, 12.5], [9, 17], [4, 14], [-1, 18 + sk * 0.4, 0], [-6, 14.5], [-11, 19.5, 0], [-15, 16], [-21, 22 + sk, 0], [-19, 9], [-14, -1]], true);
  mass(ctx, skirt, 0, 2, 18, COAT, { ao: [0.3, 1.0, 0.3], layers: [[COAT.s, 1, 0.05], [COAT.b, 0.88, 0.18], [mix(COAT.b, COAT.l, 0.5), 0.6, 0.34]] });
  ctx.save(); skirt(); ctx.clip();
  fold(ctx, [[-4, -5], [-6, 5], [-7, 16]], COAT, 1.3, 0.55);
  fold(ctx, [[4, -5], [5, 4], [6, 13]], COAT, 1.1, 0.5);
  fold(ctx, [[-11, -3], [-15, 8], [-18, 19]], COAT, 1.2, 0.5);
  fold(ctx, [[10, -4], [13, 5], [15, 13]], COAT, 1.0, 0.45);
  ctx.restore();
  skirt(); tex(ctx, 'mottle', 0.15, 0.45); tex(ctx, 'fine', 0.1, 0.45);
  atop(ctx, () => { skirt(); ctx.fillStyle = lin(ctx, 0, 6, 0, 21, [[0, rgba(GHOST, 0)], [1, rgba(GHOST, 0.3)]]); ctx.fill(); });
  rim(ctx, skirt, -0.9, -1.1, rgba(GHOST, 0.35));
  skirt(); edge(ctx, COAT.b, 0.5, 0.5);
  ell(ctx, -20, 0, 2.1, 2.5, 0.2); ctx.fillStyle = lin(ctx, -22, -2, -18, 2, [[0, SKIN.l], [1, SKIN.s]]); ctx.fill();
  lantern(ctx, -20.2, 1.4, Math.sin(p + 1) * 0.12, p);
  // torso
  const torso = () => smooth(ctx, [[-9, -26], [2, -28.5], [11, -26.5], [15, -20], [15.5, -12], [12.5, -5], [0, -4], [-11, -5], [-13, -14], [-12, -22]], true);
  mass(ctx, torso, 2, -17, 14, COAT, { layers: [[COAT.s, 1, 0.05], [COAT.b, 0.88, 0.18], [mix(COAT.b, COAT.l, 0.5), 0.6, 0.34]] });
  ctx.save(); torso(); ctx.clip();
  fold(ctx, [[-6, -24], [-3, -15], [-4, -6]], COAT, 1.1, 0.5);
  fold(ctx, [[0, -26], [4, -17]], COAT, 0.9, 0.45);
  ctx.restore();
  torso(); tex(ctx, 'mottle', 0.15, 0.45); tex(ctx, 'fine', 0.1, 0.45);
  rim(ctx, torso, -0.8, -0.9, rgba(GHOST, 0.3));
  torso(); edge(ctx, COAT.b, 0.5, 0.5);
  // stained facings and two rows of tarnished buttons
  const fac = () => smooth(ctx, [[6.5, -27.5, 0], [11.5, -26.2], [14.6, -19.5], [14.2, -11], [11.2, -5.5, 0], [9, -10], [8, -19]], true);
  fac(); ctx.fillStyle = lin(ctx, 7, -27, 15, -6, [[0, FACING.l], [0.5, FACING.b], [1, FACING.s]]); ctx.fill();
  tex(ctx, 'mottle', 0.45, 0.45); tex(ctx, 'fine', 0.2, 0.45);
  fac(); edge(ctx, FACING.s, 0.4, 0.6);
  for (let k = 0; k < 4; k++) { button(ctx, 9.7 + k * 0.25, -22.5 + k * 4.2, 0.72); button(ctx, 13.1 - k * 0.2, -21.6 + k * 4.0, 0.72); }
  // sash, knotted at the far hip
  for (const t of [[-11, -5, -14.5, 9, 2.6], [-9, -4.5, -10.5, 8, 2.2]]) {
    tube(ctx, [[t[0], t[1], t[4]], [(t[0] + t[2]) / 2 - 0.6, (t[1] + t[3]) / 2, t[4] * 0.9], [t[2], t[3], t[4] * 0.75]], SASH, { tip: 0.1 });
  }
  const sash = () => smooth(ctx, [[-12.5, -9], [-2, -8.2], [12.5, -8.5], [13, -4.2], [0, -3.6], [-12, -4.2]], true);
  mass(ctx, sash, 0, -6.5, 12, SASH);
  sash(); tex(ctx, 'mottle', 0.35, 0.45); edge(ctx, SASH.b, 0.4, 0.55);
  ell(ctx, -10.5, -6, 2.2, 2.6); ctx.fillStyle = lin(ctx, -12, -8, -9, -4, [[0, SASH.b], [1, SASH.d]]); ctx.fill();
  // tarnished star on the breast
  ctx.save(); ctx.translate(3.5, -18.5); ctx.rotate(0.2);
  ctx.beginPath();
  for (let k = 0; k < 16; k++) { const a = (k / 16) * TAU, r = k % 2 ? 0.9 : 2.2; ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
  ctx.closePath(); ctx.fillStyle = lin(ctx, -2, -2, 2, 2, [[0, '#b2ab98'], [1, '#4f4d46']]); ctx.fill();
  circ(ctx, 0, 0, 0.8); ctx.fillStyle = SASH.b; ctx.fill();
  ctx.restore();
  // collar, kelp and barnacles on the shoulders
  const collar = () => smooth(ctx, [[1.5, -31], [10, -31.6], [11.6, -26.8, 0], [2.5, -26, 0]], true);
  mass(ctx, collar, 6, -29, 5, COAT);
  ctx.beginPath(); ctx.moveTo(1.6, -30.6); ctx.lineTo(10.2, -31.2); stroke(ctx, 0.6, rgba(BRASS.s, 0.9));
  epaulette(ctx, -8, -25.5, 0.85, -0.15, Math.sin(p) * 0.6);
  barnacles(ctx, -2, -25.5, 4, 1.6, 4, 0.6, 1.1, R);
  // lank hair from under the hat
  for (let i = 0; i < 5; i++) {
    const hp = armSpine(1 + i * 0.8, -37.5, 1.75 + i * 0.05, 9 + (i % 2) * 2, 6, 0.2, 0.2, p + i, 1.6, 0.4, 1.5);
    tubePath(ctx, hp, edges(hp), 0.4, 0.2); ctx.fillStyle = i % 2 ? HAIR.s : HAIR.b; ctx.fill();
  }
  // gaunt drowned head, mostly lost in the shadow of the hat
  const head = () => smooth(ctx, [[3, -38.5], [8, -40], [12, -39], [13.2, -36.8], [13.6, -34.6], [13.3, -33.2], [13.9, -32.3, 0.3], [13.2, -31.4], [13.2, -30.2], [12.3, -28.6], [10, -27.6], [6.5, -28], [3.5, -30], [2.4, -34]], true);
  mass(ctx, head, 8, -34, 6, SKIN);
  head(); tex(ctx, 'mottle', 0.3, 0.45);
  atop(ctx, () => { head(); ctx.fillStyle = lin(ctx, 0, -40, 0, -28.5, [[0, rgba(DEEP, 0.9)], [0.6, rgba(DEEP, 0.5)], [1, rgba(DEEP, 0.12)]]); ctx.fill(); });
  ell(ctx, 11.2, -34.4, 2.5, 0.9, 0.05); ctx.fillStyle = 'rgba(5,8,10,0.7)'; ctx.fill();
  circ(ctx, 12.3, -34.4, 0.36); ctx.fillStyle = GHOST; ctx.fill();
  circ(ctx, 12.3, -34.4, 0.15); ctx.fillStyle = '#eafffb'; ctx.fill();
  circ(ctx, 9.5, -34.6, 0.26); ctx.fillStyle = GHOST; ctx.fill();
  ctx.beginPath(); ctx.moveTo(10.6, -32.9); ctx.lineTo(12.7, -32.5); stroke(ctx, 0.4, rgba(SKIN.l, 0.3));
  ctx.beginPath(); ctx.moveTo(10.4, -31.8); ctx.quadraticCurveTo(11.2, -30.4, 12.2, -30.1); stroke(ctx, 0.55, rgba(SKIN.d, 0.6));
  ell(ctx, 12.7, -29.6, 0.55, 0.38, 0.3); ctx.fillStyle = rgba(DEEP, 0.7); ctx.fill();
  head(); edge(ctx, SKIN.b, 0.35, 0.5);
  // lank wet beard
  for (let i = 0; i < 5; i++) {
    const bp = armSpine(7.6 + i * 1.15, -28.8 + Math.abs(i - 2) * 0.3, 1.66 + (i - 2) * 0.05, 4.5 + (i % 3) * 1.4, 5, -0.1, 0.25, p + i * 0.9, 1.4, 0.3, 1.5);
    tubePath(ctx, bp, edges(bp), 0.4, 0.2); ctx.fillStyle = i % 2 ? HAIR.s : HAIR.d; ctx.fill();
  }
  bicorne(ctx, 5, -38.2, p, R);
  epaulette(ctx, 12.4, -25.6, 1.0, 0.12, Math.sin(p) * 0.6);
  kelp(ctx, 10.5, -26.5, 1.5, 17, 2.3, p + 0.5);
  barnacle(ctx, 14.2, -26.6, 1.0, R); barnacle(ctx, 9.8, -26.2, 0.8, R);
  // sword arm
  const sa = [0, 0.04, 0.07, 0.03][f];
  tube(ctx, [[11, -24, 7], [14.5, -16.5, 6.3], [17, -10.5, 5.9], [21.5, -6.8, 5.4], [24.6, -5.2, 5.0]], COAT);
  rim(ctx, () => tubePath(ctx, [[11, -24, 7], [14.5, -16.5, 6.3], [17, -10.5, 5.9], [21.5, -6.8, 5.4], [24.6, -5.2, 5.0]], edges([[11, -24, 7], [14.5, -16.5, 6.3], [17, -10.5, 5.9], [21.5, -6.8, 5.4], [24.6, -5.2, 5.0]]), 0.5, 0.3), -0.7, -0.8, rgba(GHOST, 0.3));
  polyline(ctx, [[22.4, -9.2], [24.6, -3.4]]); stroke(ctx, 2.4, COAT.d);
  polyline(ctx, [[22.0, -9.0], [24.0, -3.4]]); stroke(ctx, 0.5, rgba(BRASS.s, 0.9));
  polyline(ctx, [[23.0, -9.4], [25.0, -3.6]]); stroke(ctx, 0.4, rgba(BRASS.s, 0.75));
  sabre(ctx, 26.6, -4.3, 0.62 + sa, 30);
  ell(ctx, 26.4, -4.5, 2.5, 2.1, 0.5); ctx.fillStyle = lin(ctx, 24.5, -6.5, 28.5, -2.5, [[0, SKIN.l], [0.6, SKIN.b], [1, SKIN.d]]); ctx.fill();
  ctx.beginPath(); ctx.moveTo(26.4, -6.2); ctx.lineTo(27.2, -3.0); ctx.moveTo(27.6, -5.8); ctx.lineTo(28.2, -3.4); stroke(ctx, 0.3, rgba(SKIN.d, 0.6));
  knuckleBow(ctx, 26.6, -4.3, 0.62 + sa);
  // water dripping from the hat and the blade; ghost motes
  for (let i = 0; i < 3; i++) {
    const k = (f + i) % 4;
    const d = [[21.5, -38.5], [-9.5, -36.5], [50.5, 14.5]][i];
    ell(ctx, d[0], d[1] + k * 2.6, 0.32, 0.5); ctx.fillStyle = 'rgba(170,215,210,0.85)'; ctx.fill();
  }
  for (let i = 0; i < 3; i++) {
    const k = (f + i * 2) % 4;
    circ(ctx, -20 + i * 9 + k * 0.8, 30 - k * 3.2 + i * 3, 0.55 - k * 0.08); ctx.fillStyle = GHOST; ctx.fill();
  }
}

/* ============================ THE MOLTEN KRAKEN =========================== */
const BASALT_K = tone('#2b2624');
// the mantle sac leans back (up-left) from the head
const MANTLE = [[-8, -72], [4, -71], [13, -66], [23, -56], [27, -42], [24, -30], [26, -19], [29, -6], [35, 9], [30, 24], [14, 32], [-2, 33], [-18, 31], [-32, 24], [-36, 9], [-31, -5], [-36, -16], [-35, -27], [-40, -41], [-36, -57], [-30, -64], [-22, -70]];

// voronoi cells (half-plane clipping): the cracked crust of the mantle
function voronoi(seeds, box) {
  const cells = [];
  for (let i = 0; i < seeds.length; i++) {
    let pl = [[box[0], box[1]], [box[2], box[1]], [box[2], box[3]], [box[0], box[3]]];
    const a = seeds[i];
    for (let j = 0; j < seeds.length && pl.length; j++) {
      if (i === j) continue;
      const b = seeds[j];
      const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2, nx = b[0] - a[0], ny = b[1] - a[1];
      const out = [];
      for (let k = 0; k < pl.length; k++) {
        const P = pl[k], Q = pl[(k + 1) % pl.length];
        const dp = (P[0] - mx) * nx + (P[1] - my) * ny, dq = (Q[0] - mx) * nx + (Q[1] - my) * ny;
        if (dp <= 0) out.push(P);
        if ((dp <= 0) !== (dq <= 0)) { const t = dp / (dp - dq); out.push([P[0] + (Q[0] - P[0]) * t, P[1] + (Q[1] - P[1]) * t]); }
      }
      pl = out;
    }
    if (pl.length > 2) cells.push(pl);
  }
  return cells;
}
let _cells = null;
function krakenCells() {
  if (_cells) return _cells;
  const R = rng(8080), seeds = [];
  for (let gy = -84, row = 0; gy <= 40; gy += 13, row++) {
    for (let gx = -50; gx <= 50; gx += 14) seeds.push([gx + (row % 2 ? 7 : 0) + (R() - 0.5) * 11, gy + (R() - 0.5) * 10]);
  }
  const hash = (x, y) => { const h = Math.sin(Math.round(x * 4) * 12.9898 + Math.round(y * 4) * 78.233) * 43758.5453; return h - Math.floor(h); };
  const J = (q, a) => [q[0] + (hash(q[0], q[1]) - 0.5) * a, q[1] + (hash(q[1] + 7.1, q[0] - 3.3) - 0.5) * a];
  _cells = voronoi(seeds, [-52, -90, 52, 44]).map((pl0) => {
    const pl = [];
    for (let i = 0; i < pl0.length; i++) {
      const a = pl0[i], b = pl0[(i + 1) % pl0.length];
      pl.push(J(a, 3));
      if (Math.hypot(b[0] - a[0], b[1] - a[1]) > 5) pl.push(J([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], 3.5));
    }
    let cx = 0, cy = 0;
    for (const q of pl) { cx += q[0]; cy += q[1]; }
    cx /= pl.length; cy /= pl.length;
    // seams run hot low on the body, near the eyes and along a fissure down the crown
    const fis = Math.max(0, 1 - Math.abs(cx + 6 + (cy + 30) * 0.22) / 9) * (cy < 10 ? 0.6 : 0);
    const heat = clamp01(0.12 + (cy + 6) / 40 * 0.7 + fis + (R() - 0.5) * 0.7);
    return { pl: pl, cx: cx, cy: cy, v: R(), g: R(), heat: heat, fa: R() * Math.PI };
  });
  return _cells;
}
function plateK(ctx, c, T) {
  const gap = 0.5 + c.g * 0.9;
  const ins = c.pl.map((q) => {
    const dx = q[0] - c.cx, dy = q[1] - c.cy, d = Math.hypot(dx, dy) || 1, k = Math.max(0, d - gap) / d;
    return [c.cx + dx * k, c.cy + dy * k];
  });
  const nx = (c.cx + 5) / 42, ny = (c.cy + 20) / 62, nz = Math.sqrt(Math.max(0.05, 1 - nx * nx - ny * ny));
  const v = clamp01(lambert(nx, ny, nz) * 0.88 + (c.v - 0.5) * 0.2);
  ctx.save(); ctx.translate(0.45, 0.65); poly(ctx, ins); ctx.fillStyle = T.d; ctx.fill(); ctx.restore();
  poly(ctx, ins); ctx.fillStyle = ramp(T, v); ctx.fill();
  tex(ctx, 'mottle', 0.4, 0.45); tex(ctx, 'fine', 0.16, 0.45);
  // a facet: the half turned away from the light sits a step darker
  ctx.save(); poly(ctx, ins); ctx.clip();
  const dx = Math.cos(c.fa), dy = Math.sin(c.fa);
  let mx = -dy, my = dx;
  if (mx * 0.63 + my * 0.78 < 0) { mx = -mx; my = -my; }
  poly(ctx, [[c.cx + dx * 30, c.cy + dy * 30], [c.cx - dx * 30, c.cy - dy * 30], [c.cx - dx * 30 + mx * 30, c.cy - dy * 30 + my * 30], [c.cx + dx * 30 + mx * 30, c.cy + dy * 30 + my * 30]]);
  ctx.fillStyle = rgba(DEEP, 0.16); ctx.fill();
  ctx.restore();
  const R = rng(Math.round(c.cx * 31 + c.cy * 17));
  for (let i = 0; i < 4; i++) {
    const px = c.cx + (R() - 0.5) * 7, py = c.cy + (R() - 0.5) * 6, pr = 0.3 + R() * 0.5;
    circ(ctx, px, py, pr); ctx.fillStyle = rgba(T.d, 0.7); ctx.fill();
    ctx.beginPath(); ctx.arc(px, py, pr, Math.PI * 0.1, Math.PI * 0.9); stroke(ctx, 0.25, rgba(T.l, 0.4));
  }
  if (c.heat > 0.45) {
    const a0 = R() * TAU;
    polyline(ctx, [[c.cx + Math.cos(a0) * 4, c.cy + Math.sin(a0) * 4], [c.cx + (R() - 0.5) * 2, c.cy + (R() - 0.5) * 2], [c.cx - Math.cos(a0 + 0.4) * 4.5, c.cy - Math.sin(a0 + 0.4) * 4.5]]);
    stroke(ctx, 0.35, rgba('#ff7a2a', 0.55));
  }
  // edges facing the key light catch it; edges facing down glow from the seams
  for (let i = 0; i < ins.length; i++) {
    const a = ins[i], b = ins[(i + 1) % ins.length];
    let ex = b[1] - a[1], ey = -(b[0] - a[0]);
    const l = Math.hypot(ex, ey) || 1; ex /= l; ey /= l;
    const d = ex * LX + ey * LY;
    if (d > 0.3) { polyline(ctx, [a, b]); stroke(ctx, 0.45, rgba(T.h, 0.4 * d)); }
    else if (d < -0.4) { polyline(ctx, [a, b]); stroke(ctx, 0.6, rgba('#e2561a', 0.25 * -d)); }
  }
}
// a deep-set ember slit under a heavy brow of crust
function krakenEye(ctx, x, y, r, heat, look, rot) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot || 0); ctx.translate(-x, -y);
  smooth(ctx, [[x - r * 1.5, y + r * 0.1], [x - r * 0.6, y - r * 0.55], [x + r * 0.8, y - r * 0.6], [x + r * 1.55, y - r * 0.05], [x + r * 0.6, y + r * 0.55], [x - r * 0.7, y + r * 0.5]], true);
  ctx.fillStyle = '#0f0a09'; ctx.fill();
  const eye = () => {
    ctx.beginPath(); ctx.moveTo(x - r * 1.05, y + r * 0.08);
    ctx.quadraticCurveTo(x - r * 0.1, y - r * 0.42, x + r * 1.05, y - r * 0.12);
    ctx.quadraticCurveTo(x + r * 0.1, y + r * 0.34, x - r * 1.05, y + r * 0.08);
    ctx.closePath();
  };
  eye();
  const g = ctx.createRadialGradient(x + look * r * 0.2, y - r * 0.02, 0, x, y, r * 1.1);
  g.addColorStop(0, '#ffe6a0'); g.addColorStop(0.28, molten(0.74 + heat * 0.2)); g.addColorStop(0.7, '#9a300e'); g.addColorStop(1, '#3a0d07');
  ctx.fillStyle = g; ctx.fill();
  ell(ctx, x + look * r * 0.15, y - r * 0.03, r * 0.42, r * 0.07, -0.1); ctx.fillStyle = '#140605'; ctx.fill();
  const brow = () => smooth(ctx, [[x - r * 1.9, y + r * 0.25, 0.5], [x - r * 1.2, y - r * 0.85], [x + r * 0.2, y - r * 1.2], [x + r * 1.5, y - r * 0.9], [x + r * 2.0, y + r * 0.05, 0.5], [x + r * 1.1, y - r * 0.22], [x + r * 0.1, y - r * 0.2], [x - r * 1.0, y - r * 0.02]], true);
  mass(ctx, brow, x, y - r * 0.6, r * 1.5, BASALT_K);
  brow(); tex(ctx, 'mottle', 0.4, 0.45); edge(ctx, BASALT_K.b, 0.45, 0.55);
  ctx.beginPath(); ctx.moveTo(x - r * 1.05, y + r * 0.14); ctx.quadraticCurveTo(x, y + r * 0.5, x + r * 1.1, y - r * 0.04);
  stroke(ctx, r * 0.16, BASALT_K.s);
  ctx.restore();
}
function drawKraken(ctx, f) {
  const p = (f / 4) * TAU;
  const heat = 0.5 + 0.5 * Math.sin(p + 0.9);
  const br = 1 + Math.sin(p) * 0.018;
  const R = rng(5150);
  // arms: [x, y, angle, length, curl, width, phase, inner side]
  const ARMS = [
    [22, -8, -1.05, 40, 1.3, 10.5, 1.7, 1], [-33, 14, -2.3, 54, -1.7, 13, 0.0, -1], [31, 12, -0.85, 58, 2.1, 13, 0.4, 1],
    [-30, 26, 2.95, 52, -1.3, 12.5, 0.8, -1], [30, 26, 0.15, 48, 1.7, 12.5, 2.4, 1],
    [-16, 31, 2.15, 44, 1.6, 11.5, 1.2, 1], [12, 32, 1.05, 44, -1.5, 11.5, 3.0, -1],
    [-2, 33, 1.62, 33, -2.6, 10, 2.2, -1],
  ];
  for (let k = 0; k < ARMS.length; k++) {
    const A = ARMS[k], w = Math.sin(p + A[6]);
    const pts = armSpine(A[0], A[1], A[2] + w * 0.06, A[3], 22, A[4] + w * 0.25, 0.28, p + A[6], A[5], 1.0, 2.2);
    arm(ctx, pts, { T: BASALT_K, inner: A[7], heat: heat, seed: 300 + k, base: 0.2 });
  }
  atop(ctx, () => { ell(ctx, 0, 31, 36, 9); ctx.fillStyle = 'rgba(8,6,6,0.5)'; ctx.fill(); });
  // mantle: plates of cooled crust over molten rock
  ctx.save();
  ctx.translate(0, 30); ctx.scale(br, br); ctx.translate(0, -30);
  const mantle = () => smooth(ctx, MANTLE, true);
  mantle(); ctx.fillStyle = '#2a0f09'; ctx.fill();
  ctx.save(); mantle(); ctx.clip();
  const cells = krakenCells();
  ctx.lineJoin = 'round';
  for (const c of cells) { poly(ctx, c.pl); ctx.lineWidth = 2.6 + c.g; ctx.strokeStyle = '#150c0a'; ctx.stroke(); }
  for (const c of cells) {
    const h = c.heat - 0.25;
    if (h <= 0) continue;
    poly(ctx, c.pl);
    ctx.lineWidth = 3.0; ctx.strokeStyle = rgba('#a8300c', Math.min(0.75, h * 1.2) * (0.75 + heat * 0.25)); ctx.stroke();
    ctx.lineWidth = 1.3; ctx.strokeStyle = rgba(molten(0.45 + h * 0.5 + heat * 0.15), Math.min(1, h * 1.8)); ctx.stroke();
    if (h > 0.3) { ctx.lineWidth = 0.45; ctx.strokeStyle = molten(0.8 + heat * 0.18); ctx.stroke(); }
  }
  for (const c of cells) plateK(ctx, c, BASALT_K);
  mantle(); ctx.fillStyle = lin(ctx, -34, -70, 34, 32, [[0, rgba(KEY, 0.06)], [0.5, rgba(DEEP, 0)], [1, rgba(DEEP, 0.4)]]); ctx.fill();
  ctx.restore();
  mantle(); edge(ctx, BASALT_K.b, 0.6, 0.5);
  ctx.restore();
  // eyes under heavy brows
  krakenEye(ctx, -30, 7, 3.2, heat, 0.6, 0.5);
  krakenEye(ctx, 26, 5, 5.6, heat, 0.8, -0.32);
  // embers rising off the crown
  for (let i = 0; i < 5; i++) {
    const k = (f + i) % 4;
    circ(ctx, -26 + i * 13 + (i % 2 ? k : -k) * 0.8, -62 - k * 4.5 - (i % 3) * 3, 0.65 - k * 0.1);
    ctx.fillStyle = molten(1 - k * 0.18); ctx.fill();
  }
}

/* ================================ REGISTRY ================================ */
function entry(size, fn) {
  return {
    size: size,
    frames: 4,
    draw(ctx, frame) {
      const f = (((frame | 0) % 4) + 4) % 4;
      ctx.save();
      ctx.lineJoin = 'round'; ctx.lineCap = 'round';
      try { fn(ctx, f); } finally { ctx.restore(); }
    },
  };
}
export const BOSS_ART = {
  tentacle: entry(60, drawTentacle),
  barnacle: entry(130, drawBarnacle),
  admiral: entry(120, drawAdmiral),
  kraken: entry(170, drawKraken),
};
