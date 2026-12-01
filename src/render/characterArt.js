// =============================================================================
// Pirate Invasion: Cursed Tides  -  playable hero art (Canvas 2D, drawn live)
// -----------------------------------------------------------------------------
// drawCharacter(ctx, look, anim)
//   * origin = character centre, faces RIGHT (engine flips), feet at y = +18,
//     hat tops out near y = -30; heroic-chibi illustrated proportions (~1:3.1
//     head-to-body ratio) with crisp comic ink linework and cel-painted shading
//   * anim = { t, walk, moving, hurt, dash, aim, flinch, cast, expr, idle, atk, fidget, castArm }
//   * in game the body is cached as sprite frames and only the weapon arm is drawn live
// =============================================================================

const TAU = Math.PI * 2;
const FEET = 18;
const KEY = '#fff5dc';     // warm heroic key light (upper-left)
const SHADE = '#161a2b';   // rich deep comic shadow
const DEEP = '#09070f';    // crisp comic ink occlusion
const INK_HEX = '#0d0912';

// vertical landmarks of the figure (before build scale)
const SH_Y = -5.8, CH_Y = -2.2, WA_Y = 1.6, HIP_Y = 5.6;
const LEG1 = 6.2, LEG2 = 6.2;
const GRAIN_K = 0.24;
const HEAD_K = 2.08;       // expressive illustrated head (~1:3.1 ratio)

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

function tone(c) {
  const s = mix(desat(c, 0.12), SHADE, 0.42);
  const d = mix(s, DEEP, 0.60);
  return { b: c, l: mix(c, KEY, 0.30), h: mix(c, KEY, 0.58), s, d, e: 'rgba(13,9,18,0.96)', a: rgba(mix(s, d, 0.5), 0.52) };
}

/* ------------------------------ grain texture ----------------------------- */
let _noise = null;
const _pats = new WeakMap();
function makeNoise() {
  const N = 64;
  let c;
  if (typeof OffscreenCanvas !== 'undefined') c = new OffscreenCanvas(N, N);
  else { c = document.createElement('canvas'); c.width = c.height = N; }
  const g = c.getContext('2d');
  const img = g.createImageData(N, N), d = img.data;
  let seed = 0x2f6e2b1;
  const rnd = () => { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; return ((seed >>> 0) % 10007) / 10007; };
  const colA = new Float32Array(N), colP = new Float32Array(N);
  for (let x = 0; x < N; x++) { colA[x] = rnd() - 0.5; colP[x] = rnd() * TAU; }
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const fibre = colA[x] * (0.55 + 0.45 * Math.sin(colP[x] + (y * TAU * 2) / N));
      const v = (rnd() - 0.5) * 0.85 + fibre * 0.9;
      const i = (y * N + x) * 4;
      if (v >= 0) { d[i] = 255; d[i + 1] = 238; d[i + 2] = 210; d[i + 3] = Math.min(255, v * 290); }
      else { d[i] = 6; d[i + 1] = 8; d[i + 2] = 14; d[i + 3] = Math.min(255, -v * 360); }
    }
  }
  g.putImageData(img, 0, 0);
  return c;
}
function grainFor(ctx) {
  let p = _pats.get(ctx);
  if (p !== undefined) return p;
  p = null;
  try {
    if (!_noise) _noise = makeNoise();
    p = ctx.createPattern(_noise, 'repeat');
    if (p && p.setTransform && typeof DOMMatrix !== 'undefined') p.setTransform(new DOMMatrix([0.28, 0, 0, 0.28, 0, 0]));
  } catch (e) { p = null; }
  _pats.set(ctx, p);
  return p;
}

/* ------------------------------ draw helpers ------------------------------ */
let GR = null;
let BASEA = 1;
function grain(ctx, a) {
  if (!GR || a <= 0) return;
  ctx.globalAlpha = BASEA * a * GRAIN_K; ctx.fillStyle = GR; ctx.fill(); ctx.globalAlpha = BASEA;
}
function edge(ctx, T, w) {
  ctx.lineWidth = w ? Math.max(0.65, w * 1.15) : 1.02;
  ctx.strokeStyle = T && T.e ? T.e : 'rgba(13,9,18,0.96)';
  ctx.stroke();
}
function ell(ctx, x, y, rx, ry, rot) { ctx.beginPath(); ctx.ellipse(x, y, Math.max(0.05, rx), Math.max(0.05, ry), rot || 0, 0, TAU); }
function circ(ctx, x, y, r) { ctx.beginPath(); ctx.arc(x, y, Math.max(0.05, r), 0, TAU); }
function poly(ctx, pts) {
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath();
}
function line(ctx, x0, y0, x1, y1, w, col) {
  ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.lineWidth = w; ctx.strokeStyle = col; ctx.stroke();
}
function curve(ctx, x0, y0, cx, cy, x1, y1, w, col) {
  ctx.beginPath(); ctx.moveTo(x0, y0); ctx.quadraticCurveTo(cx, cy, x1, y1); ctx.lineWidth = w; ctx.strokeStyle = col; ctx.stroke();
}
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
function limbPath(ctx, pts) {
  const n = pts.length, A = [], R = [];
  for (let i = 0; i < n; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
    let tx = b[0] - a[0], ty = b[1] - a[1];
    const l = Math.hypot(tx, ty) || 1; tx /= l; ty /= l;
    const w = pts[i][2] / 2;
    A.push([pts[i][0] + ty * w, pts[i][1] - tx * w]);
    R.push([pts[i][0] - ty * w, pts[i][1] + tx * w]);
  }
  const e = pts[n - 1], e0 = pts[n - 2], s0 = pts[0], s1 = pts[1];
  let ex = e[0] - e0[0], ey = e[1] - e0[1]; const el = Math.hypot(ex, ey) || 1;
  let sx = s0[0] - s1[0], sy = s0[1] - s1[1]; const sl = Math.hypot(sx, sy) || 1;
  const out = A.concat([[e[0] + (ex / el) * e[2] * 0.3, e[1] + (ey / el) * e[2] * 0.3]], R.reverse(), [[s0[0] + (sx / sl) * s0[2] * 0.3, s0[1] + (sy / sl) * s0[2] * 0.3]]);
  smooth(ctx, out, true);
}
function crossGrad(ctx, ax, ay, bx, by, w, T, mid) {
  let nx = -(by - ay), ny = bx - ax;
  const l = Math.hypot(nx, ny) || 1; nx /= l; ny /= l;
  if (nx + ny > 0) { nx = -nx; ny = -ny; }
  const cx = (ax + bx) / 2, cy = (ay + by) / 2, r = w * 0.55;
  const g = ctx.createLinearGradient(cx + nx * r, cy + ny * r, cx - nx * r, cy - ny * r);
  g.addColorStop(0, T.l); g.addColorStop(mid === undefined ? 0.38 : mid, T.b); g.addColorStop(1, T.s);
  return g;
}
function form(ctx, T, x0, y0, x1, y1, mid) {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  g.addColorStop(0, T.l); g.addColorStop(mid === undefined ? 0.45 : mid, T.b); g.addColorStop(1, T.s);
  return g;
}
function form4(ctx, T, x0, y0, x1, y1) {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  g.addColorStop(0, T.l); g.addColorStop(0.32, T.b); g.addColorStop(0.76, T.s); g.addColorStop(1, mix(T.s, T.d, 0.55));
  return g;
}
function glow(ctx, x, y, r, color, a) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, rgba(color, a));
  g.addColorStop(0.4, rgba(color, a * 0.35));
  g.addColorStop(1, rgba(color, 0));
  ctx.fillStyle = g;
  circ(ctx, x, y, r); ctx.fill();
}
function ik(ax, ay, bx, by, l1, l2, bend) {
  let dx = bx - ax, dy = by - ay, d = Math.hypot(dx, dy) || 0.001;
  const maxd = l1 + l2 - 0.02;
  if (d > maxd) { dx *= maxd / d; dy *= maxd / d; d = maxd; }
  const a = Math.atan2(dy, dx);
  let k = (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d);
  k = k > 1 ? 1 : k < -1 ? -1 : k;
  const ang = a + bend * Math.acos(k);
  return [ax + Math.cos(ang) * l1, ay + Math.sin(ang) * l1, ax + dx, ay + dy];
}

/* ------------------------------ looks & builds ---------------------------- */
const DEFAULT_LOOK = {
  coat: '#5e2a26', coatDark: null, trim: '#9a7d4c', shirt: '#cfc4ad', pants: '#3a2f27', boots: '#2a221c',
  skin: '#c49478', hair: '#3c2618', hat: 'tricorn', hatColor: '#221d1d', bandanaColor: '#6a2a24', feather: '#c9c0ae',
  build: 'normal', beard: false, beardColor: null, eyepatch: false, goggles: false, accessory: 'none', ghost: false, glow: null,
};
const FACE_DEFAULT = { style: 'masculine', beauty: false, mood: 'calm', iris: '#4a3423', brow: 'soft', browColor: null, lips: null, nose: 'straight', eyes: null, goldTooth: false, marks: '' };
const BUILDS = {
  slim:   { sh: 4.5, ch: 3.9, wa: 2.9, hip: 4.0, belly: 0,   arm: 2.35, fore: 1.95, leg: 2.9, shin: 2.3, hs: 0.96, sc: 0.97 },
  normal: { sh: 5.5, ch: 4.9, wa: 4.1, hip: 4.3, belly: 0.2, arm: 2.7,  fore: 2.25, leg: 3.2, shin: 2.5, hs: 1.00, sc: 1.00 },
  stout:  { sh: 6.4, ch: 5.9, wa: 6.2, hip: 5.6, belly: 1.7, arm: 3.1,  fore: 2.6,  leg: 3.6, shin: 2.8, hs: 1.03, sc: 0.99 },
  big:    { sh: 7.4, ch: 6.6, wa: 5.5, hip: 5.2, belly: 0.5, arm: 3.4,  fore: 2.95, leg: 3.8, shin: 3.0, hs: 1.04, sc: 1.06 },
};

const _resolved = new WeakMap();
function resolve(look) {
  if (!look || typeof look !== 'object') look = {};
  let L = _resolved.get(look);
  if (L) return L;
  L = {};
  for (const k in DEFAULT_LOOK) L[k] = look[k] === undefined || look[k] === null ? DEFAULT_LOOK[k] : look[k];
  L.glow = look.glow || null;
  L.face = Object.assign({}, FACE_DEFAULT, look.face || {});
  L.face.marks = String(L.face.marks || '');
  if (!L.coatDark) L.coatDark = mix(L.coat, SHADE, 0.44);
  if (!L.beardColor) L.beardColor = L.hair;
  if (!BUILDS[L.build]) L.build = 'normal';
  L.hairStyle = look.hairStyle || (L.ghost ? 'wisp'
    : L.hat === 'none' ? 'grizzled'
    : L.hat === 'captain' && L.build === 'slim' ? 'long'
    : L.hat === 'tricorn' && L.build === 'slim' ? 'ponytail'
    : L.hat === 'hood' ? 'locks'
    : L.accessory === 'parrot' ? 'locs' : 'short');
  L.weapon = look.weapon || (L.accessory === 'hookHand' ? 'hook'
    : (L.hat === 'hood' && L.glow) ? 'lantern'
    : L.accessory === 'powderBelt' ? 'blunderbuss'
    : L.accessory === 'longcoat' ? 'pistol' : 'cutlass');
  L.sash = look.sashColor || L.trim;
  L.armour = look.armour !== undefined ? !!look.armour : L.hat === 'helm';
  L.coatLen = +look.coatLength || (L.hat === 'hood' ? 16.0
    : L.accessory === 'longcoat' ? 14.8
    : L.build === 'stout' ? 8.2
    : L.hat === 'captain' ? 12.8
    : L.build === 'big' ? 12.6 : 11.4);
  L._pal = new Map();
  _resolved.set(look, L);
  return L;
}

const PAL_KEYS = ['coat', 'coatDark', 'trim', 'shirt', 'pants', 'boots', 'skin', 'hair', 'hatColor', 'bandanaColor', 'feather', 'beardColor', 'sash'];
const FAR_KEYS = ['coat', 'pants', 'boots', 'skin'];
const MATS = {
  iron: '#5c6674', steel: '#c8d6e6', brass: '#eab848', wood: '#7a5230', leather: '#6a4428', strap: '#3a241a',
  bone: '#f2e8cc', linen: '#f4ece0', grey: '#2eb468', greyDark: '#1c7c48', tailRed: '#e8342a', beak: '#221d1a',
};
function palette(L, hurt) {
  const key = Math.round(hurt * 10);
  let P = L._pal.get(key);
  if (P) return P;
  const h = key / 10;
  const tint = (c) => (h <= 0 ? c : mix(mix(c, '#ff3a30', h * 0.5), '#ffffff', h * 0.42));
  P = {};
  for (let i = 0; i < PAL_KEYS.length; i++) P[PAL_KEYS[i]] = tone(tint(L[PAL_KEYS[i]]));
  for (let i = 0; i < FAR_KEYS.length; i++) P[FAR_KEYS[i] + 'F'] = tone(tint(mix(L[FAR_KEYS[i]], SHADE, 0.32)));
  for (const k in MATS) P[k] = tone(tint(MATS[k]));
  P.glow = L.glow ? tint(L.glow) : null;
  P.eye = tint('#161014');
  if (L._pal.size > 24) L._pal.clear();
  L._pal.set(key, P);
  return P;
}

/* ================================= LEGS =================================== */
function drawLeg(ctx, P, B, hx, hy, fx, gy, lift, rot, far) {
  const pT = far ? P.pantsF : P.pants, bT = far ? P.bootsF : P.boots;
  const ax = fx, ay = gy - 2.0 - lift;
  const K = ik(hx, hy, ax, ay, LEG1, LEG2, -1);
  const kx = K[0], ky = K[1];
  // trousers
  limbPath(ctx, [[hx, hy, B.leg], [kx, ky, B.leg * 0.84], [ax, ay, B.shin * 0.92]]);
  ctx.fillStyle = crossGrad(ctx, hx, hy, ax, ay, B.leg, pT); ctx.fill(); grain(ctx, 0.25); edge(ctx, pT, 0.88);
  // cuffed pirate boots
  const bx = ax + (kx - ax) * 0.62, by = ay + (ky - ay) * 0.62;
  limbPath(ctx, [[bx, by, B.shin * 1.24], [ax, ay, B.shin * 1.0]]);
  ctx.fillStyle = crossGrad(ctx, bx, by, ax, ay, B.shin * 1.24, bT, 0.3); ctx.fill(); grain(ctx, 0.2); edge(ctx, bT, 0.9);
  const cx = ax + (kx - ax) * 0.52, cy = ay + (ky - ay) * 0.52;
  limbPath(ctx, [[bx, by, B.shin * 1.32], [bx + (cx - bx) * 0.55, by + (cy - by) * 0.55, B.shin * 1.26]]);
  ctx.fillStyle = bT.b; ctx.fill(); edge(ctx, bT, 0.8);
  // boot foot
  ctx.save();
  ctx.translate(ax, ay); ctx.rotate(rot);
  const sw = B.shin * 0.52;
  ctx.beginPath();
  ctx.moveTo(-sw - 0.2, -0.6);
  ctx.lineTo(-sw - 0.3, 1.9);
  ctx.lineTo(3.4, 2.05);
  ctx.quadraticCurveTo(4.4, 2.0, 4.1, 0.9);
  ctx.quadraticCurveTo(3.3, 0.0, 1.3, -0.3);
  ctx.quadraticCurveTo(sw * 0.6, -1.1, -sw - 0.2, -0.6);
  ctx.closePath();
  ctx.fillStyle = bT.s; ctx.fill(); edge(ctx, bT, 0.92);
  line(ctx, -sw - 0.1, 1.9, 3.5, 2.0, 0.5, bT.d);
  curve(ctx, 0.6, -0.2, 2.1, 0.0, 3.3, 0.55, 0.32, rgba(bT.h, 0.45));
  ctx.restore();
}

/* ============================ COAT & TORSO ================================ */
function skirtBack(ctx, P, L, B, len, sway, flut) {
  const hp = B.hip, top = WA_Y + 0.6;
  const robe = L.hat === 'hood';
  const flare = (len - HIP_Y) * (robe ? 0.36 : L.accessory === 'longcoat' ? 0.46 : 0.30);
  const hl = [-hp - 1.4 - flare + sway * 1.1, len + flut * 0.45];
  const hr = [hp * 0.9 + sway * 0.35, len - 0.4];
  const pts = [
    [-hp * 0.65, top],
    [-hp - 0.3, HIP_Y],
    [-hp - 0.9 - flare * 0.65 + sway * 0.5, (HIP_Y + len) * 0.52],
    [hl[0], hl[1], 0.55],
    [(hl[0] + hr[0]) * 0.5, len + 0.65 - flut * 0.3],
    [hr[0], hr[1], 0.55],
    [hp * 0.78, HIP_Y + 1],
    [hp * 0.6, top],
  ];
  smooth(ctx, pts, true);
  ctx.fillStyle = form4(ctx, P.coatF, -hp - 3, top, hp, len); ctx.fill(); grain(ctx, 0.3); edge(ctx, P.coat, 0.95);
  ctx.save(); ctx.clip();
  poly(ctx, [[-hp * 0.3 + sway * 0.4, top], [hp + 3, top], [hp + 3, len + 2], [-hp * 0.4 + sway * 0.8, len + 2]]);
  ctx.fillStyle = P.coatDark.s; ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-hp * 0.7, HIP_Y + 0.5); ctx.quadraticCurveTo(-hp - 0.5 + sway * 0.5, (HIP_Y + len) * 0.6, -hp - 0.9 + sway * 0.9, len);
  ctx.moveTo(-hp * 0.15, HIP_Y + 1.5); ctx.quadraticCurveTo(-hp * 0.5 + sway * 0.5, (HIP_Y + len) * 0.6, -hp * 0.6 + sway * 0.9, len);
  ctx.lineWidth = 0.6; ctx.strokeStyle = P.coat.a; ctx.stroke();
  ctx.restore();
}

function skirtFront(ctx, P, L, B, len, sway, flut, knee) {
  const hp = B.hip, top = WA_Y + 0.8, end = len - 0.6;
  const robe = L.hat === 'hood', longC = L.accessory === 'longcoat';
  const ox = robe ? hp * 0.95 + B.belly * 0.3 : longC ? hp * 0.55 : hp * 0.32;
  const kx = knee * (robe ? 0.38 : 0.3);
  const flare = robe ? 2.6 : longC ? 3.2 : 1.6;
  const pts = [[-hp * 0.65, top], [ox + B.belly * 0.6, top], [ox + B.belly * 0.3 + 0.4, HIP_Y + 0.8]];
  const hx0 = ox + kx + (robe ? 0.7 : 1.2), hx1 = -hp - flare + sway * 0.85;
  if (robe) {
    for (let i = 0; i <= 5; i++) {
      const k = i / 5, x = hx0 + (hx1 - hx0) * k + (i > 0 && i < 5 ? flut * 0.25 : 0);
      pts.push([x, end - 0.2 + Math.sin(k * Math.PI) * 1.1 + (i % 2 ? 0.4 : -0.1) + flut * 0.25 * k, 0.3]);
    }
  } else {
    pts.push([hx0, end - 0.3, 0.4], [(hx0 + hx1) * 0.5 + kx * 0.2 + sway * 0.2, end + 0.9 + flut * 0.3], [hx1, end + flut * 0.35, 0.4]);
  }
  pts.push([-hp - 0.5 - flare * 0.35, HIP_Y]);
  smooth(ctx, pts, true);
  ctx.fillStyle = form4(ctx, P.coat, -hp - 2, top, hp + 2, end + 1); ctx.fill(); grain(ctx, 0.3); edge(ctx, P.coat, 1.0);
  // trim along coat edge & hem
  ctx.beginPath();
  ctx.moveTo(ox + B.belly * 0.4, top + 0.5); ctx.quadraticCurveTo(ox + 0.4 + kx * 0.5, (HIP_Y + end) * 0.55, ox + kx + (robe ? 0.5 : 1.0), end - 0.4);
  ctx.lineWidth = 0.85; ctx.strokeStyle = (L.hat === 'captain' || longC || robe) ? rgba(P.trim.b, 0.85) : rgba(P.coatDark.s, 0.9); ctx.stroke();
  curve(ctx, -hp * 0.4, HIP_Y + 0.5, -hp * 0.35 + kx * 0.3, (HIP_Y + end) * 0.55, -hp * 0.45 + kx * 0.4 + sway * 0.4, end, 0.55, P.coat.a);
  if (L.hat === 'captain' || longC || robe) {
    ctx.beginPath();
    ctx.moveTo(hx1 + 0.2, end + flut * 0.3 - 0.5);
    ctx.quadraticCurveTo((hx0 + hx1) * 0.5 + sway * 0.3, end + 0.5 + flut * 0.3, hx0 - 0.2, end - 0.7);
    ctx.lineWidth = 0.55; ctx.strokeStyle = rgba(P.trim.b, 0.8); ctx.stroke();
  }
}

function torsoPath(ctx, B) {
  const sh = B.sh, ch = B.ch, wa = B.wa, hp = B.hip, be = B.belly;
  smooth(ctx, [
    [-1.4, SH_Y - 1.2], [-sh * 0.66, SH_Y - 0.8], [-sh * 0.95, SH_Y + 1.0],
    [-ch, CH_Y + 0.8], [-wa - 0.1, WA_Y + 0.4], [-hp, HIP_Y + 0.8, 0.3], [hp * 0.9, HIP_Y + 0.8, 0.3],
    [wa + be, WA_Y + 0.5], [ch + be * 0.45, CH_Y + 0.2], [sh * 0.84, SH_Y + 0.9], [sh * 0.46, SH_Y - 0.6], [1.4, SH_Y - 1.1],
  ], true);
}

function drawTorso(ctx, P, L, B, t, A) {
  const sh = B.sh, ch = B.ch, wa = B.wa, hp = B.hip, be = B.belly;
  const C = P.coat;
  torsoPath(ctx, B);
  ctx.fillStyle = form4(ctx, C, -sh, SH_Y - 1, sh, HIP_Y + 1); ctx.fill(); grain(ctx, 0.28);
  ctx.save(); ctx.clip();
  // open front: shirt / inner tunic
  const closed = L.accessory === 'longcoat' || L.hat === 'hood';
  const o = closed ? 0.58 : L.build === 'stout' ? 0.55 : 0.46;
  const op = [[0.5, SH_Y - 1.0], [ch * o + be * 0.3, CH_Y + 0.2], [wa * (o + 0.08) + be * 0.75, WA_Y + 0.8], [hp * (o + 0.05), HIP_Y + 1.0]];
  ctx.beginPath();
  ctx.moveTo(op[0][0], op[0][1]);
  ctx.quadraticCurveTo(op[1][0], op[1][1] - 1.2, op[1][0], op[1][1]);
  ctx.quadraticCurveTo(op[1][0] + 0.2, op[2][1] - 1.2, op[2][0], op[2][1]);
  ctx.lineTo(op[3][0], op[3][1]); ctx.lineTo(sh + 4, HIP_Y + 2); ctx.lineTo(sh + 4, SH_Y - 3); ctx.closePath();
  const U = L.hat === 'hood' ? P.shirt : closed ? P.shirt : P.shirt;
  ctx.fillStyle = form(ctx, U, -0.5, SH_Y - 1, sh * 0.9, WA_Y + 1, 0.28); ctx.fill(); grain(ctx, 0.2);
  if (L.hat !== 'hood') {
    ctx.save(); ctx.clip();
    ctx.fillStyle = P.pants.s; ctx.fillRect(-sh - 4, WA_Y + 1.5, sh * 2 + 8, 8);
    ctx.restore();
  }
  // lapel edge + bright trim
  ctx.beginPath();
  ctx.moveTo(op[0][0], op[0][1]);
  ctx.quadraticCurveTo(op[1][0], op[1][1] - 1.2, op[1][0], op[1][1]);
  ctx.quadraticCurveTo(op[1][0] + 0.2, op[2][1] - 1.2, op[2][0], op[2][1]);
  ctx.lineTo(op[3][0], op[3][1]);
  ctx.lineWidth = 1.25; ctx.strokeStyle = rgba(C.d, 0.75); ctx.stroke();
  ctx.lineWidth = 0.62; ctx.strokeStyle = (L.hat === 'captain' || L.accessory === 'longcoat' || L.hat === 'hood' || L.build === 'big') ? rgba(P.trim.b, 0.9) : rgba(C.l, 0.8); ctx.stroke();
  // brass buttons
  const bc = L.hat === 'hood' ? P.trim : P.brass;
  for (let i = 0; i < 3; i++) {
    const k = (i + 0.5) / 3.2;
    circ(ctx, op[1][0] * (1 - k) + op[2][0] * k - 0.95, CH_Y - 0.8 + k * (WA_Y - CH_Y + 1.4), 0.36);
    ctx.fillStyle = bc.b; ctx.fill();
  }
  // neck occlusion & shoulder ridge
  ell(ctx, 0.1, SH_Y - 0.2, sh * 0.85, 1.5); ctx.fillStyle = C.a; ctx.fill();
  curve(ctx, -sh * 0.75, SH_Y + 0.3, -sh * 0.35, SH_Y - 0.8, -0.5, SH_Y - 1.0, 0.5, rgba(C.h, 0.55));
  smooth(ctx, [[-1.4, SH_Y - 1.2], [-sh * 0.66, SH_Y - 0.8], [-sh * 0.95, SH_Y + 1.0], [-ch, CH_Y + 0.8]], false);
  ctx.lineWidth = 0.75; ctx.strokeStyle = rgba(C.h, 0.45); ctx.stroke();
  if (A) {
    ctx.beginPath(); ctx.moveTo(A.sx + 0.5, A.sy + 0.6); ctx.lineTo(A.ex + 0.6, A.ey + 0.7);
    ctx.lineWidth = B.arm * 1.1; ctx.strokeStyle = 'rgba(8,10,14,0.18)'; ctx.stroke();
  }
  // belt or sash
  const by = WA_Y + 0.9;
  if (L.accessory === 'sash') {
    const S = P.sash;
    ctx.beginPath(); ctx.moveTo(-wa - 1, by - 1.1); ctx.quadraticCurveTo(0, by + 0.3, wa + be + 1.5, by - 1.1);
    ctx.lineTo(wa + be + 1.5, by + 1.3); ctx.quadraticCurveTo(0, by + 2.6, -wa - 1, by + 1.3); ctx.closePath();
    ctx.fillStyle = form(ctx, S, 0, by - 1.2, 0, by + 2.2, 0.35); ctx.fill(); grain(ctx, 0.3);
    curve(ctx, -wa, by + 0.1, 0, by + 1.4, wa + be + 1, by + 0.1, 0.4, S.a);
  } else {
    const T = P.leather;
    curve(ctx, -wa - 1, by - 0.2, 0, by + 1.2, wa + be + 1.5, by - 0.2, 1.55, T.b);
    curve(ctx, -wa - 1, by - 0.75, 0, by + 0.65, wa + be + 1.5, by - 0.75, 0.35, rgba(T.h, 0.55));
    const bx = wa * 0.52 + be * 0.75;
    ctx.beginPath(); ctx.rect(bx - 0.6, by - 0.05, 1.25, 1.25);
    ctx.fillStyle = P.brass.s; ctx.fill();
    ctx.lineWidth = 0.35; ctx.strokeStyle = INK_HEX; ctx.stroke();
  }
  // gunner's powder bandolier
  if (L.accessory === 'powderBelt') {
    const T = P.strap, a = [sh * 0.85, SH_Y - 0.4], b = [-hp - 1, HIP_Y + 0.4];
    line(ctx, a[0], a[1], b[0], b[1], 1.85, T.b);
    line(ctx, a[0] - 0.4, a[1] - 0.4, b[0] - 0.4, b[1] - 0.4, 0.4, rgba(T.h, 0.5));
    for (let i = 0; i < 4; i++) {
      const k = 0.18 + i * 0.17, x = a[0] + (b[0] - a[0]) * k, y = a[1] + (b[1] - a[1]) * k;
      ctx.beginPath(); ctx.rect(x - 0.5, y + 0.2, 1.0, 1.9); ctx.fillStyle = P.wood.b; ctx.fill();
      ctx.beginPath(); ctx.rect(x - 0.55, y - 0.05, 1.1, 0.5); ctx.fillStyle = P.brass.b; ctx.fill();
    }
  }
  ctx.restore();
  torsoPath(ctx, B); edge(ctx, C, 0.95);
}

function drawCollar(ctx, P, L, B) {
  const C = P.coat;
  if (L.accessory === 'longcoat') {
    smooth(ctx, [[-2.7, SH_Y + 0.2], [-3.2, SH_Y - 2.6], [-1.2, SH_Y - 3.6], [0.9, SH_Y - 2.2], [1.2, SH_Y - 0.4], [-0.5, SH_Y - 0.9]], true);
    ctx.fillStyle = form(ctx, C, -3, SH_Y - 3, 1, SH_Y, 0.4); ctx.fill(); grain(ctx, 0.25); edge(ctx, C, 0.82);
    curve(ctx, -2.9, SH_Y - 2.4, -1.2, SH_Y - 3.5, 0.7, SH_Y - 2.2, 0.45, rgba(P.trim.b, 0.75));
    return;
  }
  if (L.armour || L.hat === 'hood') return;
  smooth(ctx, [[-2.4, SH_Y - 0.1], [-1.7, SH_Y - 1.6], [0.5, SH_Y - 1.6], [1.6, SH_Y - 0.6], [0.2, SH_Y - 0.5]], true);
  ctx.fillStyle = C.l; ctx.fill(); edge(ctx, C, 0.78);
}

function drawCravat(ctx, P, L) {
  const S = P.shirt;
  if (L.armour || L.hat === 'hood' || L.beard || L.ghost) return;
  if (L.hat === 'captain' || L.accessory === 'longcoat') {
    smooth(ctx, [[0.6, SH_Y - 1.2], [1.8, SH_Y - 1.0], [2.0, SH_Y + 0.6], [1.4, SH_Y + 1.8, 0.4], [0.7, SH_Y + 0.5]], true);
    ctx.fillStyle = S.l; ctx.fill(); edge(ctx, S, 0.55);
    return;
  }
  poly(ctx, [[0.3, SH_Y - 1.2], [1.6, SH_Y - 1.0], [1.1, SH_Y + 0.4]]);
  ctx.fillStyle = S.b; ctx.fill();
}

function drawWaistExtras(ctx, P, L, B, t, sway, flut) {
  const wa = B.wa, be = B.belly, by = WA_Y + 0.9;
  if (L.accessory === 'sash') {
    const S = P.sash, kx = wa * 0.72 + be, ky = by + 0.8, f = flut * 1.1 + sway * 0.4;
    smooth(ctx, [[kx - 0.4, ky], [kx - 1.5 + f, ky + 3.4], [kx - 1.1 + f * 1.2, ky + 5.8, 0.2], [kx - 0.1 + f, ky + 5.2, 0.2], [kx + 0.4, ky + 2.8], [kx + 0.6, ky]], true);
    ctx.fillStyle = form(ctx, S, kx - 2, ky, kx + 1, ky + 6, 0.3); ctx.fill(); edge(ctx, S, 0.75);
    ell(ctx, kx + 0.1, ky, 0.95, 0.8, 0.3); ctx.fillStyle = S.l; ctx.fill(); edge(ctx, S, 0.6);
  } else if (L.accessory === 'powderBelt') {
    const hx = -B.hip + 0.3, hy = HIP_Y, H = P.bone;
    ctx.beginPath();
    ctx.moveTo(hx + 1.4, hy - 0.4);
    ctx.quadraticCurveTo(hx - 1.3, hy + 0.4, hx - 1.9, hy + 4.0);
    ctx.quadraticCurveTo(hx - 0.3, hy + 2.1, hx + 1.8, hy + 1.0);
    ctx.closePath();
    ctx.fillStyle = form(ctx, H, hx - 2, hy, hx + 2, hy + 4, 0.4); ctx.fill(); edge(ctx, H, 0.75);
    ell(ctx, hx + 1.6, hy + 0.3, 0.55, 0.85, 0.3); ctx.fillStyle = P.brass.b; ctx.fill();
  } else if (L.accessory === 'shellNecklace') {
    ctx.beginPath(); ctx.moveTo(-1.6, SH_Y - 0.9); ctx.quadraticCurveTo(0.8, SH_Y + 3.2, 2.8, SH_Y - 0.8);
    ctx.lineWidth = 0.4; ctx.strokeStyle = P.strap.b; ctx.stroke();
    for (let i = 0; i < 5; i++) {
      const k = (i + 0.5) / 5, x = -1.6 + 4.4 * k, y = SH_Y - 0.8 + Math.sin(k * Math.PI) * 1.9;
      ell(ctx, x, y, 0.42, 0.32, k); ctx.fillStyle = i % 2 ? P.bone.l : P.bone.b; ctx.fill();
    }
    const px = 0.85, py = SH_Y + 1.4;
    if (P.glow) glow(ctx, px, py, 2.2, P.glow, 0.4);
    ctx.beginPath(); ctx.moveTo(px, py - 0.65); ctx.lineTo(px - 0.65, py + 0.35); ctx.lineTo(px, py + 1.15); ctx.lineTo(px + 0.65, py + 0.35); ctx.closePath();
    ctx.fillStyle = P.glow ? mix(P.glow, '#ffffff', 0.3) : P.bone.l; ctx.fill(); edge(ctx, P.coat, 0.45);
  }
}

/* ================================= HEAD =================================== */
function headPath(ctx, x, y, s, L) {
  const fem = L.face.style === 'feminine';
  ctx.beginPath();
  if (fem) {
    // charming, slightly wider heart-oval face so eyes, smile & cheeks shine
    ctx.moveTo(x - 1.75 * s, y + 1.55 * s);
    ctx.bezierCurveTo(x - 2.95 * s, y + 0.65 * s, x - 2.85 * s, y - 2.25 * s, x - 0.8 * s, y - 3.05 * s);
    ctx.bezierCurveTo(x + 0.85 * s, y - 3.60 * s, x + 2.55 * s, y - 2.75 * s, x + 2.72 * s, y - 1.0 * s);
    ctx.quadraticCurveTo(x + 2.92 * s, y + 0.05 * s, x + 2.66 * s, y + 0.90 * s);
    ctx.quadraticCurveTo(x + 2.45 * s, y + 1.92 * s, x + 1.56 * s, y + 2.62 * s);
    ctx.quadraticCurveTo(x + 0.90 * s, y + 2.92 * s, x + 0.12 * s, y + 2.70 * s);
    ctx.quadraticCurveTo(x - 0.78 * s, y + 2.40 * s, x - 1.75 * s, y + 1.55 * s);
  } else {
    ctx.moveTo(x - 1.65 * s, y + 1.75 * s);
    ctx.bezierCurveTo(x - 2.95 * s, y + 0.85 * s, x - 2.90 * s, y - 2.25 * s, x - 0.85 * s, y - 3.15 * s);
    ctx.bezierCurveTo(x + 0.75 * s, y - 3.75 * s, x + 2.55 * s, y - 2.9 * s, x + 2.72 * s, y - 1.1 * s);
    ctx.quadraticCurveTo(x + 2.90 * s, y - 0.1 * s, x + 2.72 * s, y + 0.65 * s);
    ctx.quadraticCurveTo(x + 2.72 * s, y + 1.78 * s, x + 2.1 * s, y + 2.55 * s);
    ctx.quadraticCurveTo(x + 1.48 * s, y + 3.12 * s, x + 0.72 * s, y + 2.95 * s);
    ctx.quadraticCurveTo(x - 0.35 * s, y + 2.72 * s, x - 0.95 * s, y + 2.0 * s);
    ctx.quadraticCurveTo(x - 1.3 * s, y + 1.82 * s, x - 1.65 * s, y + 1.75 * s);
  }
  ctx.closePath();
}

function drawNeck(ctx, P, x, y, s) {
  const K = P.skinF;
  limbPath(ctx, [[x - 0.15 * s, y + 1.5 * s, 1.9 * s], [x - 0.4 * s, SH_Y - 0.3, 2.1 * s]]);
  ctx.fillStyle = mix(K.b, K.s, 0.3); ctx.fill(); edge(ctx, K, 0.65);
  ell(ctx, x - 0.1 * s, y + 2.55 * s, 1.15 * s, 0.6 * s); ctx.fillStyle = K.a; ctx.fill();
}

const MOODS = {
  calm:   { lid: 0.10, low: 0,    bi: 0,     bo: 0,     mouth: 'smile' },
  smirk:  { lid: 0.14, low: 0.08, bi: 0.08,  bo: -0.22, mouth: 'smirk' },
  grin:   { lid: 0.08, low: 0.28, bi: -0.12, bo: -0.15, mouth: 'grin' },
  stern:  { lid: 0.26, low: 0.10, bi: 0.26,  bo: -0.06, mouth: 'flat' },
  serene: { lid: 0.22, low: 0.06, bi: -0.08, bo: 0.04,  mouth: 'smile' },
  beam:   { lid: 0.02, low: 0.26, bi: -0.24, bo: -0.20, mouth: 'beam' },
  scowl:  { lid: 0.30, low: 0.10, bi: 0.36,  bo: -0.08, mouth: 'frown' },
  leer:   { lid: 0.08, low: 0.16, bi: 0.28,  bo: -0.32, mouth: 'leer' },
};
function expression(F, expr) {
  const m = MOODS[F.mood] || MOODS.calm;
  if (expr === 'blink') return { lid: 1, low: 0, bi: m.bi, bo: m.bo, mouth: m.mouth };
  if (expr === 'hurt') return { lid: 1, low: 0, bi: -0.3, bo: 0.22, mouth: 'grimace', squeeze: true };
  if (expr === 'shout') return { lid: 0, low: 0, bi: 0.42, bo: -0.14, mouth: 'open' };
  if (expr === 'grin') return { lid: 0.05, low: 0.34, bi: -0.2, bo: -0.2, mouth: m.mouth === 'leer' ? 'leer' : 'beam' };
  return m;
}

const LASH = '#150c12';
function eye(ctx, K, cx, cy, rx, ry, s, E, iris, glowCol, sclera, far, beauty, mystic) {
  ell(ctx, cx, cy - ry * 0.15, rx * 1.25, ry * 1.05); ctx.fillStyle = rgba(K.d, 0.14); ctx.fill();
  const lw = (beauty ? 0.34 : 0.28) * s;
  if (E.lid >= 0.95) {
    if (E.squeeze) {
      const d = far ? -1 : 1;
      ctx.beginPath(); ctx.moveTo(cx - d * rx * 0.85, cy - ry * 0.5); ctx.lineTo(cx + d * rx * 0.65, cy); ctx.lineTo(cx - d * rx * 0.85, cy + ry * 0.5);
      ctx.lineWidth = lw; ctx.strokeStyle = LASH; ctx.stroke();
    } else curve(ctx, cx - rx, cy - ry * 0.05, cx, cy + ry * 0.5, cx + rx, cy - ry * 0.05, lw, LASH);
    return;
  }
  ctx.save(); ell(ctx, cx, cy, rx, ry); ctx.fillStyle = sclera; ctx.fill(); ctx.clip();
  const ix = cx + rx * (far ? 0.12 : 0.20), iy = cy + ry * 0.05, ir = Math.min(rx * 0.90, ry * 0.72);
  if (glowCol) {
    circ(ctx, ix, iy, ir); ctx.fillStyle = glowCol; ctx.fill();
    circ(ctx, ix, iy, ir * 0.45); ctx.fillStyle = mix(glowCol, '#ffffff', 0.7); ctx.fill();
  } else {
    // 2-tone rich iris
    const ig = ctx.createRadialGradient(ix, iy + ir * 0.2, ir * 0.15, ix, iy, ir);
    ig.addColorStop(0, mix(iris, '#ffffff', mystic ? 0.45 : 0.22));
    ig.addColorStop(0.6, iris);
    ig.addColorStop(1, mix(iris, '#0d0912', 0.45));
    circ(ctx, ix, iy, ir); ctx.fillStyle = ig; ctx.fill();
    // pupil
    circ(ctx, ix, iy, ir * 0.46); ctx.fillStyle = '#0c0810'; ctx.fill();
    // dual crisp anime/comic catchlights
    circ(ctx, ix - ir * 0.34, iy - ir * 0.38, ir * 0.30); ctx.fillStyle = 'rgba(255,255,255,0.96)'; ctx.fill();
    circ(ctx, ix + ir * 0.28, iy + ir * 0.30, ir * 0.15); ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.fill();
  }
  const lidC = mix(K.b, K.s, 0.38);
  if (E.lid > 0) { ctx.fillStyle = lidC; ctx.fillRect(cx - rx - 1, cy - ry - 1, rx * 2 + 2, 1 + ry * 2 * E.lid); }
  if (E.low > 0) { ctx.fillStyle = lidC; ctx.fillRect(cx - rx - 1, cy + ry - ry * 2 * E.low, rx * 2 + 2, ry * 2 * E.low + 1); }
  ctx.restore();
  // upper lash line + subtle beauty wing
  if (E.lid < 0.04) {
    ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, 0, Math.PI * 1.05, Math.PI * 1.98);
    ctx.lineWidth = lw; ctx.strokeStyle = LASH; ctx.stroke();
  } else {
    const ly = cy - ry + ry * 2 * E.lid, k = (ly - cy) / ry, hw = rx * Math.sqrt(Math.max(0.05, 1 - k * k));
    curve(ctx, cx - hw * 1.05, ly + ry * 0.08, cx, ly - ry * 0.14, cx + hw * 1.05, ly + ry * 0.04, lw, LASH);
    if (beauty && !far) {
      curve(ctx, cx - hw * 0.95, ly + ry * 0.06, cx - hw * 1.25, ly - ry * 0.18, cx - hw * 1.42, ly - ry * 0.34, lw * 0.72, LASH);
    }
  }
  if (beauty) {
    ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, 0, Math.PI * 0.12, Math.PI * 0.82);
    ctx.lineWidth = 0.14 * s; ctx.strokeStyle = rgba(LASH, 0.55); ctx.stroke();
  }
  if (glowCol) glow(ctx, ix, iy, ry * 2.0, glowCol, 0.45);
  else if (mystic) glow(ctx, ix, iy, ry * 1.45, iris, 0.20);
}

function brow(ctx, x0, y0, x1, y1, bi, bo, near, s, kind, col) {
  if (near) { y1 += bi * s; y0 += bo * s; } else { y0 += bi * s; y1 += bo * s; }
  if (kind === 'none') {
    ctx.fillStyle = rgba(col, 0.5);
    for (let i = 0; i < 4; i++) { const k = (i + 0.5) / 4; circ(ctx, x0 + (x1 - x0) * k, y0 + (y1 - y0) * k - 0.1 * s, 0.09 * s); ctx.fill(); }
    return;
  }
  const w = kind === 'bushy' ? 0.58 : kind === 'sharp' ? 0.24 : kind === 'arched' ? 0.20 : 0.30;
  const arch = kind === 'arched' ? 0.42 : kind === 'sharp' ? 0.14 : 0.24;
  ctx.beginPath(); ctx.moveTo(x0, y0); ctx.quadraticCurveTo((x0 + x1) / 2, Math.min(y0, y1) - arch * s, x1, y1);
  ctx.lineWidth = w * s; ctx.strokeStyle = col; ctx.stroke();
  if (kind === 'bushy') { ctx.lineWidth = 0.18 * s; ctx.strokeStyle = rgba('#ffffff', 0.42); ctx.stroke(); }
}

function nose(ctx, K, F, x, y, s) {
  if (F.nose === 'delicate') {
    // clean illustrated comic nose: tiny tilted button tip + soft under-shadow
    curve(ctx, x + 1.55 * s, y + 0.35 * s, x + 1.88 * s, y + 0.72 * s, x + 1.58 * s, y + 0.92 * s, 0.15 * s, rgba(K.d, 0.65));
    circ(ctx, x + 1.62 * s, y + 0.65 * s, 0.13 * s); ctx.fillStyle = rgba(K.h, 0.55); ctx.fill();
    return;
  }
  const k = F.nose === 'bulb' ? 0.34 : F.nose === 'broad' ? 0.18 : F.nose === 'small' ? -0.14 : 0;
  ell(ctx, x + 1.85 * s, y + 1.15 * s, 0.5 * s, 0.16 * s); ctx.fillStyle = rgba(K.d, 0.28); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(x + 1.38 * s, y - 0.4 * s);
  ctx.quadraticCurveTo(x + 1.78 * s, y + 0.15 * s, x + (2.46 + k) * s, y + (0.72 + k * 0.28) * s);
  ctx.quadraticCurveTo(x + (2.62 + k) * s, y + (1.02 + k * 0.35) * s, x + 2.05 * s, y + (1.02 + k * 0.22) * s);
  ctx.quadraticCurveTo(x + (1.76 - k) * s, y + 1.08 * s, x + (1.58 - k * 0.45) * s, y + 0.85 * s);
  ctx.closePath();
  ctx.fillStyle = form(ctx, K, x + 1.3 * s, y - 0.3 * s, x + 2.5 * s, y + 1.1 * s, 0.5); ctx.fill();
  curve(ctx, x + (2.46 + k) * s, y + (0.75 + k * 0.28) * s, x + (2.56 + k) * s, y + (0.98 + k * 0.35) * s, x + 2.1 * s, y + (1.03 + k * 0.22) * s, 0.15 * s, rgba(K.d, 0.7));
  if (F.nose === 'bulb') { ell(ctx, x + (2.3 + k * 0.5) * s, y + 0.8 * s, 0.48 * s, 0.36 * s); ctx.fillStyle = 'rgba(218,82,66,0.34)'; ctx.fill(); }
  ell(ctx, x + 1.98 * s, y + (0.92 + k * 0.2) * s, 0.2 * s, 0.1 * s, 0.3); ctx.fillStyle = K.d; ctx.fill();
  curve(ctx, x + 1.48 * s, y - 0.2 * s, x + 1.78 * s, y + 0.25 * s, x + 2.22 * s, y + 0.58 * s, 0.16 * s, rgba(K.h, 0.55));
}

function mouth(ctx, K, F, shape, x, y, s, dy) {
  const mx = x + 1.35 * s, my = y + (1.68 + (dy || 0)) * s, w = (F.beauty ? 0.62 : 0.66) * s;
  const lip = F.lips ? F.lips : mix(K.d, '#6e2226', 0.4), dark = '#260a0e', teeth = '#f6efe0';
  const open = (pts, teethBand, tongue) => {
    smooth(ctx, pts, true); ctx.fillStyle = dark; ctx.fill();
    ctx.save(); ctx.clip();
    if (teethBand) { ctx.fillStyle = teeth; ctx.fillRect(mx - w * 1.3, my - 0.6 * s, w * 2.6, (0.45 + teethBand) * s); }
    if (F.goldTooth && teethBand) { ctx.fillStyle = '#ecc044'; ctx.fillRect(mx + 0.04 * s, my - 0.6 * s, 0.26 * s, (0.45 + teethBand) * s); }
    if (tongue) { ell(ctx, mx, my + 0.5 * s, w * 0.52, 0.28 * s); ctx.fillStyle = '#b4484e'; ctx.fill(); }
    ctx.restore();
    smooth(ctx, pts, true); ctx.lineWidth = 0.2 * s; ctx.strokeStyle = rgba(lip, 0.92); ctx.stroke();
  };
  if (F.beauty && (shape === 'smile' || shape === 'smirk')) {
    const lift = shape === 'smirk' ? -0.22 * s : -0.08 * s;
    // sculpted fuller lips with subtle highlight
    smooth(ctx, [
      [mx - w * 0.85, my + 0.04 * s],
      [mx - 0.2 * s, my - 0.20 * s],
      [mx, my - 0.10 * s],
      [mx + 0.22 * s, my - 0.22 * s],
      [mx + w * 0.78, my + lift],
      [mx + 0.1 * s, my + 0.42 * s],
      [mx - 0.2 * s, my + 0.40 * s],
    ], true);
    ctx.fillStyle = lip; ctx.fill();
    line(ctx, mx - w * 0.78, my + 0.02 * s, mx + w * 0.72, my + lift * 0.85, 0.13 * s, rgba(dark, 0.72));
    ell(ctx, mx + 0.05 * s, my + 0.22 * s, 0.22 * s, 0.08 * s); ctx.fillStyle = 'rgba(255,235,240,0.55)'; ctx.fill();
    return;
  }
  if (shape === 'smile') curve(ctx, mx - w, my - 0.04 * s, mx - 0.05 * s, my + 0.4 * s, mx + w * 0.85, my - 0.12 * s, 0.26 * s, lip);
  else if (shape === 'smirk') {
    curve(ctx, mx - w * 0.82, my + 0.08 * s, mx + 0.05 * s, my + 0.22 * s, mx + w * 0.95, my - 0.28 * s, 0.26 * s, lip);
    curve(ctx, mx + w * 0.82, my - 0.42 * s, mx + w * 1.0, my - 0.30 * s, mx + w * 0.95, my - 0.12 * s, 0.14 * s, rgba(K.d, 0.55));
  } else if (shape === 'flat') line(ctx, mx - w * 0.65, my + 0.05 * s, mx + w * 0.62, my + 0.02 * s, 0.25 * s, lip);
  else if (shape === 'frown') curve(ctx, mx - w * 0.75, my + 0.18 * s, mx, my - 0.18 * s, mx + w * 0.7, my + 0.14 * s, 0.26 * s, lip);
  else if (shape === 'grin') open([[mx - w * 1.05, my - 0.12 * s, 0.4], [mx, my + 0.08 * s], [mx + w * 0.95, my - 0.26 * s, 0.4], [mx + w * 0.28, my + 0.58 * s], [mx - w * 0.58, my + 0.48 * s]], 0.12, false);
  else if (shape === 'beam') open([[mx - w * 1.05, my - 0.2 * s, 0.4], [mx, my - 0.08 * s], [mx + w * 0.95, my - 0.32 * s, 0.4], [mx + w * 0.38, my + 0.8 * s], [mx - w * 0.52, my + 0.66 * s]], 0.0, true);
  else if (shape === 'open') open([[mx - w * 0.6, my - 0.16 * s], [mx + w * 0.52, my - 0.22 * s], [mx + w * 0.58, my + 0.52 * s], [mx - 0.05 * s, my + 0.88 * s], [mx - w * 0.64, my + 0.46 * s]], -0.1, true);
  else if (shape === 'grimace') {
    smooth(ctx, [[mx - w * 0.95, my - 0.18 * s, 0.3], [mx + w * 0.88, my - 0.28 * s, 0.3], [mx + w * 0.86, my + 0.3 * s, 0.3], [mx - w * 0.9, my + 0.34 * s, 0.3]], true);
    ctx.fillStyle = teeth; ctx.fill(); ctx.lineWidth = 0.2 * s; ctx.strokeStyle = dark; ctx.stroke();
    line(ctx, mx - w * 0.9, my + 0.06 * s, mx + w * 0.85, my + 0.02 * s, 0.13 * s, dark);
  } else if (shape === 'leer') {
    open([[mx - w * 1.15, my - 0.26 * s, 0.3], [mx, my - 0.02 * s], [mx + w * 1.0, my - 0.38 * s, 0.3], [mx + w * 0.28, my + 0.46 * s], [mx - w * 0.65, my + 0.34 * s]], 0.38, false);
    for (let i = -2; i <= 2; i++) line(ctx, mx + i * w * 0.34, my - 0.18 * s, mx + i * w * 0.32, my + 0.28 * s, 0.09 * s, rgba(dark, 0.8));
  }
}

function drawFace(ctx, P, L, x, y, s, expr) {
  const F = L.face, K = P.skin, marks = F.marks;
  const brim = L.hat === 'captain' || L.hat === 'tricorn' || L.hat === 'helm';
  headPath(ctx, x, y, s, L);
  const g = ctx.createLinearGradient(x - 1.5 * s, y - 2.8 * s, x + 1.8 * s, y + 2.8 * s);
  g.addColorStop(0, K.l); g.addColorStop(0.58, K.b); g.addColorStop(1, K.s);
  ctx.fillStyle = g; ctx.fill(); grain(ctx, 0.08); edge(ctx, K, 0.82);

  ctx.save(); headPath(ctx, x, y, s, L); ctx.clip();
  if (brim) {
    ell(ctx, x + 0.4 * s, y - 2.9 * s, 3.2 * s, 1.0 * s); ctx.fillStyle = rgba(K.s, 0.25); ctx.fill();
  }
  ell(ctx, x + 2.78 * s, y + 0.85 * s, 0.65 * s, 2.2 * s, -0.1); ctx.fillStyle = rgba(K.d, 0.14); ctx.fill();
  ell(ctx, x + 0.25 * s, y + 2.85 * s, 2.2 * s, 0.65 * s, -0.22); ctx.fillStyle = K.a; ctx.fill();
  if (!L.ghost) {
    const blushA = marks.includes('blush') ? 0.30 : 0.16;
    ell(ctx, x + 0.15 * s, y + 0.85 * s, 0.72 * s, 0.38 * s); ctx.fillStyle = `rgba(228,84,92,${blushA})`; ctx.fill();
    if (marks.includes('blush')) {
      ell(ctx, x + 2.25 * s, y + 0.80 * s, 0.44 * s, 0.30 * s); ctx.fillStyle = 'rgba(228,84,92,0.22)'; ctx.fill();
    }
  }
  if (marks.includes('gaunt')) {
    ell(ctx, x + 0.45 * s, y + 1.2 * s, 0.72 * s, 0.4 * s, -0.3); ctx.fillStyle = rgba(K.d, 0.38); ctx.fill();
    ell(ctx, x + 1.45 * s, y - 0.1 * s, 1.7 * s, 0.82 * s); ctx.fillStyle = rgba(K.d, 0.28); ctx.fill();
  }
  if (marks.includes('soot')) {
    ctx.fillStyle = 'rgba(34,26,22,0.34)';
    ell(ctx, x + 0.25 * s, y + 0.8 * s, 0.52 * s, 0.28 * s, 0.4); ctx.fill();
    ell(ctx, x + 1.35 * s, y - 1.5 * s, 0.65 * s, 0.26 * s, -0.2); ctx.fill();
  }
  ctx.restore();

  // ear + earring (skip if covered by hood)
  if (L.hat !== 'hood') {
    ell(ctx, x - 1.35 * s, y + 0.35 * s, 0.48 * s, 0.76 * s, 0.2); ctx.fillStyle = mix(K.b, K.s, 0.45); ctx.fill(); edge(ctx, K, 0.45);
    ell(ctx, x - 1.28 * s, y + 0.4 * s, 0.22 * s, 0.42 * s, 0.2); ctx.fillStyle = K.a; ctx.fill();
    if (marks.includes('hoop')) { ctx.beginPath(); ctx.arc(x - 1.22 * s, y + 1.32 * s, 0.36 * s, 0, TAU); ctx.lineWidth = 0.17 * s; ctx.strokeStyle = '#f2c64c'; ctx.stroke(); }
    if (marks.includes('stud')) { circ(ctx, x - 1.18 * s, y + 1.02 * s, 0.18 * s); ctx.fillStyle = '#f2c84e'; ctx.fill(); }
  }

  const E = expression(F, expr);
  const beauty = !!F.beauty || F.style === 'feminine';
  const mystic = marks.includes('mysticEyes');
  const glowCol = L.ghost || F.eyes === 'glow' ? (P.glow || '#7dffd8') : null;
  const sclera = L.ghost ? '#0c1416' : F.eyes === 'glow' ? '#cbe9e2' : '#fcf8f2';
  const bc = F.browColor ? F.browColor : mix(P.hair.d, '#1a1012', 0.35);

  const erx = (beauty ? 0.70 : 0.62) * s, ery = (beauty ? 0.75 : 0.66) * s;
  if (!L.eyepatch) eye(ctx, K, x + 0.42 * s, y - 0.12 * s, erx, ery, s, E, F.iris, glowCol, sclera, false, beauty, mystic);
  eye(ctx, K, x + 1.94 * s, y - 0.15 * s, erx * 0.72, ery * 0.90, s, E, F.iris, glowCol, sclera, true, beauty, mystic);

  brow(ctx, x - 0.18 * s, y - 1.10 * s, x + 1.02 * s, y - 1.16 * s, E.bi, E.bo, true, s, F.brow, bc);
  brow(ctx, x + 1.54 * s, y - 1.18 * s, x + 2.38 * s, y - 1.04 * s, E.bi, E.bo, false, s, F.brow, bc);
  nose(ctx, K, F, x, y, s);

  if (marks.includes('scar')) {
    line(ctx, x + 0.18 * s, y - 1.45 * s, x + 1.02 * s, y + 0.8 * s, 0.30 * s, rgba(K.d, 0.55));
    line(ctx, x + 0.16 * s, y - 1.47 * s, x + 0.99 * s, y + 0.78 * s, 0.13 * s, rgba(mix(K.b, '#ffd8d0', 0.5), 0.9));
  }
  if (marks.includes('mole')) { circ(ctx, x + 2.06 * s, y + 0.70 * s, 0.11 * s); ctx.fillStyle = '#36201c'; ctx.fill(); }
  if (!L.beard) mouth(ctx, K, F, E.mouth, x, y, s, 0);

  if (L.eyepatch) {
    line(ctx, x - 0.25 * s, y - 0.40 * s, x - 2.35 * s, y - 1.1 * s, 0.24 * s, P.strap.d);
    line(ctx, x + 0.95 * s, y - 0.68 * s, x + 1.9 * s, y - 2.05 * s, 0.24 * s, P.strap.d);
    ell(ctx, x + 0.42 * s, y - 0.10 * s, 0.84 * s, 0.72 * s, -0.14); ctx.fillStyle = '#18141b'; ctx.fill();
    ctx.lineWidth = 0.14 * s; ctx.strokeStyle = INK_HEX; ctx.stroke();
    ell(ctx, x + 0.28 * s, y - 0.28 * s, 0.36 * s, 0.16 * s, -0.28); ctx.fillStyle = 'rgba(255,255,255,0.20)'; ctx.fill();
  }
}

function drawBeard(ctx, P, L, x, y, s, expr) {
  const T = P.beardColor, full = L.build === 'big', by = full ? 4.3 : 3.5, K = P.skin;
  smooth(ctx, [
    [x - 0.95 * s, y + 0.15 * s], [x - 1.15 * s, y + 1.4 * s], [x - 0.55 * s, y + 2.65 * s],
    [x + 0.35 * s, y + (by - 0.4) * s], [x + 1.25 * s, y + by * s, 0.5],
    [x + 2.1 * s, y + (by - 0.7) * s], [x + 2.55 * s, y + 2.0 * s], [x + 2.62 * s, y + 1.2 * s],
    [x + 2.05 * s, y + 1.55 * s], [x + 1.45 * s, y + 1.45 * s],
    [x + 0.75 * s, y + 1.52 * s], [x + 0.1 * s, y + 1.15 * s], [x - 0.3 * s, y + 0.35 * s],
  ], true);
  ctx.fillStyle = form(ctx, T, x - s, y, x + 2.4 * s, y + by * s, 0.35); ctx.fill(); grain(ctx, 0.25); edge(ctx, T, 0.75);
  ctx.beginPath();
  for (let i = 0; i < 4; i++) {
    const sx = x + (-0.2 + i * 0.65) * s;
    ctx.moveTo(sx, y + 1.9 * s); ctx.quadraticCurveTo(sx + 0.25 * s, y + (by - 1.1) * s, sx + 0.12 * s, y + (by - 0.45 - (i % 2) * 0.4) * s);
  }
  ctx.lineWidth = 0.22 * s; ctx.strokeStyle = T.a; ctx.stroke();
  const E = expression(L.face, expr);
  mouth(ctx, K, L.face, E.mouth, x, y, s, 0.20);
  // bushy moustache
  smooth(ctx, [
    [x + 1.35 * s, y + 1.05 * s], [x + 2.35 * s, y + 0.98 * s], [x + 2.78 * s, y + 1.52 * s, 0.4],
    [x + 2.15 * s, y + 1.62 * s], [x + 1.45 * s, y + 1.45 * s], [x + 0.85 * s, y + 1.72 * s, 0.4],
    [x + 0.48 * s, y + 1.42 * s], [x + 0.92 * s, y + 1.08 * s],
  ], true);
  ctx.fillStyle = form(ctx, T, x + 0.8 * s, y + s, x + 2.5 * s, y + 1.7 * s, 0.3); ctx.fill(); edge(ctx, T, 0.65);
  curve(ctx, x + 0.95 * s, y + 1.18 * s, x + 1.65 * s, y + 1.06 * s, x + 2.35 * s, y + 1.15 * s, 0.16 * s, rgba(T.h, 0.55));
}

function drawHairBack(ctx, P, L, x, y, s, ph, sway, flut) {
  const H = P.hair, st = L.hairStyle;
  if (st === 'long') {
    // lush wavy curls cascading down back & shoulders
    smooth(ctx, [
      [x - 0.6 * s, y - 2.4 * s], [x - 2.6 * s, y - 0.8 * s],
      [x - 3.3 * s + sway * 0.35, y + 1.8 * s],
      [x - 3.9 * s + sway * 0.8, SH_Y + 4.4 + flut, 0.5],
      [x - 1.9 * s + sway * 0.6, SH_Y + 4.8],
      [x - 0.6 * s, SH_Y + 1.2], [x + 0.2 * s, y + 1.2 * s],
    ], true);
    ctx.fillStyle = form(ctx, H, x - 3.5 * s, y - 2 * s, x + s, SH_Y + 5, 0.4); ctx.fill(); grain(ctx, 0.22); edge(ctx, H, 0.85);
    curve(ctx, x - 2.1 * s, y - 0.4 * s, x - 2.9 * s, y + 2.5 * s, x - 3.0 * s + sway * 0.7, SH_Y + 4.0, 0.45, H.a);
    curve(ctx, x - 1.3 * s, y + 0.5 * s, x - 1.9 * s, y + 2.8 * s, x - 2.0 * s + sway * 0.5, SH_Y + 3.4, 0.4, rgba(H.h, 0.4));
  } else if (st === 'ponytail') {
    // dynamic sweeping high ponytail matching Ishi's portrait
    const ex = x - 4.8 * s + sway * 1.1, ey = y + 2.4 * s + flut * 0.7;
    smooth(ctx, [
      [x - 1.8 * s, y + 0.3 * s],
      [x - 3.4 * s + sway * 0.4, y + 0.6 * s],
      [ex, ey, 0.2],
      [x - 3.6 * s + sway * 0.6, y + 2.4 * s],
      [x - 1.8 * s, y + 1.2 * s],
    ], true);
    ctx.fillStyle = form(ctx, H, x - 4 * s, y, x - s, ey, 0.4); ctx.fill(); edge(ctx, H, 0.85);
    curve(ctx, x - 2.2 * s, y + 0.7 * s, x - 3.4 * s + sway * 0.5, y + 1.3 * s, ex + 0.6 * s, ey - 0.2 * s, 0.35, rgba(H.h, 0.42));
    ell(ctx, x - 1.85 * s, y + 0.75 * s, 0.55 * s, 0.36 * s, 0.5); ctx.fillStyle = P.trim.b; ctx.fill();
  } else if (st === 'locs') {
    for (let i = 0; i < 4; i++) {
      const dx = -2.2 * s - i * 0.45 * s + sway * 0.35, dy = y + 1.2 * s + i * 0.8 * s;
      limbPath(ctx, [[x - 1.6 * s, y - 0.2 * s + i * 0.3 * s, 0.8 * s], [dx, dy, 0.65 * s]]);
      ctx.fillStyle = H.b; ctx.fill(); edge(ctx, H, 0.65);
    }
  } else if (st === 'wisp') {
    const gc = P.glow || H.b;
    for (let k = 0; k < 3; k++) {
      const p2 = ph * 2 + k * 1.9;
      const ex = x - (4.0 + k * 0.7) * s + sway + Math.sin(p2) * 0.6, ey = y + (1.8 + k * 1.2) * s + Math.cos(p2) * 0.5;
      limbPath(ctx, [[x - (0.8 + k * 0.3) * s, y - (2.2 - k * 0.8) * s, 1.8 * s], [x - (2.5 + k * 0.5) * s + Math.sin(p2 + 1) * 0.4, y + (0.4 + k) * s, 1.3 * s], [ex, ey, 0.3]]);
      const g = ctx.createLinearGradient(x, y - 2 * s, ex, ey);
      g.addColorStop(0, rgba(H.b, 0.9)); g.addColorStop(1, rgba(gc, 0));
      ctx.fillStyle = g; ctx.fill();
    }
  }
}

function drawHairCap(ctx, P, L, x, y, s) {
  const H = P.hair;
  if (L.hat === 'hood' || L.hat === 'helm') return;
  if (L.hairStyle === 'grizzled') {
    // Iron Jack: thick swept-back silver hair with full crown volume
    smooth(ctx, [
      [x + 2.1 * s, y - 1.8 * s], [x + 1.6 * s, y - 3.35 * s], [x - 0.2 * s, y - 3.9 * s],
      [x - 2.3 * s, y - 3.1 * s], [x - 3.1 * s, y - 1.2 * s], [x - 2.6 * s, y + 0.9 * s],
      [x - 1.5 * s, y + 1.3 * s], [x - 1.3 * s, y + 0.1 * s], [x - 0.5 * s, y - 1.1 * s],
      [x + 0.9 * s, y - 1.8 * s], [x + 1.8 * s, y - 1.65 * s],
    ], true);
    ctx.fillStyle = form(ctx, H, x - 3 * s, y - 4 * s, x + 2 * s, y + s, 0.45); ctx.fill(); grain(ctx, 0.22); edge(ctx, H, 0.85);
    curve(ctx, x - 1.8 * s, y - 2.4 * s, x - 0.2 * s, y - 3.5 * s, x + 1.4 * s, y - 2.6 * s, 0.32 * s, rgba(H.h, 0.65));
    curve(ctx, x - 2.4 * s, y - 1.2 * s, x - 1.0 * s, y - 2.5 * s, x + 0.6 * s, y - 2.2 * s, 0.25 * s, H.a);
    return;
  }
  smooth(ctx, [
    [x + 2.25 * s, y - 1.3 * s], [x + 1.85 * s, y - 2.55 * s], [x + 0.65 * s, y - 3.35 * s],
    [x - 0.95 * s, y - 3.25 * s], [x - 2.4 * s, y - 1.95 * s], [x - 2.65 * s, y - 0.1 * s],
    [x - 1.85 * s, y + 1.4 * s], [x - 1.45 * s, y + 0.4 * s], [x - 0.7 * s, y - 0.4 * s],
    [x - 0.05 * s, y - 1.3 * s, 0.5], [x + 0.85 * s, y - 1.58 * s], [x + 1.65 * s, y - 1.42 * s],
  ], true);
  ctx.fillStyle = form(ctx, H, x - 2 * s, y - 3 * s, x + s, y + s, 0.45); ctx.fill(); grain(ctx, 0.22); edge(ctx, H, 0.75);
  curve(ctx, x - 1.3 * s, y - 2.5 * s, x - 0.4 * s, y - 3.1 * s, x + 0.8 * s, y - 2.9 * s, 0.32 * s, rgba(H.h, 0.48));
  if (L.hairStyle === 'ponytail') {
    // Ishi's angled swooping fringe (high on forehead so eye + eyepatch read cleanly)
    smooth(ctx, [
      [x - 0.6 * s, y - 2.3 * s], [x + 1.1 * s, y - 2.65 * s], [x + 2.35 * s, y - 1.95 * s],
      [x + 2.45 * s, y - 1.25 * s, 0.2], [x + 1.7 * s, y - 1.55 * s], [x + 1.1 * s, y - 1.25 * s, 0.2],
      [x + 0.4 * s, y - 1.65 * s], [x - 0.4 * s, y - 1.05 * s, 0.2], [x - 0.85 * s, y - 1.45 * s],
    ], true);
    ctx.fillStyle = form(ctx, H, x, y - 2.6 * s, x + 2 * s, y - s, 0.4); ctx.fill(); edge(ctx, H, 0.65);
  } else if (L.hairStyle === 'long') {
    // Mara's lush parted waves sweeping off the forehead and curling behind the ear
    smooth(ctx, [
      [x - 0.7 * s, y - 2.3 * s], [x + 1.4 * s, y - 2.6 * s], [x + 2.4 * s, y - 1.6 * s, 0.3],
      [x + 1.25 * s, y - 1.65 * s], [x + 0.05 * s, y - 1.4 * s, 0.3],
    ], true);
    ctx.fillStyle = form(ctx, H, x, y - 2.6 * s, x + 2 * s, y - s, 0.4); ctx.fill(); edge(ctx, H, 0.65);
    // wavy lock framing outer cheek behind the ear (never obscuring cheek/eyes)
    smooth(ctx, [
      [x - 1.65 * s, y - 1.8 * s], [x - 1.35 * s, y + 0.2 * s], [x - 1.75 * s, y + 3.0 * s, 0.3],
      [x - 2.55 * s, y + 2.0 * s], [x - 2.4 * s, y - 1.2 * s],
    ], true);
    ctx.fillStyle = form(ctx, H, x - 2.6 * s, y - s, x - 1.3 * s, y + 3.0 * s, 0.4); ctx.fill(); edge(ctx, H, 0.72);
    // far cheek curl
    smooth(ctx, [
      [x + 2.28 * s, y - 1.55 * s], [x + 2.75 * s, y - 0.1 * s], [x + 2.60 * s, y + 1.8 * s, 0.3],
      [x + 2.18 * s, y + 0.8 * s], [x + 2.05 * s, y - 1.2 * s],
    ], true);
    ctx.fillStyle = H.s; ctx.fill(); edge(ctx, H, 0.55);
  }
}

/* --------------------------------- hats ----------------------------------- */
function tricorn(ctx, P, L, cx, cy, R, t, sway, flut) {
  const T = P.hatColor, big = L.hat === 'captain';
  const F = [cx + R, cy - R * 0.02], N = [cx - R * 0.5, cy - R * 0.42], S = [cx - R * 0.52, cy + R * 0.34];
  const Hn = R * 0.38, Hs = R * 0.28;
  const mid = (a, b, up, dx) => [(a[0] + b[0]) * 0.5 + (dx || 0), (a[1] + b[1]) * 0.5 - up];
  const nTop = mid(N, F, Hn, R * 0.05), sTop = mid(S, F, Hs, R * 0.02), bTop = mid(N, S, 0, -R * 0.22);
  const nLow = mid(N, F, -R * 0.05), sLow = mid(S, F, -R * 0.12);
  const farWall = () => {
    ctx.beginPath();
    ctx.moveTo(N[0], N[1]); ctx.quadraticCurveTo(nTop[0] - R * 0.35, nTop[1] - Hn * 0.15, nTop[0], nTop[1]);
    ctx.quadraticCurveTo(nTop[0] + R * 0.4, nTop[1] + Hn * 0.05, F[0], F[1]);
  };
  const nearWall = () => {
    ctx.beginPath();
    ctx.moveTo(S[0], S[1]); ctx.quadraticCurveTo(sTop[0] - R * 0.38, sTop[1] - Hs * 0.1, sTop[0], sTop[1]);
    ctx.quadraticCurveTo(sTop[0] + R * 0.42, sTop[1] + Hs * 0.1, F[0], F[1]);
  };
  farWall(); ctx.quadraticCurveTo(nLow[0], nLow[1], N[0], N[1]);
  ctx.fillStyle = mix(T.s, T.d, 0.25); ctx.fill(); edge(ctx, T, 0.9);
  farWall(); ctx.lineWidth = 0.5; ctx.strokeStyle = rgba(T.h, 0.55); ctx.stroke();

  // crown
  ctx.beginPath();
  ctx.moveTo(cx - R * 0.47, cy + R * 0.1);
  ctx.bezierCurveTo(cx - R * 0.5, cy - R * 0.72, cx + R * 0.36, cy - R * 0.74, cx + R * 0.38, cy + R * 0.04);
  ctx.closePath();
  ctx.fillStyle = form(ctx, { l: T.h, b: T.l, s: T.s }, cx - R * 0.35, cy - R * 0.6, cx + R * 0.35, cy, 0.4); ctx.fill(); grain(ctx, 0.25); edge(ctx, T, 0.9);

  // plume (lush white feather for Mara / ghostly plume for Vex)
  if (big) {
    const F2 = P.feather, w = flut * 0.5 + sway * 0.3;
    const pts = [[nTop[0] + R * 0.25, nTop[1] + Hn * 0.18, 0.5], [nTop[0] - R * 0.1, nTop[1] - 0.6, 1.5], [N[0] + R * 0.1 + w * 0.3, N[1] - Hn * 0.5, 1.8],
      [N[0] - R * 0.2 + w * 0.8, N[1] + R * 0.04, 1.3], [N[0] - R * 0.28 + w * 1.3, N[1] + R * 0.38, 0.3]];
    limbPath(ctx, pts);
    ctx.fillStyle = form(ctx, F2, nTop[0], nTop[1] - 2, N[0] - R * 0.3, N[1] + R * 0.4, 0.45); ctx.fill(); edge(ctx, F2, 0.65);
    if (P.glow && L.ghost) glow(ctx, N[0], N[1], 3.0, P.glow, 0.22);
  }

  // rear wall
  ctx.beginPath();
  ctx.moveTo(N[0], N[1]); ctx.quadraticCurveTo(bTop[0], bTop[1], S[0], S[1]);
  ctx.quadraticCurveTo(bTop[0] + R * 0.3, bTop[1], N[0], N[1]);
  ctx.fillStyle = T.l; ctx.fill(); edge(ctx, T, 0.85);

  // near wall
  nearWall(); ctx.quadraticCurveTo(sLow[0], sLow[1], S[0], S[1]);
  ctx.fillStyle = form(ctx, T, cx - R * 0.4, sTop[1], cx + R * 0.5, S[1] + R * 0.1, 0.4); ctx.fill(); grain(ctx, 0.25); edge(ctx, T, 0.95);
  nearWall(); ctx.lineWidth = big ? 0.55 : 0.48; ctx.strokeStyle = rgba(P.trim.b, 0.85); ctx.stroke();

  if (L.ghost) {
    ctx.beginPath(); ctx.moveTo(sTop[0] + R * 0.14, sTop[1] + 0.05); ctx.lineTo(sTop[0] + R * 0.2, sTop[1] + Hs * 0.35); ctx.lineTo(sTop[0] + R * 0.27, sTop[1] + 0.1);
    ctx.fillStyle = rgba(T.d, 0.85); ctx.fill();
  }
  if (big && !L.ghost) {
    const bx = sTop[0] + R * 0.12, by = sTop[1] + Hs * 0.5;
    ell(ctx, bx, by, 0.55, 0.48); ctx.fillStyle = P.bone.l; ctx.fill();
    ctx.fillStyle = INK_HEX; circ(ctx, bx - 0.17, by - 0.04, 0.13); ctx.fill(); circ(ctx, bx + 0.17, by - 0.04, 0.13); ctx.fill();
  }
}

function bandanaTails(ctx, P, x, y, s, sway, flut) {
  const T = P.bandanaColor, kx = x - 2.2 * s, ky = y - 0.1 * s, f = flut + sway * 0.5;
  smooth(ctx, [[kx + 0.4, ky - 0.4], [kx - 1.5 + f * 0.6, ky + 1.0], [kx - 2.6 + f, ky + 3.2, 0.2], [kx - 1.7 + f, ky + 3.0, 0.2], [kx - 0.5 + f * 0.5, ky + 1.8], [kx + 0.4, ky + 0.6]], true);
  ctx.fillStyle = form(ctx, T, kx - 3, ky, kx, ky + 3, 0.3); ctx.fill(); edge(ctx, T, 0.75);
  smooth(ctx, [[kx + 0.4, ky], [kx - 0.4 + f * 0.4, ky + 1.8], [kx - 0.8 + f * 0.7, ky + 3.9, 0.2], [kx + 0.1 + f * 0.6, ky + 3.5, 0.2], [kx + 0.5, ky + 1.4]], true);
  ctx.fillStyle = form(ctx, T, kx - 1, ky, kx + 1, ky + 4, 0.4); ctx.fill(); edge(ctx, T, 0.75);
}

function bandana(ctx, P, L, x, y, s) {
  const T = P.bandanaColor;
  smooth(ctx, [
    [x + 2.25 * s, y - 1.05 * s], [x + 1.85 * s, y - 2.75 * s], [x + 0.15 * s, y - 3.55 * s],
    [x - 1.85 * s, y - 2.8 * s], [x - 2.55 * s, y - 0.7 * s], [x - 2.1 * s, y + 0.4 * s],
    [x - 1.0 * s, y - 0.6 * s], [x + 0.6 * s, y - 1.3 * s],
  ], true);
  ctx.fillStyle = form(ctx, T, x - 2 * s, y - 3.4 * s, x + 2 * s, y, 0.45); ctx.fill(); grain(ctx, 0.28); edge(ctx, T, 0.85);
  ctx.beginPath();
  ctx.moveTo(x + 1.6 * s, y - 1.4 * s); ctx.quadraticCurveTo(x - 0.4 * s, y - 2.0 * s, x - 2.0 * s, y - 0.4 * s);
  ctx.moveTo(x + 0.8 * s, y - 2.6 * s); ctx.quadraticCurveTo(x - 0.8 * s, y - 2.6 * s, x - 2.1 * s, y - 0.8 * s);
  ctx.lineWidth = 0.3 * s; ctx.strokeStyle = T.a; ctx.stroke();
  ell(ctx, x - 2.25 * s, y - 0.3 * s, 0.8 * s, 0.65 * s, 0.4); ctx.fillStyle = form(ctx, T, x - 3 * s, y - s, x - 1.5 * s, y + 0.5 * s, 0.4); ctx.fill(); edge(ctx, T, 0.65);

  if (L.goggles) {
    // Bartley's brass gunner goggles pushed up on forehead
    line(ctx, x - 2.2 * s, y - 1.3 * s, x + 2.1 * s, y - 1.75 * s, 0.32 * s, P.strap.d);
    for (const [gx, gy, rx, ry] of [[x + 0.5 * s, y - 1.9 * s, 0.65 * s, 0.58 * s], [x + 1.8 * s, y - 1.95 * s, 0.50 * s, 0.54 * s]]) {
      ell(ctx, gx, gy, rx, ry); ctx.fillStyle = '#38d8f0'; ctx.fill();
      ctx.lineWidth = 0.22 * s; ctx.strokeStyle = P.brass.b; ctx.stroke();
      ell(ctx, gx - rx * 0.25, gy - ry * 0.25, rx * 0.3, ry * 0.2, -0.4); ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.fill();
    }
  }
}

function hoodBack(ctx, P, x, y, s, sway, flut) {
  const T = P.hatColor;
  smooth(ctx, [
    [x + 2.4 * s, y + 3.2 * s], [x + 3.2 * s, y - 0.4 * s], [x + 2.45 * s, y - 3.3 * s],
    [x - 0.1 * s, y - 4.4 * s], [x - 2.9 * s + sway * 0.3, y - 4.0 * s],
    [x - 4.3 * s + sway * 0.6, y - 2.4 * s + flut * 0.3, 0.4], [x - 3.7 * s, y + 0.5 * s],
    [x - 4.3 * s + sway * 0.4, SH_Y + 2.8, 0.4], [x - 2.2 * s, SH_Y + 3.4],
    [x + 1.4 * s, SH_Y + 2.8], [x + 3.0 * s, SH_Y + 1.2],
  ], true);
  ctx.fillStyle = form(ctx, T, x - 4 * s, y - 4.2 * s, x + 3 * s, SH_Y + 3, 0.42); ctx.fill(); grain(ctx, 0.25); edge(ctx, T, 0.95);
  ell(ctx, x + 1.15 * s, y + 0.2 * s, 2.75 * s, 3.55 * s, 0.12); ctx.fillStyle = T.d; ctx.fill();
}

function hoodFront(ctx, P, x, y, s) {
  const T = P.hatColor, H = P.hair;
  // Nerissa's lush flowing locks framing her face cleanly without hiding her cheeks
  smooth(ctx, [
    [x - 1.45 * s, y - 2.2 * s], [x - 1.15 * s, y - 0.1 * s], [x - 1.3 * s, y + 3.1 * s, 0.3],
    [x - 2.05 * s, y + 4.3 * s, 0.2], [x - 2.45 * s, y + 1.2 * s], [x - 2.35 * s, y - 1.9 * s],
  ], true);
  ctx.fillStyle = form(ctx, H, x - 2.2 * s, y - 2 * s, x - 0.8 * s, y + 4 * s, 0.4); ctx.fill(); edge(ctx, H, 0.72);
  curve(ctx, x - 1.75 * s, y - 0.8 * s, x - 1.6 * s, y + 1.4 * s, x - 1.85 * s, y + 3.5 * s, 0.2 * s, rgba(H.h, 0.45));
  // far cheek hair wave
  smooth(ctx, [
    [x + 2.3 * s, y - 1.8 * s], [x + 2.7 * s, y - 0.1 * s], [x + 2.6 * s, y + 2.4 * s, 0.3],
    [x + 2.1 * s, y + 1.6 * s], [x + 2.0 * s, y - 1.2 * s],
  ], true);
  ctx.fillStyle = H.s; ctx.fill(); edge(ctx, H, 0.55);

  ctx.save(); headPath(ctx, x, y, s, { face: { style: 'feminine' } }); ctx.clip();
  ell(ctx, x + 0.55 * s, y - 2.85 * s, 3.2 * s, 1.1 * s); ctx.fillStyle = 'rgba(14,8,28,0.28)'; ctx.fill();
  ctx.restore();

  // rolled hood rim with subtle teal magic highlight
  ctx.beginPath(); ctx.ellipse(x + 1.0 * s, y + 0.05 * s, 3.35 * s, 3.85 * s, 0.12, Math.PI * 0.98, Math.PI * 2.2);
  ctx.lineWidth = 1.15 * s; ctx.strokeStyle = form(ctx, T, x - 2 * s, y - 3 * s, x + 3 * s, y + 3 * s, 0.4); ctx.stroke();
  ctx.beginPath(); ctx.ellipse(x + 1.0 * s, y - 0.05 * s, 3.72 * s, 4.22 * s, 0.12, Math.PI * 1.08, Math.PI * 1.72);
  ctx.lineWidth = 0.28 * s; ctx.strokeStyle = rgba(P.trim.b, 0.65); ctx.stroke();
}

function morion(ctx, P, x, y, s) {
  const T = P.hatColor, cy = y - 2.75 * s;
  ctx.beginPath();
  ctx.moveTo(x + 5.2 * s, cy - 1.8 * s);
  ctx.quadraticCurveTo(x + 2.8 * s, cy + 1.4 * s, x - 0.2 * s, cy + 1.3 * s);
  ctx.quadraticCurveTo(x - 3.2 * s, cy + 1.2 * s, x - 5.0 * s, cy - 1.5 * s);
  ctx.quadraticCurveTo(x - 3.0 * s, cy - 1.6 * s, x, cy - 2.0 * s);
  ctx.closePath();
  ctx.fillStyle = form(ctx, T, x - 4 * s, cy - 2 * s, x + 4 * s, cy + 2 * s, 0.45); ctx.fill(); edge(ctx, T, 0.85);
}

/* --------------------------------- arms ----------------------------------- */
let INK = null, INKW = 0;
function paint(ctx, style) {
  if (INK) { ctx.fillStyle = INK; ctx.fill(); ctx.lineWidth = INKW * 2; ctx.strokeStyle = INK; ctx.stroke(); return false; }
  ctx.fillStyle = style; ctx.fill(); return true;
}
function inkStroke(ctx, w, style) {
  if (INK) { ctx.lineWidth = w + INKW * 2; ctx.strokeStyle = INK; ctx.stroke(); return false; }
  ctx.lineWidth = w; ctx.strokeStyle = style; ctx.stroke(); return true;
}
const easeOut = (u) => 1 - (1 - u) * (1 - u);
const smooth01 = (u) => (u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u));

function hand(ctx, P, x, y, r, a, far) {
  const K = far ? P.skinF : P.skin;
  ell(ctx, x, y, r * 1.06, r * 0.86, a || 0);
  if (!paint(ctx, K.b)) return;
  edge(ctx, K, 0.7);
  curve(ctx, x - r * 0.5, y - r * 0.42, x + r * 0.1, y - r * 0.72, x + r * 0.65, y - r * 0.35, 0.24, rgba(K.l, 0.65));
}

function sleeve(ctx, P, L, B, sx, sy, ex, ey, hx, hy, T, far) {
  limbPath(ctx, [[sx, sy, B.arm], [ex, ey, B.arm * 0.9], [hx, hy, B.fore]]);
  if (paint(ctx, crossGrad(ctx, sx, sy, hx, hy, B.arm * 1.4, T))) {
    grain(ctx, 0.25); edge(ctx, T, 0.85);
    curve(ctx, ex - 0.5, ey - 0.4, ex, ey + 0.35, ex + 0.6, ey + 0.2, 0.38, T.a);
  }
  const k = 0.72, cx = ex + (hx - ex) * k, cy = ey + (hy - ey) * k;
  const C = far ? P.coatDark : (L.hat === 'captain' || L.accessory === 'longcoat' ? P.coatDark : T);
  limbPath(ctx, [[cx, cy, B.fore * 1.18], [hx - (hx - cx) * 0.14, hy - (hy - cy) * 0.14, B.fore * 1.14]]);
  if (paint(ctx, far ? C.s : C.b)) {
    edge(ctx, C, 0.8);
    if (!far && (L.hat === 'captain' || L.accessory === 'longcoat')) {
      line(ctx, cx, cy - B.fore * 0.52, cx, cy + B.fore * 0.52, 0.45, P.trim.b);
    }
  }
}

function drawBackArm(ctx, P, L, B, swing, raise) {
  const sx = -B.sh * 0.64, sy = SH_Y + 0.8;
  let hx = sx - 0.6 + swing, hy = sy + 8.6 - Math.abs(swing) * 0.2;
  if (raise > 0) { hx += (sx + 2.0 - hx) * raise; hy += (sy - 8.2 - hy) * raise; }
  const J = ik(sx, sy, hx, hy, 4.8, 4.5, raise > 0.4 ? -1 : 1);
  sleeve(ctx, P, L, B, sx, sy, J[0], J[1], J[2], J[3], L.armour ? P.coatDark : P.coatF, true);
  hand(ctx, P, J[2] + 0.15, J[3] + (raise > 0.4 ? -0.3 : 0.6), raise > 0.4 ? 1.05 : 0.92, 0.3, true);
}

function drawWeaponBehind(ctx, P, L, hx, hy, wa, flash, ta) {
  const w = L.weapon;
  if (w === 'cutlass' || w === 'sabre' || w === 'spectralCutlass') {
    ctx.save(); ctx.translate(hx, hy); ctx.rotate(wa);
    const St = P.steel, isSpec = w === 'spectralCutlass';
    ctx.beginPath();
    ctx.moveTo(1.2, -0.75);
    ctx.quadraticCurveTo(7.0, -1.65, 13.0, -0.3);
    ctx.lineTo(13.8, 0.65);
    ctx.quadraticCurveTo(7.4, 1.25, 1.2, 0.8);
    ctx.closePath();
    let g = null;
    if (!INK) {
      g = ctx.createLinearGradient(0, -1.4, 0, 1.1);
      if (isSpec && P.glow) { g.addColorStop(0, rgba(mix(P.glow, '#ffffff', 0.55), 0.92)); g.addColorStop(1, rgba(P.glow, 0.45)); }
      else { g.addColorStop(0, St.h); g.addColorStop(0.45, St.b); g.addColorStop(1, St.d); }
    }
    if (paint(ctx, g)) {
      edge(ctx, St, 0.72);
      curve(ctx, 2.0, -0.2, 7.2, -0.8, 12.0, 0.0, 0.25, rgba(St.d, 0.65));
      curve(ctx, 2.2, -0.7, 7.2, -1.35, 12.6, -0.3, 0.25, 'rgba(245,250,255,0.72)');
    }
    ctx.beginPath(); ctx.rect(-2.2, -0.55, 3.2, 1.1); paint(ctx, P.leather.b);
    ctx.beginPath(); ctx.rect(0.9, -1.75, 0.65, 3.5); paint(ctx, P.brass.b);
    ctx.beginPath(); ctx.moveTo(1.2, 1.5); ctx.quadraticCurveTo(-0.5, 3.1, -2.5, 0.6);
    inkStroke(ctx, 0.45, P.brass.b);
    circ(ctx, -2.5, 0, 0.55); paint(ctx, P.brass.b);
    ctx.restore();
  } else if (w === 'pistol' || w === 'blunderbuss') {
    const heavy = w === 'blunderbuss';
    ctx.save(); ctx.translate(hx, hy); ctx.rotate(wa);
    ctx.beginPath();
    ctx.moveTo(-1.4, -0.9); ctx.lineTo(heavy ? 6.2 : 6.8, -0.75);
    ctx.lineTo(heavy ? 6.2 : 6.8, 0.35); ctx.lineTo(1.5, 0.65);
    ctx.quadraticCurveTo(0.2, 1.0, -0.6, 2.8); ctx.lineTo(-2.4, 2.4); ctx.quadraticCurveTo(-1.6, 0.8, -1.4, -0.9);
    ctx.closePath();
    if (paint(ctx, form(ctx, P.wood, 0, -1, 1, 3, 0.4))) { grain(ctx, 0.25); edge(ctx, P.wood, 0.7); }
    if (heavy) {
      // flared brass blunderbuss bell barrel
      ctx.beginPath();
      ctx.moveTo(0.8, -1.45); ctx.lineTo(7.8, -1.35); ctx.lineTo(10.0, -2.15);
      ctx.lineTo(10.0, 0.35); ctx.lineTo(7.8, -0.35); ctx.lineTo(0.8, -0.35);
      ctx.closePath();
      if (paint(ctx, form(ctx, P.iron, 1, -2, 10, 0, 0.4))) edge(ctx, P.iron, 0.68);
      ctx.beginPath(); ctx.moveTo(7.6, -1.45); ctx.lineTo(10.1, -2.2); ctx.lineTo(10.1, 0.4); ctx.lineTo(7.6, -0.3); ctx.closePath();
      if (paint(ctx, P.brass.b)) edge(ctx, P.brass, 0.6);
    } else {
      ctx.beginPath(); ctx.rect(0.9, -1.35, 8.8, 0.95);
      if (paint(ctx, P.iron.b)) { edge(ctx, P.iron, 0.65); line(ctx, 1.2, -1.2, 9.5, -1.2, 0.22, rgba(P.steel.h, 0.7)); }
      ctx.beginPath(); ctx.rect(9.3, -1.5, 0.65, 1.25); paint(ctx, P.brass.b);
    }
    if (!INK) {
      ctx.beginPath(); ctx.rect(0.2, -1.0, 1.8, 1.1); ctx.fillStyle = P.iron.s; ctx.fill();
      line(ctx, 0.5, -1.0, 0.0, -1.95, 0.45, P.iron.b);
      ell(ctx, -2.0, 2.65, 0.7, 0.45, 0.5); ctx.fillStyle = P.brass.b; ctx.fill();
      if (!heavy) {
        // curling barrel smoke wisp (matches Ishi's reference portrait!)
        const sy = Math.sin(ta * 3.0) * 0.4;
        ctx.beginPath();
        ctx.moveTo(9.8, -1.7);
        ctx.bezierCurveTo(9.6, -3.5, 11.2, -4.6 + sy, 10.0, -6.5 + sy);
        ctx.lineWidth = 0.75; ctx.strokeStyle = 'rgba(215,228,242,0.45)'; ctx.stroke();
      }
      if (flash > 0) {
        glow(ctx, 10.8, -0.9, 5.5 * flash, '#ffc860', 0.7);
        poly(ctx, [[9.8, -1.7], [14.2 + 2 * flash, -0.9], [9.8, -0.1], [11.3, -0.9]]); ctx.fillStyle = rgba('#fff2c0', Math.min(1, flash * 1.4)); ctx.fill();
      }
    }
    ctx.restore();
  }
}

function frontArmPose(L, B, swing, aim, anim) {
  const sx = B.sh * 0.62, sy = SH_Y + 0.9;
  const w = L.weapon;
  let a, reach, wa;
  if (w === 'pistol' || w === 'blunderbuss') { a = aim; reach = 10.6; wa = aim; }
  else if (w === 'lantern') { a = 0.32 + aim * 0.45; reach = 9.0; wa = 0; }
  else if (w === 'hook') { a = 0.65 + aim * 0.5; reach = 8.8; wa = -0.9 + aim * 0.6; }
  else { a = 0.92 + aim * 0.45 + swing * 0.05; reach = 9.2; wa = -0.75 + aim * 0.8; }
  let flash = 0, orbUp = 0, orbK = 0;
  const atk = clamp01(+anim.atk || 0), fid = clamp01(+anim.fidget || 0), cst = clamp01(+anim.castArm || 0);
  const fl = clamp01(+anim.flinch || 0), dsh = clamp01(+anim.dash || 0);
  if (atk > 0) {
    if (w === 'pistol' || w === 'blunderbuss') {
      const kick = atk < 0.1 ? atk / 0.1 : Math.pow(1 - (atk - 0.1) / 0.9, 2);
      const rk = w === 'blunderbuss' ? 1.35 : 1.0;
      a -= 0.48 * kick * rk; wa -= 0.72 * kick * rk; reach -= 1.4 * kick * rk; flash = atk < 0.16 ? 1 - atk / 0.16 : 0;
    } else if (w === 'lantern') {
      const k = Math.sin(atk * Math.PI); reach += 2.2 * k; a -= 0.38 * k; orbK = k;
    } else {
      let da, dw, dr = 0;
      if (atk < 0.24) { const u = easeOut(atk / 0.24); da = -2.1 * u; dw = -1.9 * u; }
      else if (atk < 0.5) { const u = easeOut((atk - 0.24) / 0.26); da = -2.1 + 2.55 * u; dw = -1.9 + 3.8 * u; dr = 1.2 * Math.sin(u * Math.PI); }
      else { const u = smooth01((atk - 0.5) / 0.5); da = 0.45 * (1 - u); dw = 1.9 * (1 - u); }
      a += da; wa += dw; reach += dr;
    }
  }
  if (fid > 0) {
    const env = Math.sin(Math.min(1, fid * 1.15) * Math.PI);
    if (w === 'lantern') { orbUp = env * 2.4 * Math.abs(Math.sin(fid * Math.PI * 2)); a -= 0.45 * env; }
    else { a += (-0.3 - a) * env * 0.75; wa += smooth01(Math.min(1, fid * 1.1)) * TAU * 2; }
  }
  if (cst > 0) {
    const env = cst < 0.2 ? easeOut(cst / 0.2) : 1 - smooth01((cst - 0.65) / 0.35);
    a += (-1.3 - a) * env; wa += (-1.5 - wa) * env; reach += 0.8 * env;
  }
  if (fl > 0) { a -= 0.6 * fl; wa -= 0.7 * fl; reach -= 1.8 * fl; }
  if (dsh > 0) { a += 0.35 * dsh; wa += 0.45 * dsh; }
  const hx0 = sx + Math.cos(a) * reach + swing * 0.5, hy0 = sy + Math.sin(a) * reach;
  const J = ik(sx, sy, hx0, hy0, 4.9, 4.6, 1);
  return { sx, sy, ex: J[0], ey: J[1], hx: J[2], hy: J[3], a, wa, flash, orbUp, orbK };
}

function drawFrontArm(ctx, P, L, B, A, ta) {
  const w = L.weapon, sx = A.sx, sy = A.sy, ex = A.ex, ey = A.ey, hx = A.hx, hy = A.hy, a = A.a, wa = A.wa;
  drawWeaponBehind(ctx, P, L, hx, hy, wa, A.flash, ta);
  sleeve(ctx, P, L, B, sx, sy, ex, ey, hx, hy, L.armour ? P.coatDark : P.coat, false);
  if (w === 'hook') {
    ctx.save(); ctx.translate(hx, hy); ctx.rotate(Math.atan2(hy - ey, hx - ex));
    ctx.beginPath(); ctx.rect(-0.6, -1.6, 2.7, 3.2);
    if (paint(ctx, form(ctx, P.leather, 0, -1.6, 0, 1.6, 0.3))) edge(ctx, P.leather, 0.65);
    ctx.restore();
    ctx.save(); ctx.translate(hx, hy); ctx.rotate(wa + 1.0);
    const St = P.steel;
    ctx.beginPath(); ctx.moveTo(1.8, 0); ctx.lineTo(4.2, 0); ctx.arc(4.2, -2.2, 2.2, Math.PI / 2, -Math.PI * 0.48, true); ctx.lineTo(3.8, -3.7);
    if (inkStroke(ctx, 1.25, St.b)) {
      ctx.beginPath(); ctx.moveTo(1.9, -0.25); ctx.lineTo(4.2, -0.25); ctx.arc(4.2, -2.2, 1.95, Math.PI / 2, -Math.PI * 0.25, true);
      ctx.lineWidth = 0.4; ctx.strokeStyle = rgba(St.h, 0.85); ctx.stroke();
    }
    ctx.restore();
  } else {
    hand(ctx, P, hx + 0.15, hy + 0.15, 0.98, a);
  }
  if (w === 'lantern') {
    // Nerissa's ornate sea-witch lantern (matches reference card!)
    const gc = P.glow || '#46ffe0';
    const lx = hx + 1.4, ly = hy + 2.6 - A.orbUp, ok = A.orbK;
    const sw = Math.sin(ta * 2.2) * 0.08;
    ctx.save(); ctx.translate(lx, ly); ctx.rotate(sw);
    if (!INK) glow(ctx, 0, 2.2, 8.2 + ok * 4, gc, 0.45 + ok * 0.25);
    // bail handle
    ctx.beginPath(); ctx.arc(0, -1.6, 1.4, Math.PI, 0);
    if (inkStroke(ctx, 0.45, P.iron.b)) {}
    // lantern cap
    poly(ctx, [[-1.9, -0.2], [0, -1.4], [1.9, -0.2]]);
    if (paint(ctx, P.iron.d)) edge(ctx, P.iron, 0.6);
    // glowing glass chamber
    poly(ctx, [[-1.6, -0.2], [1.6, -0.2], [1.9, 3.6], [-1.9, 3.6]]);
    if (paint(ctx, INK ? INK : mix(gc, '#ffffff', 0.35))) edge(ctx, P.iron, 0.65);
    if (!INK) {
      circ(ctx, 0, 1.7, 1.25 + ok * 0.3); ctx.fillStyle = '#e8fffb'; ctx.fill();
      line(ctx, -0.7, -0.1, -0.8, 3.5, 0.4, P.iron.d);
      line(ctx, 0.7, -0.1, 0.8, 3.5, 0.4, P.iron.d);
    }
    // base
    poly(ctx, [[-2.1, 3.6], [2.1, 3.6], [1.7, 4.4], [-1.7, 4.4]]);
    if (paint(ctx, P.iron.d)) edge(ctx, P.iron, 0.55);
    ctx.restore();
  }
}

function drawParrot(ctx, P, x, y, ph) {
  const u = ((ph / TAU) % 1 + 1) % 1;
  const flap = u > 0.74 && u < 0.92 ? Math.sin((u - 0.74) * 70) : 0;
  const nod = Math.max(0, Math.sin(ph)) * 0.35;
  const G = P.grey, D = P.greyDark;
  poly(ctx, [[x - 1.1, y - 1.5], [x - 2.4, y + 0.6], [x - 1.7, y + 1.0], [x - 0.5, y - 0.9]]);
  ctx.fillStyle = P.tailRed.b; ctx.fill(); edge(ctx, P.tailRed, 0.65);
  ell(ctx, x - 0.4, y - 2.8, 1.7, 2.5, -0.35);
  ctx.fillStyle = form(ctx, G, x - 2, y - 5, x + 1.4, y - 0.4, 0.45); ctx.fill(); edge(ctx, G, 0.68);
  ctx.save(); ctx.translate(x - 0.9, y - 3.5); ctx.rotate(-0.25 - flap * 0.9);
  ell(ctx, -0.2, 1.2, 1.05, 2.2, 0.15); ctx.fillStyle = form(ctx, D, -1, 0, 1, 3, 0.4); ctx.fill(); edge(ctx, D, 0.6);
  ctx.restore();
  const hx = x + 0.5, hy = y - 5.2 + nod;
  circ(ctx, hx, hy, 1.25); ctx.fillStyle = form(ctx, G, hx - 1, hy - 1, hx + 1, hy + 1, 0.4); ctx.fill(); edge(ctx, G, 0.62);
  ell(ctx, hx + 0.55, hy - 0.05, 0.55, 0.45); ctx.fillStyle = P.bone.l; ctx.fill();
  circ(ctx, hx + 0.6, hy - 0.1, 0.18); ctx.fillStyle = P.eye; ctx.fill();
  ctx.beginPath(); ctx.moveTo(hx + 1.0, hy - 0.55); ctx.quadraticCurveTo(hx + 2.1, hy - 0.5, hx + 1.75, hy + 0.8); ctx.quadraticCurveTo(hx + 1.3, hy + 0.3, hx + 0.95, hy + 0.35); ctx.closePath();
  ctx.fillStyle = P.beak.b; ctx.fill();
  line(ctx, x - 0.6, y - 0.5, x + 0.2, y + 0.2, 0.45, P.beak.s);
}

function drawGhostTail(ctx, P, L, B, ph, sway) {
  const gc = P.glow || '#7dffd8', C = P.coat;
  for (let k = 2; k >= 0; k--) {
    const p2 = ph * 2 + k * 1.7, sw = sway * (1 + k * 0.3);
    const x0 = -B.hip * 0.6 + k * 1.5, y0 = HIP_Y - 1;
    const ex = -5.8 - k * 1.8 + sw * 1.4 + Math.sin(p2) * 1.1, ey = 14.5 + k * 1.1 - Math.abs(Math.sin(p2 * 0.5)) * 1.4;
    limbPath(ctx, [[x0, y0, B.hip * (k === 0 ? 1.8 : 0.9)], [x0 - 0.8 + Math.sin(p2 + 1.2) * 0.8, (y0 + ey) * 0.5, B.hip * (k === 0 ? 1.2 : 0.6)], [ex, ey, 0.3]]);
    const g = ctx.createLinearGradient(0, y0, ex, ey);
    g.addColorStop(0, rgba(k === 0 ? C.b : C.s, 0.95)); g.addColorStop(0.45, rgba(mix(C.s, gc, 0.35), 0.6)); g.addColorStop(1, rgba(gc, 0));
    ctx.fillStyle = g; ctx.fill();
  }
}

/* ================================= MAIN =================================== */
export const IDLE_PERIOD = 2.6;
const BODY = 1, ARM = 2;
const INK_COLOR = '#0b0710';

function render(ctx, look, anim, parts, inkW) {
  const L = resolve(look);
  anim = anim || {};
  const t = +anim.t || 0;
  const ta = anim.ta !== undefined ? +anim.ta : t;
  const walk = +anim.walk || 0;
  const dash = clamp01(+anim.dash || 0);
  const moving = !!anim.moving || dash > 0;
  const hurt = clamp01(+anim.hurt || 0);
  const flinch = clamp01(+anim.flinch || 0);
  const cast = clamp01(+anim.cast || 0);
  let aim = +anim.aim || 0;
  if (aim > 1.4) aim = 1.4; else if (aim < -1.4) aim = -1.4;
  const P = palette(L, hurt);
  const B = BUILDS[L.build];
  const ph = moving ? walk : anim.idle !== undefined ? +anim.idle : (t / IDLE_PERIOD) * TAU;
  let expr = anim.expr;
  if (expr === undefined) expr = hurt > 0.5 ? 'hurt' : dash > 0 || cast > 0 ? 'shout' : ((t + 0.37) % 3.9) < 0.13 ? 'blink' : '';

  const sn = moving ? Math.sin(walk) : 0, cn = moving ? Math.cos(walk) : 0;
  const stride = 3.8 + dash * 1.8;
  const bob = (moving ? 0.9 * Math.abs(sn) - 0.38 : Math.sin(ph) * 0.20) + flinch * 0.32 - cast * 0.28;
  const lean = (moving ? 0.085 + dash * 0.2 : Math.sin(ph + 1.2) * 0.012) - flinch * 0.16 - cast * 0.07;
  const sway = (moving ? -0.95 - 0.38 * Math.sin(walk * 2) - dash * 2.4 : Math.sin(ph + 0.8) * 0.30) + flinch * 0.85;
  const flut = moving ? Math.sin(walk * 2 + 1) * (0.42 + dash * 0.45) : Math.sin(ph * 2) * 0.12 + flinch * 0.35;
  const hs = B.hs * HEAD_K;
  const headBob = moving ? -0.28 * Math.abs(Math.sin(walk - 0.5)) : Math.sin(ph - 0.7) * 0.1;
  const hx = 0.6 - flinch * 0.35 + dash * 0.25, hy = -13.6 + (1 - B.hs) * 0.8 + headBob - flinch * 0.2;
  const headRot = -flinch * 0.13 - cast * 0.09 + dash * 0.05;
  const hatLag = moving ? 0.26 * Math.sin(walk * 2 - 1.3) : Math.sin(ph - 1.4) * 0.05;
  const backSwing = moving ? sn * 3.4 - dash * 2.8 : Math.sin(ph) * 0.28 + flinch * 1.4;

  const prevA = BASEA, prevG = GR, prevI = INK, prevW = INKW;
  ctx.save();
  try {
    BASEA = ctx.globalAlpha;
    const m = ctx.getTransform ? ctx.getTransform() : null;
    GR = m && Math.hypot(m.a, m.b) * B.sc >= 3.2 ? grainFor(ctx) : null;
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    if (B.sc !== 1) { ctx.translate(0, FEET); ctx.scale(B.sc, B.sc); ctx.translate(0, -FEET); }
    if (L.ghost) ctx.translate(0, Math.sin(ph) * 0.85 - 1.2);
    const body = () => { ctx.save(); ctx.translate(0, bob + HIP_Y); ctx.rotate(lean); ctx.translate(0, -HIP_Y); };

    if (parts & BODY) {
      if (L.ghost && P.glow) glow(ctx, -1, -2, 20, P.glow, 0.14);
      body();
      drawBackArm(ctx, P, L, B, backSwing, cast);
      if (L.ghost) {
        ctx.globalAlpha = BASEA * 0.92;
        drawGhostTail(ctx, P, L, B, ph, sway);
        ctx.globalAlpha = BASEA;
      } else if (L.coatLen > 3) skirtBack(ctx, P, L, B, L.coatLen, sway, flut);
      ctx.restore();

      const nearX = 1.0 + stride * sn + flinch * -0.7, farX = -1.1 - stride * sn + flinch * -1.2;
      if (!L.ghost) {
        const hipY = HIP_Y + 0.5 + bob;
        drawLeg(ctx, P, B, -1.0, hipY, farX, FEET - 0.7, Math.max(0, -cn) * 2.6, cn < 0 ? -cn * 0.32 - 0.08 : 0, true);
        drawLeg(ctx, P, B, 1.1, hipY, nearX, FEET, Math.max(0, cn) * 2.6, cn > 0 ? cn * 0.32 - 0.08 : 0, false);
      }

      body();
      if (L.ghost) ctx.globalAlpha = BASEA * 0.94;
      if (!L.ghost && L.coatLen > 1) skirtFront(ctx, P, L, B, L.coatLen, sway, flut, nearX - 1.0);
      drawTorso(ctx, P, L, B, t, null);
      drawWaistExtras(ctx, P, L, B, t, sway, flut);
      drawCollar(ctx, P, L, B);
      drawHairBack(ctx, P, L, hx, hy, hs, ph, sway, flut);
      if (L.hat === 'bandana') bandanaTails(ctx, P, hx, hy, hs, sway, flut);
      if (L.accessory === 'parrot') drawParrot(ctx, P, -B.sh * 0.85, SH_Y - 0.2 + (moving ? -Math.abs(cn) * 0.25 : 0), ph);
      if (L.hat === 'hood') hoodBack(ctx, P, hx, hy, hs, sway, flut);
      else drawNeck(ctx, P, hx, hy, hs);
      drawCravat(ctx, P, L);

      ctx.save();
      if (headRot) { ctx.translate(hx, hy + 2.4 * hs); ctx.rotate(headRot); ctx.translate(-hx, -hy - 2.4 * hs); }
      drawFace(ctx, P, L, hx, hy, hs, expr);
      if (L.beard) drawBeard(ctx, P, L, hx, hy, hs, expr);
      drawHairCap(ctx, P, L, hx, hy, hs);
      const hy2 = hy + hatLag;
      if (L.hat === 'captain' || L.hat === 'tricorn') {
        tricorn(ctx, P, L, hx - 0.25, hy2 - 2.85 * hs, (L.hat === 'captain' ? 4.65 : 4.25) * hs, t, sway, flut);
      } else if (L.hat === 'bandana') {
        bandana(ctx, P, L, hx, hy2, hs);
      } else if (L.hat === 'hood') {
        hoodFront(ctx, P, hx, hy, hs);
      } else if (L.hat === 'helm') {
        morion(ctx, P, hx - 0.1, hy2, hs);
      }
      ctx.restore();
      if (L.ghost) ctx.globalAlpha = BASEA;
      ctx.restore();
    }

    if (parts & ARM) {
      body();
      if (L.ghost) ctx.globalAlpha = BASEA * 0.94;
      const arm = frontArmPose(L, B, -sn, aim, anim);
      if (inkW > 0) { INK = INK_COLOR; INKW = inkW; const g0 = GR; GR = null; drawFrontArm(ctx, P, L, B, arm, ta); INK = null; GR = g0; }
      drawFrontArm(ctx, P, L, B, arm, ta);
      ctx.globalAlpha = BASEA;
      ctx.restore();
    }
  } finally {
    ctx.restore();
    BASEA = prevA; GR = prevG; INK = prevI; INKW = prevW;
  }
}

export function drawCharacter(ctx, look, anim) { render(ctx, look, anim, BODY | ARM, 0); }
export function drawHeroBody(ctx, look, anim) { render(ctx, look, anim, BODY, 0); }
export function drawHeroArm(ctx, look, anim, inkW) { render(ctx, look, anim, ARM, inkW || 0); }

/* ================================ HEROES ================================== */
export const HERO_LOOKS = {
  mara: { coat: '#be242c', coatDark: '#621018', trim: '#f5c44c', shirt: '#fbf3e4', pants: '#27344a', boots: '#1f1918', skin: '#f2c5a6', hair: '#733118', hat: 'captain', hatColor: '#241d22', feather: '#fff7e8', build: 'slim', accessory: 'sash', sashColor: '#e0343a', weapon: 'cutlass', glow: '#ff6670', face: { style: 'feminine', beauty: true, mood: 'smirk', iris: '#38b552', brow: 'arched', lips: '#cc3b4c', nose: 'delicate', marks: 'hoop,blush' } },
  bartley: { coat: '#4f7a36', coatDark: '#28421a', trim: '#f2be46', shirt: '#efe2c4', pants: '#4d3a2c', boots: '#231b16', skin: '#d89a78', hair: '#4a2a16', hat: 'bandana', bandanaColor: '#cf2e26', goggles: true, build: 'stout', beard: true, beardColor: '#8c4218', accessory: 'powderBelt', weapon: 'blunderbuss', glow: '#ff9a38', face: { style: 'rugged', mood: 'grin', iris: '#5a3a22', brow: 'none', nose: 'bulb', goldTooth: true, marks: 'soot' } },
  ishi: { coat: '#29589e', coatDark: '#142c54', trim: '#e8cf86', shirt: '#f6f2e8', pants: '#202636', boots: '#141720', skin: '#f3cbb0', hair: '#1d202c', hat: 'tricorn', hatColor: '#1f2c46', feather: '#d4e4f7', build: 'slim', eyepatch: true, accessory: 'longcoat', weapon: 'pistol', glow: '#66c2ff', face: { style: 'feminine', mood: 'smirk', iris: '#325a94', brow: 'sharp', lips: '#bd555c', nose: 'delicate', marks: 'mole' } },
  nerissa: { coat: '#2e2248', coatDark: '#160f26', trim: '#72ffe8', shirt: '#4a356e', pants: '#1a142e', boots: '#120e20', skin: '#f4d6c8', hair: '#4c1c28', hat: 'hood', hatColor: '#251a3d', build: 'slim', accessory: 'shellNecklace', weapon: 'lantern', glow: '#46ffe0', face: { style: 'feminine', beauty: true, mood: 'serene', iris: '#2ae6d4', brow: 'arched', lips: '#c4324e', nose: 'delicate', marks: 'blush,mysticEyes' } },
  kofi: { coat: '#da8a24', coatDark: '#7c4410', trim: '#ffe066', shirt: '#f8f0dc', pants: '#2b4a34', boots: '#241a12', skin: '#804c30', hair: '#181212', hat: 'bandana', bandanaColor: '#24924f', build: 'normal', accessory: 'parrot', weapon: 'sabre', glow: '#ffe066', face: { style: 'masculine', mood: 'beam', iris: '#382012', brow: 'soft', nose: 'broad', marks: 'stud' } },
  jack: { coat: '#5c6f84', coatDark: '#2f3b4a', trim: '#eab444', shirt: '#d6d2c8', pants: '#2c3442', boots: '#181c24', skin: '#d4a080', hair: '#cfd6de', hat: 'none', hatColor: '#5c6f84', build: 'big', beard: true, beardColor: '#dde3ea', armour: false, accessory: 'hookHand', weapon: 'hook', sashColor: '#b82c2c', glow: '#a8d0ff', face: { style: 'rugged', mood: 'scowl', iris: '#4a6275', brow: 'bushy', browColor: '#e2e8ee', nose: 'broad', marks: 'scar' } },
  vex: { coat: '#183d4c', coatDark: '#0c202a', trim: '#6effe2', shirt: '#b0f6ea', pants: '#132a36', boots: '#0a1820', skin: '#aef7e8', hair: '#dcfff6', hat: 'captain', hatColor: '#122630', feather: '#68ffe0', build: 'normal', ghost: true, glow: '#64ffe0', accessory: 'none', weapon: 'spectralCutlass', face: { style: 'spectral', mood: 'leer', brow: 'sharp', browColor: '#9fe8d8', marks: 'gaunt' } },
};
