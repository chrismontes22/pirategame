// =============================================================================
// Pirate Invasion: Cursed Tides  -  procedural creature sprites (Canvas 2D)
// -----------------------------------------------------------------------------
// ENEMY_ART[id] = { size, frames, draw(ctx, frame) }
//   * ctx origin is the CENTRE of a size x size box, y points down
//   * everything faces RIGHT (the engine flips), feet rest near y = +size*0.40
//   * no ground shadows (the engine draws them); frames are pre-rendered and
//     cached by the engine, so gradients and detail are cheap here
// Regular creatures, companions and props use the "serious" toolkit further
// down (matte form shading, no ink outlines). The older ink helpers right
// below remain only for the legacy boss sprites, which bossArt.js overrides.
// =============================================================================

import { BOSS_ART } from './bossArt.js';

const TAU = Math.PI * 2;
const OUT = '#1a0f1e';      // ink outline colour
let LW = 2;                 // standard outline width (world units), set per sprite size
let K = 1;                  // = LW / 2, scales every explicit outline width
const BONE = '#ece2c6';
const CURSE = '#a8ff5e';    // cursed undead eye glow
const STEEL = '#a3aebb';
const GOLD = '#f2c23a';

/* ------------------------------ colour maths ------------------------------ */
const _rgb = new Map();
function rgb(c) {
  let v = _rgb.get(c);
  if (v) return v;
  let h = c.charAt(0) === '#' ? c.slice(1) : c;
  if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
  const n = parseInt(h, 16) || 0;
  v = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  _rgb.set(c, v);
  return v;
}
function mix(a, b, t) {
  const A = rgb(a), B = rgb(b);
  const r = Math.round(A[0] + (B[0] - A[0]) * t);
  const g = Math.round(A[1] + (B[1] - A[1]) * t);
  const bl = Math.round(A[2] + (B[2] - A[2]) * t);
  return '#' + ((1 << 24) | (r << 16) | (g << 8) | bl).toString(16).slice(1);
}
const lit = (c, t) => mix(c, '#fff6e6', t);   // warm light
const drk = (c, t) => mix(c, '#1d0c2b', t);   // cool purple shade
function rgba(c, a) {
  const A = rgb(c);
  return 'rgba(' + A[0] + ',' + A[1] + ',' + A[2] + ',' + a + ')';
}

/* ------------------------------ path helpers ------------------------------ */
function ell(ctx, x, y, rx, ry, rot) {
  ctx.beginPath();
  ctx.ellipse(x, y, Math.max(0.05, rx), Math.max(0.05, ry), rot || 0, 0, TAU);
}
function circ(ctx, x, y, r) { ctx.beginPath(); ctx.arc(x, y, Math.max(0.05, r), 0, TAU); }
function poly(ctx, pts, open) {
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  if (!open) ctx.closePath();
}
// smooth closed curve using the points as quadratic control points
function blob(ctx, pts) {
  const n = pts.length;
  ctx.beginPath();
  ctx.moveTo((pts[n - 1][0] + pts[0][0]) / 2, (pts[n - 1][1] + pts[0][1]) / 2);
  for (let i = 0; i < n; i++) {
    const a = pts[i], b = pts[(i + 1) % n];
    ctx.quadraticCurveTo(a[0], a[1], (a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
  }
  ctx.closePath();
}
// smooth open curve through points
function curve(ctx, pts) {
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1];
    ctx.quadraticCurveTo(a[0], a[1], (a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
  }
  const e = pts[pts.length - 1];
  ctx.lineTo(e[0], e[1]);
}
function rrect(ctx, x, y, w, h, r) {
  r = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/* ------------------------------ paint helpers ----------------------------- */
// fill the current path, then ink-outline it
function ink(ctx, fill, lw) {
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  const w = (lw === undefined ? 2 : lw) * K;
  if (w > 0) {
    ctx.lineWidth = w; ctx.strokeStyle = OUT; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    ctx.stroke();
  }
}
// radial "ball" shading, light from the top-left
function rad(ctx, x, y, r, base, hi, lo) {
  const g = ctx.createRadialGradient(x - r * 0.4, y - r * 0.45, r * 0.06, x - r * 0.1, y - r * 0.1, r * 1.25);
  g.addColorStop(0, lit(base, hi === undefined ? 0.45 : hi));
  g.addColorStop(0.45, base);
  g.addColorStop(1, drk(base, lo === undefined ? 0.5 : lo));
  return g;
}
function lin(ctx, x0, y0, x1, y1, stops) {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  for (let i = 0; i < stops.length; i++) g.addColorStop(stops[i][0], stops[i][1]);
  return g;
}
function shine(ctx, x, y, rx, ry, rot, a) {
  ell(ctx, x, y, rx, ry, rot === undefined ? -0.6 : rot);
  ctx.fillStyle = 'rgba(255,255,255,' + (a === undefined ? 0.5 : a) + ')';
  ctx.fill();
}
function glow(ctx, x, y, r, color, a) {
  a = a === undefined ? 0.6 : a;
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, rgba(color, a));
  g.addColorStop(0.35, rgba(color, a * 0.45));
  g.addColorStop(1, rgba(color, 0));
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
}
function glowDot(ctx, x, y, r, color, halo) {
  glow(ctx, x, y, halo || r * 3, color, 0.8);
  circ(ctx, x, y, r); ctx.fillStyle = color; ctx.fill();
  circ(ctx, x - r * 0.12, y - r * 0.12, r * 0.55); ctx.fillStyle = '#ffffff'; ctx.fill();
}
function stroke(ctx, w, color, cap) {
  ctx.lineWidth = w; ctx.strokeStyle = color; ctx.lineCap = cap || 'round'; ctx.lineJoin = 'round';
  ctx.stroke();
}
function polyline(ctx, pts, w, color) {
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  stroke(ctx, w, color);
}
// thick rounded limb with an ink outline
function limb(ctx, pts, w, color, ol) {
  ol = (ol === undefined ? 1.2 : ol * 0.75) * K;
  polyline(ctx, pts, w + ol * 2, OUT);
  polyline(ctx, pts, w, color);
}
function bone(ctx, x1, y1, x2, y2, w, col) {
  col = col || BONE;
  const dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy) || 1;
  const nx = -dy / L * w * 0.34, ny = dx / L * w * 0.34, kr = w * 0.36;
  const knobs = [[x1 + nx, y1 + ny], [x1 - nx, y1 - ny], [x2 + nx, y2 + ny], [x2 - nx, y2 - ny]];
  for (let pass = 0; pass < 2; pass++) {
    const e = pass ? 0 : 0.7 * K;
    const c = pass ? col : OUT;
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2);
    stroke(ctx, w * 0.62 + e * 2, c);
    ctx.fillStyle = c;
    for (let i = 0; i < 4; i++) { circ(ctx, knobs[i][0], knobs[i][1], kr + e); ctx.fill(); }
  }
  ctx.beginPath(); ctx.moveTo(x1 + nx * 0.3 - dx * 0.05, y1 + ny * 0.3); ctx.lineTo(x2 + nx * 0.3, y2 + ny * 0.3);
  stroke(ctx, w * 0.16, 'rgba(255,255,255,0.55)');
}
// a centre line that bends and undulates: used for tentacles, tails, hair
function spine(x, y, ang, len, n, bend, wave, phase, freq) {
  const pts = [[x, y]], step = len / n;
  for (let i = 1; i <= n; i++) {
    const t = (i - 0.5) / n;
    const a = ang + bend * Math.pow(t, 1.5) + (wave || 0) * Math.sin((phase || 0) + t * (freq || 4)) * t;
    x += Math.cos(a) * step; y += Math.sin(a) * step;
    pts.push([x, y]);
  }
  return pts;
}
// tapered ribbon along a spine; returns both edges
function taper(ctx, pts, w0, w1) {
  const n = pts.length, A = [], B = [];
  for (let i = 0; i < n; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
    let tx = b[0] - a[0], ty = b[1] - a[1];
    const l = Math.hypot(tx, ty) || 1; tx /= l; ty /= l;
    const w = (w0 + (w1 - w0) * (i / (n - 1))) / 2;
    A.push([pts[i][0] + ty * w, pts[i][1] - tx * w]);
    B.push([pts[i][0] - ty * w, pts[i][1] + tx * w]);
  }
  const e = pts[n - 1], q = pts[n - 2];
  let tx = e[0] - q[0], ty = e[1] - q[1];
  const l = Math.hypot(tx, ty) || 1;
  const tip = [e[0] + tx / l * w1 * 0.75, e[1] + ty / l * w1 * 0.75];
  ctx.beginPath();
  ctx.moveTo(A[0][0], A[0][1]);
  for (let i = 1; i < n - 1; i++) ctx.quadraticCurveTo(A[i][0], A[i][1], (A[i][0] + A[i + 1][0]) / 2, (A[i][1] + A[i + 1][1]) / 2);
  ctx.lineTo(A[n - 1][0], A[n - 1][1]);
  ctx.quadraticCurveTo(tip[0], tip[1], B[n - 1][0], B[n - 1][1]);
  for (let i = n - 2; i > 0; i--) ctx.quadraticCurveTo(B[i][0], B[i][1], (B[i][0] + B[i - 1][0]) / 2, (B[i][1] + B[i - 1][1]) / 2);
  ctx.lineTo(B[0][0], B[0][1]);
  ctx.closePath();
  return { A: A, B: B };
}
// suckers along one edge of a tapered ribbon
function suckers(ctx, pts, edge, every, from, col, rimCol, scale) {
  for (let i = from; i < pts.length - 2; i += every) {
    const c = pts[i], s = edge[i];
    const dx = s[0] - c[0], dy = s[1] - c[1], w = Math.hypot(dx, dy);
    const x = c[0] + dx * 0.55, y = c[1] + dy * 0.55, r = w * 0.42 * (scale || 1);
    const ang = Math.atan2(dy, dx);
    ell(ctx, x, y, r * 0.75, r, ang); ctx.fillStyle = col; ctx.fill();
    ctx.lineWidth = Math.max(0.5, r * 0.28); ctx.strokeStyle = rimCol; ctx.stroke();
    ell(ctx, x + dx * 0.04, y + dy * 0.04, r * 0.3, r * 0.42, ang); ctx.fillStyle = rimCol; ctx.fill();
  }
}
// outline every shape, then fill every shape: seamless union of parts
function union(ctx, builders, fill, lw) {
  const w = (lw === undefined ? 2 : lw) * K * 1.6;
  for (let i = 0; i < builders.length; i++) {
    builders[i]();
    ctx.lineWidth = w; ctx.strokeStyle = OUT; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    ctx.stroke();
  }
  ctx.fillStyle = fill;
  for (let i = 0; i < builders.length; i++) { builders[i](); ctx.fill(); }
}
const walkPhase = (f, n) => (f / (n || 4)) * TAU;
// uniformly scale the drawing about an anchor point (usually the feet)
function fit(ctx, s, ax, ay) { ctx.translate(ax, ay); ctx.scale(s, s); ctx.translate(-ax, -ay); }

/* ============================== SHARED PARTS ============================== */
// crab-style pincer; base of the claw at the origin, pointing up (-y)
function pincer(ctx, x, y, s, rot, open, base, mirror) {
  ctx.save();
  ctx.translate(x, y); ctx.rotate(rot);
  if (mirror) ctx.scale(-1, 1);
  const lw = Math.max(1.5, Math.min(2.2, s * 0.3));
  // moving finger (behind)
  ctx.save();
  ctx.translate(s * 0.28, -s * 0.95); ctx.rotate(open);
  ctx.beginPath();
  ctx.moveTo(-s * 0.3, s * 0.1);
  ctx.quadraticCurveTo(s * 0.46, -s * 0.18, s * 0.1, -s * 0.92);
  ctx.quadraticCurveTo(-s * 0.04, -s * 0.4, -s * 0.36, -s * 0.12);
  ctx.closePath();
  ink(ctx, rad(ctx, 0, -s * 0.4, s * 0.7, drk(base, 0.12), 0.4, 0.5), lw);
  ctx.restore();
  // palm + fixed finger
  ctx.beginPath();
  ctx.moveTo(-s * 0.42, s * 0.05);
  ctx.quadraticCurveTo(-s * 0.86, -s * 0.5, -s * 0.56, -s * 1.1);
  ctx.quadraticCurveTo(-s * 0.3, -s * 1.62, -s * 0.02, -s * 1.86);
  ctx.quadraticCurveTo(-s * 0.06, -s * 1.38, s * 0.14, -s * 1.02);
  ctx.quadraticCurveTo(s * 0.62, -s * 0.86, s * 0.52, -s * 0.38);
  ctx.quadraticCurveTo(s * 0.42, s * 0.14, 0, s * 0.14);
  ctx.closePath();
  ink(ctx, rad(ctx, -s * 0.2, -s * 0.8, s * 1.1, base, 0.5, 0.5), lw);
  shine(ctx, -s * 0.38, -s * 0.78, s * 0.13, s * 0.34, 0.35, 0.55);
  ctx.restore();
}
// cartoon skull (cranium + jaw), x,y = cranium centre, facing right
function skull(ctx, x, y, r, eyeCol, jaw) {
  jaw = jaw || 0;
  // jaw
  rrect(ctx, x - r * 0.1, y + r * 0.42 + jaw, r * 1.0, r * 0.56, r * 0.24);
  ink(ctx, rad(ctx, x + r * 0.4, y + r * 0.6, r * 0.7, BONE, 0.15, 0.45), 1.7);
  ctx.beginPath();
  for (let i = 0; i < 4; i++) { const tx = x + r * (0.12 + i * 0.22); ctx.moveTo(tx, y + r * 0.5 + jaw); ctx.lineTo(tx, y + r * 0.72 + jaw); }
  stroke(ctx, 0.7, rgba(OUT, 0.8));
  // cranium
  ctx.beginPath();
  ctx.moveTo(x - r * 1.0, y + r * 0.05);
  ctx.bezierCurveTo(x - r * 1.02, y - r * 1.28, x + r * 1.18, y - r * 1.22, x + r * 1.08, y + r * 0.12);
  ctx.quadraticCurveTo(x + r * 1.05, y + r * 0.6, x + r * 0.62, y + r * 0.66);
  ctx.lineTo(x + r * 0.08, y + r * 0.66);
  ctx.quadraticCurveTo(x - r * 0.62, y + r * 0.78, x - r * 1.0, y + r * 0.05);
  ctx.closePath();
  ink(ctx, rad(ctx, x - r * 0.1, y - r * 0.25, r * 1.15, BONE, 0.45, 0.45));
  shine(ctx, x - r * 0.45, y - r * 0.6, r * 0.32, r * 0.16, -0.6, 0.6);
  // sockets
  ell(ctx, x + r * 0.15, y + r * 0.02, r * 0.31, r * 0.36, 0.15); ctx.fillStyle = '#2a1226'; ctx.fill();
  ell(ctx, x + r * 0.76, y + r * 0.0, r * 0.23, r * 0.34, -0.1); ctx.fillStyle = '#2a1226'; ctx.fill();
  glowDot(ctx, x + r * 0.2, y + r * 0.06, r * 0.13, eyeCol, r * 0.6);
  glowDot(ctx, x + r * 0.78, y + r * 0.05, r * 0.11, eyeCol, r * 0.5);
  // nose + crack
  poly(ctx, [[x + r * 0.52, y + r * 0.3], [x + r * 0.42, y + r * 0.52], [x + r * 0.6, y + r * 0.5]]);
  ctx.fillStyle = '#2a1226'; ctx.fill();
  ctx.beginPath(); ctx.moveTo(x - r * 0.3, y - r * 0.85); ctx.lineTo(x - r * 0.18, y - r * 0.55); ctx.lineTo(x - r * 0.34, y - r * 0.35);
  stroke(ctx, 0.7, rgba(OUT, 0.7));
}
// tricorn hat; x,y = where the hat sits on the head, w = half brim width
function tricorn(ctx, x, y, w, col, trim, tilt) {
  ctx.save();
  ctx.translate(x, y); ctx.rotate(tilt || 0); ctx.scale(w, w);
  const lw = 2 / w;
  // crown
  ctx.beginPath();
  ctx.moveTo(-0.62, -0.2);
  ctx.bezierCurveTo(-0.62, -0.95, 0.62, -0.95, 0.62, -0.2);
  ctx.closePath();
  ink(ctx, rad(ctx, -0.1, -0.5, 0.7, drk(col, 0.05), 0.35, 0.5), lw);
  // brim: two upturned flaps meeting in a front point
  ctx.beginPath();
  ctx.moveTo(-1.04, -0.66);
  ctx.quadraticCurveTo(-0.62, 0.1, 0.14, 0.16);
  ctx.quadraticCurveTo(0.74, 0.1, 1.04, -0.62);
  ctx.quadraticCurveTo(0.7, -0.3, 0.36, -0.3);
  ctx.quadraticCurveTo(0.2, -0.26, 0.14, -0.08);
  ctx.quadraticCurveTo(0.02, -0.3, -0.34, -0.32);
  ctx.quadraticCurveTo(-0.76, -0.32, -1.04, -0.66);
  ctx.closePath();
  ink(ctx, lin(ctx, -1, -0.6, 1, 0.2, [[0, lit(col, 0.3)], [0.55, col], [1, drk(col, 0.35)]]), lw);
  // trim
  ctx.beginPath();
  ctx.moveTo(0.98, -0.58);
  ctx.quadraticCurveTo(0.7, -0.25, 0.36, -0.24);
  ctx.quadraticCurveTo(0.22, -0.2, 0.14, -0.02);
  ctx.quadraticCurveTo(0.04, -0.24, -0.34, -0.26);
  ctx.quadraticCurveTo(-0.74, -0.27, -0.98, -0.6);
  stroke(ctx, 0.09, trim);
  shine(ctx, -0.25, -0.6, 0.2, 0.08, -0.4, 0.35);
  ctx.restore();
}



/* ========================================================================= *
 *  SERIOUS-STYLE TOOLKIT (regular creatures, companions and props)
 *  Matte form shading lit from the upper-left with a cool shadow side, thin
 *  edges in a darker shade of the local colour instead of ink outlines,
 *  subtle grain and wear. Saturated colour only on small emissive accents.
 * ========================================================================= */
const SHADE = '#10121e';     // rich deep comic shadow
const KEY = '#fff5dc';       // bright warm key light
const dk = (c, t) => mix(c, SHADE, t);
const lt = (c, t) => mix(c, KEY, t);
const SOUL = '#4eff7a';      // vivid cursed emerald glow (undead eyes)
const AGED = '#efe7cf';      // high-contrast ivory-bone so skeletons pop off dark ground
const IRON = '#6c7686';
const RUST = '#b45a32';
const BRASS = '#f0be48';

// deterministic noise so every frame paints the same wear
let _s = 1;
function seed(n) { _s = (n * 2654435761) >>> 0 || 1; }
function rnd() { let x = _s; x ^= x << 13; x ^= x >>> 17; x ^= x << 5; _s = x >>> 0; return _s / 4294967296; }
const rr = (a, b) => a + (b - a) * rnd();
const lerp = (a, b, t) => a + (b - a) * t;

// matte linear shading for a form centred at cx,cy (radius r)
function mat(ctx, base, cx, cy, r, hi, lo) {
  const g = ctx.createLinearGradient(cx - r * 0.7, cy - r * 0.8, cx + r * 0.6, cy + r * 0.85);
  g.addColorStop(0, lt(base, hi === undefined ? 0.25 : hi));
  g.addColorStop(0.45, base);
  g.addColorStop(1, dk(base, lo === undefined ? 0.55 : lo));
  return g;
}
// broad, soft radial shading for rounded forms (no hotspot)
function matR(ctx, base, cx, cy, r, hi, lo) {
  const g = ctx.createRadialGradient(cx - r * 0.35, cy - r * 0.45, 0, cx - r * 0.1, cy - r * 0.15, r * 1.35);
  g.addColorStop(0, lt(base, hi === undefined ? 0.22 : hi));
  g.addColorStop(0.5, base);
  g.addColorStop(1, dk(base, lo === undefined ? 0.6 : lo));
  return g;
}
// cylinder shading across a segment, lit side toward the upper-left
function cyl(ctx, base, x1, y1, x2, y2, r, hi, lo) {
  const dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy) || 1;
  let nx = -dy / L, ny = dx / L;
  if (nx * -0.6 + ny * -0.8 < 0) { nx = -nx; ny = -ny; }
  const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
  const g = ctx.createLinearGradient(mx + nx * r, my + ny * r, mx - nx * r, my - ny * r);
  g.addColorStop(0, lt(base, hi === undefined ? 0.2 : hi));
  g.addColorStop(0.4, base);
  g.addColorStop(1, dk(base, lo === undefined ? 0.5 : lo));
  return g;
}
// crisp dark comic ink edge so every form and limb pops cleanly
function rim(ctx, base, w, a) {
  ctx.lineWidth = w === undefined ? 0.78 : Math.max(0.55, w * 1.35);
  ctx.strokeStyle = 'rgba(11,8,16,' + (a === undefined ? 0.88 : Math.min(0.95, a * 1.25)) + ')';
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  ctx.stroke();
}
// fill a path, paint details clipped inside it, then edge it
function form(ctx, path, fill, base, inner, ew, ea) {
  path(); ctx.fillStyle = fill; ctx.fill();
  if (inner) { ctx.save(); path(); ctx.clip(); inner(); ctx.restore(); }
  if (ew !== 0) { path(); rim(ctx, base, ew, ea); }
}
function capsule(ctx, x1, y1, x2, y2, r1, r2) {
  const a = Math.atan2(y2 - y1, x2 - x1);
  ctx.beginPath();
  ctx.arc(x1, y1, Math.max(0.05, r1), a + Math.PI / 2, a + Math.PI * 1.5);
  ctx.arc(x2, y2, Math.max(0.05, r2), a - Math.PI / 2, a + Math.PI / 2);
  ctx.closePath();
}
// tapered limb segment with cylinder shading
function seg(ctx, x1, y1, x2, y2, r1, r2, base, inner, hi, lo, ew) {
  form(ctx, () => capsule(ctx, x1, y1, x2, y2, r1, r2), cyl(ctx, base, x1, y1, x2, y2, Math.max(r1, r2), hi, lo), base, inner, ew === undefined ? 0.4 : ew);
}
// soft elliptical gradient blob (use inside clips, or tiny for emissive glints)
function soft(ctx, x, y, rx, ry, col, a) {
  ctx.save(); ctx.translate(x, y); ctx.scale(1, ry / rx);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
  g.addColorStop(0, rgba(col, a)); g.addColorStop(1, rgba(col, 0));
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, rx, 0, TAU); ctx.fill();
  ctx.restore();
}
function speck(ctx, x, y, w, h, n, col, a, r0, r1) {
  ctx.fillStyle = rgba(col, a);
  for (let i = 0; i < n; i++) { circ(ctx, x + rnd() * w, y + rnd() * h, rr(r0, r1)); ctx.fill(); }
}
function scratch(ctx, x, y, w, h, n, ang, len, col, a, lw) {
  ctx.beginPath();
  for (let i = 0; i < n; i++) {
    const px = x + rnd() * w, py = y + rnd() * h, an = ang + rr(-0.35, 0.35), l = len * rr(0.5, 1.2);
    ctx.moveTo(px, py); ctx.lineTo(px + Math.cos(an) * l, py + Math.sin(an) * l);
  }
  ctx.lineWidth = lw || 0.3; ctx.strokeStyle = rgba(col, a); ctx.lineCap = 'round'; ctx.stroke();
}
function line(ctx, pts, w, col, a) {
  ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.lineWidth = w; ctx.strokeStyle = a === undefined ? col : rgba(col, a);
  ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.stroke();
}
function cline(ctx, pts, w, col, a) { curve(ctx, pts); ctx.lineWidth = w; ctx.strokeStyle = a === undefined ? col : rgba(col, a); ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.stroke(); }
// vivid emissive pinpoint (undead emerald eyes, molten embers) with bright halo
function ember(ctx, x, y, r, col, halo) {
  const rr = r * 1.55;
  soft(ctx, x, y, rr * (halo || 3.4), rr * (halo || 3.4), col, 0.78);
  circ(ctx, x, y, rr); ctx.fillStyle = col; ctx.fill();
  circ(ctx, x, y, rr * 0.55); ctx.fillStyle = '#ffffff'; ctx.fill();
}
// wet bead eye (living creatures)
function bead(ctx, x, y, r) {
  circ(ctx, x, y, r); ctx.fillStyle = '#100d0c'; ctx.fill();
  circ(ctx, x - r * 0.35, y - r * 0.35, r * 0.3); ctx.fillStyle = 'rgba(230,225,210,0.75)'; ctx.fill();
}
// two-bone IK: returns [jx, jy, ex, ey]; dir -1 bends a downward limb toward +x
function ik(x1, y1, x2, y2, a, b, dir) {
  let dx = x2 - x1, dy = y2 - y1, d = Math.hypot(dx, dy) || 0.001;
  const dm = Math.min(d, a + b - 0.02);
  if (d > dm) { x2 = x1 + dx / d * dm; y2 = y1 + dy / d * dm; dx = x2 - x1; dy = y2 - y1; d = dm; }
  const ca = Math.max(-1, Math.min(1, (a * a + d * d - b * b) / (2 * a * d)));
  const ang = Math.atan2(dy, dx) + dir * Math.acos(ca);
  return [x1 + Math.cos(ang) * a, y1 + Math.sin(ang) * a, x2, y2];
}
// 4-frame walk cycle: contact, passing, contact, passing
function gait(f) {
  const p = f / 4 * TAU, s = Math.sin(p), c = Math.cos(p);
  return { p: p, s: s, c: c, bob: -Math.abs(s), liftA: Math.max(0, -s), liftB: Math.max(0, s) };
}
// ragged edge points between two points (tattered hems)
function ragged(x0, y0, x1, y1, n, amp, out) {
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, j = (i % 2 ? 1 : -0.35) * amp * rr(0.4, 1);
    pts.push([lerp(x0, x1, t) + (out ? out[0] * j : 0), lerp(y0, y1, t) + (out ? out[1] * j : j)]);
  }
  return pts;
}
function path(ctx, pts) {
  ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath();
}

/* ================================= CRABS ================================= */
// realistic chela; wrist at the origin, fingers along +x, s = palm length
function chela(ctx, x, y, s, rot, open, P, flip) {
  ctx.save();
  ctx.translate(x, y); ctx.rotate(rot);
  if (flip) ctx.scale(1, -1);
  const base = P.claw, tip = P.tip;
  const tipFade = (x0) => () => {
    ctx.fillStyle = lin(ctx, x0, 0, x0 + s * 0.7, 0, [[0, rgba(tip, 0)], [1, rgba(tip, 0.95)]]);
    ctx.fillRect(x0 - s, -s * 2, s * 3, s * 4);
  };
  // movable finger (dactyl), hinged on top of the palm
  ctx.save();
  ctx.translate(s * 0.86, -s * 0.2); ctx.rotate(-open);
  form(ctx, () => {
    ctx.beginPath();
    ctx.moveTo(-s * 0.12, -s * 0.16);
    ctx.quadraticCurveTo(s * 0.5, -s * 0.38, s * 0.98, s * 0.1);
    ctx.quadraticCurveTo(s * 0.5, -s * 0.04, -s * 0.06, s * 0.16);
    ctx.closePath();
  }, mat(ctx, dk(base, 0.12), s * 0.4, -s * 0.1, s * 0.6, 0.15, 0.5), base, tipFade(s * 0.35), 0.35);
  ctx.restore();
  // palm + fixed finger
  form(ctx, () => {
    ctx.beginPath();
    ctx.moveTo(-s * 0.12, -s * 0.28);
    ctx.bezierCurveTo(s * 0.25, -s * 0.58, s * 0.8, -s * 0.5, s * 0.92, -s * 0.14);
    ctx.quadraticCurveTo(s * 1.35, -s * 0.02, s * 1.72, s * 0.26);
    ctx.quadraticCurveTo(s * 1.3, s * 0.26, s * 0.96, s * 0.3);
    ctx.bezierCurveTo(s * 0.7, s * 0.56, s * 0.2, s * 0.52, -s * 0.12, s * 0.3);
    ctx.closePath();
  }, mat(ctx, base, s * 0.45, -s * 0.05, s * 0.75, 0.3, 0.55), base, () => {
    tipFade(s * 1.1)();
    seed(7 + (s * 10 | 0));
    speck(ctx, 0, -s * 0.5, s * 0.9, s * 0.5, 7, lt(base, 0.5), 0.35, s * 0.03, s * 0.07);
    speck(ctx, 0, -s * 0.1, s * 0.9, s * 0.6, 6, dk(base, 0.6), 0.35, s * 0.03, s * 0.06);
    // fine teeth along the cutting edge
    ctx.beginPath();
    for (let i = 0; i < 4; i++) { const tx = s * (1.02 + i * 0.16); ctx.moveTo(tx, s * 0.06); ctx.lineTo(tx + s * 0.05, s * 0.0); }
    ctx.lineWidth = s * 0.05; ctx.strokeStyle = rgba(lt(base, 0.5), 0.5); ctx.stroke();
  }, 0.4);
  ctx.restore();
}
function crabBody(ctx, f, P) {
  const p = f / 4 * TAU, s = Math.sin(p), c = Math.cos(p);
  const bob = -Math.abs(s) * 0.35;
  const cy = 2.4 + bob;
  // walking legs: four per side, the rear pair (farthest from camera) first
  for (let i = 3; i >= 0; i--) {
    for (let side = -1; side <= 1; side += 2) {
      const ph = (i % 2 ? 1 : -1) * side;
      const lift = Math.max(0, s * ph) * 1.2, sw = c * ph * 0.5;
      const hip = [side * (5.4 - i * 0.2), cy + 1.4 - i * 1.25];
      const knee = [side * (9.0 + i * 0.35), cy - 2.4 - i * 1.0 - lift * 0.5];
      const tip = [side * (10.8 + i * 0.45) + sw, cy + 8.2 - i * 1.95 - lift];
      const ank = [lerp(knee[0], tip[0], 0.5) + side * 0.7, lerp(knee[1], tip[1], 0.5) - 0.4];
      const col = i % 2 ? P.leg : dk(P.leg, 0.12);
      seg(ctx, hip[0], hip[1], knee[0], knee[1], 0.95, 0.78, col);
      seg(ctx, knee[0], knee[1], ank[0], ank[1], 0.72, 0.55, col);
      seg(ctx, ank[0], ank[1], tip[0], tip[1], 0.5, 0.08, dk(col, 0.15));
    }
  }
  // underside / front face below the carapace margin
  form(ctx, () => {
    ctx.beginPath();
    ctx.moveTo(-7.6, cy + 0.6);
    ctx.bezierCurveTo(-6.2, cy + 6.6, 6.2, cy + 6.6, 7.6, cy + 0.6);
    ctx.closePath();
  }, mat(ctx, dk(P.belly, 0.45), 0, cy + 3, 7, 0.05, 0.6), P.belly, () => {
    // mouthparts, deep in shadow
    ctx.beginPath(); ctx.moveTo(0, cy + 3.1); ctx.lineTo(0, cy + 5.3);
    ctx.moveTo(-0.9, cy + 3.2); ctx.lineTo(-0.9, cy + 5.1); ctx.moveTo(0.9, cy + 3.2); ctx.lineTo(0.9, cy + 5.1);
    ctx.lineWidth = 0.25; ctx.strokeStyle = rgba(dk(P.belly, 0.8), 0.6); ctx.stroke();
    ctx.fillStyle = lin(ctx, 0, cy + 1, 0, cy + 3.5, [[0, rgba(SHADE, 0.6)], [1, rgba(SHADE, 0)]]); ctx.fillRect(-9, cy, 18, 4);
  }, 0.4);
  // carapace
  const shellPath = () => {
    ctx.beginPath();
    ctx.moveTo(-9.0, cy + 0.8);
    ctx.bezierCurveTo(-9.6, cy - 3.8, -5.4, cy - 6.2, 0, cy - 6.2);
    ctx.bezierCurveTo(5.4, cy - 6.2, 9.6, cy - 3.8, 9.0, cy + 0.8);
    ctx.lineTo(7.8, cy + 2.0);
    ctx.bezierCurveTo(5.0, cy + 3.8, -5.0, cy + 3.8, -7.8, cy + 2.0);
    ctx.closePath();
  };
  form(ctx, shellPath, matR(ctx, P.shell, -1.2, cy - 2.2, 9, 0.28, 0.6), P.shell, () => {
    seed(P.seed || 3);
    // salt-bleached top, pitted texture
    soft(ctx, -2.4, cy - 3.6, 5.5, 2.6, lt(P.shell, 0.5), 0.35);
    speck(ctx, -8, cy - 6, 16, 9, 70, dk(P.shell, 0.55), 0.35, 0.12, 0.3);
    speck(ctx, -8, cy - 6, 14, 7, 40, lt(P.shell, 0.55), 0.3, 0.1, 0.28);
    // gastric / cardiac grooves
    ctx.beginPath();
    ctx.moveTo(-3.6, cy - 4.6); ctx.quadraticCurveTo(-2.0, cy - 1.6, -3.0, cy + 1.2);
    ctx.moveTo(3.6, cy - 4.6); ctx.quadraticCurveTo(2.0, cy - 1.6, 3.0, cy + 1.2);
    ctx.moveTo(-2.4, cy - 1.8); ctx.quadraticCurveTo(0, cy - 0.9, 2.4, cy - 1.8);
    ctx.lineWidth = 0.5; ctx.strokeStyle = rgba(dk(P.shell, 0.6), 0.55); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-3.3, cy - 4.4); ctx.quadraticCurveTo(-1.7, cy - 1.6, -2.7, cy + 1.0);
    ctx.lineWidth = 0.25; ctx.strokeStyle = rgba(lt(P.shell, 0.4), 0.4); ctx.stroke();
    // front margin falls into shadow
    ctx.fillStyle = lin(ctx, 0, cy - 0.5, 0, cy + 3.6, [[0, rgba(SHADE, 0)], [1, rgba(SHADE, 0.45)]]);
    ctx.fillRect(-10, cy - 1, 20, 6);
    if (P.extra) P.extra(cy);
  }, 0.5, 0.7);
  // anterolateral teeth
  for (let side = -1; side <= 1; side += 2) {
    for (let k = 0; k < 3; k++) {
      const bx = side * (6.4 + k * 0.75), by = cy - 2.6 + k * 1.3;
      ctx.beginPath(); ctx.moveTo(bx - side * 0.4, by - 0.6); ctx.lineTo(bx + side * 1.1, by + 0.1); ctx.lineTo(bx - side * 0.2, by + 0.7); ctx.closePath();
      ctx.fillStyle = k ? dk(P.shell, 0.15) : P.shell; ctx.fill();
    }
  }
  // eye stalks set in orbits on the front margin
  for (let side = -1; side <= 1; side += 2) {
    seg(ctx, side * 2.2, cy + 2.7, side * 3.0, cy + 1.1, 0.4, 0.34, dk(P.leg, 0.1));
    circ(ctx, side * 3.05, cy + 0.9, 0.42); ctx.fillStyle = '#2a1a16'; ctx.fill();
    circ(ctx, side * 3.05 - 0.14, cy + 0.76, 0.12); ctx.fillStyle = 'rgba(220,210,190,0.35)'; ctx.fill();
  }
  // chelipeds: arms then claws held in front of the face (right one heavier)
  const openR = f % 2 ? 0.05 : 0.32, openL = f % 2 ? 0.3 : 0.06;
  seg(ctx, -5.4, cy + 2.6, -9.0, cy + 3.4, 1.1, 0.95, dk(P.leg, 0.1));
  seg(ctx, -9.0, cy + 3.4, -8.2, cy + 5.8, 0.95, 0.85, P.leg);
  seg(ctx, 5.4, cy + 2.6, 9.6, cy + 3.2, 1.3, 1.1, dk(P.leg, 0.1));
  seg(ctx, 9.6, cy + 3.2, 9.0, cy + 5.8, 1.1, 1.0, P.leg);
  chela(ctx, -8.4, cy + 5.8, 3.3, 0.22, openL, P, false);
  chela(ctx, 9.3, cy + 5.8, 4.3, Math.PI - 0.2, openR, P, true);
  return cy;
}
function drawCrab(ctx, f) {
  crabBody(ctx, f, { shell: '#e04832', leg: '#bf3424', claw: '#ef5838', tip: '#221210', belly: '#f2dcb8', seed: 11 });
}
function drawGoldCrab(ctx, f) {
  const P = { shell: '#f4c43a', leg: '#c89222', claw: '#ffd84e', tip: '#422c10', belly: '#f4e0a8', seed: 21 };
  P.extra = (cy) => {
    seed(77);
    // verdigris and grime in the hollows
    soft(ctx, 5.4, cy - 0.6, 3.4, 1.8, '#4e7464', 0.55);
    soft(ctx, -6.2, cy - 1.4, 2.4, 1.6, '#4e7464', 0.45);
    // crusted coins, oldest at the back
    const coins = [[-4.6, cy - 4.2, 1.5, 0.3], [-1.2, cy - 5.0, 1.35, -0.2], [2.4, cy - 4.4, 1.55, 0.5], [5.4, cy - 2.6, 1.3, 0.9],
      [-6.2, cy - 1.6, 1.25, -0.6], [-2.8, cy - 2.2, 1.6, 0.1], [0.8, cy - 2.4, 1.4, -0.4], [3.6, cy - 1.0, 1.3, 0.2], [-0.8, cy + 0.2, 1.2, 0.6], [-4.4, cy + 0.4, 1.1, 0.0]];
    for (let i = 0; i < coins.length; i++) {
      const k = coins[i], x = k[0], y = k[1], r = k[2];
      ctx.save(); ctx.translate(x, y); ctx.rotate(k[3]);
      ell(ctx, 0.15, 0.25, r, r * 0.62); ctx.fillStyle = rgba(SHADE, 0.45); ctx.fill();
      ell(ctx, 0, 0, r, r * 0.62); ctx.fillStyle = mat(ctx, i % 3 ? '#b8923e' : '#a8843a', 0, 0, r, 0.35, 0.5); ctx.fill();
      ctx.beginPath(); ctx.ellipse(0, 0, r * 0.8, r * 0.48, 0, Math.PI * 1.05, Math.PI * 1.75); ctx.lineWidth = 0.2; ctx.strokeStyle = 'rgba(255,236,190,0.5)'; ctx.stroke();
      ctx.beginPath(); ctx.ellipse(0, 0, r * 0.8, r * 0.48, 0, 0.1, Math.PI * 0.8); ctx.lineWidth = 0.2; ctx.strokeStyle = 'rgba(70,50,20,0.45)'; ctx.stroke();
      ctx.restore();
    }
    // dull gems and a few barnacles
    const gems = [[-2.0, cy - 3.6, 0.9, '#6a2430'], [3.2, cy - 3.0, 0.8, '#2c5a48']];
    for (let i = 0; i < gems.length; i++) {
      const g = gems[i];
      poly(ctx, [[g[0], g[1] - g[2]], [g[0] + g[2], g[1] - g[2] * 0.1], [g[0] + g[2] * 0.5, g[1] + g[2] * 0.8], [g[0] - g[2] * 0.5, g[1] + g[2] * 0.8], [g[0] - g[2], g[1] - g[2] * 0.1]]);
      ctx.fillStyle = mat(ctx, g[3], g[0], g[1], g[2], 0.3, 0.55); ctx.fill();
      ctx.lineWidth = 0.35; ctx.strokeStyle = '#7a5e24'; ctx.stroke();
      circ(ctx, g[0] - g[2] * 0.3, g[1] - g[2] * 0.35, g[2] * 0.2); ctx.fillStyle = 'rgba(255,245,230,0.7)'; ctx.fill();
    }
    for (let i = 0; i < 4; i++) {
      const bx = [6.6, -7.2, 1.8, -5.0][i], by = cy + [-1.0, -0.6, -5.2, -4.8][i], r = [0.8, 0.7, 0.6, 0.55][i];
      circ(ctx, bx, by, r); ctx.fillStyle = mat(ctx, '#a8a28c', bx, by, r, 0.3, 0.5); ctx.fill();
      circ(ctx, bx + 0.1, by - 0.05, r * 0.4); ctx.fillStyle = '#2a2622'; ctx.fill();
    }
  };
  const cy = crabBody(ctx, f, P);
  // small metallic glints that travel across the hoard
  const gl = [[-1.6, cy - 5.6], [5.8, cy - 3.0], [-4.9, cy - 0.2], [2.6, cy - 4.9]];
  const g = gl[f % 4];
  ctx.save(); ctx.translate(g[0], g[1]);
  ctx.beginPath(); ctx.moveTo(-1.3, 0); ctx.lineTo(1.3, 0); ctx.moveTo(0, -1.3); ctx.lineTo(0, 1.3);
  ctx.lineWidth = 0.28; ctx.strokeStyle = 'rgba(255,244,214,0.85)'; ctx.stroke();
  circ(ctx, 0, 0, 0.35); ctx.fillStyle = '#fff6dc'; ctx.fill();
  ctx.restore();
}

/* ================================== RAT ================================== */
function drawRat(ctx, f) {
  const p = f / 4 * TAU, s = Math.sin(p), c = Math.cos(p);
  const fur = '#7d6a5c', furL = '#ad9682', belly = '#ccb89e', skin = '#d49a90';
  const stretch = c * 0.6;                     // bounding gait: stretch / gather
  const bob = -Math.abs(s) * 0.5;
  const by = 2.6 + bob;
  // tail: long, scaly, trailing
  const tp = spine(-6.2 - stretch * 0.5, by + 1.6, Math.PI * 0.94, 7.6, 12, -0.9 + s * 0.3, 0.5, p, 3.0);
  taper(ctx, tp, 1.3, 0.25);
  ctx.fillStyle = lin(ctx, -6, 0, -14, 0, [[0, dk(skin, 0.2)], [1, dk(skin, 0.45)]]); ctx.fill();
  ctx.save(); taper(ctx, tp, 1.3, 0.25); ctx.clip();
  for (let i = 1; i < tp.length - 1; i++) { circ(ctx, tp[i][0], tp[i][1] - 0.35, 0.35); ctx.fillStyle = rgba(lt(skin, 0.3), 0.35); ctx.fill(); }
  ctx.restore();
  // legs: far pair first
  const legs = [
    [-3.6 - stretch * 0.6, 3.0, -c, true], [3.2 + stretch * 0.6, 2.4, c, true],
    [-3.0 - stretch * 0.6, 3.4, -c * 0.8 + 0.3, false], [3.8 + stretch * 0.6, 2.8, c * 0.8 + 0.3, false]];
  for (let i = 0; i < 4; i++) {
    const L = legs[i], far = L[3];
    const hx = L[0], hy = by + L[1] - 1.6;
    const fx = hx + L[2] * 1.8 + 0.4, fy = 8.6 - Math.max(0, -L[2] * (i % 2 ? 1 : -1)) * 0.3 - (Math.abs(L[2]) < 0.4 ? 1.0 : 0);
    const col = far ? dk(fur, 0.3) : fur;
    const kn = ik(hx, hy, fx, fy, 2.6, 2.8, i % 2 ? -1 : 1);
    seg(ctx, hx, hy, kn[0], kn[1], 1.3, 0.75, col);
    seg(ctx, kn[0], kn[1], fx, fy, 0.6, 0.45, far ? dk(skin, 0.35) : dk(skin, 0.1));
    ell(ctx, fx + 0.7, fy + 0.1, 1.0, 0.45); ctx.fillStyle = far ? dk(skin, 0.35) : skin; ctx.fill();
    if (!far) { ctx.beginPath(); for (let k = 0; k < 3; k++) { ctx.moveTo(fx + 1.3, fy - 0.2 + k * 0.25); ctx.lineTo(fx + 1.9, fy + k * 0.35); } ctx.lineWidth = 0.18; ctx.strokeStyle = '#d8ccbc'; ctx.stroke(); }
  }
  // body: hunched back, wet clumped fur
  const bodyPath = () => {
    ctx.beginPath();
    ctx.moveTo(-7.4 - stretch * 0.5, by + 2.2);
    ctx.bezierCurveTo(-7.8 - stretch * 0.5, by - 2.6, -3.6, by - 5.2 - stretch * -0.3, 0.4, by - 4.6);
    ctx.bezierCurveTo(3.2 + stretch * 0.4, by - 4.2, 5.2 + stretch * 0.4, by - 2.6, 5.8 + stretch * 0.4, by - 0.4);
    ctx.lineTo(5.4 + stretch * 0.4, by + 3.0);
    ctx.bezierCurveTo(2.2, by + 5.0, -4.2, by + 5.0, -7.4 - stretch * 0.5, by + 2.2);
    ctx.closePath();
  };
  form(ctx, bodyPath, matR(ctx, fur, -1.5, by - 2.4, 8, 0.25, 0.6), fur, () => {
    soft(ctx, 0, by + 4.4, 6, 2, belly, 0.7);
    seed(41);
    scratch(ctx, -8, by - 5, 14, 6, 40, Math.PI * 0.82, 1.3, furL, 0.55, 0.28);
    scratch(ctx, -8, by - 3, 14, 7, 40, Math.PI * 0.8, 1.2, dk(fur, 0.6), 0.5, 0.3);
    // mangy bald patch and an old scar
    soft(ctx, -3.6, by - 1.4, 1.5, 1.0, skin, 0.55);
    line(ctx, [[-1.2, by - 3.6], [0.2, by - 1.6], [-0.2, by - 0.6]], 0.3, dk(skin, 0.4), 0.8);
  }, 0.5);
  // head: long tapering snout
  const hx = 4.6 + stretch * 0.5, hy = by - 1.4;
  const headPath = () => {
    ctx.beginPath();
    ctx.moveTo(hx - 1.6, hy - 2.8);
    ctx.bezierCurveTo(hx + 1.4, hy - 3.4, hx + 3.4, hy - 1.4, hx + 5.4, hy + 0.6);
    ctx.quadraticCurveTo(hx + 5.8, hy + 1.3, hx + 5.0, hy + 1.6);
    ctx.bezierCurveTo(hx + 3.0, hy + 2.6, hx + 0.6, hy + 3.4, hx - 1.4, hy + 2.6);
    ctx.quadraticCurveTo(hx - 2.8, hy, hx - 1.6, hy - 2.8);
    ctx.closePath();
  };
  form(ctx, headPath, mat(ctx, fur, hx + 1.2, hy - 0.4, 4.4, 0.25, 0.55), fur, () => {
    soft(ctx, hx + 2.6, hy + 2.0, 3.2, 1.2, belly, 0.6);
    seed(42);
    scratch(ctx, hx - 1.6, hy - 2.6, 5, 3, 18, 0.25, 1.0, furL, 0.5, 0.25);
  }, 0.45);
  // nose, mouth, whiskers, teeth
  circ(ctx, hx + 5.35, hy + 0.9, 0.55); ctx.fillStyle = dk(skin, 0.25); ctx.fill();
  line(ctx, [[hx + 4.8, hy + 1.6], [hx + 3.6, hy + 1.9]], 0.2, '#1a1412', 0.8);
  ctx.fillStyle = '#c9b48a'; ctx.fillRect(hx + 4.25, hy + 1.65, 0.45, 0.65);
  ctx.beginPath();
  ctx.moveTo(hx + 4.6, hy + 0.8); ctx.lineTo(hx + 7.4, hy - 0.4);
  ctx.moveTo(hx + 4.6, hy + 1.1); ctx.lineTo(hx + 7.6, hy + 1.2);
  ctx.moveTo(hx + 4.4, hy + 1.3); ctx.lineTo(hx + 7.0, hy + 2.6);
  ctx.lineWidth = 0.14; ctx.strokeStyle = 'rgba(200,190,170,0.55)'; ctx.stroke();
  bead(ctx, hx + 2.0, hy - 0.6, 0.62);
  // ears: thin, translucent-looking
  const ear = (x, y, r, col) => {
    form(ctx, () => { ell(ctx, x, y, r, r * 1.1, -0.3); }, mat(ctx, col, x, y, r, 0.15, 0.5), col, () => {
      ell(ctx, x + 0.2, y + 0.2, r * 0.55, r * 0.65, -0.3); ctx.fillStyle = rgba(dk('#9a6e68', 0.15), 0.8); ctx.fill();
    }, 0.35);
  };
  ear(hx - 1.0, hy - 2.8, 1.25, dk(skin, 0.35));
  ear(hx + 0.2, hy - 2.5, 1.45, dk(skin, 0.1));
}


/* ============================= SKELETON CREW ============================= */
function addCirc(ctx, x, y, r) { ctx.moveTo(x + r, y); ctx.arc(x, y, Math.max(0.05, r), 0, TAU); }
// a bone: shaft with knobbed ends, cylinder shaded; twin adds the thinner partner bone
function boneS(ctx, x1, y1, x2, y2, w, col, twin) {
  col = col || AGED;
  const dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L;
  const nx = -uy, ny = ux;
  if (twin) {
    const o = w * 0.36;
    capsule(ctx, x1 + nx * o + ux * w * 0.3, y1 + ny * o + uy * w * 0.3, x2 + nx * o - ux * w * 0.3, y2 + ny * o - uy * w * 0.3, w * 0.13, w * 0.13);
    ctx.fillStyle = dk(col, 0.4); ctx.fill();
  }
  const k = w * 0.2, kr = w * 0.27, e = w * 0.12;
  form(ctx, () => {
    capsule(ctx, x1, y1, x2, y2, w * 0.24, w * 0.21);
    addCirc(ctx, x1 + nx * k + ux * e, y1 + ny * k + uy * e, kr);
    addCirc(ctx, x1 - nx * k + ux * e, y1 - ny * k + uy * e, kr);
    addCirc(ctx, x2 + nx * k - ux * e, y2 + ny * k - uy * e, kr * 0.9);
    addCirc(ctx, x2 - nx * k - ux * e, y2 - ny * k - uy * e, kr * 0.9);
  }, cyl(ctx, col, x1, y1, x2, y2, w * 0.5, 0.25, 0.55), col, null, 0.3, 0.6);
}
// bony hand: palm and a hint of fingers along angle a
function boneHand(ctx, x, y, a, s, col) {
  col = col || AGED;
  ctx.save(); ctx.translate(x, y); ctx.rotate(a);
  form(ctx, () => { ell(ctx, 0, 0, s * 0.75, s * 0.55); }, mat(ctx, col, 0, 0, s, 0.2, 0.5), col, null, 0.3);
  ctx.beginPath();
  for (let i = 0; i < 3; i++) { ctx.moveTo(s * 0.5, (i - 1) * s * 0.32); ctx.lineTo(s * 1.25, (i - 1) * s * 0.42 + s * 0.15); }
  ctx.lineWidth = s * 0.22; ctx.strokeStyle = dk(col, 0.15); ctx.lineCap = 'round'; ctx.stroke();
  ctx.restore();
}
// weathered skull in 3/4 profile facing right; x,y = cranium centre, s = skull height
function skullS(ctx, x, y, s, jaw, eye) {
  const B = AGED;
  jaw = jaw || 0;
  // mandible hangs behind the upper jaw
  form(ctx, () => {
    ctx.beginPath();
    ctx.moveTo(x - 0.1 * s, y + 0.2 * s);
    ctx.lineTo(x + 0.06 * s, y + 0.52 * s + jaw);
    ctx.quadraticCurveTo(x + 0.28 * s, y + 0.68 * s + jaw, x + 0.5 * s, y + 0.6 * s + jaw);
    ctx.lineTo(x + 0.52 * s, y + 0.5 * s + jaw);
    ctx.lineTo(x + 0.16 * s, y + 0.44 * s + jaw);
    ctx.lineTo(x + 0.08 * s, y + 0.24 * s);
    ctx.closePath();
  }, mat(ctx, dk(B, 0.2), x + 0.2 * s, y + 0.5 * s, 0.4 * s, 0.15, 0.6), B, null, 0.3);
  ctx.beginPath();
  for (let i = 0; i < 5; i++) { const tx = x + (0.2 + i * 0.07) * s; ctx.moveTo(tx, y + 0.43 * s + jaw); ctx.lineTo(tx, y + 0.5 * s + jaw); }
  ctx.lineWidth = 0.12; ctx.strokeStyle = rgba(dk(B, 0.7), 0.7); ctx.stroke();
  // cranium + upper face
  const sk = () => {
    ctx.beginPath();
    ctx.moveTo(x - 0.5 * s, y + 0.06 * s);
    ctx.bezierCurveTo(x - 0.6 * s, y - 0.42 * s, x - 0.12 * s, y - 0.64 * s, x + 0.22 * s, y - 0.52 * s);
    ctx.bezierCurveTo(x + 0.46 * s, y - 0.42 * s, x + 0.54 * s, y - 0.2 * s, x + 0.5 * s, y - 0.02 * s);
    ctx.lineTo(x + 0.6 * s, y + 0.2 * s);
    ctx.lineTo(x + 0.58 * s, y + 0.36 * s);
    ctx.lineTo(x + 0.46 * s, y + 0.44 * s);
    ctx.lineTo(x + 0.16 * s, y + 0.4 * s);
    ctx.quadraticCurveTo(x + 0.02 * s, y + 0.26 * s, x - 0.14 * s, y + 0.3 * s);
    ctx.quadraticCurveTo(x - 0.42 * s, y + 0.3 * s, x - 0.5 * s, y + 0.06 * s);
    ctx.closePath();
  };
  form(ctx, sk, matR(ctx, B, x - 0.05 * s, y - 0.15 * s, 0.62 * s, 0.3, 0.62), B, () => {
    seed(5 + (s * 10 | 0));
    speck(ctx, x - 0.6 * s, y - 0.6 * s, 1.2 * s, 1.0 * s, 16, dk(B, 0.5), 0.3, 0.06, 0.16);
    // temporal hollow and cheekbone
    soft(ctx, x - 0.05 * s, y + 0.12 * s, 0.24 * s, 0.14 * s, SHADE, 0.35);
    cline(ctx, [[x - 0.12 * s, y + 0.24 * s], [x + 0.12 * s, y + 0.18 * s], [x + 0.32 * s, y + 0.3 * s]], 0.18 * s * 0.6, lt(B, 0.35), 0.55);
    // brow ridge and socket
    ell(ctx, x + 0.31 * s, y + 0.06 * s, 0.15 * s, 0.13 * s, 0.2); ctx.fillStyle = '#17120f'; ctx.fill();
    cline(ctx, [[x + 0.14 * s, y - 0.1 * s], [x + 0.32 * s, y - 0.1 * s], [x + 0.48 * s, y - 0.02 * s]], 0.08 * s, lt(B, 0.45), 0.6);
    // far socket edge, nasal cavity, upper teeth
    ell(ctx, x + 0.53 * s, y + 0.07 * s, 0.04 * s, 0.09 * s, 0); ctx.fillStyle = '#211a15'; ctx.fill();
    poly(ctx, [[x + 0.5 * s, y + 0.19 * s], [x + 0.57 * s, y + 0.22 * s], [x + 0.52 * s, y + 0.31 * s]]); ctx.fillStyle = '#1d1712'; ctx.fill();
    ctx.beginPath();
    for (let i = 0; i < 5; i++) { const tx = x + (0.2 + i * 0.075) * s; ctx.moveTo(tx, y + 0.37 * s); ctx.lineTo(tx, y + 0.44 * s); }
    ctx.lineWidth = 0.12; ctx.strokeStyle = rgba(dk(B, 0.7), 0.7); ctx.stroke();
    // hairline crack
    line(ctx, [[x - 0.1 * s, y - 0.55 * s], [x - 0.02 * s, y - 0.36 * s], [x - 0.14 * s, y - 0.2 * s]], 0.1, dk(B, 0.7), 0.6);
  }, 0.35, 0.6);
  if (eye) ember(ctx, x + 0.31 * s, y + 0.07 * s, 0.055 * s, eye, 2.4);
}
// shared skeleton legs: hip, swing, lift -> trousered bone leg with bare feet / boots
function skelLeg(ctx, hx, hy, fx, fy, T, S, cloth, far, boot) {
  const kn = ik(hx, hy, fx, fy, T, S, -1);
  const col = far ? dk(AGED, 0.28) : AGED;
  boneS(ctx, kn[0], kn[1], fx, fy, 1.6, col, true);
  if (boot) {
    form(ctx, () => {
      ctx.beginPath();
      ctx.moveTo(fx - 1.2, fy - 2.6); ctx.lineTo(fx + 0.9, fy - 2.6); ctx.lineTo(fx + 1.0, fy - 0.9);
      ctx.quadraticCurveTo(fx + 3.0, fy - 0.8, fx + 3.2, fy + 0.2); ctx.lineTo(fx - 1.4, fy + 0.3); ctx.closePath();
    }, mat(ctx, far ? dk(boot, 0.3) : boot, fx + 0.5, fy - 1.2, 2.6, 0.15, 0.55), boot, () => {
      ctx.fillStyle = rgba(lt(boot, 0.35), 0.35); ctx.fillRect(fx - 1.4, fy - 2.7, 2.6, 0.5);
    }, 0.35);
  } else {
    seg(ctx, fx - 0.5, fy + 0.0, fx + 2.4, fy + 0.35, 0.55, 0.35, col, null, 0.2, 0.55, 0.3);
    seg(ctx, fx - 0.2, fy - 0.5, fx + 2.1, fy - 0.2, 0.35, 0.28, col, null, 0.3, 0.5, 0.25);
  }
  if (cloth) {
    const ux = (fx - kn[0]) / S, uy = (fy - kn[1]) / S;
    const ex = kn[0] + ux * 1.6, ey = kn[1] + uy * 1.6;
    const c = far ? dk(cloth, 0.3) : cloth;
    seg(ctx, hx, hy, ex, ey, 1.85, 1.45, c, () => {
      line(ctx, [[hx + 0.4, hy + 1.6], [lerp(hx, ex, 0.6) + 0.3, lerp(hy, ey, 0.6)]], 0.25, dk(c, 0.6), 0.5);
    }, 0.12, 0.55, 0.4);
    // frayed hem
    const nx = -uy, ny = ux;
    ctx.beginPath();
    ctx.moveTo(ex + nx * 1.45, ey + ny * 1.45);
    for (let i = 0; i <= 4; i++) {
      const t = 1 - i / 4 * 2, d = i % 2 ? 1.1 : 0.4;
      ctx.lineTo(ex + nx * 1.45 * t + ux * d, ey + ny * 1.45 * t + uy * d);
    }
    ctx.closePath(); ctx.fillStyle = dk(c, 0.2); ctx.fill();
  }
  return kn;
}
function cutlass(ctx, x, y, a, L) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(a);
  // grip
  seg(ctx, -2.2, 0, 0.2, 0, 0.42, 0.42, '#3a2a1e', null, 0.2, 0.5, 0.3);
  // blade, slightly curved, nicked and rust-pitted
  const steel = '#7d8283';
  form(ctx, () => {
    ctx.beginPath();
    ctx.moveTo(0.7, -0.5);
    ctx.quadraticCurveTo(L * 0.55, -0.95, L, 0.35);
    ctx.quadraticCurveTo(L * 0.55, 0.55, 0.7, 0.5);
    ctx.closePath();
  }, lin(ctx, 0, -0.8, 0, 0.6, [[0, lt(steel, 0.35)], [0.45, steel], [1, dk(steel, 0.5)]]), steel, () => {
    seed(91);
    speck(ctx, 1, -0.6, L * 0.8, 1.2, 10, RUST, 0.55, 0.1, 0.28);
    line(ctx, [[1.0, -0.3], [L * 0.55, -0.62], [L * 0.92, 0.1]], 0.15, '#d8d4c8', 0.55);
  }, 0.3, 0.6);
  // iron knuckle bow
  ctx.beginPath(); ctx.moveTo(0.6, -0.9); ctx.quadraticCurveTo(-1.0, -1.6, -2.3, -0.2);
  ctx.lineWidth = 0.35; ctx.strokeStyle = '#3e3d3b'; ctx.stroke();
  form(ctx, () => { ell(ctx, 0.5, 0, 0.35, 1.0); }, '#4a4744', '#4a4744', null, 0.25);
  ctx.restore();
}
function drawSwab(ctx, f) {
  const g = gait(f), bob = g.bob * 0.55, c = g.c;
  const G = 13.4;
  const linen = '#e8dfc8', stripe = '#2a5490', trou = '#323a4a', band = '#d9322c';
  const head = [3.0, -12.2 + bob], s = 4.7;
  // bandana tails stream behind
  const fl = [0, 0.5, 0.15, -0.4][f];
  form(ctx, () => {
    ctx.beginPath();
    ctx.moveTo(head[0] - 2.3, head[1] - 0.7);
    ctx.quadraticCurveTo(head[0] - 4.4, head[1] - 0.6 + fl, head[0] - 5.6, head[1] + 0.6 + fl * 1.4);
    ctx.lineTo(head[0] - 4.6, head[1] + 0.9 + fl);
    ctx.lineTo(head[0] - 5.0, head[1] + 2.0 + fl * 1.2);
    ctx.quadraticCurveTo(head[0] - 3.4, head[1] + 0.9, head[0] - 2.0, head[1] + 0.2);
    ctx.closePath();
  }, mat(ctx, dk(band, 0.25), head[0] - 4, head[1], 2.5), band, null, 0.3);
  // far arm swings
  const shF = [-0.2, -8.3 + bob];
  const hF = [-0.2 + c * 2.4 + 0.6, -0.9 + bob];
  const eF = ik(shF[0], shF[1], hF[0], hF[1], 4.6, 4.4, 1);
  boneS(ctx, shF[0], shF[1], eF[0], eF[1], 1.5, dk(AGED, 0.32));
  boneS(ctx, eF[0], eF[1], hF[0], hF[1], 1.4, dk(AGED, 0.32), true);
  boneHand(ctx, hF[0] + 0.3, hF[1] + 0.4, 1.4, 0.9, dk(AGED, 0.32));
  // legs
  skelLeg(ctx, -0.3, 0.9 + bob, -0.3 - c * 3.0, G - 0.7 - g.liftB * 1.5, 6.0, 6.2, trou, true);
  // seat of the trousers
  form(ctx, () => { ell(ctx, 0.4, 1.2 + bob, 3.3, 2.1); }, mat(ctx, trou, 0.4, 1.2 + bob, 3.3), trou, null, 0.35);
  skelLeg(ctx, 1.1, 1.6 + bob, 1.1 + c * 3.0, G - g.liftA * 1.5, 6.0, 6.2, trou, false);
  // spine below the shirt
  boneS(ctx, 0.6, -1.0 + bob, 0.8, 0.8 + bob, 1.4, dk(AGED, 0.2));
  // torn shirt with faded stripes
  seed(13);
  const hem = ragged(4.1, 0.4 + bob, -2.5, 0.0 + bob, 7, 0.9);
  const shirt = () => {
    ctx.beginPath();
    ctx.moveTo(0.4, -9.5 + bob);
    ctx.quadraticCurveTo(2.2, -9.0 + bob, 3.4, -9.1 + bob);
    ctx.quadraticCurveTo(4.8, -7.4 + bob, 4.6, -3.2 + bob);
    ctx.lineTo(hem[0][0], hem[0][1]);
    for (let i = 1; i < hem.length; i++) ctx.lineTo(hem[i][0], hem[i][1]);
    ctx.quadraticCurveTo(-3.0, -4.0 + bob, -2.2, -7.8 + bob);
    ctx.quadraticCurveTo(-1.2, -9.3 + bob, 0.4, -9.5 + bob);
    ctx.closePath();
  };
  form(ctx, shirt, mat(ctx, linen, 0.6, -4.5 + bob, 6, 0.25, 0.6), linen, () => {
    for (let k = 0; k < 6; k++) {
      const y = -8.6 + k * 1.55 + bob;
      cline(ctx, [[-3.4, y + 0.5], [0.6, y - 0.1], [5, y + 0.4]], 0.62, stripe, 0.6);
    }
    seed(14);
    scratch(ctx, -3, -9 + bob, 8, 9, 14, 1.3, 2.0, dk(linen, 0.6), 0.35, 0.22);
    soft(ctx, -2.4, -3.5 + bob, 2.4, 4.5, SHADE, 0.35);
    soft(ctx, 1.0, 0.0 + bob, 4.5, 1.3, '#3a3228', 0.45);
    // ripped open over the ribs
    const hole = [[1.4, -7.2 + bob], [2.6, -7.8 + bob], [4.2, -6.4 + bob], [4.7, -4.8 + bob], [3.9, -2.9 + bob], [2.4, -2.4 + bob], [1.5, -3.8 + bob], [1.0, -5.6 + bob]];
    path(ctx, hole); ctx.fillStyle = '#1a1714'; ctx.fill();
    ctx.save(); path(ctx, hole); ctx.clip();
    for (let k = 0; k < 4; k++) {
      const y = -7.0 + k * 1.2 + bob;
      cline(ctx, [[0.8, y - 0.2], [3.0, y + 0.1], [5.0, y + 0.9]], 0.55, k % 2 ? dk(AGED, 0.15) : AGED);
    }
    boneS(ctx, 4.6, -7.6 + bob, 4.4, -2.6 + bob, 1.2, dk(AGED, 0.1));
    ctx.restore();
    path(ctx, hole); ctx.lineWidth = 0.3; ctx.strokeStyle = rgba(lt(linen, 0.3), 0.7); ctx.stroke();
  }, 0.45);
  // rope belt
  cline(ctx, [[-2.6, 0.1 + bob], [0.8, 0.7 + bob], [4.2, 0.4 + bob]], 0.8, '#6c5d44');
  ctx.beginPath();
  for (let i = 0; i < 9; i++) { const x = -2.2 + i * 0.75; ctx.moveTo(x, 0.0 + bob + (x > 1 ? 0.1 : 0) + Math.min(0.6, Math.abs(x - 0.8) * -0.1 + 0.6)); ctx.lineTo(x + 0.35, 0.6 + bob + Math.min(0.6, Math.abs(x - 0.8) * -0.1 + 0.6) - 0.3); }
  ctx.lineWidth = 0.18; ctx.strokeStyle = 'rgba(30,24,18,0.55)'; ctx.stroke();
  // neck vertebrae
  boneS(ctx, 1.8, -9.3 + bob, 2.4, -11.0 + bob, 1.3, dk(AGED, 0.15));
  // skull + bandana
  skullS(ctx, head[0], head[1], s, f % 2 ? 0.25 : 0, SOUL);
  const hx = head[0], hy = head[1];
  form(ctx, () => {
    ctx.beginPath();
    ctx.moveTo(hx - 0.56 * s, hy + 0.08 * s);
    ctx.bezierCurveTo(hx - 0.66 * s, hy - 0.46 * s, hx - 0.12 * s, hy - 0.72 * s, hx + 0.24 * s, hy - 0.6 * s);
    ctx.bezierCurveTo(hx + 0.46 * s, hy - 0.5 * s, hx + 0.56 * s, hy - 0.34 * s, hx + 0.55 * s, hy - 0.16 * s);
    ctx.quadraticCurveTo(hx + 0.1 * s, hy - 0.2 * s, hx - 0.56 * s, hy + 0.08 * s);
    ctx.closePath();
  }, matR(ctx, band, hx - 0.1 * s, hy - 0.35 * s, 0.6 * s, 0.25, 0.6), band, () => {
    line(ctx, [[hx - 0.4 * s, hy - 0.3 * s], [hx + 0.1 * s, hy - 0.42 * s]], 0.2, dk(band, 0.6), 0.6);
    line(ctx, [[hx - 0.2 * s, hy - 0.15 * s], [hx + 0.3 * s, hy - 0.3 * s]], 0.2, dk(band, 0.6), 0.5);
  }, 0.35);
  form(ctx, () => { ell(ctx, hx - 0.56 * s, hy - 0.08 * s, 0.7, 0.55, 0.4); }, mat(ctx, band, hx - 0.56 * s, hy - 0.08 * s, 0.8), band, null, 0.3);
  // sword arm, cutlass ready
  const shN = [2.4, -8.0 + bob];
  const hN = [7.0 - c * 0.5, -4.6 + bob + Math.abs(g.s) * 0.4];
  const eN = ik(shN[0], shN[1], hN[0], hN[1], 4.6, 4.4, 1);
  boneS(ctx, shN[0], shN[1], eN[0], eN[1], 1.6, AGED);
  // torn sleeve stub
  seg(ctx, shN[0] - 0.2, shN[1] - 0.2, lerp(shN[0], eN[0], 0.38), lerp(shN[1], eN[1], 0.38), 1.6, 1.45, linen, () => {
    line(ctx, [[shN[0] - 1, shN[1] + 0.2], [shN[0] + 3, shN[1] + 1.6]], 0.6, stripe, 0.6);
  }, 0.2, 0.55, 0.35);
  boneS(ctx, eN[0], eN[1], hN[0], hN[1], 1.45, AGED, true);
  cutlass(ctx, hN[0], hN[1], -1.05 + c * 0.06, 9.2);
  boneHand(ctx, hN[0], hN[1], -1.05, 0.85, AGED);
}

/* ============================== MUSKETEER ================================= */
function musketS(ctx, x, y, a, L) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(a);
  const wood = '#4e3424', iron = '#4d4f50';
  // stock and fore-end
  form(ctx, () => {
    ctx.beginPath();
    ctx.moveTo(-0.6, -0.9); ctx.lineTo(4.4, -0.45); ctx.lineTo(L * 0.82, -0.35); ctx.lineTo(L * 0.82, 0.3);
    ctx.lineTo(5.0, 0.55); ctx.quadraticCurveTo(3.4, 0.7, 2.6, 1.6); ctx.lineTo(-0.9, 2.3); ctx.closePath();
  }, lin(ctx, 0, -0.9, 0, 2.3, [[0, lt(wood, 0.25)], [0.5, wood], [1, dk(wood, 0.5)]]), wood, () => {
    seed(33); scratch(ctx, -1, -0.8, L * 0.8, 2.8, 14, 0.04, 2.2, dk(wood, 0.6), 0.4, 0.15);
  }, 0.3);
  // barrel
  form(ctx, () => { rrect(ctx, 3.6, -1.05, L - 3.6, 0.8, 0.3); }, lin(ctx, 0, -1.05, 0, -0.25, [[0, lt(iron, 0.4)], [0.5, iron], [1, dk(iron, 0.5)]]), iron, () => {
    seed(34); speck(ctx, 4, -1.1, L - 4, 0.9, 8, RUST, 0.5, 0.08, 0.2);
  }, 0.25);
  // tarnished bands, lock and hammer
  ctx.fillStyle = BRASS;
  ctx.fillRect(L * 0.52, -1.15, 0.5, 1.7); ctx.fillRect(L * 0.72, -1.15, 0.45, 1.6);
  form(ctx, () => { rrect(ctx, 2.6, -1.4, 1.9, 1.1, 0.3); }, '#55534f', '#55534f', null, 0.25);
  line(ctx, [[3.0, -1.4], [2.5, -2.1], [3.1, -2.2]], 0.3, '#3a3936');
  ctx.restore();
}
function tricornS(ctx, x, y, s, col, tilt) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(tilt || 0);
  // crown
  form(ctx, () => { ctx.beginPath(); ctx.moveTo(-0.5 * s, 0.0); ctx.bezierCurveTo(-0.5 * s, -0.62 * s, 0.46 * s, -0.66 * s, 0.48 * s, -0.04 * s); ctx.closePath(); },
    matR(ctx, col, -0.05 * s, -0.35 * s, 0.5 * s, 0.25, 0.6), col, null, 0.3);
  // cocked brim: front point forward, back corner high, near corner low
  const brim = () => {
    ctx.beginPath();
    ctx.moveTo(1.0 * s, -0.22 * s);
    ctx.quadraticCurveTo(0.3 * s, 0.0, -0.12 * s, 0.26 * s);
    ctx.quadraticCurveTo(-0.6 * s, 0.05 * s, -0.95 * s, -0.42 * s);
    ctx.quadraticCurveTo(-0.6 * s, -0.22 * s, -0.25 * s, -0.12 * s);
    ctx.quadraticCurveTo(0.35 * s, -0.12 * s, 1.0 * s, -0.22 * s);
    ctx.closePath();
  };
  form(ctx, brim, lin(ctx, -s, -0.4 * s, s, 0.3 * s, [[0, lt(col, 0.2)], [0.5, col], [1, dk(col, 0.45)]]), col, () => {
    seed(55); speck(ctx, -s, -0.5 * s, 2 * s, 0.8 * s, 14, lt(col, 0.4), 0.25, 0.08, 0.2);
  }, 0.35, 0.7);
  // worn binding along the upturned edge
  ctx.beginPath();
  ctx.moveTo(0.95 * s, -0.2 * s); ctx.quadraticCurveTo(0.3 * s, 0.02 * s, -0.12 * s, 0.22 * s); ctx.quadraticCurveTo(-0.58 * s, 0.03 * s, -0.9 * s, -0.4 * s);
  ctx.lineWidth = 0.22; ctx.strokeStyle = rgba('#8a7a5c', 0.55); ctx.stroke();
  ctx.restore();
}
function drawMusketeer(ctx, f) {
  ctx.translate(0, 0.8);
  const g = gait(f), bob = g.bob * 0.45, c = g.c * 0.8;
  const G = 13.6;
  const coat = '#2a548e', lining = '#b8322e', boot = '#241e1a', belt = '#6c482c';
  const head = [2.6, -12.4 + bob], s = 4.6;
  // coat tails behind the legs
  const tsw = [0, 0.5, 0, -0.5][f];
  seed(61);
  const tail = ragged(-3.4 + tsw, 7.6 + bob, 1.2, 7.2 + bob, 6, 0.9);
  form(ctx, () => {
    ctx.beginPath(); ctx.moveTo(-2.4, -1.0 + bob); ctx.lineTo(1.4, -0.8 + bob);
    for (let i = tail.length - 1; i >= 0; i--) ctx.lineTo(tail[i][0], tail[i][1]);
    ctx.closePath();
  }, mat(ctx, dk(coat, 0.2), -1, 3 + bob, 6), coat, () => {
    soft(ctx, -1.0, 7.0 + bob, 3, 1.4, lining, 0.5);
  }, 0.4);
  // far arm supports the barrel
  const shF = [0.2, -8.5 + bob];
  const hF = [6.4, -6.9 + bob];
  const eF = ik(shF[0], shF[1], hF[0], hF[1], 4.4, 4.2, 1);
  seg(ctx, shF[0], shF[1], eF[0], eF[1], 1.35, 1.15, dk(coat, 0.3));
  seg(ctx, eF[0], eF[1], hF[0] - 1.0, hF[1] + 0.2, 1.15, 0.95, dk(coat, 0.3));
  // legs (boots)
  skelLeg(ctx, -0.2, 0.9 + bob, -0.2 - c * 2.8, G - 0.7 - g.liftB * 1.3, 6.0, 6.2, '#2b2925', true, boot);
  skelLeg(ctx, 1.1, 1.5 + bob, 1.1 + c * 2.8, G - g.liftA * 1.3, 6.0, 6.2, '#2b2925', false, boot);
  // long coat body and front skirts
  seed(62);
  const hem = ragged(4.2, 6.6 + bob, -1.6, 7.0 + bob, 6, 0.8);
  const body = () => {
    ctx.beginPath();
    ctx.moveTo(0.2, -9.7 + bob);
    ctx.quadraticCurveTo(2.4, -9.6 + bob, 3.6, -9.0 + bob);
    ctx.quadraticCurveTo(4.8, -6.4 + bob, 4.4, -1.4 + bob);
    ctx.lineTo(hem[0][0], hem[0][1]);
    for (let i = 1; i < hem.length; i++) ctx.lineTo(hem[i][0], hem[i][1]);
    ctx.lineTo(-2.4, 0.0 + bob);
    ctx.quadraticCurveTo(-3.0, -5.2 + bob, -2.0, -8.4 + bob);
    ctx.quadraticCurveTo(-1.2, -9.6 + bob, 0.2, -9.7 + bob);
    ctx.closePath();
  };
  form(ctx, body, mat(ctx, coat, 0.6, -3 + bob, 8, 0.22, 0.6), coat, () => {
    seed(63);
    scratch(ctx, -2.5, -9 + bob, 7, 16, 12, 1.5, 3, dk(coat, 0.6), 0.45, 0.25);
    scratch(ctx, -2.5, -9 + bob, 7, 16, 8, 1.5, 2, lt(coat, 0.3), 0.25, 0.2);
    // open front showing the ribcage and a dark waistcoat
    ctx.beginPath(); ctx.moveTo(3.4, -9.0 + bob); ctx.quadraticCurveTo(4.6, -5 + bob, 4.4, -0.6 + bob); ctx.lineTo(2.2, -0.4 + bob); ctx.quadraticCurveTo(2.6, -5 + bob, 2.2, -9.2 + bob); ctx.closePath();
    ctx.fillStyle = '#1b1816'; ctx.fill();
    for (let k = 0; k < 4; k++) cline(ctx, [[2.2, -7.6 + k * 1.3 + bob], [3.4, -7.3 + k * 1.3 + bob], [4.6, -6.6 + k * 1.3 + bob]], 0.5, k % 2 ? dk(AGED, 0.2) : AGED);
    // turned-back skirt showing faded lining
    ctx.beginPath(); ctx.moveTo(2.4, 1.0 + bob); ctx.lineTo(4.4, 1.2 + bob); ctx.lineTo(4.4, 6.4 + bob); ctx.lineTo(2.8, 5.8 + bob); ctx.closePath();
    ctx.fillStyle = mat(ctx, lining, 3.4, 3.4 + bob, 3, 0.15, 0.6); ctx.fill();
    soft(ctx, -2.6, -3 + bob, 2.6, 6, SHADE, 0.4);
    // tarnished buttons
    for (let k = 0; k < 4; k++) { circ(ctx, 2.0, -7.6 + k * 1.7 + bob, 0.32); ctx.fillStyle = BRASS; ctx.fill(); }
  }, 0.45, 0.7);
  // cross belt with cartridge box
  line(ctx, [[-1.4, -8.8 + bob], [4.0, -1.0 + bob]], 1.0, belt);
  line(ctx, [[-1.2, -8.9 + bob], [4.1, -1.3 + bob]], 0.2, lt(belt, 0.3), 0.5);
  form(ctx, () => { rrect(ctx, -3.0, -1.4 + bob, 2.6, 2.0, 0.3); }, mat(ctx, belt, -1.7, -0.4 + bob, 2), belt, null, 0.3);
  line(ctx, [[-2.6, 0.0 + bob], [0, 0.4 + bob], [4.4, 0.0 + bob]], 0.9, '#2a2019');
  // neck, skull and tricorn
  boneS(ctx, 1.6, -9.4 + bob, 2.0, -11.2 + bob, 1.3, dk(AGED, 0.15));
  skullS(ctx, head[0], head[1], s, 0, SOUL);
  tricornS(ctx, head[0] - 0.2, head[1] - 1.5, 5.4, '#2a2622', -0.04);
  // musket levelled, near arm on the stock
  musketS(ctx, -1.2, -6.4 + bob, -0.03 + (f === 1 ? 0.015 : 0), 17.0);
  boneHand(ctx, hF[0], hF[1] - 0.2, 0.2, 0.75, dk(AGED, 0.2));
  const shN = [2.0, -8.2 + bob], hN = [2.6, -5.2 + bob];
  const eN = ik(shN[0], shN[1], hN[0], hN[1], 3.6, 3.4, 1);
  seg(ctx, shN[0], shN[1], eN[0], eN[1], 1.45, 1.2, coat, null, 0.2);
  seg(ctx, eN[0], eN[1], hN[0], hN[1], 1.2, 1.15, coat, null, 0.2);
  form(ctx, () => { ell(ctx, hN[0] - 0.4, hN[1] + 0.1, 1.2, 0.9, 0.6); }, mat(ctx, '#3a3226', hN[0], hN[1], 1.2), '#3a3226', null, 0.3);
  boneHand(ctx, hN[0] + 0.5, hN[1] - 0.2, 0.3, 0.75, AGED);
}


/* =========================== PHANTOM BUCCANEER =========================== */
function drawGhost(ctx, f) {
  const p = f / 4 * TAU, s = Math.sin(p), c = Math.cos(p);
  const fb = s * 0.7;
  fit(ctx, 1.12, 0, 14);
  const skin = '#9fb5ad', coat = '#62807a', hatC = '#3e4c49', hair = '#6f827d';
  const fade = (col, y0, y1, a0) => lin(ctx, 0, y0, 0, y1, [[0, rgba(col, a0 === undefined ? 0.95 : a0)], [0.55, rgba(col, 0.75)], [1, rgba(col, 0)]]);
  // trailing vapour (behind)
  for (let k = 0; k < 3; k++) {
    const t = spine(-1.2 + k * 1.4, 2.4 + fb, Math.PI * (0.66 - k * 0.06), 10.5 - k * 1.5, 10, 0.8 - k * 0.3, 0.7, p + k * 1.7, 3.2);
    taper(ctx, t, 5.0 - k * 0.9, 0.3);
    ctx.fillStyle = fade(dk(coat, 0.15 + k * 0.05), 2 + fb, 14, 0.9); ctx.fill();
  }
  // far arm reaching, spectral claw
  const shF = [0.0, -7.0 + fb], hF = [6.0 + c * 0.4, -5.6 + fb];
  const eF = ik(shF[0], shF[1], hF[0], hF[1], 3.8, 3.8, 1);
  seg(ctx, shF[0], shF[1], eF[0], eF[1], 1.3, 1.1, dk(coat, 0.3));
  seg(ctx, eF[0], eF[1], hF[0], hF[1], 0.75, 0.6, dk(skin, 0.3));
  ctx.beginPath();
  for (let k = 0; k < 3; k++) { ctx.moveTo(hF[0], hF[1]); ctx.quadraticCurveTo(hF[0] + 1.2, hF[1] - 0.6 + k * 0.7, hF[0] + 1.6, hF[1] + 0.2 + k * 0.8); }
  ctx.lineWidth = 0.3; ctx.strokeStyle = dk(skin, 0.3); ctx.stroke();
  // coat dissolving into mist
  seed(71);
  const hem = ragged(4.8, 7.4 + fb, -3.4, 8.4 + fb, 8, 2.2);
  const coatP = () => {
    ctx.beginPath();
    ctx.moveTo(-0.6, -8.4 + fb);
    ctx.quadraticCurveTo(2.2, -8.8 + fb, 3.6, -7.8 + fb);
    ctx.quadraticCurveTo(4.6, -3.6 + fb, 4.2, 0.4 + fb);
    ctx.quadraticCurveTo(4.6, 4.0 + fb, hem[0][0], hem[0][1]);
    for (let i = 1; i < hem.length; i++) ctx.lineTo(hem[i][0], hem[i][1]);
    ctx.quadraticCurveTo(-3.6, 2.0 + fb, -3.0, -3.6 + fb);
    ctx.quadraticCurveTo(-2.8, -7.6 + fb, -0.6, -8.4 + fb);
    ctx.closePath();
  };
  form(ctx, coatP, fade(coat, -8 + fb, 10 + fb, 0.95), coat, () => {
    ctx.fillStyle = lin(ctx, -4, 0, 5, 0, [[0, rgba(lt(coat, 0.3), 0.35)], [0.5, 'rgba(0,0,0,0)'], [1, rgba(SHADE, 0.35)]]);
    ctx.fillRect(-5, -10 + fb, 11, 20);
    seed(72);
    scratch(ctx, -3, -7 + fb, 7, 14, 12, 1.5, 3.5, dk(coat, 0.55), 0.4, 0.3);
    // shirt and sash glimpsed at the open front
    ctx.beginPath(); ctx.moveTo(3.5, -7.6 + fb); ctx.quadraticCurveTo(4.4, -3.4 + fb, 4.0, 0.6 + fb); ctx.lineTo(2.4, 0.6 + fb); ctx.quadraticCurveTo(2.8, -3.6 + fb, 2.2, -8.0 + fb); ctx.closePath();
    ctx.fillStyle = rgba(lt(skin, 0.15), 0.7); ctx.fill();
    ctx.fillStyle = rgba('#4e3a40', 0.85); ctx.fillRect(-4, -0.6 + fb, 9, 1.6);
    // cold inner light along the hem
    soft(ctx, 0.6, 6 + fb, 5, 3.2, SOUL, 0.22);
    soft(ctx, 3.6, -4 + fb, 1.6, 5, SOUL, 0.12);
  }, 0.4, 0.45);
  // head: gaunt spectral face in profile
  const hx = 2.6, hy = -10.8 + fb, S = 4.4;
  // long wet hair streaming back
  for (let k = 0; k < 4; k++) {
    const t = spine(hx - 0.3 * S, hy - 0.1 * S + k * 0.45, Math.PI * (0.78 + k * 0.03), 4.2 + k * 0.6, 7, 0.4, 0.6, p + k, 3);
    taper(ctx, t, 0.9, 0.15); ctx.fillStyle = fade(hair, hy - 1, hy + 6, 0.95); ctx.fill();
  }
  form(ctx, () => {
    ctx.beginPath();
    ctx.moveTo(hx - 0.45 * S, hy + 0.15 * S);
    ctx.bezierCurveTo(hx - 0.55 * S, hy - 0.45 * S, hx + 0.1 * S, hy - 0.62 * S, hx + 0.42 * S, hy - 0.3 * S);
    ctx.lineTo(hx + 0.5 * S, hy - 0.04 * S);
    ctx.lineTo(hx + 0.64 * S, hy + 0.22 * S);
    ctx.lineTo(hx + 0.5 * S, hy + 0.3 * S);
    ctx.lineTo(hx + 0.54 * S, hy + 0.42 * S);
    ctx.lineTo(hx + 0.42 * S, hy + 0.66 * S);
    ctx.quadraticCurveTo(hx + 0.1 * S, hy + 0.7 * S, hx - 0.1 * S, hy + 0.5 * S);
    ctx.quadraticCurveTo(hx - 0.4 * S, hy + 0.45 * S, hx - 0.45 * S, hy + 0.15 * S);
    ctx.closePath();
  }, matR(ctx, skin, hx, hy - 0.1 * S, 0.7 * S, 0.25, 0.6), skin, () => {
    soft(ctx, hx + 0.12 * S, hy + 0.28 * S, 0.26 * S, 0.18 * S, SHADE, 0.45);
    ell(ctx, hx + 0.3 * S, hy + 0.04 * S, 0.13 * S, 0.11 * S, 0.2); ctx.fillStyle = '#101716'; ctx.fill();
    line(ctx, [[hx + 0.34 * S, hy + 0.47 * S], [hx + 0.52 * S, hy + 0.44 * S]], 0.25, '#141c1b', 0.9);
    cline(ctx, [[hx + 0.14 * S, hy - 0.12 * S], [hx + 0.3 * S, hy - 0.1 * S], [hx + 0.48 * S, hy - 0.04 * S]], 0.3, dk(skin, 0.5), 0.6);
  }, 0.35, 0.5);
  ember(ctx, hx + 0.3 * S, hy + 0.05 * S, 0.24, SOUL, 2.4);
  // torn slouch hat
  form(ctx, () => { ctx.beginPath(); ctx.moveTo(hx - 0.45 * S, hy - 0.3 * S); ctx.bezierCurveTo(hx - 0.42 * S, hy - 1.0 * S, hx + 0.36 * S, hy - 1.02 * S, hx + 0.4 * S, hy - 0.36 * S); ctx.closePath(); },
    matR(ctx, hatC, hx, hy - 0.7 * S, 0.5 * S, 0.25, 0.6), hatC, null, 0.3);
  form(ctx, () => {
    ctx.beginPath();
    ctx.moveTo(hx - 1.05 * S, hy - 0.42 * S);
    ctx.quadraticCurveTo(hx - 0.2 * S, hy - 0.72 * S, hx + 1.0 * S, hy - 0.3 * S);
    ctx.quadraticCurveTo(hx + 1.15 * S, hy - 0.05 * S, hx + 0.95 * S, hy + 0.1 * S);
    ctx.lineTo(hx + 0.6 * S, hy - 0.22 * S);
    ctx.lineTo(hx + 0.45 * S, hy - 0.1 * S);
    ctx.quadraticCurveTo(hx - 0.3 * S, hy - 0.2 * S, hx - 0.95 * S, hy - 0.2 * S);
    ctx.closePath();
  }, lin(ctx, 0, hy - 0.7 * S, 0, hy - 0.1 * S, [[0, lt(hatC, 0.2)], [1, dk(hatC, 0.45)]]), hatC, null, 0.35);
  // sword arm with a corroded cutlass
  const shN = [2.4, -7.2 + fb], hN = [7.0 - c * 0.5, -3.6 + fb];
  const eN = ik(shN[0], shN[1], hN[0], hN[1], 3.8, 3.8, 1);
  seg(ctx, shN[0], shN[1], eN[0], eN[1], 1.45, 1.25, coat, null, 0.2, 0.55, 0.35);
  seg(ctx, eN[0], eN[1], hN[0], hN[1], 1.25, 1.1, coat, null, 0.2, 0.55, 0.35);
  cutlass(ctx, hN[0], hN[1], -0.55 - c * 0.08, 9.0);
  form(ctx, () => { ell(ctx, hN[0], hN[1], 0.85, 0.7, 0); }, skin, skin, null, 0.3);
}

/* ============================ DROWNED SAILOR ============================= */
function drawDrowned(ctx, f) {
  ctx.translate(0, 0.6);
  const g = gait(f), bob = g.bob * 0.5, c = g.c * 0.7;
  const G = 14.6;
  const skin = '#6ec8a8', skinD = '#44927c', bruise = '#546888', wool = '#2a4a5e', trou = '#364844', kelp = '#4ca648';
  const sway = [0, 0.3, 0, -0.3][f];
  // far arm hanging, bloated
  const shF = [-0.6 + sway, -8.0 + bob], hF = [7.4 + c * 0.6, -6.4 + bob];
  const eF = ik(shF[0], shF[1], hF[0], hF[1], 4.6, 4.4, 1);
  seg(ctx, shF[0], shF[1], eF[0], eF[1], 2.0, 1.8, dk(wool, 0.3));
  seg(ctx, eF[0], eF[1], hF[0], hF[1], 1.7, 1.5, dk(skin, 0.35));
  form(ctx, () => { ell(ctx, hF[0] + 0.5, hF[1], 1.3, 1.05, 0.2); }, dk(skin, 0.35), skin, null, 0.3);
  for (let k = 0; k < 3; k++) seg(ctx, hF[0] + 1.1, hF[1] - 0.4 + k * 0.5, hF[0] + 2.5, hF[1] - 0.2 + k * 0.7, 0.3, 0.22, dk(skin, 0.4), null, 0.2, 0.5, 0.2);
  // legs: short shuffling steps
  const leg = (hx, hy, fx, fy, far) => {
    const kn = ik(hx, hy, fx, fy, 5.4, 5.4, -1);
    const tc = far ? dk(trou, 0.3) : trou;
    seg(ctx, kn[0], kn[1], fx, fy - 0.8, 1.9, 1.6, far ? dk(skin, 0.4) : dk(skin, 0.15));
    form(ctx, () => { ctx.beginPath(); ctx.moveTo(fx - 1.6, fy - 1.6); ctx.quadraticCurveTo(fx + 1.4, fy - 2.2, fx + 2.8, fy - 0.2); ctx.lineTo(fx + 2.6, fy + 0.4); ctx.lineTo(fx - 1.8, fy + 0.4); ctx.closePath(); },
      mat(ctx, far ? dk(skinD, 0.35) : skinD, fx, fy - 1, 2.4), skinD, null, 0.3);
    seg(ctx, hx, hy, lerp(kn[0], fx, 0.3), lerp(kn[1], fy, 0.3), 2.6, 2.2, tc, () => {
      line(ctx, [[hx, hy + 1.5], [kn[0] + 0.5, kn[1]]], 0.3, dk(tc, 0.6), 0.5);
    }, 0.12, 0.55, 0.4);
  };
  leg(-1.0, 2.4 + bob, -1.0 - c * 2.2, G - 0.7 - g.liftB * 0.8, true);
  // bloated torso: swollen grey-green skin, a torn jersey clinging to the back
  const torso = () => {
    ctx.beginPath();
    ctx.moveTo(-3.8, -9.2 + bob);
    ctx.quadraticCurveTo(0.6 + sway, -10.8 + bob, 4.6, -9.0 + bob);
    ctx.bezierCurveTo(6.4, -6.6 + bob, 7.2, -2.4 + bob, 6.8, 0.6 + bob);
    ctx.bezierCurveTo(6.4, 3.6 + bob, 3.6, 4.8 + bob, 0.6, 4.6 + bob);
    ctx.lineTo(-4.4, 3.8 + bob);
    ctx.quadraticCurveTo(-5.2, -3.0 + bob, -3.8, -9.2 + bob);
    ctx.closePath();
  };
  const shirt = '#625f52';
  form(ctx, torso, mat(ctx, shirt, 0.4, -3 + bob, 9, 0.22, 0.62), shirt, () => {
    seed(81);
    // shirt torn open over the swollen gut
    const rip = [[2.0, -8.8 + bob], [4.6, -9.0 + bob], [6.4, -6.4 + bob], [7.2, -1.6 + bob], [6.6, 2.6 + bob], [4.2, 4.2 + bob], [2.6, 2.2 + bob], [3.2, -0.8 + bob], [2.2, -3.6 + bob], [2.8, -6.0 + bob]];
    path(ctx, rip); ctx.fillStyle = matR(ctx, skin, 4.6, -3.0 + bob, 5.5, 0.3, 0.55); ctx.fill();
    ctx.save(); path(ctx, rip); ctx.clip();
    for (let k = 0; k < 5; k++) soft(ctx, rr(3, 7), rr(-7, 3) + bob, rr(0.8, 1.8), rr(0.7, 1.4), k % 2 ? skinD : bruise, 0.55);
    speck(ctx, 2, -9 + bob, 6, 13, 18, skinD, 0.45, 0.15, 0.4);
    cline(ctx, [[3.4, 0.6 + bob], [5.4, 1.6 + bob], [7.0, 0.8 + bob]], 0.35, dk(skin, 0.5), 0.6);
    ctx.restore();
    path(ctx, rip); ctx.lineWidth = 0.35; ctx.strokeStyle = rgba(dk(shirt, 0.5), 0.9); ctx.stroke();
    // heavy wet folds
    cline(ctx, [[-3.8, -6 + bob], [-1.6, -4.4 + bob], [1.8, -4.8 + bob]], 0.45, dk(shirt, 0.55), 0.5);
    cline(ctx, [[-4.2, -1 + bob], [-1.6, 0.2 + bob], [2.4, 0.4 + bob]], 0.45, dk(shirt, 0.55), 0.5);
    cline(ctx, [[-3.0, -8.6 + bob], [-0.6, -7.6 + bob], [2.2, -8.2 + bob]], 0.35, lt(shirt, 0.3), 0.4);
    soft(ctx, -4.0, -2 + bob, 2.4, 6, SHADE, 0.45);
    ctx.fillStyle = lin(ctx, 0, 0 + bob, 0, 5 + bob, [[0, 'rgba(0,0,0,0)'], [1, 'rgba(10,20,24,0.4)']]); ctx.fillRect(-6, -1 + bob, 14, 7);
  }, 0.5, 0.6);
  // rope belt and barnacles on the shoulder
  cline(ctx, [[-5.2, 2.0 + bob], [0.6, 3.4 + bob], [6.0, 2.0 + bob]], 0.7, '#5c5240');
  for (let k = 0; k < 5; k++) {
    const bx = [-2.6, -1.4, -3.6, -0.4, -3.0][k], byy = [-8.6, -9.4, -7.4, -9.8, -6.0][k] + bob, r = [0.7, 0.55, 0.5, 0.45, 0.4][k];
    circ(ctx, bx, byy, r); ctx.fillStyle = mat(ctx, '#9c998a', bx, byy, r, 0.3, 0.5); ctx.fill();
    circ(ctx, bx + 0.08, byy - 0.05, r * 0.38); ctx.fillStyle = '#26282a'; ctx.fill();
  }
  leg(1.6, 3.2 + bob, 1.6 + c * 2.2, G - g.liftA * 0.8, false);
  // head: swollen, slack-jawed, hair plastered flat
  const hx = 3.4 + sway, hy = -10.8 + bob, S = 4.9;
  form(ctx, () => {
    ctx.beginPath();
    ctx.moveTo(hx - 0.5 * S, hy + 0.2 * S);
    ctx.bezierCurveTo(hx - 0.62 * S, hy - 0.5 * S, hx + 0.24 * S, hy - 0.7 * S, hx + 0.52 * S, hy - 0.16 * S);
    ctx.quadraticCurveTo(hx + 0.66 * S, hy + 0.12 * S, hx + 0.56 * S, hy + 0.36 * S);
    ctx.quadraticCurveTo(hx + 0.56 * S, hy + 0.76 * S, hx + 0.2 * S, hy + 0.76 * S);
    ctx.quadraticCurveTo(hx - 0.3 * S, hy + 0.72 * S, hx - 0.5 * S, hy + 0.2 * S);
    ctx.closePath();
  }, matR(ctx, skin, hx, hy, 0.75 * S, 0.25, 0.6), skin, () => {
    soft(ctx, hx - 0.1 * S, hy + 0.45 * S, 0.4 * S, 0.25 * S, bruise, 0.45);
    ell(ctx, hx + 0.3 * S, hy + 0.04 * S, 0.12 * S, 0.1 * S, 0.1); ctx.fillStyle = '#1b2223'; ctx.fill();
    soft(ctx, hx + 0.28 * S, hy + 0.12 * S, 0.22 * S, 0.12 * S, SHADE, 0.4);
    // slack open mouth
    ctx.beginPath(); ctx.moveTo(hx + 0.26 * S, hy + 0.47 * S); ctx.quadraticCurveTo(hx + 0.42 * S, hy + 0.43 * S, hx + 0.57 * S, hy + 0.45 * S); ctx.quadraticCurveTo(hx + 0.44 * S, hy + 0.56 * S, hx + 0.26 * S, hy + 0.47 * S); ctx.closePath(); ctx.fillStyle = '#1a1c1e'; ctx.fill();
    // thin hair plastered to the scalp
    for (let k = 0; k < 6; k++) cline(ctx, [[hx - 0.2 * S + k * 0.12 * S, hy - 0.62 * S], [hx - 0.3 * S + k * 0.1 * S, hy - 0.2 * S], [hx - 0.5 * S + k * 0.06 * S, hy + 0.25 * S]], 0.3, '#2c3330', 0.75);
    soft(ctx, hx + 0.3 * S, hy + 0.05 * S, 0.2 * S, 0.16 * S, SHADE, 0.6);
  }, 0.4, 0.6);
  ember(ctx, hx + 0.31 * S, hy + 0.05 * S, 0.2, SOUL, 2.2);
  // kelp hanging from head and shoulders
  const strand = (x, y, len, ph, w) => {
    const t = spine(x, y, Math.PI * 0.55, len, 7, 0.3, 0.6, g.p + ph, 3);
    taper(ctx, t, w, 0.3); ctx.fillStyle = mat(ctx, kelp, x, y + len / 2, len, 0.2, 0.55); ctx.fill();
  };
  strand(hx - 0.4 * S, hy - 0.3 * S, 5.2, 0, 1.1);
  strand(hx - 0.1 * S, hy - 0.5 * S, 3.2, 1.3, 0.8);
  strand(-2.6 + sway, -8.6 + bob, 6.8, 2.1, 1.3);
  strand(0.4 + sway, -9.0 + bob, 4.4, 0.7, 1.0);
  // near arm reaching forward, swollen hand
  const shN = [2.6 + sway, -7.0 + bob], hN = [9.2 - c * 0.6, -4.4 + bob];
  const eN = ik(shN[0], shN[1], hN[0], hN[1], 4.2, 4.0, 1);
  seg(ctx, shN[0], shN[1], eN[0], eN[1], 2.1, 1.8, skin, () => { soft(ctx, eN[0] - 1, eN[1] + 0.6, 1.6, 1.0, bruise, 0.55); }, 0.22, 0.6, 0.4);
  seg(ctx, shN[0] - 0.2, shN[1] - 0.2, lerp(shN[0], eN[0], 0.45), lerp(shN[1], eN[1], 0.45), 2.4, 2.2, wool, null, 0.2, 0.55, 0.4);
  seg(ctx, eN[0], eN[1], hN[0], hN[1], 1.75, 1.5, skin, () => { seed(83); speck(ctx, eN[0] - 2, eN[1] - 2, 7, 4, 10, skinD, 0.5, 0.15, 0.4); }, 0.22, 0.6, 0.4);
  form(ctx, () => { ell(ctx, hN[0] + 0.5, hN[1] + 0.2, 1.4, 1.15, 0.2); }, mat(ctx, skin, hN[0] + 0.5, hN[1], 1.5), skin, null, 0.35);
  for (let k = 0; k < 4; k++) seg(ctx, hN[0] + 1.2, hN[1] - 0.5 + k * 0.5, hN[0] + 2.8, hN[1] - 0.1 + k * 0.75 + (k === 3 ? 0.4 : 0), 0.32, 0.25, k % 2 ? dk(skin, 0.15) : skin, null, 0.2, 0.5, 0.25);
  // dripping water
  const drops = [[hN[0] + 1.0, hN[1] + 1.6], [5.6, 4.2 + bob], [-3.8, 3.6 + bob], [hx + 0.2 * S, hy + 0.9 * S]];
  for (let i = 0; i < drops.length; i++) {
    const k = (f + i) % 4, d = drops[i];
    ell(ctx, d[0], d[1] + k * 0.9, 0.22, 0.38, 0); ctx.fillStyle = 'rgba(150,180,180,' + (0.7 - k * 0.15) + ')'; ctx.fill();
  }
}

/* ================================ BRUTE BOSUN ============================== */
function chainS(ctx, pts, s, col) {
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1], ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
    ctx.save(); ctx.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2); ctx.rotate(ang);
    ell(ctx, 0, 0, s * 0.75, i % 2 ? s * 0.22 : s * 0.45);
    ctx.lineWidth = s * 0.26; ctx.strokeStyle = i % 2 ? dk(col, 0.3) : col; ctx.stroke();
    ctx.restore();
  }
}
function drawBrute(ctx, f) {
  const g = gait(f), bob = g.bob * 0.8, c = g.c;
  const G = 20.4;
  const skin = '#72a866', skinD = '#4a7644', bruise = '#5e5a7c', leather = '#6a4428', trou = '#383c48', iron = '#808a98';
  const roll = [0, 0.4, 0, -0.4][f];
  // far arm: massive, hanging fist
  const shF = [-5.2, -11.0 + bob], fF = [-4.0 + c * 2.2, 3.6 + bob];
  const eF = ik(shF[0], shF[1], fF[0], fF[1], 7.6, 7.4, 1);
  seg(ctx, shF[0], shF[1], eF[0], eF[1], 3.4, 2.9, dk(skin, 0.35));
  seg(ctx, eF[0], eF[1], fF[0], fF[1], 3.0, 2.6, dk(skin, 0.35));
  form(ctx, () => { ell(ctx, fF[0] + 0.4, fF[1] + 1.4, 3.0, 2.6, 0.3); }, matR(ctx, dk(skin, 0.35), fF[0], fF[1] + 1, 3), skin, null, 0.4);
  // legs: short, thick, heavy boots
  const leg = (hx, hy, fx, fy, far) => {
    const kn = ik(hx, hy, fx, fy, 7.0, 7.2, -1);
    const tc = far ? dk(trou, 0.35) : trou, bc = far ? dk(leather, 0.35) : leather;
    seg(ctx, hx, hy, kn[0], kn[1], 3.6, 3.0, tc, () => { line(ctx, [[hx + 1, hy + 2], [kn[0] + 1, kn[1] - 1]], 0.35, dk(tc, 0.6), 0.5); }, 0.15, 0.55, 0.45);
    seg(ctx, kn[0], kn[1], fx, fy - 2.4, 3.0, 2.6, tc, null, 0.15, 0.55, 0.45);
    form(ctx, () => {
      ctx.beginPath(); ctx.moveTo(fx - 2.8, fy - 4.6); ctx.lineTo(fx + 2.4, fy - 4.6); ctx.lineTo(fx + 2.6, fy - 2.2);
      ctx.quadraticCurveTo(fx + 5.4, fy - 2.0, fx + 5.6, fy + 0.2); ctx.lineTo(fx - 3.0, fy + 0.4); ctx.closePath();
    }, mat(ctx, bc, fx + 1, fy - 2, 4.4, 0.18, 0.6), bc, () => {
      ctx.fillStyle = rgba(lt(bc, 0.25), 0.4); ctx.fillRect(fx - 3, fy - 4.8, 5.6, 0.8);
      ctx.fillStyle = rgba(SHADE, 0.5); ctx.fillRect(fx - 3, fy - 0.4, 9, 0.8);
    }, 0.4);
  };
  leg(-2.6, 3.2 + bob, -2.6 - c * 3.6, G - 1.0 - g.liftB * 1.6, true);
  // torso: hunched barrel of dead muscle
  const torso = () => {
    ctx.beginPath();
    ctx.moveTo(-8.4, -9.0 + bob);
    ctx.bezierCurveTo(-8.0, -15.6 + bob, -1.0, -17.4 + bob, 4.2, -15.0 + bob);
    ctx.bezierCurveTo(8.6, -13.0 + bob, 10.4, -7.6 + bob, 9.6, -2.6 + bob);
    ctx.bezierCurveTo(9.6, 2.2 + bob, 7.4, 5.6 + bob, 2.6, 6.0 + bob);
    ctx.bezierCurveTo(-3.0, 6.4 + bob, -7.2, 4.0 + bob, -7.6, -0.6 + bob);
    ctx.bezierCurveTo(-8.0, -4.0 + bob, -8.8, -6.0 + bob, -8.4, -9.0 + bob);
    ctx.closePath();
  };
  form(ctx, torso, matR(ctx, skin, -0.5, -8 + bob, 13, 0.25, 0.62), skin, () => {
    seed(101);
    // mottled necrotic skin
    for (let k = 0; k < 9; k++) soft(ctx, rr(-7, 8), rr(-14, 4) + bob, rr(1.2, 2.6), rr(0.9, 1.8), k % 3 ? skinD : bruise, 0.45);
    speck(ctx, -8, -16 + bob, 18, 22, 40, dk(skin, 0.55), 0.3, 0.12, 0.35);
    // chest and gut planes
    cline(ctx, [[3.8, -10.6 + bob], [6.6, -8.4 + bob], [9.0, -8.6 + bob]], 0.5, dk(skin, 0.5), 0.5);
    cline(ctx, [[3.4, -4.6 + bob], [6.0, -2.0 + bob], [8.8, -2.4 + bob]], 0.45, dk(skin, 0.5), 0.4);
    soft(ctx, -6.4, -4 + bob, 3, 8, SHADE, 0.4);
    soft(ctx, 2.6, 5.4 + bob, 6.5, 2, SHADE, 0.4);
    // stitched wound across the belly
    line(ctx, [[1.0, -7.8 + bob], [4.4, -4.6 + bob], [8.2, -4.8 + bob]], 0.5, '#3a2a2c', 0.85);
    ctx.beginPath();
    for (let k = 0; k < 6; k++) { const t = k / 5, x = lerp(1.4, 7.8, t), y = (t < 0.47 ? lerp(-7.4, -4.6, t / 0.47) : lerp(-4.6, -4.8, (t - 0.47) / 0.53)) + bob; ctx.moveTo(x - 0.5, y - 0.6); ctx.lineTo(x + 0.5, y + 0.6); }
    ctx.lineWidth = 0.25; ctx.strokeStyle = 'rgba(30,22,20,0.8)'; ctx.stroke();
  }, 0.55, 0.65);
  // leather harness, belt and buckle
  line(ctx, [[-6.6, -13.0 + bob], [1.0, -3.0 + bob], [8.4, 2.6 + bob]], 1.7, leather);
  line(ctx, [[-6.4, -13.4 + bob], [1.2, -3.6 + bob]], 0.3, lt(leather, 0.25), 0.5);
  for (let k = 0; k < 4; k++) { circ(ctx, -4.6 + k * 2.2, -10.4 + k * 2.75 + bob, 0.32); ctx.fillStyle = '#6a6a66'; ctx.fill(); }
  form(ctx, () => { ctx.beginPath(); ctx.moveTo(-7.6, 0.4 + bob); ctx.quadraticCurveTo(1.0, 3.6 + bob, 9.8, 1.0 + bob); ctx.lineTo(9.4, 3.8 + bob); ctx.quadraticCurveTo(1.0, 6.6 + bob, -7.2, 3.4 + bob); ctx.closePath(); },
    mat(ctx, leather, 1, 2.4 + bob, 9, 0.2, 0.6), leather, () => { seed(102); scratch(ctx, -7, 0 + bob, 17, 5, 12, 0.1, 2, lt(leather, 0.3), 0.3, 0.2); }, 0.4);
  form(ctx, () => { rrect(ctx, 3.6, 1.8 + bob, 2.8, 2.6, 0.4); }, mat(ctx, iron, 5, 3 + bob, 2, 0.3, 0.5), iron, () => {
    ctx.fillStyle = '#2a2a2a'; ctx.fillRect(4.3, 2.5 + bob, 1.4, 1.2);
  }, 0.3);
  leg(2.4, 4.4 + bob, 2.4 + c * 3.6, G - g.liftA * 1.6, false);
  // head: small, sunk forward between the shoulders
  const hx = 6.4, hy = -14.0 + bob + roll * 0.3, S = 6.0;
  form(ctx, () => {
    ctx.beginPath();
    ctx.moveTo(hx - 0.5 * S, hy + 0.1 * S);
    ctx.bezierCurveTo(hx - 0.55 * S, hy - 0.55 * S, hx + 0.25 * S, hy - 0.7 * S, hx + 0.5 * S, hy - 0.2 * S);
    ctx.lineTo(hx + 0.58 * S, hy + 0.02 * S);
    ctx.lineTo(hx + 0.66 * S, hy + 0.22 * S);
    ctx.lineTo(hx + 0.56 * S, hy + 0.32 * S);
    ctx.lineTo(hx + 0.64 * S, hy + 0.6 * S);
    ctx.quadraticCurveTo(hx + 0.5 * S, hy + 0.82 * S, hx + 0.1 * S, hy + 0.78 * S);
    ctx.quadraticCurveTo(hx - 0.36 * S, hy + 0.7 * S, hx - 0.5 * S, hy + 0.1 * S);
    ctx.closePath();
  }, matR(ctx, skin, hx, hy, 0.75 * S, 0.25, 0.6), skin, () => {
    soft(ctx, hx + 0.32 * S, hy + 0.08 * S, 0.24 * S, 0.14 * S, SHADE, 0.7);
    cline(ctx, [[hx + 0.1 * S, hy - 0.08 * S], [hx + 0.34 * S, hy - 0.1 * S], [hx + 0.58 * S, hy + 0.0 * S]], 0.6, dk(skin, 0.4), 0.8);
    // underbite with broken teeth
    ctx.beginPath(); ctx.moveTo(hx + 0.3 * S, hy + 0.5 * S); ctx.lineTo(hx + 0.64 * S, hy + 0.48 * S); ctx.lineWidth = 0.45; ctx.strokeStyle = '#211a19'; ctx.stroke();
    ctx.fillStyle = '#a89a78'; ctx.fillRect(hx + 0.44 * S, hy + 0.4 * S, 0.35, 0.5); ctx.fillRect(hx + 0.56 * S, hy + 0.42 * S, 0.3, 0.4);
    soft(ctx, hx - 0.1 * S, hy + 0.5 * S, 0.35 * S, 0.2 * S, bruise, 0.5);
    line(ctx, [[hx - 0.1 * S, hy + 0.1 * S], [hx + 0.1 * S, hy + 0.35 * S]], 0.25, '#2e2424', 0.7);
  }, 0.45, 0.6);
  ember(ctx, hx + 0.33 * S, hy + 0.1 * S, 0.3, SOUL, 2.2);
  // knit bosun's cap
  form(ctx, () => { ctx.beginPath(); ctx.moveTo(hx - 0.58 * S, hy + 0.0 * S); ctx.bezierCurveTo(hx - 0.6 * S, hy - 0.78 * S, hx + 0.32 * S, hy - 0.86 * S, hx + 0.5 * S, hy - 0.22 * S); ctx.quadraticCurveTo(hx, hy - 0.32 * S, hx - 0.58 * S, hy + 0.0 * S); ctx.closePath(); },
    matR(ctx, '#4a3c34', hx - 0.1 * S, hy - 0.45 * S, 0.6 * S, 0.22, 0.6), '#4a3c34', () => {
      for (let k = 0; k < 6; k++) line(ctx, [[hx - 0.5 * S + k * 0.9, hy - 0.8 * S], [hx - 0.45 * S + k * 0.9, hy + 0.1 * S]], 0.25, '#2c2420', 0.5);
    }, 0.35);
  // traps and shoulder mass in front of the neck
  form(ctx, () => { ell(ctx, -3.2, -12.6 + bob, 5.0, 3.4, -0.25); }, matR(ctx, skin, -3.6, -13.4 + bob, 5.4, 0.28, 0.55), skin, () => {
    seed(103); speck(ctx, -8, -16 + bob, 10, 7, 16, skinD, 0.4, 0.2, 0.5);
    line(ctx, [[-6.0, -14.4 + bob], [-2.4, -12.2 + bob]], 0.35, '#3a2a2c', 0.7);
  }, 0.4, 0.5);
  // near arm: chain wrapped forearm, iron hook dragging
  const shN = [4.4, -10.6 + bob], fN = [10.2 - c * 0.8, 1.8 + bob];
  const eN = ik(shN[0], shN[1], fN[0], fN[1], 7.0, 6.8, 1);
  seg(ctx, shN[0], shN[1], eN[0], eN[1], 3.8, 3.2, skin, () => { seed(104); soft(ctx, eN[0], eN[1] - 2, 2, 1.4, bruise, 0.5); speck(ctx, shN[0] - 3, shN[1] - 2, 8, 10, 10, skinD, 0.45, 0.2, 0.5); }, 0.25, 0.6, 0.5);
  seg(ctx, eN[0], eN[1], fN[0], fN[1], 3.2, 2.7, skin, null, 0.25, 0.6, 0.5);
  // iron manacle
  const mx = lerp(eN[0], fN[0], 0.72), my = lerp(eN[1], fN[1], 0.72);
  form(ctx, () => { ell(ctx, mx, my, 3.3, 1.5, Math.atan2(fN[1] - eN[1], fN[0] - eN[0]) + Math.PI / 2); }, mat(ctx, iron, mx, my, 3, 0.3, 0.5), iron, () => {
    seed(105); speck(ctx, mx - 3, my - 3, 6, 6, 10, RUST, 0.6, 0.2, 0.5);
  }, 0.35);
  // fist
  form(ctx, () => { ell(ctx, fN[0] + 0.6, fN[1] + 1.2, 3.0, 2.6, -0.2); }, matR(ctx, skin, fN[0] + 0.4, fN[1] + 0.6, 3), skin, () => {
    for (let k = 0; k < 3; k++) line(ctx, [[fN[0] + 1.4, fN[1] - 0.2 + k * 1.1], [fN[0] + 3.2, fN[1] + 0.2 + k * 1.1]], 0.3, dk(skin, 0.5), 0.6);
  }, 0.4);
  // chain to a cargo hook
  const sw = [0.0, 0.6, 0.0, -0.6][f];
  const cp = [];
  for (let i = 0; i <= 8; i++) { const t = i / 8; cp.push([fN[0] + 2.0 + t * 3.0 + Math.sin(t * Math.PI) * 1.0 + sw * t, fN[1] + 3.2 + t * 9.6]); }
  chainS(ctx, cp, 1.5, '#55565a');
  const hk = cp[cp.length - 1];
  ctx.save(); ctx.translate(hk[0], hk[1] + 0.6); ctx.rotate(sw * 0.15);
  form(ctx, () => {
    ctx.beginPath(); ctx.moveTo(-0.6, -0.6); ctx.lineTo(0.6, -0.6); ctx.lineTo(0.7, 2.4);
    ctx.bezierCurveTo(0.8, 5.0, 4.6, 5.0, 4.4, 2.2); ctx.lineTo(5.2, 1.2); ctx.lineTo(5.0, 3.0);
    ctx.bezierCurveTo(4.6, 6.6, -0.8, 6.6, -0.7, 2.4); ctx.closePath();
  }, mat(ctx, iron, 2, 3, 3.5, 0.3, 0.55), iron, () => { seed(106); speck(ctx, -1, -1, 7, 8, 14, RUST, 0.6, 0.15, 0.45); }, 0.35);
  ctx.restore();
}


/* ================================= SIREN ================================= */
function drawSiren(ctx, f) {
  const p = f / 4 * TAU, s = Math.sin(p), c = Math.cos(p);
  const skin = '#8ee4d2', skinD = '#54a89c', hair = '#183644', scale = '#209890', belly = '#9ae0b8', fin = '#38c8d8', shawl = '#3e2c5c', orb = '#5affea';
  const bob = s * 0.5;
  // tail fin and coils on the ground, behind the body
  const tail = spine(0.6, 1.4 + bob, Math.PI * 0.44, 27, 22, 2.5, 0.2, p, 2.4);
  const tip = tail[tail.length - 1], pre = tail[tail.length - 3];
  const ta = Math.atan2(tip[1] - pre[1], tip[0] - pre[0]);
  ctx.save(); ctx.translate(tip[0], tip[1]); ctx.rotate(ta);
  form(ctx, () => {
    ctx.beginPath(); ctx.moveTo(-1.5, 0);
    ctx.quadraticCurveTo(2.2, -1.0 + s * 0.4, 5.4, -4.6 + s * 0.8); ctx.quadraticCurveTo(3.6, -0.6, 4.4, 0.2);
    ctx.quadraticCurveTo(3.8, 1.2, 5.4, 4.4 - s * 0.8); ctx.quadraticCurveTo(2.2, 1.0 - s * 0.4, -1.5, 0); ctx.closePath();
  }, mat(ctx, fin, 2, 0, 5, 0.25, 0.55), fin, () => {
    ctx.beginPath(); for (let k = -3; k <= 3; k++) { ctx.moveTo(-0.5, 0); ctx.lineTo(5.0, k * 1.35); }
    ctx.lineWidth = 0.18; ctx.strokeStyle = rgba(dk(fin, 0.6), 0.6); ctx.stroke();
  }, 0.35);
  ctx.restore();
  const ed = taper(ctx, tail, 7.6, 1.6);
  ctx.fillStyle = scale; ctx.fill();
  ctx.save(); taper(ctx, tail, 7.6, 1.6); ctx.clip();
  // lit upper side, pale belly band along the lower edge, overlapping scales
  for (let i = 1; i < tail.length; i++) {
    const a = tail[i - 1], b = tail[i], A = ed.A[i], B = ed.B[i];
    const top = A[1] < B[1] ? A : B, bot = A[1] < B[1] ? B : A;
    circ(ctx, lerp(b[0], top[0], 0.55), lerp(b[1], top[1], 0.55), 1.4 * (1 - i / tail.length * 0.6)); ctx.fillStyle = rgba(lt(scale, 0.3), 0.35); ctx.fill();
    circ(ctx, lerp(b[0], bot[0], 0.72), lerp(b[1], bot[1], 0.72), 1.5 * (1 - i / tail.length * 0.6)); ctx.fillStyle = rgba(belly, 0.75); ctx.fill();
    if (i % 1 === 0) { ctx.beginPath(); ctx.arc(b[0], b[1], 0.9 * (1 - i / tail.length * 0.5), Math.atan2(b[1] - a[1], b[0] - a[0]) - 1.6, Math.atan2(b[1] - a[1], b[0] - a[0]) + 1.6); ctx.lineWidth = 0.22; ctx.strokeStyle = rgba(dk(scale, 0.55), 0.6); ctx.stroke(); }
  }
  ctx.fillStyle = lin(ctx, 0, 10, 0, 17, [[0, 'rgba(0,0,0,0)'], [1, rgba(SHADE, 0.35)]]); ctx.fillRect(-20, 8, 40, 10);
  ctx.restore();
  taper(ctx, tail, 7.6, 1.6); rim(ctx, scale, 0.4);
  // hair falls down the back
  for (let k = 0; k < 5; k++) {
    const t = spine(1.6 - k * 0.5, -14.8 + bob + k * 0.3, Math.PI * (0.56 + k * 0.05), 9 + k * 1.2, 9, 0.35, 0.5, p + k * 0.9, 2.6);
    taper(ctx, t, 2.0, 0.3); ctx.fillStyle = mat(ctx, hair, -2, -9 + bob, 7, 0.18, 0.5); ctx.fill();
  }
  // far arm raised, summoning
  const shF = [0.0, -9.6 + bob], hF = [-1.4 + c * 0.4, -16.4 + bob];
  const eF = ik(shF[0], shF[1], hF[0], hF[1], 3.9, 3.8, 1);
  seg(ctx, shF[0], shF[1], eF[0], eF[1], 0.95, 0.8, skinD);
  seg(ctx, eF[0], eF[1], hF[0], hF[1], 0.8, 0.6, skinD);
  ctx.beginPath();
  for (let k = 0; k < 4; k++) { ctx.moveTo(hF[0], hF[1]); ctx.quadraticCurveTo(hF[0] - 0.8 + k * 0.6, hF[1] - 1.2, hF[0] - 1.2 + k * 0.9, hF[1] - 2.0 + Math.abs(k - 1.5) * 0.3); }
  ctx.lineWidth = 0.3; ctx.strokeStyle = skinD; ctx.stroke();
  soft(ctx, hF[0], hF[1] - 1.6, 1.8, 1.8, orb, 0.35 + s * 0.08);
  // gaunt torso, scales creeping up from the hips
  const torso = () => {
    ctx.beginPath();
    ctx.moveTo(-1.6, -10.4 + bob);
    ctx.quadraticCurveTo(1.6, -10.8 + bob, 3.2, -9.6 + bob);
    ctx.quadraticCurveTo(4.0, -6.0 + bob, 3.0, -3.0 + bob);
    ctx.quadraticCurveTo(3.8, 0.0 + bob, 4.0, 2.6 + bob);
    ctx.lineTo(-2.8, 2.6 + bob);
    ctx.quadraticCurveTo(-2.2, -1.6 + bob, -2.6, -4.6 + bob);
    ctx.quadraticCurveTo(-3.0, -8.6 + bob, -1.6, -10.4 + bob);
    ctx.closePath();
  };
  form(ctx, torso, mat(ctx, skin, 0.4, -4.4 + bob, 7, 0.25, 0.6), skin, () => {
    cline(ctx, [[0.8, -6.6 + bob], [2.2, -6.2 + bob], [3.4, -6.6 + bob]], 0.25, dk(skin, 0.5), 0.5);
    cline(ctx, [[0.8, -5.4 + bob], [2.2, -5.0 + bob], [3.2, -5.4 + bob]], 0.25, dk(skin, 0.5), 0.45);
    ctx.fillStyle = lin(ctx, 0, -2 + bob, 0, 2 + bob, [[0, rgba(scale, 0)], [1, rgba(scale, 1)]]); ctx.fillRect(-4, -3 + bob, 9, 6);
    seed(121);
    for (let k = 0; k < 14; k++) { const x = rr(-2.6, 3.8), y = rr(-1.4, 2.4) + bob; ctx.beginPath(); ctx.arc(x, y, 0.55, 0.2, Math.PI - 0.2); ctx.lineWidth = 0.18; ctx.strokeStyle = rgba(dk(scale, 0.5), 0.7); ctx.stroke(); }
    soft(ctx, -2.4, -4 + bob, 1.8, 5, SHADE, 0.4);
  }, 0.4);
  // tattered shawl of netting and kelp over the shoulders
  seed(122);
  const hem = ragged(3.6, -5.4 + bob, -3.0, -3.6 + bob, 7, 1.3);
  form(ctx, () => {
    ctx.beginPath(); ctx.moveTo(-2.4, -10.8 + bob); ctx.quadraticCurveTo(1.6, -11.6 + bob, 3.6, -9.4 + bob);
    for (let i = 0; i < hem.length; i++) ctx.lineTo(hem[i][0], hem[i][1]);
    ctx.quadraticCurveTo(-3.6, -7.6 + bob, -2.4, -10.8 + bob); ctx.closePath();
  }, mat(ctx, shawl, 0, -8 + bob, 6, 0.2, 0.6), shawl, () => {
    ctx.beginPath();
    for (let k = -4; k < 6; k++) { ctx.moveTo(-4 + k * 1.1, -12 + bob); ctx.lineTo(0 + k * 1.1, -3 + bob); ctx.moveTo(4 + k * 1.1, -12 + bob); ctx.lineTo(0 + k * 1.1, -3 + bob); }
    ctx.lineWidth = 0.14; ctx.strokeStyle = rgba(lt(shawl, 0.4), 0.45); ctx.stroke();
  }, 0.35);
  // shell and bone necklace
  for (let k = 0; k < 5; k++) { const x = 0.8 + k * 0.6, y = -9.2 + bob + Math.sin(k / 4 * Math.PI) * 1.2; circ(ctx, x, y, 0.32); ctx.fillStyle = k % 2 ? '#b7ad94' : '#8a8270'; ctx.fill(); }
  // head: gaunt profile, sunken eye with a cold glint
  const hx = 1.6, hy = -13.6 + bob, S = 4.2;
  form(ctx, () => {
    ctx.beginPath();
    ctx.moveTo(hx - 0.45 * S, hy + 0.1 * S);
    ctx.bezierCurveTo(hx - 0.5 * S, hy - 0.55 * S, hx + 0.2 * S, hy - 0.66 * S, hx + 0.44 * S, hy - 0.24 * S);
    ctx.lineTo(hx + 0.5 * S, hy - 0.02 * S); ctx.lineTo(hx + 0.62 * S, hy + 0.24 * S); ctx.lineTo(hx + 0.5 * S, hy + 0.3 * S);
    ctx.lineTo(hx + 0.52 * S, hy + 0.44 * S); ctx.lineTo(hx + 0.4 * S, hy + 0.64 * S);
    ctx.quadraticCurveTo(hx + 0.1 * S, hy + 0.72 * S, hx - 0.1 * S, hy + 0.52 * S);
    ctx.quadraticCurveTo(hx - 0.4 * S, hy + 0.46 * S, hx - 0.45 * S, hy + 0.1 * S);
    ctx.closePath();
  }, matR(ctx, skin, hx, hy - 0.1 * S, 0.7 * S, 0.25, 0.6), skin, () => {
    soft(ctx, hx + 0.14 * S, hy + 0.3 * S, 0.24 * S, 0.16 * S, SHADE, 0.45);
    ell(ctx, hx + 0.3 * S, hy + 0.05 * S, 0.12 * S, 0.08 * S, 0.15); ctx.fillStyle = '#121a19'; ctx.fill();
    line(ctx, [[hx + 0.36 * S, hy + 0.45 * S], [hx + 0.5 * S, hy + 0.44 * S]], 0.2, '#3a2c30', 0.8);
  }, 0.35);
  ember(ctx, hx + 0.32 * S, hy + 0.06 * S, 0.2, orb, 2.2);
  // wet hair over the crown
  form(ctx, () => {
    ctx.beginPath(); ctx.moveTo(hx - 0.6 * S, hy + 0.5 * S);
    ctx.bezierCurveTo(hx - 0.7 * S, hy - 0.6 * S, hx + 0.2 * S, hy - 0.8 * S, hx + 0.48 * S, hy - 0.26 * S);
    ctx.quadraticCurveTo(hx + 0.1 * S, hy - 0.4 * S, hx - 0.05 * S, hy - 0.05 * S);
    ctx.quadraticCurveTo(hx - 0.2 * S, hy + 0.3 * S, hx - 0.6 * S, hy + 0.5 * S); ctx.closePath();
  }, matR(ctx, hair, hx - 0.1 * S, hy - 0.4 * S, 0.6 * S, 0.3, 0.5), hair, () => {
    for (let k = 0; k < 4; k++) cline(ctx, [[hx - 0.5 * S + k * 0.6, hy - 0.5 * S], [hx - 0.4 * S + k * 0.5, hy], [hx - 0.55 * S + k * 0.4, hy + 0.4 * S]], 0.15, lt(hair, 0.3), 0.5);
  }, 0.3);
  // kelp crown strand
  const kt = spine(hx - 0.3 * S, hy - 0.5 * S, Math.PI * 0.75, 5, 6, 0.6, 0.5, p, 3);
  taper(ctx, kt, 0.9, 0.2); ctx.fillStyle = '#4a5833'; ctx.fill();
  // near arm and the driftwood staff with a bound sea-glass orb
  const sx = 6.2 + c * 0.2;
  form(ctx, () => { capsule(ctx, sx + 0.4, 13.0, sx - 0.4, -15.0 + bob, 0.45, 0.5); }, cyl(ctx, '#5a4a3a', sx, 13, sx, -15, 0.5, 0.25, 0.55), '#5a4a3a', () => {
    seed(123); scratch(ctx, sx - 1, -15 + bob, 2, 28, 10, Math.PI / 2, 2.5, '#2a221a', 0.5, 0.15);
  }, 0.3);
  ctx.beginPath(); ctx.moveTo(sx - 0.6, -15.0 + bob); ctx.quadraticCurveTo(sx - 2.0, -17.4 + bob, sx - 0.6, -18.6 + bob);
  ctx.moveTo(sx + 0.4, -15.0 + bob); ctx.quadraticCurveTo(sx + 1.8, -17.2 + bob, sx + 0.6, -18.6 + bob);
  ctx.lineWidth = 0.55; ctx.strokeStyle = '#4d4033'; ctx.stroke();
  const pr = 1.25 + s * 0.08;
  soft(ctx, sx, -16.8 + bob, pr * 1.9, pr * 1.9, orb, 0.4);
  circ(ctx, sx, -16.8 + bob, pr); ctx.fillStyle = lin(ctx, sx - pr, -18 + bob, sx + pr, -15.6 + bob, [[0, lt(orb, 0.6)], [0.5, orb], [1, '#3a9a88']]); ctx.fill();
  circ(ctx, sx - 0.3, -17.1 + bob, pr * 0.35); ctx.fillStyle = 'rgba(240,255,250,0.8)'; ctx.fill();
  const shN = [2.0, -9.2 + bob], hN = [sx - 0.2, -4.0 + bob];
  const eN = ik(shN[0], shN[1], hN[0], hN[1], 3.6, 3.6, 1);
  seg(ctx, shN[0], shN[1], eN[0], eN[1], 1.0, 0.85, skin);
  seg(ctx, eN[0], eN[1], hN[0], hN[1], 0.85, 0.7, skin);
  form(ctx, () => { ell(ctx, hN[0] + 0.2, hN[1], 0.9, 0.75, 0); }, mat(ctx, skin, hN[0], hN[1], 1), skin, null, 0.3);
}

/* ============================== MARLIN KNIGHT ============================ */
function drawSwordfish(ctx, f) {
  const g = gait(f), bob = g.bob * 0.6, c = g.c;
  const G = 17.2;
  const steel = '#565c61', tabard = '#2e384a', leather = '#3d2e24', fishTop = '#2b3a4e', fishBelly = '#8f979c', verd = '#5d7a6c';
  const lean = 1.4;
  // far arm with a verdigris buckler
  const shF = [0.2 + lean, -9.4 + bob], hF = [4.6 + lean, -3.6 + bob];
  const eF = ik(shF[0], shF[1], hF[0], hF[1], 4.6, 4.4, 1);
  seg(ctx, shF[0], shF[1], eF[0], eF[1], 1.5, 1.3, dk(steel, 0.35));
  seg(ctx, eF[0], eF[1], hF[0], hF[1], 1.3, 1.2, dk(steel, 0.35));
  // legs in plate greaves
  const leg = (hx, hy, fx, fy, far) => {
    const kn = ik(hx, hy, fx, fy, 7.2, 7.4, -1);
    const sc = far ? dk(steel, 0.35) : steel;
    seg(ctx, hx, hy, kn[0], kn[1], 2.0, 1.7, far ? dk(tabard, 0.3) : '#2a2a2c', null, 0.15, 0.55, 0.4);
    seg(ctx, kn[0], kn[1], fx, fy - 1.0, 1.7, 1.3, sc, () => { line(ctx, [[kn[0] - 1, kn[1] + 2], [fx + 1, fy - 2]], 0.3, lt(sc, 0.4), 0.5); }, 0.3, 0.55, 0.35);
    form(ctx, () => { circ(ctx, kn[0], kn[1], 1.6); }, matR(ctx, sc, kn[0], kn[1], 1.6, 0.35, 0.55), sc, null, 0.3);
    form(ctx, () => { ctx.beginPath(); ctx.moveTo(fx - 1.6, fy - 2.0); ctx.lineTo(fx + 1.2, fy - 2.0); ctx.quadraticCurveTo(fx + 3.4, fy - 1.0, fx + 3.6, fy + 0.3); ctx.lineTo(fx - 1.8, fy + 0.3); ctx.closePath(); },
      mat(ctx, sc, fx, fy - 1, 2.6, 0.3, 0.55), sc, null, 0.3);
  };
  leg(-0.6, 0.6 + bob, -0.6 - c * 4.0, G - 0.7 - g.liftB * 1.6, true);
  // body: breastplate over a torn tabard
  seed(141);
  const hem = ragged(5.2, 5.6 + bob, -2.6, 4.8 + bob, 6, 1.0);
  form(ctx, () => {
    ctx.beginPath(); ctx.moveTo(-2.4, -1.0 + bob); ctx.lineTo(4.8, -1.0 + bob);
    for (let i = 0; i < hem.length; i++) ctx.lineTo(hem[i][0], hem[i][1]);
    ctx.closePath();
  }, mat(ctx, tabard, 1.2, 2 + bob, 5, 0.18, 0.6), tabard, () => { seed(142); scratch(ctx, -3, -1 + bob, 9, 7, 8, 1.5, 2.5, dk(tabard, 0.6), 0.5, 0.25); }, 0.4);
  leg(1.6, 1.4 + bob, 1.6 + c * 4.0, G - g.liftA * 1.6, false);
  const chest = () => {
    ctx.beginPath();
    ctx.moveTo(-1.6 + lean, -11.0 + bob);
    ctx.quadraticCurveTo(3.2 + lean, -11.6 + bob, 5.0 + lean, -9.0 + bob);
    ctx.quadraticCurveTo(6.2 + lean, -5.4 + bob, 4.4 + lean * 0.5, -0.6 + bob);
    ctx.lineTo(-2.6, 0.0 + bob);
    ctx.quadraticCurveTo(-3.6, -6.0 + bob, -1.6 + lean, -11.0 + bob);
    ctx.closePath();
  };
  form(ctx, chest, matR(ctx, steel, 1.2 + lean, -7 + bob, 8, 0.38, 0.62), steel, () => {
    seed(143);
    soft(ctx, 3.0 + lean, -7.0 + bob, 3.6, 2.2, verd, 0.4);
    soft(ctx, -1.6, -2 + bob, 2.4, 3, verd, 0.35);
    speck(ctx, -3, -11 + bob, 10, 11, 18, RUST, 0.5, 0.12, 0.35);
    scratch(ctx, -2, -10 + bob, 8, 9, 8, 0.6, 1.8, lt(steel, 0.5), 0.4, 0.15);
    // plate lames and a central ridge
    for (let k = 0; k < 3; k++) cline(ctx, [[-2.8, -3.6 + k * 1.4 + bob], [1.2, -3.0 + k * 1.4 + bob], [5.2, -3.6 + k * 1.2 + bob]], 0.3, dk(steel, 0.6), 0.7);
    cline(ctx, [[2.4 + lean, -10.8 + bob], [4.0 + lean, -7.0 + bob], [3.6 + lean, -4.0 + bob]], 0.35, lt(steel, 0.45), 0.6);
  }, 0.45, 0.7);
  line(ctx, [[-2.6, -0.2 + bob], [1.0, 0.4 + bob], [4.8, -0.4 + bob]], 1.0, leather);
  // marlin head: countershaded, sail fin raised like a crest
  const hx = 4.6 + lean, hy = -13.0 + bob;
  const sail = () => {
    ctx.beginPath();
    ctx.moveTo(hx - 3.6, hy + 2.4);
    ctx.quadraticCurveTo(hx - 4.6, hy - 4.6, hx - 1.6, hy - 6.8 + c * 0.2);
    ctx.quadraticCurveTo(hx + 0.4, hy - 6.4, hx + 1.4, hy - 2.4);
    ctx.lineTo(hx + 0.4, hy - 0.6);
    ctx.closePath();
  };
  form(ctx, sail, lin(ctx, hx, hy - 7, hx, hy + 2, [[0, lt('#3a4d66', 0.15)], [1, dk('#3a4d66', 0.5)]]), '#3a4d66', () => {
    ctx.beginPath(); for (let k = 0; k < 6; k++) { ctx.moveTo(hx - 3.0 + k * 0.7, hy + 1.2); ctx.lineTo(hx - 3.8 + k * 1.0, hy - 6.6 + Math.abs(k - 2.4) * 0.6); }
    ctx.lineWidth = 0.22; ctx.strokeStyle = rgba('#141c26', 0.7); ctx.stroke();
    speck(ctx, hx - 4, hy - 6, 5, 6, 10, '#7a8aa8', 0.35, 0.12, 0.3);
  }, 0.35);
  // the bill (sword), slightly raised
  const bx0 = hx + 3.0, by0 = hy + 0.6, bx1 = hx + 15.6, by1 = hy - 1.0 + c * 0.25;
  form(ctx, () => { ctx.beginPath(); ctx.moveTo(bx0, by0 - 0.8); ctx.lineTo(bx1, by1); ctx.lineTo(bx0, by0 + 0.6); ctx.closePath(); },
    lin(ctx, 0, by0 - 1, 0, by0 + 1, [[0, '#5a6470'], [0.5, '#3a4250'], [1, '#22262e']]), '#3a4250', () => {
      line(ctx, [[bx0, by0 - 0.5], [bx1 - 0.6, by1 - 0.05]], 0.15, '#9aa4ae', 0.6);
    }, 0.25);
  // head
  form(ctx, () => {
    ctx.beginPath();
    ctx.moveTo(hx - 3.2, hy + 2.8);
    ctx.bezierCurveTo(hx - 3.4, hy - 1.4, hx - 0.6, hy - 2.6, hx + 1.6, hy - 1.6);
    ctx.quadraticCurveTo(hx + 3.0, hy - 0.8, hx + 3.6, hy + 0.2);
    ctx.quadraticCurveTo(hx + 3.0, hy + 1.6, hx + 1.4, hy + 2.6);
    ctx.quadraticCurveTo(hx - 1.0, hy + 4.0, hx - 3.2, hy + 2.8);
    ctx.closePath();
  }, lin(ctx, 0, hy - 2.6, 0, hy + 3.8, [[0, lt(fishTop, 0.1)], [0.45, fishTop], [0.62, mix(fishTop, fishBelly, 0.6)], [1, dk(fishBelly, 0.25)]]), fishTop, () => {
    // faded vertical bars and gill plate
    ctx.beginPath(); for (let k = 0; k < 4; k++) { ctx.moveTo(hx - 2.6 + k * 0.9, hy - 1.4); ctx.lineTo(hx - 2.8 + k * 0.9, hy + 1.0); }
    ctx.lineWidth = 0.35; ctx.strokeStyle = rgba('#6a7898', 0.4); ctx.stroke();
    cline(ctx, [[hx - 0.6, hy - 1.0], [hx - 0.2, hy + 1.0], [hx - 1.0, hy + 2.8]], 0.35, dk(fishTop, 0.6), 0.7);
    line(ctx, [[hx + 1.4, hy + 1.6], [hx + 3.2, hy + 0.7]], 0.3, '#141a22', 0.8);
  }, 0.4, 0.6);
  // round, flat fish eye
  circ(ctx, hx + 1.0, hy - 0.4, 0.85); ctx.fillStyle = '#b8b098'; ctx.fill();
  circ(ctx, hx + 1.1, hy - 0.35, 0.55); ctx.fillStyle = '#0e0f12'; ctx.fill();
  circ(ctx, hx + 0.82, hy - 0.62, 0.18); ctx.fillStyle = 'rgba(235,235,225,0.8)'; ctx.fill();
  // gorget and pauldron
  form(ctx, () => { ell(ctx, hx - 2.2, hy + 3.0, 3.0, 1.4, -0.15); }, mat(ctx, steel, hx - 2.2, hy + 3, 3, 0.35, 0.55), steel, null, 0.35);
  form(ctx, () => { ctx.beginPath(); ctx.moveTo(-2.4 + lean, -10.4 + bob); ctx.bezierCurveTo(-1.6 + lean, -13.4 + bob, 4.2 + lean, -12.6 + bob, 4.4 + lean, -9.0 + bob); ctx.quadraticCurveTo(1.2 + lean, -7.4 + bob, -2.4 + lean, -10.4 + bob); ctx.closePath(); },
    matR(ctx, steel, 0.8 + lean, -11 + bob, 4, 0.4, 0.6), steel, () => {
      soft(ctx, 2.4 + lean, -10 + bob, 2.4, 1.2, verd, 0.45);
      cline(ctx, [[-1.8 + lean, -10.2 + bob], [1.0 + lean, -9.0 + bob], [4.0 + lean, -9.4 + bob]], 0.3, dk(steel, 0.6), 0.6);
    }, 0.4);
  // buckler on the far arm, carried before the chest
  const bkx = hF[0] + 0.6, bky = hF[1] - 0.6;
  form(ctx, () => { ell(ctx, bkx, bky, 2.4, 3.2, 0.15); }, matR(ctx, '#6e5a3a', bkx, bky, 3.2, 0.3, 0.6), '#6e5a3a', () => {
    soft(ctx, bkx + 0.6, bky + 0.8, 2.2, 2.6, verd, 0.6);
    ell(ctx, bkx, bky, 1.6, 2.2, 0.15); ctx.lineWidth = 0.3; ctx.strokeStyle = rgba('#2a2418', 0.6); ctx.stroke();
    circ(ctx, bkx - 0.1, bky - 0.2, 0.7); ctx.fillStyle = mat(ctx, '#8a7a56', bkx, bky, 0.8, 0.4, 0.5); ctx.fill();
  }, 0.4, 0.7);
  // near arm drawn back, gauntleted fist
  const shN = [2.6 + lean, -9.0 + bob], hN = [0.8 - c * 1.6, -1.4 + bob];
  const eN = ik(shN[0], shN[1], hN[0], hN[1], 4.6, 4.4, -1);
  seg(ctx, shN[0], shN[1], eN[0], eN[1], 1.6, 1.4, steel, null, 0.35, 0.6, 0.35);
  seg(ctx, eN[0], eN[1], hN[0], hN[1], 1.45, 1.35, steel, null, 0.35, 0.6, 0.35);
  form(ctx, () => { ell(ctx, hN[0], hN[1] + 0.5, 1.3, 1.2, 0); }, matR(ctx, steel, hN[0], hN[1] + 0.4, 1.4, 0.35, 0.55), steel, null, 0.3);
}

/* ============================ KRAKEN CULTIST ============================= */
function drawCultist(ctx, f) {
  const p = f / 4 * TAU, s = Math.sin(p), c = Math.cos(p);
  const robe = '#46303e', robeD = '#2c1f29', stole = '#7c6e58', flesh = '#7d7480', tent = '#5b4a5c', glow = '#c27ae8';
  const bob = s * 0.4;
  // tentacles slithering out beneath the robe (behind the hem)
  for (let k = 0; k < 4; k++) {
    const t = spine(-2.2 + k * 1.9, 9.6, Math.PI * (k < 2 ? 0.86 : 0.18) + (k % 2 ? 0.3 : -0.25), 4.6 + (k % 2) * 1.2, 7, (k < 2 ? 1 : -1) * 1.2, 0.6, p + k * 1.4, 3.2);
    const ed = taper(ctx, t, 1.6, 0.25);
    ctx.fillStyle = mat(ctx, k % 2 ? dk(tent, 0.2) : tent, t[3][0], t[3][1], 3, 0.2, 0.5); ctx.fill();
    for (let i = 2; i < t.length - 1; i += 2) { circ(ctx, lerp(t[i][0], ed.B[i][0], 0.5), lerp(t[i][1], ed.B[i][1], 0.5), 0.22); ctx.fillStyle = '#a8949e'; ctx.fill(); }
  }
  // far hand clutching the staff
  const sx = 7.0, top = -17.6 + bob;
  // robe: long, sodden, frayed
  seed(161);
  const hem = ragged(6.4, 11.8 + bob * 0.3, -5.6, 11.6 + bob * 0.3, 10, 1.1);
  const robeP = () => {
    ctx.beginPath();
    ctx.moveTo(-1.6, -12.2 + bob);
    ctx.quadraticCurveTo(2.6, -12.6 + bob, 4.0, -9.2 + bob);
    ctx.quadraticCurveTo(5.4, -2.0 + bob, 6.6 + c * 0.3, 11.6);
    for (let i = 0; i < hem.length; i++) ctx.lineTo(hem[i][0], hem[i][1]);
    ctx.quadraticCurveTo(-5.6 - c * 0.3, 0.0 + bob, -3.6, -9.0 + bob);
    ctx.quadraticCurveTo(-3.0, -11.6 + bob, -1.6, -12.2 + bob);
    ctx.closePath();
  };
  form(ctx, robeP, mat(ctx, robe, 0, -2 + bob, 12, 0.22, 0.62), robe, () => {
    seed(162);
    // deep vertical folds
    for (let k = 0; k < 6; k++) {
      const x = -4.6 + k * 2.0;
      cline(ctx, [[x + 1.2, -8 + bob], [x + 0.4, 2 + bob], [x - 0.2 + c * 0.2, 12]], 0.9, dk(robe, 0.5), 0.45);
      cline(ctx, [[x + 1.8, -7 + bob], [x + 1.1, 2 + bob], [x + 0.6 + c * 0.2, 12]], 0.4, lt(robe, 0.25), 0.25);
    }
    scratch(ctx, -6, -10 + bob, 13, 22, 20, 1.5, 3, dk(robe, 0.6), 0.35, 0.2);
    // sodden, darker hem with salt stains
    ctx.fillStyle = lin(ctx, 0, 5, 0, 12, [[0, 'rgba(0,0,0,0)'], [1, rgba(SHADE, 0.5)]]); ctx.fillRect(-7, 4, 15, 9);
    speck(ctx, -6, 8, 13, 4, 16, '#8a8478', 0.25, 0.15, 0.4);
    soft(ctx, -4.2, -2 + bob, 2.6, 9, SHADE, 0.35);
  }, 0.5, 0.7);
  // rope belt with a carved idol
  cline(ctx, [[-4.4, -1.6 + bob], [0.6, -0.6 + bob], [5.4, -1.8 + bob]], 0.6, '#5a4e3c');
  line(ctx, [[3.2, -1.0 + bob], [3.0, 2.2 + bob]], 0.3, '#5a4e3c');
  form(ctx, () => { ell(ctx, 3.0, 3.2 + bob, 0.9, 1.2, 0); }, mat(ctx, '#6e6a58', 3, 3.2 + bob, 1.2), '#6e6a58', () => {
    line(ctx, [[2.6, 3.8 + bob], [2.4, 4.6 + bob]], 0.25, '#3a362c'); line(ctx, [[3.4, 3.8 + bob], [3.6, 4.6 + bob]], 0.25, '#3a362c');
  }, 0.25);
  // faded stole with stitched sigils
  form(ctx, () => { ctx.beginPath(); ctx.moveTo(1.4, -11.6 + bob); ctx.lineTo(3.4, -11.0 + bob); ctx.quadraticCurveTo(4.6, -4 + bob, 4.2, 4.6 + bob); ctx.lineTo(3.0, 5.4 + bob); ctx.lineTo(2.2, 4.4 + bob); ctx.quadraticCurveTo(2.6, -4 + bob, 1.4, -11.6 + bob); ctx.closePath(); },
    mat(ctx, stole, 2.8, -3 + bob, 6, 0.2, 0.6), stole, () => {
      for (let k = 0; k < 4; k++) { const y = -8 + k * 3 + bob; ctx.beginPath(); ctx.arc(3.2, y, 0.5, 0.3, Math.PI * 1.7); ctx.lineWidth = 0.2; ctx.strokeStyle = rgba('#3a2a33', 0.8); ctx.stroke(); }
    }, 0.3);
  // hood with a void for a face
  const hx = 1.6, hy = -13.2 + bob;
  form(ctx, () => {
    ctx.beginPath();
    ctx.moveTo(hx - 3.6, hy + 3.4);
    ctx.bezierCurveTo(hx - 4.4, hy - 2.0, hx - 1.2, hy - 4.6, hx + 1.8, hy - 3.6);
    ctx.quadraticCurveTo(hx + 4.2, hy - 2.4, hx + 4.0, hy + 1.6);
    ctx.quadraticCurveTo(hx + 3.0, hy + 3.4, hx + 1.0, hy + 3.8);
    ctx.closePath();
  }, matR(ctx, robe, hx - 0.6, hy - 1.2, 4.6, 0.25, 0.62), robe, () => {
    ctx.beginPath(); ctx.moveTo(hx + 0.8, hy - 2.4); ctx.quadraticCurveTo(hx + 4.2, hy - 1.4, hx + 3.6, hy + 2.4); ctx.quadraticCurveTo(hx + 1.6, hy + 3.0, hx + 0.6, hy + 1.6); ctx.closePath();
    ctx.fillStyle = '#0d0a0e'; ctx.fill();
    cline(ctx, [[hx - 3.0, hy + 1.0], [hx - 1.6, hy - 2.6], [hx + 1.0, hy - 3.2]], 0.4, lt(robe, 0.25), 0.4);
  }, 0.45, 0.7);
  ember(ctx, hx + 2.5, hy + 0.0, 0.24, glow, 2.6);
  ember(ctx, hx + 3.4, hy + 0.2, 0.2, glow, 2.4);
  // staff: black driftwood crowned with a cephalopod skull and a violet light
  form(ctx, () => { capsule(ctx, sx + 0.3, 13.0, sx - 0.3, top + 2.0, 0.42, 0.48); }, cyl(ctx, '#3a2e28', sx, 13, sx, top, 0.5, 0.2, 0.55), '#3a2e28', null, 0.3);
  const ox = sx - 0.2, oy = top + 0.6, pr = 1.15 + s * 0.08;
  soft(ctx, ox, oy, pr * 2.0, pr * 2.0, glow, 0.38);
  circ(ctx, ox, oy, pr); ctx.fillStyle = lin(ctx, ox - pr, oy - pr, ox + pr, oy + pr, [[0, lt(glow, 0.6)], [0.5, glow], [1, '#6a3a8a']]); ctx.fill();
  for (let k = 0; k < 4; k++) {
    const a = -Math.PI / 2 + (k - 1.5) * 0.7;
    const t = spine(ox + Math.cos(a) * 0.4, oy + 1.6, a + Math.PI, 2.8, 5, (k < 2 ? -1 : 1) * 1.6, 0.3, p + k, 3);
    taper(ctx, t, 0.7, 0.15); ctx.fillStyle = '#4d3e44'; ctx.fill();
  }
  // hands: pale, long-fingered
  const hand = (x, y, col) => {
    form(ctx, () => { ell(ctx, x, y, 0.95, 0.75, 0.3); }, mat(ctx, col, x, y, 1), col, null, 0.3);
    ctx.beginPath(); for (let k = 0; k < 3; k++) { ctx.moveTo(x + 0.4, y - 0.4 + k * 0.4); ctx.quadraticCurveTo(x + 1.3, y - 0.6 + k * 0.5, x + 1.2, y + 0.2 + k * 0.5); }
    ctx.lineWidth = 0.25; ctx.strokeStyle = col; ctx.stroke();
  };
  // wide sleeve of the near arm
  const shN = [2.4, -10.0 + bob];
  form(ctx, () => { ctx.beginPath(); ctx.moveTo(shN[0] - 1.6, shN[1] - 0.6); ctx.quadraticCurveTo(shN[0] + 2.4, shN[1] - 1.6, sx - 0.4, -6.4 + bob); ctx.lineTo(sx - 0.6, -3.4 + bob); ctx.quadraticCurveTo(shN[0] + 1.4, -4.4 + bob, shN[0] - 1.2, shN[1] + 3.6); ctx.closePath(); },
    mat(ctx, robe, shN[0] + 2, shN[1] + 1, 5, 0.25, 0.6), robe, () => { cline(ctx, [[shN[0] - 0.6, shN[1] + 1], [shN[0] + 2.4, -6.4 + bob], [sx - 0.6, -5 + bob]], 0.5, dk(robe, 0.5), 0.6); }, 0.45);
  hand(sx - 0.2, -5.0 + bob, flesh);
  hand(sx - 0.4, -8.8 + bob, dk(flesh, 0.25));
}


/* ================================ FLYERS ================================= */
// wing in a 3/4 top-down view: path drawn with x = chord (forward), y = span;
// dir -1 far wing, +1 near wing; th = elevation (+ up)
function wingT(ctx, x, y, dir, th, build) {
  const m = dir * 0.62 * Math.cos(th) - Math.sin(th);
  ctx.save(); ctx.translate(x, y); ctx.transform(1, 0, -0.18, m, 0, 0);
  build(m);
  ctx.restore();
}
// feathered wing as one silhouette: x = chord (+ forward), y = span (0..L)
function featherWing(ctx, L, P, m, tatter) {
  const C = L * 0.3;
  const te = [[-0.4, L], [-1.1, L * 0.93], [-0.85, L * 0.88], [-1.7, L * 0.82], [-1.45, L * 0.77], [-2.3, L * 0.7], [-2.1, L * 0.64],
    [-C * 0.95, L * 0.55], [-C * 0.8, L * 0.5], [-C * 1.02, L * 0.42], [-C * 0.86, L * 0.37], [-C * 1.05, L * 0.28], [-C * 0.9, L * 0.22], [-C * 0.95, L * 0.1], [-C * 0.7, 0.2]];
  if (tatter) { te[4][0] += 0.9; te[4][1] += 0.4; te[9][0] += 1.1; te[12][0] += 0.8; }
  const wing = () => {
    ctx.beginPath();
    ctx.moveTo(0.9, -0.4);
    ctx.quadraticCurveTo(2.2, L * 0.3, 1.5, L * 0.55);
    ctx.quadraticCurveTo(0.8, L * 0.8, -0.4, L);
    for (let i = 1; i < te.length; i++) ctx.lineTo(te[i][0], te[i][1]);
    ctx.closePath();
  };
  form(ctx, wing, lin(ctx, 2, 0, -C, 0, [[0, lt(P.cov, 0.2)], [0.35, P.cov], [0.6, P.flight], [1, dk(P.flight, 0.35)]]), P.cov, () => {
    // dark primaries toward the tip
    ctx.fillStyle = lin(ctx, 0, L * 0.55, 0, L * 0.85, [[0, rgba(P.tip, 0)], [1, rgba(P.tip, 1)]]); ctx.fillRect(-C - 1, L * 0.5, C + 4, L * 0.6);
    if (P.band) { ctx.fillStyle = rgba(P.band, 0.85); ctx.beginPath(); ctx.moveTo(1.4, 0); ctx.quadraticCurveTo(1.0, L * 0.3, 0.6, L * 0.6); ctx.lineTo(-0.6, L * 0.58); ctx.quadraticCurveTo(-0.2, L * 0.3, 0.0, 0); ctx.closePath(); ctx.fill(); }
    // feather separations
    ctx.beginPath();
    for (let i = 1; i < te.length - 1; i += 2) { const q = te[i]; ctx.moveTo(q[0] * 0.25 + 0.6, q[1] * 0.92); ctx.lineTo(q[0], q[1]); }
    ctx.lineWidth = 0.22; ctx.strokeStyle = rgba(dk(P.flight, 0.6), 0.6); ctx.stroke();
    // covert rows
    for (let k = 0; k < 2; k++) cline(ctx, [[1.4 - k * 0.5, L * 0.05], [0.6 - k * 0.6, L * 0.3], [0.2 - k * 0.7, L * 0.56]], 0.28, dk(P.cov, 0.45), 0.5);
    if (P.rot) { soft(ctx, -0.4, L * 0.3, 1.4, 2.2, P.rot, 0.8); }
    if (P.bones) { line(ctx, [[0.9, 0.2], [1.3, L * 0.3], [0.7, L * 0.55]], 0.5, AGED); line(ctx, [[0.7, L * 0.55], [-0.2, L * 0.8]], 0.35, AGED, 0.9); }
    if (P.glow) { ctx.fillStyle = lin(ctx, 0, 0, -C, 0, [[0, rgba(P.glow, 0)], [1, rgba(P.glow, 0.85)]]); ctx.fillRect(-C - 1, 0, C + 3, L + 1); }
  }, 0.35);
}
function drawGull(ctx, f) {
  const th = [0.95, 0.15, -0.6, 0.15][f], lift = [-1.0, 0, 0.8, 0][f];
  const P = { cov: '#7f817e', flight: '#6c6e6c', tip: '#1e1e20', seed: 31, bones: true, rot: '#3e3a30' };
  const white = '#bcb8ac', by = -1.0 + lift;
  // far wing
  wingT(ctx, -0.6, by - 0.8, -1, th, (m) => featherWing(ctx, 13.0, { cov: dk(P.cov, 0.15), flight: dk(P.flight, 0.15), tip: P.tip, seed: 32 }, m, true));
  // tail fan
  form(ctx, () => { ctx.beginPath(); ctx.moveTo(-5.4, by - 0.6); ctx.lineTo(-10.4, by - 1.8); ctx.lineTo(-10.8, by + 0.4); ctx.lineTo(-10.0, by + 1.8); ctx.lineTo(-5.2, by + 1.2); ctx.closePath(); },
    mat(ctx, white, -8, by, 3, 0.2, 0.55), white, () => { ctx.fillStyle = rgba('#2a2a2a', 0.8); ctx.fillRect(-11, by - 2, 1.4, 4); }, 0.35);
  // body: grubby white, rotten flank with bare ribs
  const bodyP = () => {
    ctx.beginPath();
    ctx.moveTo(-6.4, by + 0.2);
    ctx.bezierCurveTo(-4.4, by - 2.8, 2.6, by - 3.2, 5.0, by - 1.4);
    ctx.quadraticCurveTo(6.0, by + 0.4, 4.6, by + 1.8);
    ctx.bezierCurveTo(2.0, by + 3.4, -4.6, by + 2.8, -6.4, by + 0.2);
    ctx.closePath();
  };
  form(ctx, bodyP, matR(ctx, white, -0.4, by - 1.2, 6.4, 0.2, 0.6), white, () => {
    soft(ctx, -1.6, by - 1.6, 3.6, 1.4, '#7f817e', 0.8);
    ell(ctx, -0.6, by + 1.2, 2.4, 1.2, 0); ctx.fillStyle = '#2a2420'; ctx.fill();
    for (let k = 0; k < 4; k++) cline(ctx, [[-2.6 + k * 1.1, by + 0.4], [-2.2 + k * 1.1, by + 1.4], [-2.5 + k * 1.1, by + 2.2]], 0.32, AGED, 0.95);
    seed(33); speck(ctx, -6, by - 3, 11, 6, 14, '#6a6450', 0.35, 0.15, 0.4);
  }, 0.4);
  // head: half skull, hooked beak, ember eye
  const hx = 5.6, hy = by - 1.0;
  form(ctx, () => { ctx.beginPath(); ctx.moveTo(hx - 1.8, hy + 1.6); ctx.bezierCurveTo(hx - 2.2, hy - 1.6, hx + 1.4, hy - 2.2, hx + 2.2, hy - 0.2); ctx.quadraticCurveTo(hx + 2.2, hy + 1.4, hx + 0.4, hy + 1.8); ctx.closePath(); },
    matR(ctx, white, hx, hy - 0.4, 2.4, 0.2, 0.55), white, () => {
      ctx.beginPath(); ctx.moveTo(hx - 0.2, hy - 1.8); ctx.quadraticCurveTo(hx + 2.6, hy - 1.4, hx + 2.4, hy + 0.6); ctx.lineTo(hx + 0.2, hy + 1.0); ctx.closePath(); ctx.fillStyle = AGED; ctx.fill();
      ell(ctx, hx + 0.9, hy - 0.4, 0.62, 0.55, 0); ctx.fillStyle = '#16120e'; ctx.fill();
    }, 0.35);
  ember(ctx, hx + 0.95, hy - 0.35, 0.22, SOUL, 2.4);
  form(ctx, () => { ctx.beginPath(); ctx.moveTo(hx + 1.8, hy - 0.4); ctx.lineTo(hx + 5.0, hy + 0.0); ctx.quadraticCurveTo(hx + 5.4, hy + 0.5, hx + 4.8, hy + 0.9); ctx.lineTo(hx + 1.8, hy + 0.8); ctx.closePath(); },
    lin(ctx, 0, hy - 0.4, 0, hy + 0.9, [[0, '#a49a6a'], [1, '#5a5236']]), '#8a8058', () => { circ(ctx, hx + 4.2, hy + 0.6, 0.35); ctx.fillStyle = '#6a2a22'; ctx.fill(); }, 0.3);
  // near wing in front
  wingT(ctx, 0.4, by + 0.6, 1, th, (m) => featherWing(ctx, 13.0, P, m, true));
}
function drawParrot(ctx, f) {
  const th = [0.95, 0.15, -0.6, 0.15][f], lift = [-0.8, 0, 0.7, 0][f];
  const red = '#8f2e24', P = { cov: '#8f2e24', flight: '#34507a', tip: '#2a3d5e', band: '#a8883a', seed: 41 };
  const by = -1.6 + lift;
  wingT(ctx, -0.6, by - 0.6, -1, th, (m) => featherWing(ctx, 10.6, { cov: dk(P.cov, 0.18), flight: dk(P.flight, 0.15), tip: P.tip, band: dk(P.band, 0.2), seed: 42 }, m, false));
  // long graduated tail
  for (let k = 0; k < 3; k++) {
    const t = spine(-4.0, by + 0.8 + k * 0.3, Math.PI * (1.04 - k * 0.03), 8.0 - k * 0.8, 6, -0.15, 0.15, f, 2);
    taper(ctx, t, 1.6, 0.4); ctx.fillStyle = mat(ctx, k === 1 ? '#3a5680' : red, -8, by, 4, 0.2, 0.55); ctx.fill();
  }
  const bodyP = () => {
    ctx.beginPath();
    ctx.moveTo(-5.0, by + 0.8);
    ctx.bezierCurveTo(-3.4, by - 2.6, 2.0, by - 3.0, 4.0, by - 1.4);
    ctx.quadraticCurveTo(4.8, by + 0.6, 3.6, by + 2.0);
    ctx.bezierCurveTo(1.4, by + 3.4, -3.6, by + 3.0, -5.0, by + 0.8);
    ctx.closePath();
  };
  form(ctx, bodyP, matR(ctx, red, -0.4, by - 1.0, 5.4, 0.2, 0.6), red, () => {
    seed(43); scratch(ctx, -5, by - 2.6, 9, 5, 18, Math.PI, 1.0, dk(red, 0.5), 0.4, 0.2);
  }, 0.4);
  // head with pale bare face and heavy beak
  const hx = 4.4, hy = by - 1.4;
  form(ctx, () => { circ(ctx, hx, hy, 2.0); }, matR(ctx, red, hx, hy, 2.0, 0.2, 0.55), red, () => {
    ell(ctx, hx + 0.8, hy + 0.3, 1.1, 1.0, 0); ctx.fillStyle = '#c4baa8'; ctx.fill();
    ctx.beginPath(); for (let k = 0; k < 3; k++) { ctx.moveTo(hx + 0.2, hy - 0.1 + k * 0.4); ctx.lineTo(hx + 1.4, hy + k * 0.4); } ctx.lineWidth = 0.12; ctx.strokeStyle = 'rgba(60,30,30,0.6)'; ctx.stroke();
  }, 0.35);
  circ(ctx, hx + 0.6, hy - 0.4, 0.42); ctx.fillStyle = '#d8ceb0'; ctx.fill();
  circ(ctx, hx + 0.66, hy - 0.38, 0.22); ctx.fillStyle = '#121010'; ctx.fill();
  form(ctx, () => { ctx.beginPath(); ctx.moveTo(hx + 1.4, hy - 0.8); ctx.quadraticCurveTo(hx + 3.4, hy - 1.0, hx + 3.4, hy + 1.0); ctx.quadraticCurveTo(hx + 3.0, hy + 1.8, hx + 2.6, hy + 1.6); ctx.quadraticCurveTo(hx + 2.6, hy + 0.4, hx + 1.6, hy + 0.6); ctx.closePath(); },
    lin(ctx, hx + 1.4, hy - 1, hx + 3.4, hy + 1.6, [[0, '#cfc4ac'], [1, '#7a7260']]), '#b0a68e', null, 0.3);
  form(ctx, () => { ctx.beginPath(); ctx.moveTo(hx + 1.6, hy + 0.6); ctx.quadraticCurveTo(hx + 2.4, hy + 0.6, hx + 2.5, hy + 1.6); ctx.quadraticCurveTo(hx + 1.8, hy + 1.8, hx + 1.4, hy + 1.2); ctx.closePath(); }, '#2a2624', '#2a2624', null, 0);
  wingT(ctx, 0.2, by + 0.6, 1, th, (m) => featherWing(ctx, 10.6, P, m, false));
}
function drawPhoenix(ctx, f) {
  const th = [0.95, 0.15, -0.6, 0.15][f], lift = [-0.8, 0, 0.7, 0][f];
  const ash = '#3a2a24', ember1 = '#e0752a', ember2 = '#f6c25a';
  const by = -1.6 + lift;
  const P = { cov: '#4a2e22', flight: '#7a3a1e', tip: '#f0a83a', glow: '#e4782a', seed: 51 };
  wingT(ctx, -0.4, by - 0.6, -1, th, (m) => featherWing(ctx, 12, { cov: dk(P.cov, 0.15), flight: dk(P.flight, 0.15), tip: dk(P.tip, 0.1), glow: '#c8601e', seed: 52 }, m, false));
  // flame tail streamers
  for (let k = 0; k < 4; k++) {
    const t = spine(-4.4, by + 0.6 + k * 0.4, Math.PI * (0.98 + (k - 1.5) * 0.06), 9.5 - Math.abs(k - 1.5) * 1.4, 8, (k - 1.5) * 0.5, 0.7, f * 1.6 + k, 3.4);
    taper(ctx, t, 1.8, 0.2);
    ctx.fillStyle = lin(ctx, -4, 0, -14, 0, [[0, ember1], [0.6, ember2], [1, rgba('#fff0b0', 0.6)]]); ctx.fill();
  }
  const bodyP = () => {
    ctx.beginPath();
    ctx.moveTo(-5.2, by + 0.8);
    ctx.bezierCurveTo(-3.6, by - 2.8, 2.2, by - 3.2, 4.2, by - 1.4);
    ctx.quadraticCurveTo(5.0, by + 0.6, 3.8, by + 2.0);
    ctx.bezierCurveTo(1.4, by + 3.4, -3.8, by + 3.0, -5.2, by + 0.8);
    ctx.closePath();
  };
  form(ctx, bodyP, matR(ctx, ash, -0.4, by - 1.0, 5.4, 0.15, 0.5), ash, () => {
    // glowing seams between charred feathers
    seed(53);
    for (let k = 0; k < 7; k++) { const x = rr(-4.4, 3), y = by + rr(-1.8, 2.2); cline(ctx, [[x, y], [x - 0.8, y + 0.3], [x - 1.6, y + 0.1]], 0.3, ember1, 0.8); }
    soft(ctx, 0.4, by + 1.6, 4, 1.6, ember1, 0.6);
  }, 0.4, 0.5);
  const hx = 4.6, hy = by - 1.4;
  form(ctx, () => { circ(ctx, hx, hy, 1.9); }, matR(ctx, '#4a3024', hx, hy, 1.9, 0.2, 0.5), ash, () => { soft(ctx, hx + 0.6, hy + 0.8, 1.2, 0.8, ember1, 0.6); }, 0.35, 0.5);
  // crest of flame
  for (let k = 0; k < 3; k++) {
    const t = spine(hx - 0.6 + k * 0.4, hy - 1.4, Math.PI * (1.18 + k * 0.08), 3.2 - k * 0.4, 5, -0.6, 0.5, f * 1.6 + k, 3);
    taper(ctx, t, 1.0, 0.15); ctx.fillStyle = lin(ctx, hx, hy - 1, hx - 3, hy - 3, [[0, ember1], [1, ember2]]); ctx.fill();
  }
  circ(ctx, hx + 0.6, hy - 0.3, 0.38); ctx.fillStyle = '#fff2c0'; ctx.fill();
  form(ctx, () => { ctx.beginPath(); ctx.moveTo(hx + 1.4, hy - 0.6); ctx.quadraticCurveTo(hx + 3.2, hy - 0.4, hx + 3.0, hy + 0.9); ctx.lineTo(hx + 1.4, hy + 0.6); ctx.closePath(); },
    lin(ctx, 0, hy - 0.6, 0, hy + 0.9, [[0, '#8a6a4a'], [1, '#3a2a20']]), '#6a4a34', null, 0.3);
  wingT(ctx, 0.2, by + 0.6, 1, th, (m) => featherWing(ctx, 12, P, m, false));
}

/* ================================= WISP ================================== */
function drawWisp(ctx, f) {
  const p = f / 4 * TAU;
  fit(ctx, 1.18, 0, 2);
  const outer = '#2a7d6d', mid = '#5cd0b0', core = '#e2fff4';
  const base = [0.6, 3.2];
  // flame tongues lean back as it drifts
  const H = [[7.6, 5.4, 8.8, 6.0], [9.4, 7.0, 6.8, 8.2], [6.2, 8.4, 7.4, 5.6], [5.0, 4.4, 5.8, 7.0], [3.4, 4.6, 3.2, 4.0]];
  const tongues = [];
  for (let i = 0; i < 5; i++) {
    const t = i / 4, h = H[i][f];
    tongues.push([lerp(-3.4, 3.0, t) - h * 0.32, base[1] - 2.4 - h * (0.75 + 0.25 * Math.sin(t * Math.PI))]);
  }
  const flameP = (k) => () => {
    ctx.beginPath();
    ctx.moveTo(base[0] + 3.6 * k, base[1] - 1.2 * k);
    ctx.bezierCurveTo(base[0] + 4.0 * k, base[1] + 3.0 * k, base[0] - 4.0 * k, base[1] + 3.0 * k, base[0] - 3.8 * k, base[1] - 1.0 * k);
    for (let i = 0; i < 5; i++) {
      const tp = tongues[i], vx = lerp(-3.0, 3.4, (i + 0.5) / 5) * k + base[0] * (1 - k), vy = base[1] - (2.2 + (i % 2) * 0.8) * k;
      ctx.quadraticCurveTo(lerp(tp[0], vx, 0.55) * k + base[0] * (1 - k) - 0.8 * k, lerp(tp[1], base[1], 0.45) * k + base[1] * (1 - k), tp[0] * k + base[0] * (1 - k), tp[1] * k + base[1] * (1 - k));
      if (i < 4) ctx.quadraticCurveTo(tp[0] * k + 0.6 * k + base[0] * (1 - k), lerp(tp[1], vy, 0.6) * k + base[1] * (1 - k), lerp(-3.0, 3.4, (i + 1) / 5) * k + base[0] * (1 - k), vy);
    }
    ctx.quadraticCurveTo(base[0] + 3.8 * k, base[1] - 3.0 * k, base[0] + 3.6 * k, base[1] - 1.2 * k);
    ctx.closePath();
  };
  flameP(1)(); ctx.fillStyle = lin(ctx, 0, -8, 0, 6, [[0, rgba(outer, 0.55)], [0.5, rgba(outer, 0.92)], [1, rgba(dk(outer, 0.2), 0.95)]]); ctx.fill();
  flameP(0.68)(); ctx.fillStyle = rgba(mid, 0.9); ctx.fill();
  ctx.save(); flameP(1)(); ctx.clip();
  soft(ctx, base[0] - 0.2, base[1] - 0.4, 2.6, 2.8, core, 0.95);
  // inner tongues of hotter flame
  cline(ctx, [[base[0] - 1.4, base[1] + 0.6], [base[0] - 1.8, base[1] - 2.0], [tongues[1][0] * 0.6, tongues[1][1] * 0.6 + base[1] * 0.4]], 0.7, lt(mid, 0.5), 0.6);
  cline(ctx, [[base[0] + 1.0, base[1] + 0.4], [base[0] + 0.6, base[1] - 2.4], [tongues[3][0] * 0.6, tongues[3][1] * 0.6 + base[1] * 0.4]], 0.6, lt(mid, 0.5), 0.5);
  ctx.restore();
  // sparks drifting off
  for (let i = 0; i < 3; i++) { const k = (f + i) % 4; circ(ctx, -3.6 + i * 2.6 - k * 0.6, -6.0 - k * 1.6 + i, 0.32 - k * 0.05); ctx.fillStyle = rgba(lt(mid, 0.4), 0.9 - k * 0.18); ctx.fill(); }
}

/* ================================= JELLY ================================= */
function drawJelly(ctx, f) {
  const p = f / 4 * TAU, s = Math.sin(p), c = Math.cos(p);
  const bell = '#5d4e78', inner = '#8f7fb0', volt = '#8af2ff';
  const pulse = [0, 0.6, 1, 0.4][f];
  const bw = 9.6 - pulse * 0.9, bh = 8.4 + pulse * 0.8, by = -6.0 - pulse * 0.4;
  // tentacles (behind the oral arms)
  for (let k = 0; k < 7; k++) {
    const x = -7.6 + k * 2.5;
    const t = spine(x * (bw / 9.6), by + 3.4, Math.PI * 0.5 + (k - 3) * 0.04, 15 - Math.abs(k - 3) * 1.1, 10, (k - 3) * 0.08, 0.5, p + k * 0.9, 3.4);
    taper(ctx, t, 0.6, 0.15);
    ctx.fillStyle = lin(ctx, 0, by, 0, 15, [[0, rgba(inner, 0.85)], [1, rgba(inner, 0.25)]]); ctx.fill();
  }
  // frilled oral arms
  for (let k = 0; k < 4; k++) {
    const t = spine(-2.4 + k * 1.6, by + 3.0, Math.PI * 0.5 + (k - 1.5) * 0.1, 10 - (k % 2) * 2, 9, (k - 1.5) * 0.2, 0.7, p + k * 1.7, 3);
    const ed = taper(ctx, t, 2.2, 0.4);
    ctx.fillStyle = lin(ctx, 0, by + 3, 0, by + 14, [[0, rgba(lt(bell, 0.25), 0.9)], [1, rgba(bell, 0.4)]]); ctx.fill();
    ctx.beginPath(); for (let i = 1; i < t.length - 1; i++) { ctx.moveTo(ed.A[i][0], ed.A[i][1]); ctx.lineTo(ed.B[i][0], ed.B[i][1]); }
    ctx.lineWidth = 0.2; ctx.strokeStyle = rgba(lt(inner, 0.3), 0.5); ctx.stroke();
  }
  // bell: translucent dome seen from above-front
  const bellP = () => {
    ctx.beginPath();
    ctx.moveTo(-bw, by + 3.4);
    ctx.bezierCurveTo(-bw - 0.6, by - bh * 0.7, bw + 0.6, by - bh * 0.7, bw, by + 3.4);
    for (let k = 8; k >= 0; k--) { const x = -bw + k * bw / 4; ctx.quadraticCurveTo(x + bw / 8, by + 4.6 + (k % 2) * 0.4, x, by + 3.4 + (k % 2 ? 0.0 : 0.4)); }
    ctx.closePath();
  };
  form(ctx, bellP, lin(ctx, -bw * 0.6, by - bh * 0.6, bw * 0.5, by + 4, [[0, rgba(lt(bell, 0.3), 0.9)], [0.5, rgba(bell, 0.85)], [1, rgba(dk(bell, 0.4), 0.9)]]), bell, () => {
    // radial canals and the four-lobed gonads seen through the dome
    ctx.beginPath(); for (let k = 0; k < 10; k++) { const a = Math.PI * (1.05 + k * 0.09); ctx.moveTo(0, by + 1.0); ctx.lineTo(Math.cos(a) * bw * 1.1, by + 1.0 + Math.sin(a) * bh * 0.9); }
    ctx.lineWidth = 0.25; ctx.strokeStyle = rgba(inner, 0.45); ctx.stroke();
    for (let k = 0; k < 4; k++) { const a = Math.PI * (1.12 + k * 0.25); ell(ctx, Math.cos(a) * 2.6, by + 0.6 + Math.sin(a) * 2.0, 1.5, 0.9, a); ctx.fillStyle = rgba(lt(inner, 0.2), 0.55); ctx.fill(); }
    // nerve light
    soft(ctx, 0, by - 0.4, 3.4, 2.4, volt, 0.25 + pulse * 0.2);
    ctx.fillStyle = lin(ctx, 0, by + 1, 0, by + 4.5, [[0, 'rgba(0,0,0,0)'], [1, rgba(SHADE, 0.35)]]); ctx.fillRect(-12, by + 1, 24, 5);
    // faint sheen of wet skin (small)
    cline(ctx, [[-bw * 0.6, by - bh * 0.2], [-bw * 0.3, by - bh * 0.45], [0, by - bh * 0.5]], 0.4, '#d8d0ea', 0.35);
  }, 0.4, 0.6);
  // crackling arcs between tentacles
  const arcs = [[[-6, 4], [-4.2, 6.2], [-5.0, 8.2], [-3.0, 10.4]], [[5.4, 3.4], [3.6, 5.6], [4.6, 7.6], [2.6, 9.8]], [[-1.2, 6], [0.6, 7.8], [-0.4, 9.6], [1.4, 11.8]]];
  const A = arcs[f % 3];
  line(ctx, A, 0.7, volt, 0.35);
  line(ctx, A, 0.28, '#e8ffff', 0.95);
  for (let k = 0; k < 3; k++) { const q = arcs[(f + 1) % 3][k]; circ(ctx, q[0] + 0.3, q[1], 0.25); ctx.fillStyle = volt; ctx.fill(); }
}


/* ============================= POWDER MONKEY ============================= */
function drawMonkey(ctx, f) {
  const g = gait(f), bob = g.bob * 0.8, c = g.c;
  const fur = '#4b3b2d', furL = '#6e5a44', skin = '#6f5849', rag = '#6a2e26', wood = '#4e3a2a';
  // tail curling up behind
  const tt = spine(-4.2, 1.6 + bob, Math.PI * 0.95, 9, 10, 2.2 + g.s * 0.3, 0.4, g.p, 2.5);
  taper(ctx, tt, 1.3, 0.5); ctx.fillStyle = mat(ctx, fur, -8, -2, 5, 0.15, 0.5); ctx.fill();
  // far leg
  const leg = (hx, hy, fx, fy, far) => {
    const kn = ik(hx, hy, fx, fy, 3.6, 3.8, -1);
    const col = far ? dk(fur, 0.35) : fur;
    seg(ctx, hx, hy, kn[0], kn[1], 1.4, 1.0, col);
    seg(ctx, kn[0], kn[1], fx, fy - 0.4, 0.95, 0.7, col);
    form(ctx, () => { ctx.beginPath(); ctx.moveTo(fx - 0.9, fy - 0.9); ctx.quadraticCurveTo(fx + 2.4, fy - 1.0, fx + 2.6, fy + 0.2); ctx.lineTo(fx - 1.0, fy + 0.3); ctx.closePath(); }, far ? dk(skin, 0.35) : skin, skin, null, 0.3);
  };
  leg(-1.6, 2.6 + bob, -1.6 - c * 3.0, 10.8 - g.liftB * 1.8, true);
  // hunched body
  const bodyP = () => {
    ctx.beginPath();
    ctx.moveTo(-3.6, 3.4 + bob);
    ctx.bezierCurveTo(-5.0, -1.4 + bob, -2.4, -5.6 + bob, 1.6, -5.4 + bob);
    ctx.bezierCurveTo(3.6, -4.8 + bob, 3.8, -1.6 + bob, 2.6, 1.6 + bob);
    ctx.bezierCurveTo(1.6, 4.4 + bob, -2.4, 5.4 + bob, -3.6, 3.4 + bob);
    ctx.closePath();
  };
  form(ctx, bodyP, matR(ctx, fur, -1, -1.6 + bob, 5.6, 0.22, 0.6), fur, () => {
    seed(181); scratch(ctx, -5, -6 + bob, 9, 11, 34, Math.PI * 0.62, 1.1, furL, 0.45, 0.25);
    scratch(ctx, -5, -6 + bob, 9, 11, 20, Math.PI * 0.6, 1.0, dk(fur, 0.6), 0.45, 0.25);
    soft(ctx, -3, 0 + bob, 1.8, 3.4, SHADE, 0.4);
  }, 0.4);
  leg(0.6, 3.2 + bob, 0.6 + c * 3.0, 11.2 - g.liftA * 1.8, false);
  // far arm round the keg
  seg(ctx, 0.2, -3.6 + bob, 3.0, -1.4 + bob, 1.0, 0.8, dk(fur, 0.35));
  // the powder keg, carried against the chest
  const kx = 4.4, ky = -2.2 + bob;
  const keg = () => {
    ctx.beginPath();
    ctx.moveTo(kx - 2.6, ky - 3.0); ctx.quadraticCurveTo(kx - 3.2, ky, kx - 2.6, ky + 3.0);
    ctx.lineTo(kx + 2.6, ky + 3.0); ctx.quadraticCurveTo(kx + 3.2, ky, kx + 2.6, ky - 3.0); ctx.closePath();
  };
  form(ctx, keg, lin(ctx, kx - 3, 0, kx + 3, 0, [[0, lt(wood, 0.25)], [0.4, wood], [1, dk(wood, 0.6)]]), wood, () => {
    ctx.beginPath(); for (let k = -2; k <= 2; k++) { ctx.moveTo(kx + k * 1.15, ky - 3.2); ctx.quadraticCurveTo(kx + k * 1.35, ky, kx + k * 1.15, ky + 3.2); }
    ctx.lineWidth = 0.18; ctx.strokeStyle = rgba(dk(wood, 0.7), 0.7); ctx.stroke();
    for (const hy of [-1.9, 1.9]) { ctx.fillStyle = mat(ctx, IRON, kx, ky + hy, 3, 0.3, 0.5); ctx.fillRect(kx - 3.4, ky + hy - 0.4, 6.8, 0.8); }
    seed(182); speck(ctx, kx - 3, ky - 3, 6, 6, 10, '#1a1410', 0.4, 0.1, 0.3);
    // stencilled powder mark, mostly worn off
    ctx.beginPath(); ctx.moveTo(kx - 0.8, ky - 0.7); ctx.lineTo(kx + 0.8, ky + 0.7); ctx.moveTo(kx + 0.8, ky - 0.7); ctx.lineTo(kx - 0.8, ky + 0.7);
    ctx.lineWidth = 0.3; ctx.strokeStyle = 'rgba(190,170,130,0.35)'; ctx.stroke();
  }, 0.35);
  form(ctx, () => { ell(ctx, kx, ky - 3.0, 2.6, 0.75); }, mat(ctx, lt(wood, 0.1), kx, ky - 3, 2.6), wood, null, 0.3);
  // fuse and its sputtering spark
  const fz = [[kx + 0.6, ky - 3.2], [kx + 1.4, ky - 4.6], [kx + 1.0 + (f % 2) * 0.3, ky - 5.8]];
  cline(ctx, fz, 0.35, '#2a2018');
  const sp = fz[2], fl = [1.0, 1.3, 0.9, 1.2][f];
  soft(ctx, sp[0], sp[1], 2.2 * fl, 2.2 * fl, '#ff9a3a', 0.45);
  circ(ctx, sp[0], sp[1], 0.6 * fl); ctx.fillStyle = '#ffb35a'; ctx.fill();
  circ(ctx, sp[0], sp[1], 0.3 * fl); ctx.fillStyle = '#fff1c4'; ctx.fill();
  ctx.beginPath(); for (let k = 0; k < 5; k++) { const a = k * 1.3 + f; ctx.moveTo(sp[0] + Math.cos(a) * 0.8, sp[1] + Math.sin(a) * 0.8); ctx.lineTo(sp[0] + Math.cos(a) * (1.4 + (k % 2) * 0.6), sp[1] + Math.sin(a) * (1.4 + (k % 2) * 0.6)); }
  ctx.lineWidth = 0.2; ctx.strokeStyle = '#ffd88a'; ctx.stroke();
  // head: low brow, muzzle, ragged neckerchief
  const hx = 2.6, hy = -6.4 + bob;
  form(ctx, () => { ctx.beginPath(); ctx.moveTo(-0.4, -4.6 + bob); ctx.quadraticCurveTo(1.6, -3.6 + bob, 3.2, -4.4 + bob); ctx.lineTo(2.6, -3.0 + bob); ctx.lineTo(1.0, -2.6 + bob); ctx.lineTo(-0.6, -3.2 + bob); ctx.closePath(); }, mat(ctx, rag, 1.4, -3.8 + bob, 2.4), rag, null, 0.3);
  form(ctx, () => { ctx.beginPath(); ctx.moveTo(hx - 2.0, hy + 1.0); ctx.bezierCurveTo(hx - 2.4, hy - 2.2, hx + 1.4, hy - 2.8, hx + 2.0, hy - 0.4); ctx.quadraticCurveTo(hx + 2.4, hy + 1.6, hx + 0.6, hy + 2.0); ctx.quadraticCurveTo(hx - 1.2, hy + 2.2, hx - 2.0, hy + 1.0); ctx.closePath(); },
    matR(ctx, fur, hx - 0.2, hy - 0.4, 2.4, 0.22, 0.55), fur, () => {
      seed(183); scratch(ctx, hx - 2.4, hy - 2.4, 4, 2.4, 12, Math.PI * 0.8, 0.8, furL, 0.45, 0.2);
      // bare face and muzzle
      form(ctx, () => { ctx.beginPath(); ctx.moveTo(hx - 0.2, hy - 0.6); ctx.quadraticCurveTo(hx + 1.6, hy - 1.2, hx + 2.4, hy + 0.4); ctx.quadraticCurveTo(hx + 2.4, hy + 1.8, hx + 0.8, hy + 1.8); ctx.quadraticCurveTo(hx - 0.2, hy + 1.4, hx - 0.2, hy - 0.6); ctx.closePath(); },
        mat(ctx, skin, hx + 1, hy + 0.4, 1.8, 0.2, 0.55), skin, null, 0);
      cline(ctx, [[hx + 0.0, hy - 0.5], [hx + 1.0, hy - 0.8], [hx + 2.0, hy - 0.4]], 0.4, dk(fur, 0.4), 0.8);
      line(ctx, [[hx + 1.2, hy + 1.3], [hx + 2.2, hy + 1.2]], 0.18, '#1a1210', 0.8);
    }, 0.35);
  bead(ctx, hx + 1.2, hy - 0.1, 0.32);
  form(ctx, () => { circ(ctx, hx - 1.2, hy - 0.2, 0.8); }, dk(skin, 0.3), skin, null, 0.25);
  // near arm hugging the keg
  seg(ctx, 1.0, -3.4 + bob, 2.4, 0.4 + bob, 1.1, 0.9, fur);
  seg(ctx, 2.4, 0.4 + bob, 5.6, 0.6 + bob, 0.9, 0.75, fur);
  form(ctx, () => { ell(ctx, 6.0, 0.4 + bob, 0.9, 0.7, 0); }, skin, skin, null, 0.25);
}

/* =============================== MAGMA IMP =============================== */
// a crust plate over glowing lava: cooled rock, cracked edges
function crust(ctx, pts, base) {
  let cx = 0, cy = 0;
  for (let i = 0; i < pts.length; i++) { cx += pts[i][0]; cy += pts[i][1]; }
  cx /= pts.length; cy /= pts.length;
  const q = pts.map((v) => [cx + (v[0] - cx) * 0.72, cy + (v[1] - cy) * 0.72]);
  let r = 0; for (let i = 0; i < q.length; i++) r = Math.max(r, Math.hypot(q[i][0] - cx, q[i][1] - cy));
  form(ctx, () => path(ctx, q), mat(ctx, base, cx, cy, r, 0.22, 0.55), base, () => {
    seed((cx * 100 + cy * 10) | 0);
    speck(ctx, cx - r, cy - r, r * 2, r * 2, 8, lt(base, 0.3), 0.35, 0.1, 0.28);
    // heat bleeding up from the seams
    ctx.lineWidth = r * 0.3; ctx.strokeStyle = 'rgba(255,120,40,0.3)'; path(ctx, q); ctx.stroke();
  }, 0.3, 0.6);
}
function lavaFill(ctx, x, y, r) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, '#ffe8a0'); g.addColorStop(0.45, '#ffa03a'); g.addColorStop(1, '#c8461a');
  return g;
}
function drawImp(ctx, f) {
  const g = gait(f), bob = g.bob * 0.7, c = g.c;
  const rock = '#3b2f2a', rockL = '#54443b';
  // tail of cooling slag
  const tt = spine(-4.2, 2.2 + bob, Math.PI * 0.9, 6, 8, -1.4, 0.4, g.p, 2.5);
  taper(ctx, tt, 1.8, 0.3); ctx.fillStyle = lin(ctx, -4, 0, -10, 0, [[0, rock], [1, '#c0461a']]); ctx.fill();
  // legs: short and digitigrade
  const leg = (hx, hy, fx, fy, far) => {
    const kn = ik(hx, hy, fx, fy, 3.4, 3.6, -1);
    const col = far ? dk(rock, 0.3) : rock;
    seg(ctx, hx, hy, kn[0], kn[1], 1.4, 1.0, col);
    seg(ctx, kn[0], kn[1], fx, fy, 0.9, 0.6, col);
    ctx.beginPath(); for (let k = 0; k < 3; k++) { ctx.moveTo(fx, fy); ctx.lineTo(fx + 1.4 + k * 0.3, fy + 0.3 - k * 0.5); }
    ctx.lineWidth = 0.45; ctx.strokeStyle = far ? '#1a1514' : '#241e1c'; ctx.stroke();
    if (!far) { line(ctx, [[kn[0] - 0.3, kn[1] - 0.6], [kn[0] + 0.3, kn[1] + 0.8]], 0.25, '#ff8a2a', 0.8); }
  };
  leg(-2.0, 3.4 + bob, -2.0 - c * 2.6, 10.8 - g.liftB * 1.6, true);
  // far arm: long, clawed, dragging
  const shF = [-1.0, -3.2 + bob], hF = [3.0 + c * 1.6, 5.4 + bob];
  const eF = ik(shF[0], shF[1], hF[0], hF[1], 4.2, 4.4, 1);
  seg(ctx, shF[0], shF[1], eF[0], eF[1], 1.3, 1.0, dk(rock, 0.3));
  seg(ctx, eF[0], eF[1], hF[0], hF[1], 1.0, 0.8, dk(rock, 0.3));
  // body: lava core under crust plates
  const bodyP = () => {
    ctx.beginPath();
    ctx.moveTo(-4.4, 3.6 + bob);
    ctx.bezierCurveTo(-5.6, -2.0 + bob, -2.6, -6.6 + bob, 1.6, -6.0 + bob);
    ctx.bezierCurveTo(4.6, -5.4 + bob, 5.0, -1.4 + bob, 3.4, 2.2 + bob);
    ctx.bezierCurveTo(2.2, 4.8 + bob, -2.6, 5.6 + bob, -4.4, 3.6 + bob);
    ctx.closePath();
  };
  form(ctx, bodyP, lavaFill(ctx, 0.6, 0.6 + bob, 6.5), '#5a2410', () => {
    const P = [
      [[-5.4, -0.8], [-3.8, -4.8], [-0.6, -6.6], [0.0, -3.2], [-2.6, -0.6]],
      [[0.2, -6.6], [3.4, -6.0], [5.0, -2.6], [2.0, -1.4], [0.4, -3.0]],
      [[-5.6, 0.0], [-2.2, -0.2], [-0.6, 2.6], [-2.0, 5.4], [-5.2, 4.4]],
      [[-1.6, -1.0], [1.8, -0.8], [2.4, 2.8], [-0.2, 3.0]],
      [[2.4, -1.0], [5.2, -1.6], [4.6, 2.4], [2.8, 2.6]],
      [[-0.4, 3.4], [2.8, 3.0], [1.4, 5.8], [-1.2, 5.8]],
    ];
    for (let i = 0; i < P.length; i++) crust(ctx, P[i].map((v) => [v[0], v[1] + bob]), i % 2 ? rock : rockL);
  }, 0.4, 0.6);
  // head: low, horned, glowing maw
  const hx = 3.4, hy = -5.8 + bob;
  for (const hk of [[-1.2, -1.4, -3.6, -2.6], [0.4, -1.8, -1.6, -3.6]]) {
    form(ctx, () => { ctx.beginPath(); ctx.moveTo(hx + hk[0] - 0.7, hy + hk[1] + 0.4); ctx.quadraticCurveTo(hx + hk[2] + 0.2, hy + hk[3] + 1.4, hx + hk[2], hy + hk[3]); ctx.quadraticCurveTo(hx + hk[2] + 1.4, hy + hk[3] + 1.6, hx + hk[0] + 0.7, hy + hk[1] + 0.4); ctx.closePath(); },
      lin(ctx, 0, hy + hk[3], 0, hy + hk[1], [[0, '#5a4a40'], [1, '#1e1816']]), '#2a2220', null, 0.3);
  }
  form(ctx, () => { ctx.beginPath(); ctx.moveTo(hx - 2.2, hy + 1.2); ctx.bezierCurveTo(hx - 2.6, hy - 2.0, hx + 1.6, hy - 2.6, hx + 2.6, hy - 0.4); ctx.quadraticCurveTo(hx + 3.4, hy + 1.2, hx + 2.2, hy + 2.2); ctx.quadraticCurveTo(hx - 0.6, hy + 2.8, hx - 2.2, hy + 1.2); ctx.closePath(); },
    matR(ctx, rockL, hx, hy - 0.4, 2.8, 0.2, 0.6), rockL, () => {
      ctx.beginPath(); ctx.moveTo(hx + 0.4, hy + 1.2); ctx.lineTo(hx + 3.2, hy + 0.9); ctx.lineTo(hx + 2.4, hy + 2.0); ctx.closePath();
      ctx.fillStyle = lavaFill(ctx, hx + 2, hy + 1.4, 2); ctx.fill();
      line(ctx, [[hx - 1.6, hy - 0.4], [hx - 0.4, hy + 0.6], [hx - 0.8, hy + 1.8]], 0.3, '#ff8a2a', 0.9);
    }, 0.35);
  ember(ctx, hx + 1.4, hy - 0.4, 0.32, '#ffc25a', 2.2);
  // near leg and arm in front
  leg(1.2, 3.8 + bob, 1.2 + c * 2.6, 11.2 - g.liftA * 1.6, false);
  const shN = [2.4, -3.0 + bob], hN = [6.6 - c * 1.4, 4.4 + bob];
  const eN = ik(shN[0], shN[1], hN[0], hN[1], 4.0, 4.2, 1);
  seg(ctx, shN[0], shN[1], eN[0], eN[1], 1.5, 1.2, rockL, () => { line(ctx, [[shN[0], shN[1] + 0.6], [eN[0], eN[1]]], 0.3, '#ff8a2a', 0.7); });
  seg(ctx, eN[0], eN[1], hN[0], hN[1], 1.2, 0.9, rockL);
  ctx.beginPath(); for (let k = 0; k < 3; k++) { ctx.moveTo(hN[0], hN[1]); ctx.quadraticCurveTo(hN[0] + 1.2, hN[1] - 0.2 + k * 0.4, hN[0] + 1.6, hN[1] + 0.8 + k * 0.6); }
  ctx.lineWidth = 0.4; ctx.strokeStyle = '#1e1816'; ctx.stroke();
  // embers rising
  for (let i = 0; i < 3; i++) { const k = (f + i) % 4; circ(ctx, -2 + i * 2.6, -7.6 - k * 1.4 + bob, 0.3 - k * 0.05); ctx.fillStyle = k < 2 ? '#ffd27a' : '#ff7a2a'; ctx.fill(); }
}

/* ============================ OBSIDIAN GOLEM ============================= */
// a faceted slab of volcanic glass: bevel lit upper-left, sharp edge glints
function slab(ctx, pts, base, seedN) {
  let cx = 0, cy = 0;
  for (let i = 0; i < pts.length; i++) { cx += pts[i][0]; cy += pts[i][1]; }
  cx /= pts.length; cy /= pts.length;
  let r = 0; for (let i = 0; i < pts.length; i++) r = Math.max(r, Math.hypot(pts[i][0] - cx, pts[i][1] - cy));
  form(ctx, () => path(ctx, pts), mat(ctx, base, cx, cy, r, 0.18, 0.6), base, () => {
    // facets: each edge forms a bevel triangle toward the centre, lit by its facing
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length];
      const mx = (a[0] + b[0]) / 2 - cx, my = (a[1] + b[1]) / 2 - cy;
      const lamb = (-mx * 0.6 - my * 0.8) / (Math.hypot(mx, my) || 1);
      const ix = cx + (a[0] - cx) * 0.6, iy = cy + (a[1] - cy) * 0.6, jx = cx + (b[0] - cx) * 0.6, jy = cy + (b[1] - cy) * 0.6;
      ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.lineTo(jx, jy); ctx.lineTo(ix, iy); ctx.closePath();
      ctx.fillStyle = lamb > 0 ? rgba('#9894b0', 0.36 * lamb) : rgba(SHADE, -0.4 * lamb); ctx.fill();
      if (lamb > 0.55) { ctx.beginPath(); ctx.moveTo(lerp(a[0], b[0], 0.15), lerp(a[1], b[1], 0.15)); ctx.lineTo(lerp(a[0], b[0], 0.7), lerp(a[1], b[1], 0.7)); ctx.lineWidth = 0.3; ctx.strokeStyle = 'rgba(200,196,220,0.55)'; ctx.stroke(); }
    }
    seed(seedN || 1);
    scratch(ctx, cx - r, cy - r, r * 2, r * 2, 4, rr(0, 3), r * 0.6, '#6a6680', 0.3, 0.15);
  }, 0.35, 0.8);
}
function rockPts(cx, cy, rx, ry, n, sd, rot) {
  seed(sd);
  const pts = [];
  for (let i = 0; i < n; i++) {
    const a = (rot || 0) + i / n * TAU + rr(-0.22, 0.22), k = rr(0.84, 1.06);
    pts.push([cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k]);
  }
  return pts;
}
// glowing fissure: dark-red bleed, orange body, hot core
function vein(ctx, pts, w) {
  line(ctx, pts, w * 2.4, '#c2410f', 0.45);
  line(ctx, pts, w, '#ff8a2a');
  line(ctx, pts, w * 0.4, '#ffe6a0', 0.9);
}
function drawGolem(ctx, f) {
  const g = gait(f), bob = g.bob * 1.0, c = g.c;
  const obs = '#2c2933', obsL = '#383441', obsD = '#222027';
  const G = 23.6, by = bob;
  const R = (cx, cy, rx, ry, n, sd, col, rot) => slab(ctx, rockPts(cx, cy, rx, ry, n, sd, rot), col, sd);
  // far arm
  const af = c * 2.0;
  R(-10.6, -8.6 + by, 3.4, 5.2, 7, 3, obsD);
  R(-10.6 + af * 0.4, 0.8 + by, 3.0, 4.6, 7, 4, obsD);
  R(-10.4 + af, 8.6 + by, 4.2, 3.8, 8, 5, obsD, 0.3);
  vein(ctx, [[-12.6 + af * 0.2, -3.8 + by], [-10.6 + af * 0.2, -3.2 + by], [-8.6 + af * 0.2, -3.9 + by]], 0.35);
  // legs: squat boulders
  const leg = (x, lift, far, sd) => {
    const col = far ? obsD : obs;
    R(x, 9.4 + by * 0.5, 4.4, 4.6, 7, sd, col);
    R(x + 0.8, 19.0 - lift, 5.2, 4.6, 8, sd + 1, far ? obsD : obsL, 0.2);
    vein(ctx, [[x - 3.2, 14.2 - lift * 0.5], [x - 0.6, 14.8 - lift * 0.5], [x + 2.6, 14.0 - lift * 0.5]], 0.3);
  };
  leg(-4.0 - c * 2.6, g.liftB * 1.8, true, 6);
  leg(4.2 + c * 2.6, g.liftA * 1.8, false, 8);
  // torso: chest, belly and hips of fused glass
  R(-0.4, 5.8 + by, 7.6, 3.4, 8, 10, obsD);
  R(0.2, 1.8 + by, 8.8, 5.6, 9, 11, obs);
  R(0.8, -8.6 + by, 10.6, 8.4, 10, 12, obsL);
  // molten heart showing through the chest
  soft(ctx, 1.6, -6.6 + by, 4.4, 4.6, '#ff7a2a', 0.5);
  vein(ctx, [[-1.4, -14.6 + by], [0.6, -10.6 + by], [-0.2, -7.4 + by], [2.6, -4.0 + by], [1.8, -0.6 + by]], 0.55);
  vein(ctx, [[0.6, -10.6 + by], [4.4, -11.4 + by], [6.8, -9.6 + by]], 0.35);
  vein(ctx, [[-0.2, -7.4 + by], [-4.2, -6.2 + by], [-6.4, -7.8 + by]], 0.35);
  vein(ctx, [[2.6, -4.0 + by], [6.2, -2.6 + by]], 0.3);
  soft(ctx, 0.8, -7.6 + by, 1.6, 2.0, '#ffe6a0', 0.7);
  // shoulders and the head sunk between them
  R(-8.0, -14.2 + by, 5.8, 4.6, 8, 21, obsL, 0.4);
  const hx = 5.6, hy = -17.4 + by;
  slab(ctx, [[hx - 4.4, hy + 3.4], [hx - 3.6, hy - 2.0], [hx - 0.6, hy - 3.8], [hx + 2.8, hy - 3.0], [hx + 4.8, hy - 0.4], [hx + 4.2, hy + 3.0], [hx + 0.4, hy + 4.2]], obs, 22);
  ctx.beginPath(); ctx.moveTo(hx + 0.4, hy + 0.0); ctx.lineTo(hx + 4.0, hy - 0.4); ctx.lineTo(hx + 3.6, hy + 0.8); ctx.lineTo(hx + 0.6, hy + 1.0); ctx.closePath();
  ctx.fillStyle = '#0f0d12'; ctx.fill();
  ember(ctx, hx + 1.8, hy + 0.45, 0.38, '#ffb04a', 2.2);
  ember(ctx, hx + 3.2, hy + 0.25, 0.3, '#ffb04a', 2.2);
  R(11.6, -12.0 + by, 5.8, 4.8, 8, 23, obsL, 0.2);
  // near arm hanging forward to a great fist
  const an = -c * 2.0;
  R(13.4 + an * 0.1, -4.6 + by, 3.6, 5.2, 7, 31, obs);
  R(13.8 + an * 0.45, 3.2 + by, 3.3, 4.6, 7, 32, obsL);
  R(14.2 + an, 10.6 + by, 4.8, 4.2, 8, 33, obs, 0.4);
  vein(ctx, [[11.0 + an * 0.3, -0.6 + by], [13.6 + an * 0.3, -0.2 + by], [16.4 + an * 0.3, -1.0 + by]], 0.4);
  vein(ctx, [[11.4 + an * 0.7, 7.0 + by], [14.0 + an * 0.7, 7.4 + by], [16.6 + an * 0.7, 6.8 + by]], 0.35);
  // embers
  for (let i = 0; i < 4; i++) { const k = (f + i) % 4; circ(ctx, -6 + i * 4.2, -21 - k * 1.6 + by + (i % 2) * 2, 0.4 - k * 0.07); ctx.fillStyle = k < 2 ? '#ffd27a' : '#ff7a2a'; ctx.fill(); }
}

/* ================================= PROPS ================================= */
function drawBarrel(ctx) {
  const oak = '#6b5038', top = -10.6, bot = 11.4, R = 8.0, ry = 3.0;
  const body = () => {
    ctx.beginPath();
    ctx.moveTo(-R + 0.6, top); ctx.quadraticCurveTo(-R - 1.2, (top + bot) / 2, -R + 0.6, bot);
    ctx.ellipse(0, bot, R - 0.6, ry, 0, Math.PI, 0, true);
    ctx.quadraticCurveTo(R + 1.2, (top + bot) / 2, R - 0.6, top);
    ctx.closePath();
  };
  form(ctx, body, lin(ctx, -R, 0, R, 0, [[0, lt(oak, 0.18)], [0.3, oak], [0.75, dk(oak, 0.35)], [1, dk(oak, 0.6)]]), oak, () => {
    // staves
    ctx.beginPath();
    for (let k = -3; k <= 3; k++) { const x = k * 2.3; ctx.moveTo(x * 0.92, top); ctx.quadraticCurveTo(x * 1.12, 0, x * 0.92, bot + ry * Math.sqrt(Math.max(0, 1 - (x / R) ** 2))); }
    ctx.lineWidth = 0.3; ctx.strokeStyle = rgba(dk(oak, 0.7), 0.75); ctx.stroke();
    seed(201);
    scratch(ctx, -R, top, R * 2, bot - top + 3, 40, Math.PI / 2, 2.6, dk(oak, 0.55), 0.4, 0.18);
    scratch(ctx, -R, top, R * 2, bot - top + 3, 20, Math.PI / 2, 2.0, lt(oak, 0.35), 0.25, 0.15);
    // grime and damp at the foot
    ctx.fillStyle = lin(ctx, 0, 4, 0, bot + 3, [[0, 'rgba(0,0,0,0)'], [1, rgba('#1e2418', 0.55)]]); ctx.fillRect(-R - 2, 4, R * 2 + 4, 12);
    // rusted iron hoops
    for (const hy of [top + 2.4, -1.6, bot - 2.6]) {
      const w = R + 0.9 - Math.abs(hy) * 0.02;
      ctx.beginPath(); ctx.ellipse(0, hy, w, ry * 0.95, 0, 0, Math.PI); ctx.lineWidth = 1.5; ctx.strokeStyle = '#3c3a38'; ctx.stroke();
      ctx.beginPath(); ctx.ellipse(0, hy - 0.4, w, ry * 0.95, 0, 0.3, Math.PI - 0.3); ctx.lineWidth = 0.35; ctx.strokeStyle = 'rgba(150,140,125,0.5)'; ctx.stroke();
      ctx.beginPath(); ctx.ellipse(0, hy + 0.3, w, ry * 0.95, 0, 0.6, 1.6); ctx.lineWidth = 0.9; ctx.strokeStyle = rgba(RUST, 0.65); ctx.stroke();
    }
  }, 0.5, 0.7);
  // lid
  form(ctx, () => { ell(ctx, 0, top, R - 0.6, ry); }, lin(ctx, -R, top - ry, R, top + ry, [[0, lt(oak, 0.25)], [1, dk(oak, 0.3)]]), oak, () => {
    ctx.beginPath(); ctx.ellipse(0, top + 0.2, R - 1.6, ry - 0.6, 0, 0, TAU); ctx.lineWidth = 0.6; ctx.strokeStyle = rgba(dk(oak, 0.5), 0.6); ctx.stroke();
    ctx.beginPath(); for (let k = -2; k <= 2; k++) { ctx.moveTo(k * 2.6 - 0.3, top - ry); ctx.lineTo(k * 2.6 + 0.3, top + ry); } ctx.lineWidth = 0.25; ctx.strokeStyle = rgba(dk(oak, 0.6), 0.7); ctx.stroke();
    seed(202); scratch(ctx, -R, top - ry, R * 2, ry * 2, 14, 0.1, 2.4, dk(oak, 0.5), 0.35, 0.15);
    circ(ctx, 2.6, top - 0.4, 0.75); ctx.fillStyle = '#1e1610'; ctx.fill();
  }, 0.4, 0.7);
  ctx.beginPath(); ctx.ellipse(0, top, R - 0.2, ry + 0.3, 0, 0, TAU); ctx.lineWidth = 1.2; ctx.strokeStyle = '#3a3634'; ctx.stroke();
  ctx.beginPath(); ctx.ellipse(0, top - 0.3, R - 0.2, ry + 0.3, 0, Math.PI * 1.05, Math.PI * 1.7); ctx.lineWidth = 0.35; ctx.strokeStyle = 'rgba(160,150,135,0.5)'; ctx.stroke();
}
function drawCrate(ctx) {
  const wood = '#7a5d40';
  // box in 3/4 view: top face, front face, right side face
  const A = [-9.6, -5.4], B = [5.6, -5.4], C2 = [10.2, -9.4], D = [-5.0, -9.4];   // top quad
  const yb = 11.4, yr = 7.4;
  const top = () => path(ctx, [D, C2, B, A]);
  const front = () => path(ctx, [A, B, [B[0], yb], [A[0], yb]]);
  const side = () => path(ctx, [B, C2, [C2[0], yr], [B[0], yb]]);
  const planks = (x0, y0, x1, y1, n, horizontal, col) => {
    ctx.beginPath();
    for (let k = 1; k < n; k++) { const t = k / n; if (horizontal) { ctx.moveTo(x0, lerp(y0, y1, t)); ctx.lineTo(x1, lerp(y0, y1, t)); } else { ctx.moveTo(lerp(x0, x1, t), y0); ctx.lineTo(lerp(x0, x1, t), y1); } }
    ctx.lineWidth = 0.45; ctx.strokeStyle = rgba(dk(col, 0.75), 0.8); ctx.stroke();
  };
  form(ctx, front, lin(ctx, A[0], A[1], B[0], yb, [[0, wood], [1, dk(wood, 0.35)]]), wood, () => {
    planks(A[0], A[1], B[0], yb, 4, true, wood);
    seed(211); scratch(ctx, A[0], A[1], B[0] - A[0], yb - A[1], 36, 0.02, 3, dk(wood, 0.55), 0.4, 0.16);
    scratch(ctx, A[0], A[1], B[0] - A[0], yb - A[1], 16, 0.02, 2.4, lt(wood, 0.3), 0.25, 0.14);
    // diagonal brace and frame boards
    ctx.fillStyle = rgba(dk(wood, 0.2), 1);
    ctx.beginPath(); ctx.moveTo(A[0] + 1.6, yb - 1.8); ctx.lineTo(A[0] + 3.6, yb - 1.8); ctx.lineTo(B[0] - 1.6, A[1] + 1.8); ctx.lineTo(B[0] - 3.6, A[1] + 1.8); ctx.closePath(); ctx.fill();
    ctx.fillStyle = mat(ctx, dk(wood, 0.1), 0, 3, 10, 0.2, 0.5);
    ctx.fillRect(A[0], A[1], B[0] - A[0], 1.8); ctx.fillRect(A[0], yb - 1.8, B[0] - A[0], 1.8);
    ctx.fillRect(A[0], A[1], 1.8, yb - A[1]); ctx.fillRect(B[0] - 1.8, A[1], 1.8, yb - A[1]);
    // nails and a half-worn stencil
    ctx.fillStyle = '#2a2624';
    for (const q of [[A[0] + 0.9, A[1] + 0.9], [B[0] - 0.9, A[1] + 0.9], [A[0] + 0.9, yb - 0.9], [B[0] - 0.9, yb - 0.9]]) { circ(ctx, q[0], q[1], 0.3); ctx.fill(); }
    // a half-worn painted broad-arrow property mark
    ctx.beginPath(); ctx.moveTo(-3.6, 5.6); ctx.lineTo(-3.6, 1.0); ctx.moveTo(-3.6, 1.0); ctx.lineTo(-5.2, 3.0); ctx.moveTo(-3.6, 1.0); ctx.lineTo(-2.0, 3.0);
    ctx.lineWidth = 0.7; ctx.lineCap = 'butt'; ctx.strokeStyle = 'rgba(28,22,18,0.45)'; ctx.stroke(); ctx.lineCap = 'round';
    ctx.fillStyle = lin(ctx, 0, 6, 0, yb, [[0, 'rgba(0,0,0,0)'], [1, rgba('#1e2418', 0.5)]]); ctx.fillRect(A[0], 6, 20, 6);
  }, 0.45, 0.7);
  form(ctx, side, lin(ctx, B[0], 0, C2[0], 0, [[0, dk(wood, 0.35)], [1, dk(wood, 0.55)]]), wood, () => {
    ctx.beginPath(); for (let k = 1; k < 4; k++) { const t = k / 4; ctx.moveTo(B[0], lerp(B[1], yb, t)); ctx.lineTo(C2[0], lerp(C2[1], yr, t)); } ctx.lineWidth = 0.45; ctx.strokeStyle = rgba(dk(wood, 0.8), 0.8); ctx.stroke();
    seed(212); scratch(ctx, B[0], C2[1], C2[0] - B[0], yb - C2[1], 14, 0.5, 2.6, dk(wood, 0.7), 0.4, 0.15);
    ctx.fillStyle = rgba(dk(wood, 0.6), 1); ctx.fillRect(C2[0] - 1.4, C2[1], 1.4, yr - C2[1] + 1);
  }, 0.45, 0.7);
  form(ctx, top, lin(ctx, D[0], D[1], B[0], B[1], [[0, lt(wood, 0.3)], [1, lt(wood, 0.05)]]), wood, () => {
    ctx.beginPath(); for (let k = 1; k < 4; k++) { const t = k / 4; ctx.moveTo(lerp(A[0], D[0], t), lerp(A[1], D[1], t)); ctx.lineTo(lerp(B[0], C2[0], t), lerp(B[1], C2[1], t)); }
    ctx.lineWidth = 0.45; ctx.strokeStyle = rgba(dk(wood, 0.6), 0.75); ctx.stroke();
    seed(213); scratch(ctx, -10, -10, 21, 5, 22, 0.0, 3, dk(wood, 0.45), 0.35, 0.15);
    soft(ctx, 2.0, -7.4, 3.0, 1.2, '#4a5a3a', 0.25);
  }, 0.4, 0.6);
  // rope lashing over the top and down the front
  line(ctx, [[-1.6, -9.4], [-5.2, -5.4], [-5.2, 11.4]], 0.75, '#6e6048');
  line(ctx, [[-1.6, -9.4], [-5.2, -5.4], [-5.2, 11.4]], 0.25, '#968866', 0.6);
}

function plate(ctx, pts, base) {
  let cx = 0, cy = 0;
  for (let i = 0; i < pts.length; i++) { cx += pts[i][0]; cy += pts[i][1]; }
  cx /= pts.length; cy /= pts.length;
  // pull the plate in a little so the glowing seam shows around it
  pts = pts.map((q) => [cx + (q[0] - cx) * 0.9, cy + (q[1] - cy) * 0.9]);
  poly(ctx, pts);
  ink(ctx, rad(ctx, cx, cy, 8, base, 0.45, 0.55), 1.6);
  // glossy facet
  const a = pts[0], b = pts[1];
  poly(ctx, [a, b, [cx, cy]]); ctx.fillStyle = 'rgba(190,170,255,0.18)'; ctx.fill();
}

/* ============================== REGISTRY ================================= */
const RAW = {
  crab: { size: 28, frames: 4, draw: drawCrab },
  swab: { size: 34, frames: 4, draw: drawSwab },
  rat: { size: 22, frames: 4, draw: drawRat },
  gull: { size: 30, frames: 4, draw: drawGull },
  monkey: { size: 28, frames: 4, draw: drawMonkey },
  musketeer: { size: 36, frames: 4, draw: drawMusketeer },
  brute: { size: 52, frames: 4, draw: drawBrute },
  drowned: { size: 38, frames: 4, draw: drawDrowned },
  wisp: { size: 20, frames: 4, draw: drawWisp },
  siren: { size: 40, frames: 4, draw: drawSiren },
  swordfish: { size: 44, frames: 4, draw: drawSwordfish },
  jelly: { size: 34, frames: 4, draw: drawJelly },
  ghost: { size: 36, frames: 4, draw: drawGhost },
  imp: { size: 28, frames: 4, draw: drawImp },
  golem: { size: 60, frames: 4, draw: drawGolem },
  cultist: { size: 36, frames: 4, draw: drawCultist },
  goldcrab: { size: 30, frames: 4, draw: drawGoldCrab },
  barrel: { size: 30, frames: 1, draw: drawBarrel },
  crate: { size: 30, frames: 1, draw: drawCrate },
  parrot: { size: 26, frames: 4, draw: drawParrot },
  phoenix: { size: 30, frames: 4, draw: drawPhoenix },
};

// every draw runs with an outline width proportional to the sprite size
function wrap(def) {
  const lw = Math.min(2.5, Math.max(1.4, def.size * 0.045));
  const fn = def.draw;
  return {
    size: def.size,
    frames: def.frames,
    draw(ctx, frame) {
      const f = ((frame | 0) % def.frames + def.frames) % def.frames;
      const pl = LW, pk = K;
      LW = lw; K = lw / 2;
      ctx.save();
      ctx.lineJoin = 'round'; ctx.lineCap = 'round';
      try { fn(ctx, f); } finally { ctx.restore(); LW = pl; K = pk; }
    },
  };
}

// boss sprites live in bossArt.js and replace the entries above
for (const id in BOSS_ART) RAW[id] = BOSS_ART[id];

export const ENEMY_ART = {};
for (const id in RAW) ENEMY_ART[id] = wrap(RAW[id]);
export const ENEMY_ART_IDS = Object.keys(ENEMY_ART);
