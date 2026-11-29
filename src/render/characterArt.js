// =============================================================================
// Pirate Invasion: Cursed Tides  -  playable hero art (Canvas 2D, drawn live)
// -----------------------------------------------------------------------------
// drawCharacter(ctx, look, anim)
//   * origin = character centre, faces RIGHT (engine flips), feet at y = +18,
//     hat tops out near y = -30; realistic-heroic proportions (head ~1/6.6 of
//     the figure), seen in a 3/4 top-down view, key light from the upper-left
//   * anim = { t, walk, moving, hurt, dash, aim, flinch, cast, expr, idle, atk, fidget, castArm }
//     (all optional; see drawCharacter below)
//   * faces are drawn in 3/4 view with eyes, brows, nose and mouth; each hero has a resting
//     mood plus blink / hurt / shout / grin expressions (look.face)
//   * in game the body is cached as sprite frames and only the weapon arm is drawn live
//   * matte painted shading: no outlines, only a thin darker edge of the local
//     colour; grain comes from one small noise pattern made once
//   * no shadowBlur / filter / getImageData: cheap enough to draw every frame
// =============================================================================

const TAU = Math.PI * 2;
const FEET = 18;
const KEY = '#fff4d8';     // warm heroic key light (upper-left)
const SHADE = '#121828';   // rich deep shadow
const DEEP = '#09070f';    // crisp comic ink occlusion

// vertical landmarks of the figure (before the build scale)
const SH_Y = -15.0, CH_Y = -10.9, WA_Y = -6.1, HIP_Y = -2.0;
const LEG1 = 9.1, LEG2 = 8.5;
const GRAIN_K = 0.32;   // global strength of the cloth grain
const HEAD_K = 1.14;    // heads a touch larger than life so faces read at gameplay size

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
// one material = a small ramp: lit, base, shadow, deep, crisp comic ink edge, occlusion
function tone(c) {
  const s = mix(desat(c, 0.16), SHADE, 0.44);
  const d = mix(s, DEEP, 0.58);
  return { b: c, l: mix(c, KEY, 0.28), h: mix(c, KEY, 0.54), s: s, d: d, e: 'rgba(11,8,16,0.92)', a: rgba(mix(s, d, 0.5), 0.5) };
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
      const fibre = colA[x] * (0.55 + 0.45 * Math.sin(colP[x] + (y * TAU * 2) / N));   // woven streaks (tileable)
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
    if (p && p.setTransform && typeof DOMMatrix !== 'undefined') p.setTransform(new DOMMatrix([0.3, 0, 0, 0.3, 0, 0]));
  } catch (e) { p = null; }
  _pats.set(ctx, p);
  return p;
}

/* ------------------------------ draw helpers ------------------------------ */
let GR = null;      // grain pattern of the current context
let BASEA = 1;      // globalAlpha the caller gave us
function grain(ctx, a) {
  if (!GR || a <= 0) return;
  ctx.globalAlpha = BASEA * a * GRAIN_K; ctx.fillStyle = GR; ctx.fill(); ctx.globalAlpha = BASEA;
}
function edge(ctx, T, w) { ctx.lineWidth = w ? Math.max(0.65, w * 1.15) : 0.72; ctx.strokeStyle = T.e; ctx.stroke(); }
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
// a limb outline along [x, y, width] joints, with soft rounded ends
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
// matte gradient across a limb: lit edge faces the upper-left light
function crossGrad(ctx, ax, ay, bx, by, w, T, mid) {
  let nx = -(by - ay), ny = bx - ax;
  const l = Math.hypot(nx, ny) || 1; nx /= l; ny /= l;
  if (nx + ny > 0) { nx = -nx; ny = -ny; }
  const cx = (ax + bx) / 2, cy = (ay + by) / 2, r = w * 0.55;
  const g = ctx.createLinearGradient(cx + nx * r, cy + ny * r, cx - nx * r, cy - ny * r);
  g.addColorStop(0, T.l); g.addColorStop(mid === undefined ? 0.38 : mid, T.b); g.addColorStop(1, T.s);
  return g;
}
// matte gradient over an area, lit from the upper-left
function form(ctx, T, x0, y0, x1, y1, mid) {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  g.addColorStop(0, T.l); g.addColorStop(mid === undefined ? 0.45 : mid, T.b); g.addColorStop(1, T.s);
  return g;
}
// deeper four-stop variant for the big cloth masses
function form4(ctx, T, x0, y0, x1, y1) {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  g.addColorStop(0, T.l); g.addColorStop(0.32, T.b); g.addColorStop(0.78, T.s); g.addColorStop(1, mix(T.s, T.d, 0.5));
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
// two-bone IK: returns the middle joint; bend = +1 / -1 picks the side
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
  build: 'normal', beard: false, beardColor: null, eyepatch: false, accessory: 'none', ghost: false, glow: null,
};
// face: mood (see MOODS), iris colour, brow style (soft | arched | sharp | bushy | none), browColor,
// lips, nose (straight | small | broad | bulb), eyes ('glow'), goldTooth, and comma-separated marks:
// hoop, stud, freckles, soot, scar, mole, scales, gaunt
const FACE_DEFAULT = { mood: 'calm', iris: '#4a3423', brow: 'soft', browColor: null, lips: null, nose: 'straight', eyes: null, goldTooth: false, marks: '' };
// sh: shoulder half-width, ch: chest, wa: waist, hip, belly: front bulge, arm/fore: sleeve widths,
// leg/shin: trouser widths, hs: head scale, sc: whole-figure scale about the feet
const BUILDS = {
  slim:   { sh: 5.2, ch: 4.6, wa: 3.5, hip: 4.4, belly: 0, arm: 2.25, fore: 1.85, leg: 3.0, shin: 2.2, hs: 0.95, sc: 0.97 },
  normal: { sh: 6.0, ch: 5.3, wa: 4.4, hip: 4.5, belly: 0.2, arm: 2.6, fore: 2.15, leg: 3.3, shin: 2.45, hs: 1.0, sc: 1.0 },
  stout:  { sh: 6.6, ch: 6.0, wa: 6.3, hip: 5.6, belly: 1.7, arm: 3.0, fore: 2.55, leg: 3.7, shin: 2.8, hs: 1.03, sc: 0.98 },
  big:    { sh: 7.8, ch: 6.8, wa: 5.6, hip: 5.4, belly: 0.6, arm: 3.4, fore: 3.0, leg: 3.9, shin: 3.05, hs: 1.0, sc: 1.07 },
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
  if (!L.coatDark) L.coatDark = mix(L.coat, SHADE, 0.4);
  if (!L.beardColor) L.beardColor = L.hair;
  if (!BUILDS[L.build]) L.build = 'normal';
  L.hairStyle = look.hairStyle || (L.ghost ? 'wisp'
    : L.hat === 'captain' && L.build === 'slim' ? 'long'
    : L.hat === 'tricorn' && L.build === 'slim' ? 'ponytail'
    : L.hat === 'hood' ? 'locks' : 'short');
  L.weapon = look.weapon || (L.accessory === 'hookHand' ? 'hook'
    : (L.hat === 'hood' && L.glow) ? 'orb'
    : L.accessory === 'powderBelt' || L.accessory === 'longcoat' ? 'pistol' : 'cutlass');
  L.sash = look.sashColor || L.trim;
  L.armour = look.armour !== undefined ? !!look.armour : L.hat === 'helm';
  L.coatLen = +look.coatLength || (L.accessory === 'longcoat' ? 13.6
    : L.hat === 'hood' ? 14.6
    : L.build === 'stout' ? 2.6
    : L.hat === 'captain' ? 8.6
    : L.build === 'big' ? 7.2 : 6.4);
  L._pal = new Map();
  _resolved.set(look, L);
  return L;
}
const PAL_KEYS = ['coat', 'coatDark', 'trim', 'shirt', 'pants', 'boots', 'skin', 'hair', 'hatColor', 'bandanaColor', 'feather', 'beardColor', 'sash'];
const FAR_KEYS = ['coat', 'pants', 'boots', 'skin'];
const MATS = {
  iron: '#646e7a', steel: '#b8c8dc', brass: '#eab848', wood: '#7a5230', leather: '#6a4428', strap: '#422c1e',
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
  for (let i = 0; i < FAR_KEYS.length; i++) P[FAR_KEYS[i] + 'F'] = tone(tint(mix(L[FAR_KEYS[i]], SHADE, 0.3)));
  for (const k in MATS) P[k] = tone(tint(MATS[k]));
  P.glow = L.glow ? tint(L.glow) : null;
  P.eye = tint('#1a1210');
  if (L._pal.size > 24) L._pal.clear();
  L._pal.set(key, P);
  return P;
}

/* ================================= LEGS =================================== */
function drawLeg(ctx, P, B, hx, hy, fx, gy, lift, rot, far) {
  const pT = far ? P.pantsF : P.pants, bT = far ? P.bootsF : P.boots;
  const ax = fx, ay = gy - 2.2 - lift;
  const K = ik(hx, hy, ax, ay, LEG1, LEG2, -1);
  const kx = K[0], ky = K[1];
  // trousers
  limbPath(ctx, [[hx, hy, B.leg], [kx, ky, B.leg * 0.8], [ax, ay, B.shin * 0.9]]);
  ctx.fillStyle = crossGrad(ctx, hx, hy, ax, ay, B.leg, pT); ctx.fill(); grain(ctx, 0.3); edge(ctx, pT);
  curve(ctx, kx - 0.9, ky - 1.2, kx + 0.2, ky - 0.2, kx - 0.2, ky + 1.0, 0.35, pT.a);
  // boot shaft up to mid-shin, with a turned-down cuff
  const bx = ax + (kx - ax) * 0.58, by = ay + (ky - ay) * 0.58;
  limbPath(ctx, [[bx, by, B.shin * 1.2], [ax, ay, B.shin * 1.0]]);
  ctx.fillStyle = crossGrad(ctx, bx, by, ax, ay, B.shin * 1.2, bT, 0.3); ctx.fill(); grain(ctx, 0.25); edge(ctx, bT);
  const cx = ax + (kx - ax) * 0.5, cy = ay + (ky - ay) * 0.5;
  limbPath(ctx, [[bx, by, B.shin * 1.24], [bx + (cx - bx) * 0.5, by + (cy - by) * 0.5, B.shin * 1.2]]);
  ctx.fillStyle = bT.b; ctx.fill(); edge(ctx, bT);
  // foot
  ctx.save();
  ctx.translate(ax, ay); ctx.rotate(rot);
  const sw = B.shin * 0.5;
  ctx.beginPath();
  ctx.moveTo(-sw - 0.2, -0.6);
  ctx.lineTo(-sw - 0.3, 2.0);
  ctx.lineTo(3.4, 2.15);
  ctx.quadraticCurveTo(4.4, 2.1, 4.1, 1.0);
  ctx.quadraticCurveTo(3.4, 0.0, 1.4, -0.3);
  ctx.quadraticCurveTo(sw * 0.6, -1.2, -sw - 0.2, -0.6);
  ctx.closePath();
  ctx.fillStyle = bT.s; ctx.fill(); edge(ctx, bT);
  line(ctx, -sw - 0.2, 2.0, 3.6, 2.1, 0.55, bT.d);                       // sole
  curve(ctx, 0.6, -0.2, 2.2, 0.0, 3.4, 0.6, 0.3, rgba(bT.h, 0.45));      // toe-cap sheen
  ctx.restore();
}

/* ============================ COAT & TORSO ================================ */
function skirtBack(ctx, P, L, B, len, sway, flut) {
  const hp = B.hip, top = WA_Y + 1.4;
  const flare = (len - HIP_Y) * 0.1;
  const hl = [-hp - 0.8 - flare + sway, len + flut * 0.4], hr = [hp * 0.75 + sway * 0.3, len - 0.6];
  const pts = [[-hp * 0.6, top], [-hp - 0.2, HIP_Y], [-hp - 0.6 - flare * 0.6 + sway * 0.4, (HIP_Y + len) * 0.5],
    [hl[0], hl[1], 0.6], [(hl[0] + hr[0]) * 0.5, len + 0.5 - flut * 0.3], [hr[0], hr[1], 0.6], [hp * 0.7, HIP_Y + 1], [hp * 0.6, top]];
  smooth(ctx, pts, true);
  ctx.fillStyle = form4(ctx, P.coatF, -hp - 2, top, hp, len); ctx.fill(); grain(ctx, 0.35); edge(ctx, P.coat);
  // lining, seen through the open front
  ctx.save(); ctx.clip();
  poly(ctx, [[-hp * 0.35 + sway * 0.4, top], [hp + 2, top], [hp + 2, len + 2], [-hp * 0.45 + sway * 0.8, len + 2]]);
  ctx.fillStyle = P.coatDark.s; ctx.fill();
  // pleats
  ctx.beginPath();
  ctx.moveTo(-hp * 0.7, HIP_Y + 1); ctx.quadraticCurveTo(-hp - 0.4 + sway * 0.5, (HIP_Y + len) * 0.6, -hp - 0.6 + sway * 0.9, len);
  ctx.moveTo(-hp * 0.2, HIP_Y + 2); ctx.quadraticCurveTo(-hp * 0.5 + sway * 0.5, (HIP_Y + len) * 0.6, -hp * 0.55 + sway * 0.9, len);
  ctx.lineWidth = 0.6; ctx.strokeStyle = P.coat.a; ctx.stroke();
  ctx.restore();
}
function skirtFront(ctx, P, L, B, len, sway, flut, knee) {
  const hp = B.hip, top = WA_Y + 1.6, end = len - 0.8;
  const robe = L.hat === 'hood';
  const ox = robe ? hp * 0.95 + B.belly * 0.3 : L.accessory === 'longcoat' ? hp * 0.5 : hp * 0.28;   // the front opening
  const kx = knee * (robe ? 0.45 : 0.3);
  const pts = [[-hp * 0.55, top], [ox + B.belly * 0.6, top], [ox + B.belly * 0.3 + 0.2, HIP_Y + 1]];
  const hx0 = ox + kx + (robe ? 0.4 : 0.9), hx1 = -hp * 0.8 + sway * 0.7;
  if (robe || L.accessory === 'longcoat') {
    // worn, frayed hem
    for (let i = 0; i <= 6; i++) {
      const k = i / 6, x = hx0 + (hx1 - hx0) * k + (i > 0 && i < 6 ? flut * 0.3 : 0);
      pts.push([x, end - 0.3 + Math.sin(k * Math.PI) * 1.0 + (i % 2 ? 0.45 : -0.1) + flut * 0.3 * k, 0.25]);
    }
  } else {
    pts.push([hx0, end - 0.3, 0.4], [(hx0 + hx1) * 0.5 + kx * 0.2 + sway * 0.2, end + 0.8 + flut * 0.3], [hx1, end + flut * 0.3, 0.4]);
  }
  pts.push([-hp * 0.72, HIP_Y]);
  smooth(ctx, pts, true);
  ctx.fillStyle = form4(ctx, P.coat, -hp - 1, top, hp + 2, end + 1); ctx.fill(); grain(ctx, 0.35); edge(ctx, P.coat);
  // front edge facing (lining turned out) and a soft fold
  ctx.beginPath();
  ctx.moveTo(ox + B.belly * 0.4, top + 1); ctx.quadraticCurveTo(ox + 0.3 + kx * 0.5, (HIP_Y + end) * 0.55, ox + kx + (robe ? 0.3 : 0.7), end - 0.4);
  ctx.lineWidth = 0.8; ctx.strokeStyle = rgba(P.coatDark.s, 0.9); ctx.stroke();
  curve(ctx, -hp * 0.35, HIP_Y + 0.5, -hp * 0.3 + kx * 0.3, (HIP_Y + end) * 0.55, -hp * 0.35 + kx * 0.4 + sway * 0.4, end, 0.5, P.coat.a);
  if (L.hat === 'captain') {
    ctx.beginPath();
    ctx.moveTo(-hp * 0.8 + sway * 0.7, end + flut * 0.3 - 0.4);
    ctx.quadraticCurveTo((ox - hp * 0.8) * 0.5 + kx * 0.6 + sway * 0.4, end + 0.4 + flut * 0.3, ox + kx + 0.8, end - 0.7);
    ctx.lineWidth = 0.45; ctx.strokeStyle = rgba(P.trim.b, 0.7); ctx.stroke();
  }
}
function torsoPath(ctx, B) {
  const sh = B.sh, ch = B.ch, wa = B.wa, hp = B.hip, be = B.belly;
  smooth(ctx, [
    [-1.3, SH_Y - 1.6], [-sh * 0.62, SH_Y - 1.1], [-sh * 0.92, SH_Y + 1.1],
    [-ch, CH_Y + 1.4], [-wa - 0.1, WA_Y + 0.6], [-hp, HIP_Y + 1.4, 0.3], [hp * 0.9, HIP_Y + 1.4, 0.3],
    [wa + be, WA_Y + 0.8], [ch + be * 0.45, CH_Y + 0.4], [sh * 0.8, SH_Y + 1.1], [sh * 0.45, SH_Y - 0.8], [1.4, SH_Y - 1.5],
  ], true);
}
function drawTorso(ctx, P, L, B, t, A) {
  const sh = B.sh, ch = B.ch, wa = B.wa, hp = B.hip, be = B.belly;
  const C = P.coat;
  torsoPath(ctx, B);
  ctx.fillStyle = form4(ctx, C, -sh * 0.9, SH_Y - 1.5, sh * 0.95, HIP_Y + 1.5); ctx.fill(); grain(ctx, 0.35);
  ctx.save(); ctx.clip();
  // the open front: waistcoat / shirt
  const closed = L.accessory === 'longcoat';
  const o = closed ? 0.82 : L.build === 'stout' ? 0.62 : 0.55;
  const op = [[0.6, SH_Y - 1.4], [ch * o + be * 0.3, CH_Y + 0.4], [wa * (o + 0.1) + be * 0.8, WA_Y + 1.2], [hp * (o + 0.05), HIP_Y + 1.6]];
  ctx.beginPath();
  ctx.moveTo(op[0][0], op[0][1]);
  ctx.quadraticCurveTo(op[1][0], op[1][1] - 1.5, op[1][0], op[1][1]);
  ctx.quadraticCurveTo(op[1][0] + 0.2, op[2][1] - 1.5, op[2][0], op[2][1]);
  ctx.lineTo(op[3][0], op[3][1]); ctx.lineTo(sh + 4, HIP_Y + 2); ctx.lineTo(sh + 4, SH_Y - 3); ctx.closePath();
  const U = closed ? P.coatDark : P.shirt;
  ctx.fillStyle = form(ctx, U, -1, SH_Y - 1, sh * 0.9, WA_Y + 1, 0.25); ctx.fill(); grain(ctx, closed ? 0.3 : 0.22);
  if (L.hat !== 'hood') {
    ctx.save(); ctx.clip();
    ctx.fillStyle = P.pants.s; ctx.fillRect(-sh - 4, WA_Y + 2.4, sh * 2 + 8, 8);
    ctx.restore();
  }
  if (!closed) {
    // shirt folds and a shadow from the coat edge
    curve(ctx, op[1][0] + 1.2, CH_Y - 2, op[1][0] + 2.0, CH_Y + 1, op[2][0] + 1.0, WA_Y, 0.4, U.a);
  }
  // lapel edge: lit fold + braid
  ctx.beginPath();
  ctx.moveTo(op[0][0], op[0][1]);
  ctx.quadraticCurveTo(op[1][0], op[1][1] - 1.5, op[1][0], op[1][1]);
  ctx.quadraticCurveTo(op[1][0] + 0.2, op[2][1] - 1.5, op[2][0], op[2][1]);
  ctx.lineTo(op[3][0], op[3][1]);
  ctx.lineWidth = 1.2; ctx.strokeStyle = rgba(C.d, 0.6); ctx.stroke();
  ctx.lineWidth = 0.55; ctx.strokeStyle = L.hat === 'captain' || closed ? rgba(P.trim.b, 0.75) : rgba(C.l, 0.8); ctx.stroke();
  // buttons
  const bc = closed ? P.trim : P.brass;
  for (let i = 0; i < (closed ? 4 : 3); i++) {
    const k = (i + 0.6) / 4;
    circ(ctx, op[1][0] * (1 - k) + op[2][0] * k + (closed ? 1.0 : -0.9), CH_Y - 1 + k * (WA_Y - CH_Y + 2), 0.32);
    ctx.fillStyle = bc.b; ctx.fill();
  }
  // occlusion under the collar (wider under a brim), folds under the arm
  const brim = L.hat === 'captain' || L.hat === 'tricorn' || L.hat === 'helm';
  ell(ctx, brim ? -0.6 : 0.2, SH_Y - 0.4, sh * (brim ? 1.0 : 0.75), brim ? 2.2 : 1.6); ctx.fillStyle = C.a; ctx.fill();
  curve(ctx, -ch * 0.55, CH_Y - 1.5, -ch * 0.75, CH_Y + 2.5, -wa * 0.6, WA_Y + 0.5, 0.55, C.a);
  curve(ctx, sh * 0.35, CH_Y - 1.2, sh * 0.45, CH_Y + 2.2, wa * 0.3 + be * 0.5, WA_Y + 0.8, 0.5, C.a);
  curve(ctx, -sh * 0.75, SH_Y + 0.4, -sh * 0.4, SH_Y - 0.9, -0.6, SH_Y - 1.2, 0.45, rgba(C.h, 0.5));   // lit shoulder ridge
  // key-light rim down the back (keeps dark coats readable on dark ground)
  smooth(ctx, [[-1.3, SH_Y - 1.6], [-sh * 0.62, SH_Y - 1.1], [-sh * 0.92, SH_Y + 1.1], [-ch, CH_Y + 1.4], [-wa - 0.1, WA_Y + 0.6]], false);
  ctx.lineWidth = 0.7; ctx.strokeStyle = rgba(C.h, 0.4); ctx.stroke();
  // the weapon arm's soft shadow across the body
  if (A) { ctx.beginPath(); ctx.moveTo(A.sx + 0.6, A.sy + 0.8); ctx.lineTo(A.ex + 0.7, A.ey + 0.9);
    ctx.lineWidth = B.arm * 1.1; ctx.strokeStyle = 'rgba(8,10,14,0.18)'; ctx.stroke(); }
  // belt or sash band
  const by = WA_Y + 1.7;
  if (L.accessory === 'sash') {
    const S = P.sash;
    ctx.beginPath(); ctx.moveTo(-wa - 1, by - 1.4); ctx.quadraticCurveTo(0, by + 0.2, wa + be + 1.5, by - 1.4);
    ctx.lineTo(wa + be + 1.5, by + 1.6); ctx.quadraticCurveTo(0, by + 3.2, -wa - 1, by + 1.6); ctx.closePath();
    ctx.fillStyle = form(ctx, S, 0, by - 1.5, 0, by + 2.5, 0.35); ctx.fill(); grain(ctx, 0.35);
    curve(ctx, -wa, by - 0.1, 0, by + 1.5, wa + be + 1, by - 0.1, 0.4, S.a);
    curve(ctx, -wa, by + 1.0, 0, by + 2.5, wa + be + 1, by + 1.0, 0.35, S.a);
  } else {
    const T = P.leather;
    curve(ctx, -wa - 1, by - 0.4, 0, by + 1.4, wa + be + 1.5, by - 0.4, 1.7, T.b);
    curve(ctx, -wa - 1, by - 1.0, 0, by + 0.8, wa + be + 1.5, by - 1.0, 0.35, rgba(T.h, 0.5));
    const bx = wa * 0.55 + be * 0.8;
    ctx.beginPath(); ctx.rect(bx - 0.55, by - 0.05, 1.1, 1.2);
    ctx.lineWidth = 0.3; ctx.strokeStyle = P.brass.b; ctx.stroke();
  }
  // gunner's bandolier with powder charges
  if (L.accessory === 'powderBelt') {
    const T = P.strap, a = [sh * 0.85, SH_Y - 0.6], b = [-hp - 1, HIP_Y + 0.6];
    line(ctx, a[0], a[1], b[0], b[1], 2.0, T.b);
    line(ctx, a[0] - 0.5, a[1] - 0.4, b[0] - 0.5, b[1] - 0.4, 0.4, rgba(T.h, 0.45));
    for (let i = 0; i < 4; i++) {
      const k = 0.18 + i * 0.17, x = a[0] + (b[0] - a[0]) * k, y = a[1] + (b[1] - a[1]) * k;
      ctx.beginPath(); ctx.rect(x - 0.55, y + 0.4, 1.1, 2.2);
      ctx.fillStyle = P.wood.b; ctx.fill();
      ctx.beginPath(); ctx.rect(x - 0.6, y + 0.1, 1.2, 0.55); ctx.fillStyle = P.brass.s; ctx.fill();
    }
  }
  // wear: a darned patch on the back of the coat
  if (L.build === 'stout' || L.build === 'normal') {
    const px = -ch * 0.55, py = CH_Y + 1.6;
    ctx.save(); ctx.translate(px, py); ctx.rotate(-0.12);
    ctx.beginPath(); ctx.rect(-1.0, -1.1, 2.1, 2.3);
    ctx.fillStyle = mix(mix(C.b, '#5a4a36', 0.35), C.s, 0.3); ctx.fill();
    ctx.setLineDash([0.35, 0.35]); ctx.lineWidth = 0.18; ctx.strokeStyle = rgba(P.shirt.s, 0.7); ctx.stroke(); ctx.setLineDash([]);
    ctx.restore();
  }
  // iron cuirass
  if (L.armour) {
    const I = P.iron;
    smooth(ctx, [[-ch * 0.8, SH_Y + 0.4], [0.5, SH_Y - 0.6], [ch + be * 0.4 + 0.6, CH_Y], [wa + be + 0.4, WA_Y + 1.2, 0.5], [0, WA_Y + 2.6], [-wa - 0.6, WA_Y + 1.4, 0.5], [-ch - 0.3, CH_Y]], true);
    ctx.fillStyle = form(ctx, I, -ch, SH_Y, ch, WA_Y + 2, 0.4); ctx.fill(); grain(ctx, 0.3); edge(ctx, I, 0.6);
    curve(ctx, -ch * 0.3, SH_Y + 1.5, ch * 0.15, CH_Y - 1.2, ch * 0.3, WA_Y + 0.5, 0.5, rgba(I.h, 0.55));   // ridge sheen
    curve(ctx, ch * 0.55, SH_Y + 1.2, ch * 0.9, CH_Y, wa * 0.9, WA_Y + 0.6, 0.7, I.a);
    ctx.fillStyle = I.h;
    for (let i = 0; i < 5; i++) { circ(ctx, -wa * 0.9 + i * (wa * 0.5), WA_Y + 1.5 + Math.sin(i * 0.8) * 0.4, 0.28); ctx.fill(); }
    ell(ctx, ch * 0.2, CH_Y + 1.6, 1.4, 0.9, 0.4); ctx.fillStyle = 'rgba(92,52,30,0.35)'; ctx.fill();   // rust bloom
  }
  ctx.restore();
  torsoPath(ctx, B); edge(ctx, C, 0.55);
}
function drawCollar(ctx, P, L, B) {
  const C = P.coat;
  if (L.accessory === 'longcoat') {
    // tall standing collar behind the neck
    smooth(ctx, [[-2.8, SH_Y + 0.4], [-3.0, SH_Y - 3.4], [-1.2, SH_Y - 4.6], [0.8, SH_Y - 2.8], [1.2, SH_Y - 0.6], [-0.6, SH_Y - 1.2]], true);
    ctx.fillStyle = form(ctx, C, -3, SH_Y - 4, 1, SH_Y, 0.4); ctx.fill(); grain(ctx, 0.3); edge(ctx, C);
    curve(ctx, -2.7, SH_Y - 3.2, -1.2, SH_Y - 4.5, 0.6, SH_Y - 2.9, 0.4, rgba(C.h, 0.6));
    return;
  }
  if (L.armour || L.hat === 'hood') return;
  smooth(ctx, [[-2.4, SH_Y - 0.2], [-1.8, SH_Y - 2.0], [0.4, SH_Y - 2.0], [1.6, SH_Y - 0.8], [0.2, SH_Y - 0.6]], true);
  ctx.fillStyle = C.l; ctx.fill(); edge(ctx, C);
}
function drawCravat(ctx, P, L, B) {
  const S = P.shirt;
  if (L.armour || L.hat === 'hood' || L.beard || L.ghost) return;
  const T = { l: S.b, b: S.s, s: S.d };
  if (L.hat === 'captain') {
    // linen jabot falling from the stock
    smooth(ctx, [[0.6, SH_Y - 1.6], [1.6, SH_Y - 1.4], [1.8, SH_Y + 0.3], [1.4, SH_Y + 1.6, 0.4], [0.8, SH_Y + 0.5]], true);
    ctx.fillStyle = S.s; ctx.fill(); edge(ctx, S, 0.35);
    return;
  }
  poly(ctx, [[0.3, SH_Y - 1.7], [1.5, SH_Y - 1.5], [1.1, SH_Y + 0.2]]);
  ctx.fillStyle = S.s; ctx.fill();
}
function drawWaistExtras(ctx, P, L, B, t, sway, flut) {
  const wa = B.wa, be = B.belly, by = WA_Y + 1.7;
  if (L.accessory === 'sash') {
    // knot on the near hip with two hanging tails
    const S = P.sash, kx = wa * 0.75 + be, ky = by + 1.0, f = flut * 1.2 + sway * 0.4;
    smooth(ctx, [[kx - 0.4, ky], [kx - 1.6 + f, ky + 4.2], [kx - 1.2 + f * 1.3, ky + 7.0, 0.2], [kx - 0.1 + f, ky + 6.4, 0.2], [kx + 0.4, ky + 3.6], [kx + 0.6, ky]], true);
    ctx.fillStyle = form(ctx, S, kx - 2, ky, kx + 1, ky + 7, 0.3); ctx.fill(); grain(ctx, 0.35); edge(ctx, S);
    smooth(ctx, [[kx + 0.2, ky], [kx + 0.9 + f * 0.6, ky + 3.4], [kx + 1.4 + f * 0.8, ky + 5.4, 0.2], [kx + 2.2 + f * 0.6, ky + 4.8, 0.2], [kx + 1.3, ky + 0.4]], true);
    ctx.fillStyle = S.s; ctx.fill(); edge(ctx, S);
    ell(ctx, kx + 0.1, ky, 1.0, 0.85, 0.3); ctx.fillStyle = S.l; ctx.fill(); edge(ctx, S, 0.4);
  } else if (L.accessory === 'powderBelt') {
    // powder horn hung on the far hip
    const hx = -B.hip + 0.4, hy = HIP_Y + 0.6, H = P.bone;
    ctx.beginPath();
    ctx.moveTo(hx + 1.6, hy - 0.4);
    ctx.quadraticCurveTo(hx - 1.4, hy + 0.4, hx - 2.0, hy + 4.6);
    ctx.quadraticCurveTo(hx - 0.4, hy + 2.4, hx + 2.0, hy + 1.2);
    ctx.closePath();
    ctx.fillStyle = form(ctx, H, hx - 2, hy, hx + 2, hy + 4, 0.4); ctx.fill(); grain(ctx, 0.3); edge(ctx, H);
    ell(ctx, hx + 1.8, hy + 0.4, 0.6, 0.95, 0.3); ctx.fillStyle = P.brass.b; ctx.fill();
  } else if (L.accessory === 'shellNecklace') {
    ctx.beginPath(); ctx.moveTo(-1.8, SH_Y - 1.2); ctx.quadraticCurveTo(0.8, SH_Y + 3.6, 3.0, SH_Y - 1.0);
    ctx.lineWidth = 0.3; ctx.strokeStyle = P.strap.b; ctx.stroke();
    for (let i = 0; i < 5; i++) {
      const k = (i + 0.5) / 5, x = -1.8 + 4.8 * k, y = SH_Y - 1.1 + Math.sin(k * Math.PI) * 2.2;
      ell(ctx, x, y, 0.45, 0.35, k); ctx.fillStyle = i % 2 ? P.bone.b : P.bone.s; ctx.fill();
    }
    const px = 0.9, py = SH_Y + 1.6;
    if (P.glow) glow(ctx, px, py, 2.6, P.glow, 0.45);
    ctx.beginPath(); ctx.moveTo(px, py - 0.7); ctx.lineTo(px - 0.7, py + 0.4); ctx.lineTo(px, py + 1.3); ctx.lineTo(px + 0.7, py + 0.4); ctx.closePath();
    ctx.fillStyle = P.glow ? mix(P.glow, '#ffffff', 0.25) : P.bone.l; ctx.fill();
  }
  if (L.build === 'normal' && !L.ghost && L.accessory !== 'sash') {
    // a leather pouch on the far hip
    const T = P.leather, x = -B.wa - 0.2, y = by + 0.8;
    smooth(ctx, [[x - 0.6, y], [x + 1.8, y], [x + 1.9, y + 2.4, 0.4], [x - 0.8, y + 2.6, 0.4]], true);
    ctx.fillStyle = form(ctx, T, x - 1, y, x + 2, y + 2.6, 0.4); ctx.fill(); edge(ctx, T);
    line(ctx, x - 0.6, y + 0.9, x + 1.8, y + 0.9, 0.3, T.a);
  }
}

/* ================================= HEAD =================================== */
// A 3/4 view: the face is turned to the right and toward the camera, so both eyes, the nose
// silhouette and the mouth read even at gameplay size. Coordinates are in head units (s).
function headPath(ctx, x, y, s) {
  ctx.beginPath();
  ctx.moveTo(x - 1.55 * s, y + 1.8 * s);
  ctx.bezierCurveTo(x - 2.8 * s, y + 0.9 * s, x - 2.8 * s, y - 2.3 * s, x - 0.85 * s, y - 3.2 * s);
  ctx.bezierCurveTo(x + 0.7 * s, y - 3.8 * s, x + 2.45 * s, y - 2.95 * s, x + 2.6 * s, y - 1.15 * s);
  ctx.quadraticCurveTo(x + 2.78 * s, y - 0.15 * s, x + 2.62 * s, y + 0.6 * s);
  ctx.quadraticCurveTo(x + 2.64 * s, y + 1.75 * s, x + 2.05 * s, y + 2.55 * s);
  ctx.quadraticCurveTo(x + 1.45 * s, y + 3.15 * s, x + 0.72 * s, y + 3.0 * s);
  ctx.quadraticCurveTo(x - 0.35 * s, y + 2.78 * s, x - 0.9 * s, y + 2.05 * s);
  ctx.quadraticCurveTo(x - 1.25 * s, y + 1.86 * s, x - 1.55 * s, y + 1.8 * s);
  ctx.closePath();
}
function drawNeck(ctx, P, x, y, s) {
  const K = P.skinF;
  limbPath(ctx, [[x - 0.1 * s, y + 1.4 * s, 2.5 * s], [x - 0.5 * s, SH_Y - 0.6, 2.8 * s]]);
  ctx.fillStyle = mix(K.b, K.s, 0.35); ctx.fill();
  ell(ctx, x - 0.1 * s, y + 2.7 * s, 1.5 * s, 0.8 * s); ctx.fillStyle = K.a; ctx.fill();
}

// Resting moods (each hero has one) and the momentary expressions that replace them.
// lid / low: how far the upper / lower eyelids close (0..1); bi / bo: inner / outer brow drop.
const MOODS = {
  calm: { lid: 0.12, low: 0, bi: 0, bo: 0, mouth: 'smile' },
  smirk: { lid: 0.22, low: 0.1, bi: 0.1, bo: -0.25, mouth: 'smirk' },
  grin: { lid: 0.1, low: 0.32, bi: -0.12, bo: -0.15, mouth: 'grin' },
  stern: { lid: 0.34, low: 0.12, bi: 0.32, bo: -0.06, mouth: 'flat' },
  serene: { lid: 0.42, low: 0.05, bi: -0.06, bo: 0.04, mouth: 'smile' },
  beam: { lid: 0.02, low: 0.3, bi: -0.26, bo: -0.22, mouth: 'beam' },
  scowl: { lid: 0.36, low: 0.12, bi: 0.4, bo: -0.08, mouth: 'frown' },
  leer: { lid: 0.08, low: 0.18, bi: 0.28, bo: -0.32, mouth: 'leer' },
};
function expression(F, expr) {
  const m = MOODS[F.mood] || MOODS.calm;
  if (expr === 'blink') return { lid: 1, low: 0, bi: m.bi, bo: m.bo, mouth: m.mouth };
  if (expr === 'hurt') return { lid: 1, low: 0, bi: -0.3, bo: 0.22, mouth: 'grimace', squeeze: true };
  if (expr === 'shout') return { lid: 0, low: 0, bi: 0.42, bo: -0.14, mouth: 'open' };
  if (expr === 'grin') return { lid: 0.05, low: 0.38, bi: -0.2, bo: -0.2, mouth: m.mouth === 'leer' ? 'leer' : 'beam' };
  return m;
}
const LASH = '#1b1013';
function eye(ctx, K, cx, cy, rx, ry, s, E, iris, glowCol, sclera, far) {
  ell(ctx, cx, cy - ry * 0.15, rx * 1.3, ry * 1.08); ctx.fillStyle = rgba(K.d, 0.2); ctx.fill();      // socket
  const lw = 0.36 * s;
  if (E.lid >= 0.95) {
    if (E.squeeze) {   // screwed shut: a chevron pointing at the nose
      const d = far ? -1 : 1;
      ctx.beginPath(); ctx.moveTo(cx - d * rx * 0.9, cy - ry * 0.55); ctx.lineTo(cx + d * rx * 0.7, cy); ctx.lineTo(cx - d * rx * 0.9, cy + ry * 0.55);
      ctx.lineWidth = lw; ctx.strokeStyle = LASH; ctx.stroke();
    } else curve(ctx, cx - rx, cy - ry * 0.05, cx, cy + ry * 0.55, cx + rx, cy - ry * 0.05, lw, LASH);
    return;
  }
  ctx.save(); ell(ctx, cx, cy, rx, ry); ctx.fillStyle = sclera; ctx.fill(); ctx.clip();
  const ix = cx + rx * (far ? 0.12 : 0.22), iy = cy + ry * 0.06, ir = Math.min(rx * 0.92, ry * 0.66);
  if (glowCol) {
    circ(ctx, ix, iy, ir); ctx.fillStyle = glowCol; ctx.fill();
    circ(ctx, ix, iy, ir * 0.45); ctx.fillStyle = mix(glowCol, '#ffffff', 0.65); ctx.fill();
  } else {
    circ(ctx, ix, iy, ir); ctx.fillStyle = iris; ctx.fill();
    circ(ctx, ix, iy, ir * 0.52); ctx.fillStyle = '#0a0708'; ctx.fill();
    circ(ctx, ix - ir * 0.36, iy - ir * 0.42, ir * 0.3); ctx.fillStyle = 'rgba(255,255,255,0.92)'; ctx.fill();
  }
  const lidC = mix(K.b, K.s, 0.45);
  if (E.lid > 0) { ctx.fillStyle = lidC; ctx.fillRect(cx - rx - 1, cy - ry - 1, rx * 2 + 2, 1 + ry * 2 * E.lid); }
  if (E.low > 0) { ctx.fillStyle = lidC; ctx.fillRect(cx - rx - 1, cy + ry - ry * 2 * E.low, rx * 2 + 2, ry * 2 * E.low + 1); }
  ctx.restore();
  // lash line along the upper lid
  if (E.lid < 0.04) { ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, 0, Math.PI * 1.08, Math.PI * 1.98); ctx.lineWidth = lw; ctx.strokeStyle = LASH; ctx.stroke(); }
  else {
    const ly = cy - ry + ry * 2 * E.lid, k = (ly - cy) / ry, hw = rx * Math.sqrt(Math.max(0.05, 1 - k * k));
    curve(ctx, cx - hw, ly + ry * 0.06, cx, ly - ry * 0.12, cx + hw, ly + ry * 0.02, lw, LASH);
  }
  if (glowCol) glow(ctx, ix, iy, ry * 2.1, glowCol, 0.5);
}
function brow(ctx, x0, y0, x1, y1, bi, bo, near, s, kind, col) {
  if (near) { y1 += bi * s; y0 += bo * s; } else { y0 += bi * s; y1 += bo * s; }
  if (kind === 'none') {     // singed off: a few stubbly dots
    ctx.fillStyle = rgba(col, 0.5);
    for (let i = 0; i < 4; i++) { const k = (i + 0.5) / 4; circ(ctx, x0 + (x1 - x0) * k, y0 + (y1 - y0) * k - 0.1 * s, 0.09 * s); ctx.fill(); }
    return;
  }
  const w = kind === 'bushy' ? 0.62 : kind === 'sharp' ? 0.27 : 0.36, arch = kind === 'arched' ? 0.42 : kind === 'sharp' ? 0.12 : 0.26;
  ctx.beginPath(); ctx.moveTo(x0, y0); ctx.quadraticCurveTo((x0 + x1) / 2, Math.min(y0, y1) - arch * s, x1, y1);
  ctx.lineWidth = w * s; ctx.strokeStyle = col; ctx.stroke();
  if (kind === 'bushy') { ctx.lineWidth = 0.18 * s; ctx.strokeStyle = rgba('#ffffff', 0.35); ctx.stroke(); }
}
function nose(ctx, K, F, x, y, s) {
  const k = F.nose === 'bulb' ? 0.35 : F.nose === 'broad' ? 0.18 : F.nose === 'small' ? -0.15 : 0;
  ell(ctx, x + 1.98 * s, y + 1.32 * s, 0.55 * s, 0.18 * s); ctx.fillStyle = rgba(K.d, 0.3); ctx.fill();    // cast shadow on the lip
  ctx.beginPath();
  ctx.moveTo(x + 1.42 * s, y - 0.5 * s);
  ctx.quadraticCurveTo(x + 1.85 * s, y + 0.15 * s, x + (2.62 + k) * s, y + (0.78 + k * 0.3) * s);
  ctx.quadraticCurveTo(x + (2.8 + k) * s, y + (1.12 + k * 0.4) * s, x + 2.2 * s, y + (1.12 + k * 0.25) * s);
  ctx.quadraticCurveTo(x + (1.85 - k) * s, y + 1.2 * s, x + (1.66 - k * 0.5) * s, y + 0.95 * s);
  ctx.closePath();
  ctx.fillStyle = form(ctx, K, x + 1.3 * s, y - 0.4 * s, x + 2.7 * s, y + 1.2 * s, 0.5); ctx.fill();
  // the shadow side of the nose (no full outline: it would read as a bar across the face)
  curve(ctx, x + 1.6 * s, y + 0.1 * s, x + 1.72 * s, y + 0.75 * s, x + 2.0 * s, y + 1.1 * s, 0.14 * s, rgba(K.d, 0.55));
  curve(ctx, x + (2.62 + k) * s, y + (0.82 + k * 0.3) * s, x + (2.72 + k) * s, y + (1.08 + k * 0.4) * s, x + 2.25 * s, y + (1.13 + k * 0.25) * s, 0.13 * s, rgba(K.d, 0.6));
  if (F.nose === 'bulb') { ell(ctx, x + (2.45 + k * 0.5) * s, y + 0.86 * s, 0.5 * s, 0.38 * s); ctx.fillStyle = 'rgba(214,80,64,0.3)'; ctx.fill(); }
  ell(ctx, x + 2.12 * s, y + (1.0 + k * 0.2) * s, 0.22 * s, 0.11 * s, 0.3); ctx.fillStyle = K.d; ctx.fill();
  curve(ctx, x + 1.55 * s, y - 0.25 * s, x + 1.85 * s, y + 0.25 * s, x + 2.35 * s, y + 0.62 * s, 0.18 * s, rgba(K.h, 0.55));
}
function mouth(ctx, K, F, shape, x, y, s, dy) {
  const mx = x + 1.6 * s, my = y + (1.8 + (dy || 0)) * s, w = 0.68 * s;
  const lip = F.lips ? F.lips : mix(K.d, '#6e2226', 0.4), dark = '#2a0d10', teeth = '#f1eadb';
  const open = (pts, teethBand, tongue) => {
    smooth(ctx, pts, true); ctx.fillStyle = dark; ctx.fill();
    ctx.save(); ctx.clip();
    if (teethBand) { ctx.fillStyle = teeth; ctx.fillRect(mx - w * 1.3, my - 0.6 * s, w * 2.6, (0.48 + teethBand) * s); }
    if (F.goldTooth && teethBand) { ctx.fillStyle = '#e8b840'; ctx.fillRect(mx + 0.05 * s, my - 0.6 * s, 0.26 * s, (0.48 + teethBand) * s); }
    if (tongue) { ell(ctx, mx, my + 0.55 * s, w * 0.55, 0.3 * s); ctx.fillStyle = '#b0444a'; ctx.fill(); }
    ctx.restore();
    smooth(ctx, pts, true); ctx.lineWidth = 0.2 * s; ctx.strokeStyle = rgba(lip, 0.9); ctx.stroke();
  };
  if (shape === 'smile') curve(ctx, mx - w, my - 0.05 * s, mx - 0.05 * s, my + 0.42 * s, mx + w * 0.85, my - 0.14 * s, 0.3 * s, lip);
  else if (shape === 'smirk') {
    curve(ctx, mx - w * 0.85, my + 0.08 * s, mx + 0.05 * s, my + 0.24 * s, mx + w, my - 0.34 * s, 0.3 * s, lip);
    curve(ctx, mx + w * 0.86, my - 0.48 * s, mx + w * 1.05, my - 0.36 * s, mx + w * 1.0, my - 0.16 * s, 0.16 * s, rgba(K.d, 0.6));
  } else if (shape === 'flat') line(ctx, mx - w * 0.7, my + 0.06 * s, mx + w * 0.66, my + 0.02 * s, 0.28 * s, lip);
  else if (shape === 'frown') curve(ctx, mx - w * 0.8, my + 0.2 * s, mx, my - 0.2 * s, mx + w * 0.75, my + 0.16 * s, 0.3 * s, lip);
  else if (shape === 'grin') open([[mx - w * 1.08, my - 0.14 * s, 0.4], [mx, my + 0.08 * s], [mx + w * 0.98, my - 0.28 * s, 0.4], [mx + w * 0.3, my + 0.62 * s], [mx - w * 0.6, my + 0.5 * s]], 0.12, false);
  else if (shape === 'beam') open([[mx - w * 1.1, my - 0.22 * s, 0.4], [mx, my - 0.1 * s], [mx + w * 1.0, my - 0.34 * s, 0.4], [mx + w * 0.4, my + 0.85 * s], [mx - w * 0.55, my + 0.7 * s]], 0.0, true);
  else if (shape === 'open') open([[mx - w * 0.62, my - 0.18 * s], [mx + w * 0.55, my - 0.24 * s], [mx + w * 0.62, my + 0.55 * s], [mx - 0.05 * s, my + 0.95 * s], [mx - w * 0.68, my + 0.5 * s]], -0.12, true);
  else if (shape === 'grimace') {
    smooth(ctx, [[mx - w * 1.0, my - 0.2 * s, 0.3], [mx + w * 0.92, my - 0.3 * s, 0.3], [mx + w * 0.9, my + 0.32 * s, 0.3], [mx - w * 0.95, my + 0.36 * s, 0.3]], true);
    ctx.fillStyle = teeth; ctx.fill(); ctx.lineWidth = 0.22 * s; ctx.strokeStyle = dark; ctx.stroke();
    line(ctx, mx - w * 0.95, my + 0.07 * s, mx + w * 0.9, my + 0.02 * s, 0.14 * s, dark);
    for (let i = -1; i <= 1; i++) line(ctx, mx + i * w * 0.45, my - 0.2 * s, mx + i * w * 0.45, my + 0.3 * s, 0.1 * s, rgba(dark, 0.7));
  } else if (shape === 'leer') {
    open([[mx - w * 1.2, my - 0.3 * s, 0.3], [mx, my - 0.02 * s], [mx + w * 1.05, my - 0.42 * s, 0.3], [mx + w * 0.3, my + 0.5 * s], [mx - w * 0.7, my + 0.36 * s]], 0.4, false);
    for (let i = -2; i <= 2; i++) line(ctx, mx + i * w * 0.36, my - 0.2 * s, mx + i * w * 0.34, my + 0.3 * s, 0.09 * s, rgba(dark, 0.8));
  }
}
function drawFace(ctx, P, L, x, y, s, expr) {
  const F = L.face, K = L.hat === 'hood' ? P.skinF : P.skin, marks = F.marks;
  const brim = L.hat === 'captain' || L.hat === 'tricorn' || L.hat === 'helm';
  headPath(ctx, x, y, s);
  const g = ctx.createLinearGradient(x - 1.4 * s, y - 3 * s, x + 1.4 * s, y + 3 * s);
  if (brim) { g.addColorStop(0, K.d); g.addColorStop(0.28, K.s); g.addColorStop(0.46, K.b); g.addColorStop(0.7, K.l); g.addColorStop(1, K.s); }
  else { g.addColorStop(0, K.l); g.addColorStop(0.5, K.b); g.addColorStop(1, K.s); }
  ctx.fillStyle = g; ctx.fill(); grain(ctx, 0.12); edge(ctx, K, 0.4);
  ctx.save(); headPath(ctx, x, y, s); ctx.clip();
  ell(ctx, x + 2.75 * s, y + 0.9 * s, 0.7 * s, 2.3 * s, -0.1); ctx.fillStyle = rgba(K.d, 0.2); ctx.fill();          // far side turns from the light
  ell(ctx, x + 0.3 * s, y + 3.05 * s, 2.3 * s, 0.75 * s, -0.25); ctx.fillStyle = K.a; ctx.fill();                  // under the jaw
  if (!L.ghost) { ell(ctx, x + 0.4 * s, y + 1.0 * s, 0.64 * s, 0.36 * s); ctx.fillStyle = 'rgba(214,84,70,0.17)'; ctx.fill(); }
  if (marks.includes('gaunt')) {
    ell(ctx, x + 0.5 * s, y + 1.25 * s, 0.75 * s, 0.42 * s, -0.3); ctx.fillStyle = rgba(K.d, 0.4); ctx.fill();
    ell(ctx, x + 1.55 * s, y - 0.1 * s, 1.75 * s, 0.85 * s); ctx.fillStyle = rgba(K.d, 0.3); ctx.fill();
  }
  if (marks.includes('soot')) {
    ctx.fillStyle = 'rgba(34,26,22,0.36)';
    ell(ctx, x + 0.3 * s, y + 0.85 * s, 0.55 * s, 0.3 * s, 0.4); ctx.fill();
    ell(ctx, x + 1.4 * s, y - 1.55 * s, 0.7 * s, 0.28 * s, -0.2); ctx.fill();
    ell(ctx, x + 2.35 * s, y + 0.25 * s, 0.25 * s, 0.4 * s); ctx.fill();
  }
  ctx.restore();
  // ear (and earring)
  ell(ctx, x - 1.12 * s, y + 0.35 * s, 0.52 * s, 0.85 * s, 0.2); ctx.fillStyle = mix(K.b, K.s, 0.5); ctx.fill(); ctx.lineWidth = 0.13 * s; ctx.strokeStyle = rgba(K.d, 0.7); ctx.stroke();
  ell(ctx, x - 1.05 * s, y + 0.4 * s, 0.24 * s, 0.46 * s, 0.2); ctx.fillStyle = K.a; ctx.fill();
  if (marks.includes('hoop')) { ctx.beginPath(); ctx.arc(x - 1.0 * s, y + 1.45 * s, 0.38 * s, 0, TAU); ctx.lineWidth = 0.16 * s; ctx.strokeStyle = '#f0c24a'; ctx.stroke(); }
  if (marks.includes('stud')) { circ(ctx, x - 0.98 * s, y + 1.1 * s, 0.18 * s); ctx.fillStyle = '#f2c84e'; ctx.fill(); }
  const E = expression(F, expr);
  const glowCol = L.ghost || F.eyes === 'glow' ? (P.glow || '#7dffd8') : null;
  const sclera = L.ghost ? '#0c1416' : F.eyes === 'glow' ? '#cbe9e2' : '#f2eadc';
  const bc = F.browColor ? F.browColor : mix(P.hair.d, '#1a1012', 0.35);
  if (!L.eyepatch) eye(ctx, K, x + 0.72 * s, y - 0.05 * s, 0.6 * s, 0.66 * s, s, E, F.iris, glowCol, sclera, false);
  eye(ctx, K, x + 2.0 * s, y - 0.1 * s, 0.4 * s, 0.6 * s, s, E, F.iris, glowCol, sclera, true);
  brow(ctx, x + 0.08 * s, y - 0.98 * s, x + 1.25 * s, y - 1.08 * s, E.bi, E.bo, true, s, F.brow, bc);
  brow(ctx, x + 1.7 * s, y - 1.1 * s, x + 2.45 * s, y - 0.98 * s, E.bi, E.bo, false, s, F.brow, bc);
  nose(ctx, K, F, x, y, s);
  if (marks.includes('scar')) {
    line(ctx, x + 0.25 * s, y - 1.5 * s, x + 1.1 * s, y + 0.85 * s, 0.34 * s, rgba(K.d, 0.55));
    line(ctx, x + 0.22 * s, y - 1.52 * s, x + 1.07 * s, y + 0.83 * s, 0.14 * s, rgba(mix(K.b, '#ffd8d0', 0.5), 0.9));
  }
  if (marks.includes('mole')) { circ(ctx, x + 2.18 * s, y + 0.72 * s, 0.13 * s); ctx.fillStyle = '#3a2420'; ctx.fill(); }
  if (marks.includes('scales')) {
    ctx.fillStyle = rgba(P.glow || '#46ffe0', 0.55);
    for (let i = 0; i < 5; i++) { ell(ctx, x + (0.05 + i * 0.26) * s, y + (0.75 + (i % 2) * 0.18 - i * 0.05) * s, 0.12 * s, 0.09 * s); ctx.fill(); }
  }
  if (marks.includes('freckles')) {
    ctx.fillStyle = rgba(K.d, 0.45);
    for (let i = 0; i < 6; i++) { circ(ctx, x + (0.2 + (i % 3) * 0.32 + (i > 2 ? 0.15 : 0)) * s, y + (0.72 + (i > 2 ? 0.25 : 0)) * s, 0.07 * s); ctx.fill(); }
  }
  if (!L.beard) mouth(ctx, K, F, E.mouth, x, y, s, 0);
  if (L.eyepatch) {
    line(ctx, x + 0.05 * s, y - 0.3 * s, x - 2.3 * s, y - 1.1 * s, 0.3 * s, P.strap.d);
    line(ctx, x + 1.2 * s, y - 0.62 * s, x + 2.05 * s, y - 2.2 * s, 0.3 * s, P.strap.d);
    ell(ctx, x + 0.7 * s, y - 0.02 * s, 0.82 * s, 0.72 * s, -0.15); ctx.fillStyle = P.strap.d; ctx.fill();
    ell(ctx, x + 0.55 * s, y - 0.22 * s, 0.38 * s, 0.18 * s, -0.3); ctx.fillStyle = rgba(P.strap.h, 0.35); ctx.fill();
  }
}
function drawBeard(ctx, P, L, x, y, s, expr) {
  const T = P.beardColor, long = L.build === 'big', by = long ? 5.7 : 3.9, K = P.skin;
  smooth(ctx, [[x - 0.75 * s, y + 0.15 * s], [x - 1.0 * s, y + 1.5 * s], [x - 0.35 * s, y + 2.75 * s], [x + 0.55 * s, y + (by - 0.45) * s], [x + 1.3 * s, y + by * s, 0.5],
    [x + 2.1 * s, y + (by - 0.85) * s], [x + 2.62 * s, y + 2.1 * s], [x + 2.72 * s, y + 1.25 * s], [x + 2.15 * s, y + 1.6 * s], [x + 1.55 * s, y + 1.5 * s],
    [x + 0.85 * s, y + 1.6 * s], [x + 0.15 * s, y + 1.2 * s], [x - 0.2 * s, y + 0.4 * s]], true);
  ctx.fillStyle = form(ctx, T, x - s, y, x + 2.5 * s, y + by * s, 0.35); ctx.fill(); grain(ctx, 0.3); edge(ctx, T, 0.4);
  ctx.beginPath();
  for (let i = 0; i < 5; i++) {
    const sx = x + (-0.3 + i * 0.6) * s;
    ctx.moveTo(sx, y + 2.0 * s); ctx.quadraticCurveTo(sx + 0.3 * s, y + (by - 1.3) * s, sx + 0.15 * s, y + (by - 0.5 - (i % 2) * 0.6) * s);
  }
  ctx.lineWidth = 0.28 * s; ctx.strokeStyle = T.a; ctx.stroke();
  const E = expression(L.face, expr);
  mouth(ctx, K, L.face, E.mouth, x, y, s, 0.22);
  // moustache over the lip
  smooth(ctx, [[x + 1.5 * s, y + 1.12 * s], [x + 2.45 * s, y + 1.05 * s], [x + 2.9 * s, y + 1.6 * s, 0.4], [x + 2.25 * s, y + 1.68 * s], [x + 1.6 * s, y + 1.52 * s],
    [x + 0.95 * s, y + 1.78 * s, 0.4], [x + 0.62 * s, y + 1.45 * s], [x + 1.05 * s, y + 1.15 * s]], true);
  ctx.fillStyle = form(ctx, T, x + s, y + s, x + 2.5 * s, y + 1.8 * s, 0.3); ctx.fill(); edge(ctx, T, 0.35);
  curve(ctx, x + 1.1 * s, y + 1.25 * s, x + 1.8 * s, y + 1.12 * s, x + 2.5 * s, y + 1.2 * s, 0.16 * s, rgba(T.h, 0.5));
}
// hair masses that hang behind the head / down the back (drawn before the head); ph = body phase
function drawHairBack(ctx, P, L, x, y, s, ph, sway, flut) {
  const H = P.hair, st = L.hairStyle;
  if (st === 'long') {
    smooth(ctx, [[x - 0.6 * s, y - 2.6 * s], [x - 2.5 * s, y - 1.0 * s], [x - 3.0 * s + sway * 0.3, y + 2.4 * s], [x - 3.6 * s + sway * 0.8, SH_Y + 4.2 + flut, 0.5],
      [x - 1.6 * s + sway * 0.6, SH_Y + 3.0], [x - 0.6 * s, SH_Y - 0.5], [x + 0.2 * s, y + 1.0 * s]], true);
    ctx.fillStyle = form(ctx, H, x - 3 * s, y - 2 * s, x + s, SH_Y + 4, 0.4); ctx.fill(); grain(ctx, 0.3); edge(ctx, H);
    ctx.beginPath();
    ctx.moveTo(x - 1.8 * s, y - 0.6 * s); ctx.quadraticCurveTo(x - 2.6 * s, y + 3 * s, x - 2.8 * s + sway * 0.7, SH_Y + 3.6);
    ctx.moveTo(x - 1.0 * s, y + 0.6 * s); ctx.quadraticCurveTo(x - 1.6 * s, y + 3.4 * s, x - 1.7 * s + sway * 0.6, SH_Y + 2.6);
    ctx.lineWidth = 0.35; ctx.strokeStyle = H.a; ctx.stroke();
  } else if (st === 'ponytail') {
    const ex = x - 3.0 * s + sway * 0.8, ey = SH_Y + 3.4 + flut * 0.5;
    limbPath(ctx, [[x - 1.6 * s, y + 0.8 * s, 1.5 * s], [x - 2.5 * s + sway * 0.3, y + 3.2 * s, 1.3 * s], [ex, ey, 0.5]]);
    ctx.fillStyle = form(ctx, H, x - 3 * s, y, x - s, ey, 0.4); ctx.fill(); edge(ctx, H);
    ell(ctx, x - 1.75 * s, y + 1.4 * s, 0.75 * s, 0.45 * s, 0.6); ctx.fillStyle = P.strap.d; ctx.fill();
  } else if (st === 'wisp') {
    const gc = P.glow || H.b;
    for (let k = 0; k < 3; k++) {
      const p2 = ph * 2 + k * 1.9;
      const ex = x - (4.2 + k * 0.8) * s + sway + Math.sin(p2) * 0.6, ey = y + (2.4 + k * 1.6) * s + Math.cos(p2) * 0.5;
      limbPath(ctx, [[x - (0.8 + k * 0.3) * s, y - (2.4 - k * 0.9) * s, 2.0 * s], [x - (2.6 + k * 0.5) * s + Math.sin(p2 + 1) * 0.4, y + (0.4 + k) * s, 1.5 * s], [ex, ey, 0.3]]);
      const g = ctx.createLinearGradient(x, y - 2 * s, ex, ey);
      g.addColorStop(0, rgba(H.b, 0.9)); g.addColorStop(1, rgba(gc, 0.0));
      ctx.fillStyle = g; ctx.fill();
    }
  }
}
// hair over the scalp, under the hat, with each style's fringe
function drawHairCap(ctx, P, L, x, y, s) {
  const H = P.hair;
  if (L.hat === 'hood' || L.hat === 'helm') return;
  smooth(ctx, [[x + 2.35 * s, y - 1.3 * s], [x + 1.9 * s, y - 2.6 * s], [x + 0.7 * s, y - 3.45 * s], [x - 0.95 * s, y - 3.35 * s], [x - 2.45 * s, y - 2.0 * s], [x - 2.72 * s, y - 0.1 * s],
    [x - 1.9 * s, y + 1.5 * s], [x - 1.5 * s, y + 0.45 * s], [x - 0.75 * s, y - 0.4 * s], [x - 0.05 * s, y - 1.3 * s, 0.5], [x + 0.9 * s, y - 1.62 * s], [x + 1.7 * s, y - 1.45 * s]], true);
  ctx.fillStyle = form(ctx, H, x - 2 * s, y - 3 * s, x + s, y + s, 0.45); ctx.fill(); grain(ctx, 0.3); edge(ctx, H, 0.4);
  curve(ctx, x - 1.4 * s, y - 2.6 * s, x - 0.5 * s, y - 3.2 * s, x + 0.8 * s, y - 3.0 * s, 0.35 * s, rgba(H.h, 0.45));
  if (L.hairStyle === 'ponytail') {     // a blunt fringe
    smooth(ctx, [[x - 0.4 * s, y - 2.3 * s], [x + 1.1 * s, y - 2.65 * s], [x + 2.35 * s, y - 1.95 * s], [x + 2.5 * s, y - 1.2 * s, 0.2], [x + 2.0 * s, y - 1.45 * s], [x + 1.5 * s, y - 1.18 * s, 0.2],
      [x + 1.05 * s, y - 1.5 * s], [x + 0.5 * s, y - 1.2 * s, 0.2], [x + 0.05 * s, y - 1.55 * s], [x - 0.5 * s, y - 1.25 * s, 0.2]], true);
    ctx.fillStyle = form(ctx, H, x, y - 2.6 * s, x + 2 * s, y - s, 0.4); ctx.fill(); edge(ctx, H, 0.35);
  } else if (L.hairStyle === 'long') {   // side-swept lock and a lock before the ear
    smooth(ctx, [[x - 0.6 * s, y - 2.2 * s], [x + 1.4 * s, y - 2.5 * s], [x + 2.4 * s, y - 1.6 * s, 0.3], [x + 1.3 * s, y - 1.5 * s], [x + 0.3 * s, y - 1.1 * s, 0.3]], true);
    ctx.fillStyle = form(ctx, H, x, y - 2.5 * s, x + 2 * s, y - s, 0.4); ctx.fill(); edge(ctx, H, 0.35);
    smooth(ctx, [[x - 0.45 * s, y - 1.6 * s], [x - 0.05 * s, y + 0.4 * s], [x - 0.35 * s, y + 2.7 * s, 0.3], [x - 0.95 * s, y + 1.3 * s], [x - 0.95 * s, y - 1.2 * s]], true);
    ctx.fillStyle = H.b; ctx.fill(); edge(ctx, H, 0.4);
  }
}

/* --------------------------------- hats ----------------------------------- */
// cocked hat seen from above and in front: three walls of brim turned up between three points
function tricorn(ctx, P, L, cx, cy, R, t, sway, flut) {
  const T = P.hatColor, big = L.hat === 'captain';
  const F = [cx + R, cy - R * 0.02], N = [cx - R * 0.5, cy - R * 0.42], S = [cx - R * 0.5, cy + R * 0.34];
  const Hn = R * 0.36, Hs = R * 0.27;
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
  // far wall: its inside faces us, in shade
  farWall(); ctx.quadraticCurveTo(nLow[0], nLow[1], N[0], N[1]);
  ctx.fillStyle = mix(T.s, T.d, 0.3); ctx.fill(); edge(ctx, T);
  farWall(); ctx.lineWidth = 0.45; ctx.strokeStyle = rgba(T.h, 0.55); ctx.stroke();
  // crown, its top catching the light
  ctx.beginPath();
  ctx.moveTo(cx - R * 0.47, cy + R * 0.1);
  ctx.bezierCurveTo(cx - R * 0.5, cy - R * 0.7, cx + R * 0.36, cy - R * 0.72, cx + R * 0.38, cy + R * 0.04);
  ctx.closePath();
  ctx.fillStyle = form(ctx, { l: T.h, b: T.l, s: T.s }, cx - R * 0.35, cy - R * 0.6, cx + R * 0.35, cy, 0.4); ctx.fill(); grain(ctx, 0.3); edge(ctx, T);
  curve(ctx, cx - R * 0.44, cy - R * 0.02, cx - R * 0.02, cy - R * 0.14, cx + R * 0.37, cy - R * 0.06, 0.5, T.a);    // crease
  // plume laid along the far wall, its tip drooping over the rear point
  if (big) {
    const F2 = P.feather, w = flut * 0.5 + sway * 0.3;
    const pts = [[nTop[0] + R * 0.3, nTop[1] + Hn * 0.2, 0.5], [nTop[0] - R * 0.05, nTop[1] - 0.3, 1.5], [N[0] + R * 0.15 + w * 0.3, N[1] - Hn * 0.45, 1.8],
      [N[0] - R * 0.16 + w * 0.8, N[1] + R * 0.02, 1.3], [N[0] - R * 0.24 + w * 1.3, N[1] + R * 0.36, 0.3]];
    limbPath(ctx, pts);
    ctx.fillStyle = form(ctx, F2, nTop[0], nTop[1] - 2, N[0] - R * 0.3, N[1] + R * 0.4, 0.45); ctx.fill(); grain(ctx, 0.3); edge(ctx, F2, 0.35);
    ctx.beginPath();
    for (let i = 1; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1];
      for (let j = 0; j < 3; j++) {
        const k = j / 3, px = a[0] + (b[0] - a[0]) * k, py = a[1] + (b[1] - a[1]) * k;
        ctx.moveTo(px, py + 0.1); ctx.lineTo(px - 0.5, py + 0.8);
      }
    }
    ctx.lineWidth = 0.2; ctx.strokeStyle = F2.a; ctx.stroke();
    if (P.glow && L.ghost) glow(ctx, N[0], N[1], 3.0, P.glow, 0.22);
  }
  // rear wall, seen nearly edge-on, lit
  ctx.beginPath();
  ctx.moveTo(N[0], N[1]); ctx.quadraticCurveTo(bTop[0], bTop[1], S[0], S[1]);
  ctx.quadraticCurveTo(bTop[0] + R * 0.3, bTop[1], N[0], N[1]);
  ctx.fillStyle = T.l; ctx.fill(); edge(ctx, T);
  // near wall: outer face towards the camera
  nearWall(); ctx.quadraticCurveTo(sLow[0], sLow[1], S[0], S[1]);
  ctx.fillStyle = form(ctx, T, cx - R * 0.4, sTop[1], cx + R * 0.5, S[1] + R * 0.1, 0.4); ctx.fill(); grain(ctx, 0.3); edge(ctx, T);
  // binding along the turned-up edge
  nearWall(); ctx.lineWidth = big ? 0.5 : 0.4; ctx.strokeStyle = big ? rgba(P.trim.b, 0.8) : rgba(T.h, 0.6); ctx.stroke();
  if (L.ghost) {
    // moth-eaten notch in the near brim
    ctx.beginPath(); ctx.moveTo(sTop[0] + R * 0.14, sTop[1] + 0.05); ctx.lineTo(sTop[0] + R * 0.2, sTop[1] + Hs * 0.35); ctx.lineTo(sTop[0] + R * 0.27, sTop[1] + 0.1);
    ctx.fillStyle = rgba(T.d, 0.8); ctx.fill();
  }
  if (big && !L.ghost) {
    const bx = sTop[0] + R * 0.12, by = sTop[1] + Hs * 0.5;
    ell(ctx, bx, by, 0.55, 0.48); ctx.fillStyle = P.bone.s; ctx.fill();
    ctx.fillStyle = P.bone.d; circ(ctx, bx - 0.17, by - 0.04, 0.12); ctx.fill(); circ(ctx, bx + 0.17, by - 0.04, 0.12); ctx.fill();
  }
}
function bandanaTails(ctx, P, x, y, s, sway, flut) {
  const T = P.bandanaColor, kx = x - 2.2 * s, ky = y - 0.1 * s, f = flut + sway * 0.5;
  smooth(ctx, [[kx + 0.4, ky - 0.4], [kx - 1.6 + f * 0.6, ky + 1.2], [kx - 2.8 + f, ky + 3.6, 0.2], [kx - 1.8 + f, ky + 3.4, 0.2], [kx - 0.6 + f * 0.5, ky + 2.0], [kx + 0.4, ky + 0.6]], true);
  ctx.fillStyle = form(ctx, T, kx - 3, ky, kx, ky + 3, 0.3); ctx.fill(); grain(ctx, 0.3); edge(ctx, T);
  smooth(ctx, [[kx + 0.4, ky], [kx - 0.4 + f * 0.4, ky + 2.0], [kx - 0.9 + f * 0.7, ky + 4.4, 0.2], [kx + 0.1 + f * 0.6, ky + 4.0, 0.2], [kx + 0.6, ky + 1.6]], true);
  ctx.fillStyle = form(ctx, T, kx - 1, ky, kx + 1, ky + 4, 0.4); ctx.fill(); edge(ctx, T);
}
function bandana(ctx, P, x, y, s) {
  const T = P.bandanaColor;
  smooth(ctx, [[x + 2.3 * s, y - 1.05 * s], [x + 1.9 * s, y - 2.75 * s], [x + 0.2 * s, y - 3.55 * s], [x - 1.85 * s, y - 2.8 * s], [x - 2.55 * s, y - 0.7 * s],
    [x - 2.1 * s, y + 0.4 * s], [x - 1.0 * s, y - 0.6 * s], [x + 0.6 * s, y - 1.3 * s]], true);
  ctx.fillStyle = form(ctx, T, x - 2 * s, y - 3.4 * s, x + 2 * s, y, 0.45); ctx.fill(); grain(ctx, 0.35); edge(ctx, T);
  // folds pulled towards the knot
  ctx.beginPath();
  ctx.moveTo(x + 1.6 * s, y - 1.4 * s); ctx.quadraticCurveTo(x - 0.4 * s, y - 2.0 * s, x - 2.0 * s, y - 0.4 * s);
  ctx.moveTo(x + 0.8 * s, y - 2.6 * s); ctx.quadraticCurveTo(x - 0.8 * s, y - 2.6 * s, x - 2.1 * s, y - 0.8 * s);
  ctx.lineWidth = 0.35 * s; ctx.strokeStyle = T.a; ctx.stroke();
  curve(ctx, x - 1.2 * s, y - 2.9 * s, x - 0.2 * s, y - 3.4 * s, x + 1.0 * s, y - 3.1 * s, 0.35 * s, rgba(T.h, 0.45));
  // knot
  ell(ctx, x - 2.25 * s, y - 0.3 * s, 0.85 * s, 0.7 * s, 0.4); ctx.fillStyle = form(ctx, T, x - 3 * s, y - s, x - 1.5 * s, y + 0.5 * s, 0.4); ctx.fill(); edge(ctx, T, 0.4);
}
function hoodBack(ctx, P, x, y, s, sway, flut) {
  const T = P.hatColor;
  smooth(ctx, [[x + 2.5 * s, y + 3.4 * s], [x + 3.35 * s, y - 0.4 * s], [x + 2.6 * s, y - 3.5 * s], [x - 0.1 * s, y - 4.7 * s], [x - 3.0 * s + sway * 0.3, y - 4.3 * s],
    [x - 4.6 * s + sway * 0.6, y - 2.6 * s + flut * 0.3, 0.4], [x - 3.9 * s, y + 0.4 * s], [x - 4.7 * s + sway * 0.4, SH_Y + 3.4 * s], [x - 2.4 * s, SH_Y + 4.4 * s],
    [x + 1.5 * s, SH_Y + 3.6 * s], [x + 3.4 * s, SH_Y + 1.6 * s]], true);
  ctx.fillStyle = form(ctx, T, x - 4 * s, y - 4.5 * s, x + 3 * s, SH_Y + 4, 0.42); ctx.fill(); grain(ctx, 0.35); edge(ctx, T);
  // folds of the mantle
  curve(ctx, x - 3.2 * s, y + 1.0 * s, x - 2.6 * s, SH_Y + 1.5, x - 2.0 * s, SH_Y + 4.2 * s, 0.5, T.a);
  curve(ctx, x + 0.4 * s, SH_Y + 1.0, x + 0.9 * s, SH_Y + 2.6, x + 0.6 * s, SH_Y + 3.8 * s, 0.5, T.a);
  // dark opening
  ell(ctx, x + 1.3 * s, y + 0.3 * s, 2.9 * s, 3.75 * s, 0.12); ctx.fillStyle = T.d; ctx.fill();
}
function hoodFront(ctx, P, x, y, s) {
  const T = P.hatColor, H = P.hair;
  // locks falling past the cheek, under the hood
  smooth(ctx, [[x - 0.8 * s, y - 2.4 * s], [x - 0.3 * s, y - 0.4 * s], [x - 0.35 * s, y + 3.0 * s, 0.3], [x - 1.0 * s, y + 4.2 * s, 0.2], [x - 1.5 * s, y + 1.2 * s], [x - 1.7 * s, y - 2.0 * s]], true);
  ctx.fillStyle = form(ctx, H, x - s, y - 2 * s, x + s, y + 4 * s, 0.4); ctx.fill(); grain(ctx, 0.3); edge(ctx, H);
  // shadow cast by the hood over the brow
  ctx.save(); headPath(ctx, x, y, s); ctx.clip();
  ell(ctx, x + 0.6 * s, y - 2.85 * s, 3.4 * s, 1.75 * s); ctx.fillStyle = 'rgba(6,10,12,0.4)'; ctx.fill();
  ctx.restore();
  // the hood's rolled front edge
  ctx.beginPath(); ctx.ellipse(x + 1.15 * s, y + 0.05 * s, 3.25 * s, 3.95 * s, 0.14, Math.PI * 0.98, Math.PI * 2.2);
  ctx.lineWidth = 1.3 * s; ctx.strokeStyle = form(ctx, T, x - 2 * s, y - 3 * s, x + 3 * s, y + 3 * s, 0.4); ctx.stroke();
  ctx.beginPath(); ctx.ellipse(x + 1.15 * s, y - 0.05 * s, 3.7 * s, 4.35 * s, 0.14, Math.PI * 1.08, Math.PI * 1.7);
  ctx.lineWidth = 0.35 * s; ctx.strokeStyle = rgba(T.h, 0.35); ctx.stroke();
}
function morion(ctx, P, x, y, s) {
  const T = P.hatColor, cy = y - 2.75 * s;
  // brim (full)
  const brim = () => {
    ctx.beginPath();
    ctx.moveTo(x + 5.6 * s, cy - 1.9 * s);
    ctx.quadraticCurveTo(x + 3.0 * s, cy + 1.6 * s, x - 0.2 * s, cy + 1.5 * s);
    ctx.quadraticCurveTo(x - 3.4 * s, cy + 1.4 * s, x - 5.4 * s, cy - 1.6 * s);
    ctx.quadraticCurveTo(x - 3.4 * s, cy - 1.7 * s, x, cy - 2.1 * s);
    ctx.quadraticCurveTo(x + 3.4 * s, cy - 2.2 * s, x + 5.6 * s, cy - 1.9 * s);
    ctx.closePath();
  };
  brim();
  ctx.fillStyle = form(ctx, T, x - 5 * s, cy - 2 * s, x + 4 * s, cy + 2 * s, 0.45); ctx.fill(); grain(ctx, 0.3); edge(ctx, T);
  // dome
  ctx.beginPath();
  ctx.moveTo(x - 3.2 * s, cy + 0.2 * s);
  ctx.bezierCurveTo(x - 3.3 * s, cy - 4.0 * s, x + 3.1 * s, cy - 4.1 * s, x + 3.1 * s, cy + 0.1 * s);
  ctx.quadraticCurveTo(x, cy + 1.3 * s, x - 3.2 * s, cy + 0.2 * s);
  ctx.closePath();
  ctx.fillStyle = form(ctx, T, x - 2.5 * s, cy - 3 * s, x + 3 * s, cy + s, 0.4); ctx.fill(); grain(ctx, 0.3); edge(ctx, T);
  // comb
  ctx.beginPath();
  ctx.moveTo(x - 2.4 * s, cy - 2.2 * s);
  ctx.quadraticCurveTo(x - 0.4 * s, cy - 6.4 * s, x + 2.5 * s, cy - 2.4 * s);
  ctx.quadraticCurveTo(x - 0.2 * s, cy - 4.4 * s, x - 2.4 * s, cy - 2.2 * s);
  ctx.closePath();
  ctx.fillStyle = form(ctx, T, x - 2 * s, cy - 5 * s, x + 2 * s, cy - 2 * s, 0.5); ctx.fill(); edge(ctx, T);
  // specular and rust (metal only)
  curve(ctx, x - 2.2 * s, cy - 0.8 * s, x - 1.9 * s, cy - 2.6 * s, x - 0.6 * s, cy - 3.0 * s, 0.4 * s, rgba(mix(T.h, '#ffffff', 0.3), 0.7));
  ell(ctx, x + 1.6 * s, cy - 0.8 * s, 1.0 * s, 0.6 * s, 0.3); ctx.fillStyle = 'rgba(96,52,28,0.35)'; ctx.fill();
  // near lip of the brim over the dome base
  ctx.beginPath();
  ctx.moveTo(x + 5.6 * s, cy - 1.9 * s);
  ctx.quadraticCurveTo(x + 3.0 * s, cy + 1.6 * s, x - 0.2 * s, cy + 1.5 * s);
  ctx.quadraticCurveTo(x - 3.4 * s, cy + 1.4 * s, x - 5.4 * s, cy - 1.6 * s);
  ctx.lineWidth = 0.55 * s; ctx.strokeStyle = rgba(T.h, 0.55); ctx.stroke();
  ctx.fillStyle = T.h;
  for (let i = -2; i <= 2; i++) { circ(ctx, x + i * 1.4 * s, cy + 0.55 * s + (2 - Math.abs(i)) * 0.15 * s, 0.22 * s); ctx.fill(); }
}

/* --------------------------------- arms ----------------------------------- */
// The weapon arm is drawn live every frame (see drawHeroArm). In its ink pass INK is set and
// each shape is painted as a solid silhouette widened by INKW, giving it the same comic contour
// the cached body gets from its baked outline.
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
  ell(ctx, x, y, r * 1.05, r * 0.85, a || 0);
  if (!paint(ctx, K.s)) return;
  edge(ctx, K, 0.35);
  curve(ctx, x - r * 0.5, y - r * 0.45, x + r * 0.1, y - r * 0.75, x + r * 0.7, y - r * 0.35, 0.22, rgba(K.l, 0.6));
}
function sleeve(ctx, P, L, B, sx, sy, ex, ey, hx, hy, T, far) {
  limbPath(ctx, [[sx, sy, B.arm], [ex, ey, B.arm * 0.9], [hx, hy, B.fore]]);
  if (paint(ctx, crossGrad(ctx, sx, sy, hx, hy, B.arm * 1.4, T))) {
    grain(ctx, 0.32); edge(ctx, T);
    curve(ctx, ex - 0.6, ey - 0.4, ex, ey + 0.4, ex + 0.7, ey + 0.2, 0.4, T.a);   // elbow crease
  }
  // turned-back cuff
  const k = 0.74, cx = ex + (hx - ex) * k, cy = ey + (hy - ey) * k;
  const C = far ? P.coatDark : (L.hat === 'captain' ? P.coatDark : T);
  limbPath(ctx, [[cx, cy, B.fore * 1.16], [hx - (hx - cx) * 0.15, hy - (hy - cy) * 0.15, B.fore * 1.12]]);
  if (paint(ctx, far ? C.s : C.b)) edge(ctx, C);
}
// raise: 0..1 lifts the fist overhead (ability shout)
function drawBackArm(ctx, P, L, B, swing, raise) {
  const sx = -B.sh * 0.62, sy = SH_Y + 1.0;
  let hx = sx - 0.4 + swing, hy = sy + 10.4 - Math.abs(swing) * 0.25;
  if (raise > 0) { hx += (sx + 2.2 - hx) * raise; hy += (sy - 9.8 - hy) * raise; }
  const J = ik(sx, sy, hx, hy, 5.8, 5.4, raise > 0.4 ? -1 : 1);
  sleeve(ctx, P, L, B, sx, sy, J[0], J[1], J[2], J[3], L.armour ? P.coatDark : P.coatF, true);
  hand(ctx, P, J[2] + 0.15, J[3] + (raise > 0.4 ? -0.4 : 0.7), raise > 0.4 ? 1.05 : 0.9, 0.3, true);
}
function drawPauldron(ctx, P, x, y, s, far) {
  const I = P.iron;
  for (let i = 2; i >= 0; i--) {
    const yy = y + i * 1.3 * s;
    ctx.beginPath();
    ctx.ellipse(x, yy, (3.0 - i * 0.25) * s, (1.9 - i * 0.2) * s, 0.15, Math.PI * 1.02, Math.PI * 2.05);
    ctx.quadraticCurveTo(x, yy + 1.2 * s, x - 3.0 * s, yy + 0.1 * s);
    ctx.closePath();
    if (paint(ctx, form(ctx, far ? { l: I.b, b: I.s, s: I.d } : I, x - 3 * s, yy - 2 * s, x + 3 * s, yy + s, 0.4))) edge(ctx, I, 0.45);
  }
  if (!INK) curve(ctx, x - 2.2 * s, y - 0.4 * s, x - 1.2 * s, y - 1.7 * s, x + 0.8 * s, y - 1.7 * s, 0.4, rgba(I.h, far ? 0.25 : 0.6));
}
function drawWeaponBehind(ctx, P, L, hx, hy, wa, flash) {
  const w = L.weapon;
  if (w === 'cutlass') {
    ctx.save(); ctx.translate(hx, hy); ctx.rotate(wa);
    const St = P.steel;
    // curved blade with a clipped point
    ctx.beginPath();
    ctx.moveTo(1.3, -0.65);
    ctx.quadraticCurveTo(7.0, -1.2, 12.6, -0.2);
    ctx.lineTo(13.4, 0.6);
    ctx.quadraticCurveTo(7.4, 1.0, 1.3, 0.75);
    ctx.closePath();
    let g = null;
    if (!INK) {
      g = ctx.createLinearGradient(0, -1.2, 0, 1.0);
      if (L.ghost && P.glow) { g.addColorStop(0, rgba(mix(P.glow, '#ffffff', 0.5), 0.9)); g.addColorStop(1, rgba(P.glow, 0.45)); }
      else { g.addColorStop(0, St.h); g.addColorStop(0.45, St.b); g.addColorStop(1, St.d); }
    }
    if (paint(ctx, g)) {
      edge(ctx, St, 0.35);
      curve(ctx, 2.0, -0.2, 7.2, -0.6, 11.8, 0.0, 0.25, rgba(St.d, 0.7));             // fuller
      curve(ctx, 2.2, -0.62, 7.2, -1.12, 12.2, -0.25, 0.2, 'rgba(235,238,236,0.55)');  // edge glint
    }
    // grip, guard and knuckle bow
    ctx.beginPath(); ctx.rect(-2.2, -0.55, 3.2, 1.1); paint(ctx, P.leather.b);
    ctx.beginPath(); ctx.rect(0.9, -1.6, 0.6, 3.2); paint(ctx, P.brass.s);
    ctx.beginPath(); ctx.moveTo(1.2, 1.4); ctx.quadraticCurveTo(-0.5, 3.0, -2.5, 0.6);
    inkStroke(ctx, 0.4, P.brass.s);
    circ(ctx, -2.5, 0, 0.5); paint(ctx, P.brass.s);
    ctx.restore();
  } else if (w === 'pistol') {
    ctx.save(); ctx.translate(hx, hy); ctx.rotate(wa);
    // stock and grip
    ctx.beginPath();
    ctx.moveTo(-1.4, -0.9); ctx.lineTo(6.6, -0.7); ctx.lineTo(6.6, 0.3); ctx.lineTo(1.6, 0.6);
    ctx.quadraticCurveTo(0.2, 1.0, -0.6, 2.8); ctx.lineTo(-2.4, 2.4); ctx.quadraticCurveTo(-1.6, 0.8, -1.4, -0.9);
    ctx.closePath();
    if (paint(ctx, form(ctx, P.wood, 0, -1, 1, 3, 0.4))) { grain(ctx, 0.3); edge(ctx, P.wood, 0.35); }
    // barrel
    ctx.beginPath(); ctx.rect(1.0, -1.25, 8.6, 0.85);
    if (paint(ctx, P.iron.b)) line(ctx, 1.2, -1.15, 9.4, -1.15, 0.18, rgba(P.steel.h, 0.6));
    ctx.beginPath(); ctx.rect(9.2, -1.4, 0.6, 1.15); paint(ctx, P.brass.s);
    if (!INK) {
      // lock and cock
      ctx.beginPath(); ctx.rect(0.2, -1.0, 1.8, 1.1); ctx.fillStyle = P.iron.s; ctx.fill();
      line(ctx, 0.5, -1.0, 0.0, -1.9, 0.45, P.iron.b);
      ell(ctx, -2.0, 2.65, 0.7, 0.45, 0.5); ctx.fillStyle = P.brass.s; ctx.fill();
      if (flash > 0) {   // muzzle flash
        glow(ctx, 10.6, -0.85, 5.5 * flash, '#ffc860', 0.75);
        poly(ctx, [[9.8, -1.6], [13.8 + 2 * flash, -0.85], [9.8, -0.1], [11.2, -0.85]]); ctx.fillStyle = rgba('#fff2c0', Math.min(1, flash * 1.4)); ctx.fill();
      }
    }
    ctx.restore();
  }
}
function frontArmPose(L, B, swing, aim, anim) {
  const sx = B.sh * 0.6, sy = SH_Y + 1.2;
  const w = L.weapon;
  let a, reach, wa;
  if (w === 'pistol') { a = aim; reach = 10.4; wa = aim; }
  else if (w === 'orb') { a = 0.55 + aim * 0.45; reach = 8.6; wa = 0; }
  else if (w === 'hook') { a = 0.75 + aim * 0.5; reach = 9.4; wa = -1.0 + aim * 0.6; }
  else { a = 1.0 + aim * 0.45 + swing * 0.05; reach = 9.6; wa = -0.72 + aim * 0.8; }
  let flash = 0, orbUp = 0, orbK = 0;
  const atk = clamp01(+anim.atk || 0), fid = clamp01(+anim.fidget || 0), cst = clamp01(+anim.castArm || 0);
  const fl = clamp01(+anim.flinch || 0), dsh = clamp01(+anim.dash || 0);
  if (atk > 0) {
    if (w === 'pistol') {          // recoil kick and muzzle flash
      const kick = atk < 0.1 ? atk / 0.1 : Math.pow(1 - (atk - 0.1) / 0.9, 2);
      a -= 0.5 * kick; wa -= 0.75 * kick; reach -= 1.4 * kick; flash = atk < 0.16 ? 1 - atk / 0.16 : 0;
    } else if (w === 'orb') {      // thrust the orb forward
      const k = Math.sin(atk * Math.PI); reach += 2.6 * k; a -= 0.35 * k; orbK = k;
    } else {                        // blade or hook: wind-up, slash, follow-through
      let da, dw, dr = 0;
      if (atk < 0.24) { const u = easeOut(atk / 0.24); da = -2.1 * u; dw = -1.9 * u; }
      else if (atk < 0.5) { const u = easeOut((atk - 0.24) / 0.26); da = -2.1 + 2.55 * u; dw = -1.9 + 3.8 * u; dr = 1.2 * Math.sin(u * Math.PI); }
      else { const u = smooth01((atk - 0.5) / 0.5); da = 0.45 * (1 - u); dw = 1.9 * (1 - u); }
      a += da; wa += dw; reach += dr;
    }
  }
  if (fid > 0) {                    // idle flourish: raise the weapon, twirl it twice, lower it
    const env = Math.sin(Math.min(1, fid * 1.15) * Math.PI);
    if (w === 'orb') { orbUp = env * 5.5 * Math.abs(Math.sin(fid * Math.PI * 2)); a -= 0.5 * env; }
    else { a += (-0.3 - a) * env * 0.75; wa += smooth01(Math.min(1, fid * 1.1)) * TAU * 2; }
  }
  if (cst > 0) {                    // ability shout: weapon thrust to the sky
    const env = cst < 0.2 ? easeOut(cst / 0.2) : 1 - smooth01((cst - 0.65) / 0.35);
    a += (-1.3 - a) * env; wa += (-1.5 - wa) * env; reach += 0.8 * env;
  }
  if (fl > 0) { a -= 0.6 * fl; wa -= 0.7 * fl; reach -= 1.8 * fl; }
  if (dsh > 0) { a += 0.35 * dsh; wa += 0.45 * dsh; }
  const hx0 = sx + Math.cos(a) * reach + swing * 0.6, hy0 = sy + Math.sin(a) * reach;
  const J = ik(sx, sy, hx0, hy0, 5.8, 5.4, 1);
  return { sx: sx, sy: sy, ex: J[0], ey: J[1], hx: J[2], hy: J[3], a: a, wa: wa, flash: flash, orbUp: orbUp, orbK: orbK };
}
function drawFrontArm(ctx, P, L, B, A, ta) {
  const w = L.weapon, sx = A.sx, sy = A.sy, ex = A.ex, ey = A.ey, hx = A.hx, hy = A.hy, a = A.a, wa = A.wa;
  drawWeaponBehind(ctx, P, L, hx, hy, wa, A.flash);
  sleeve(ctx, P, L, B, sx, sy, ex, ey, hx, hy, L.armour ? P.coatDark : P.coat, false);
  if (L.armour) drawPauldron(ctx, P, sx - 0.2, sy - 0.4, 1.0, false);
  if (w === 'hook') {
    ctx.save(); ctx.translate(hx, hy); ctx.rotate(Math.atan2(hy - ey, hx - ex));
    ctx.beginPath(); ctx.rect(-0.6, -1.5, 2.6, 3.0);
    if (paint(ctx, form(ctx, P.leather, 0, -1.5, 0, 1.5, 0.3))) edge(ctx, P.leather, 0.35);
    ctx.restore();
    ctx.save(); ctx.translate(hx, hy); ctx.rotate(wa + 1.0);
    const St = P.steel;
    ctx.beginPath(); ctx.moveTo(1.8, 0); ctx.lineTo(4.0, 0); ctx.arc(4.0, -2.0, 2.0, Math.PI / 2, -Math.PI * 0.45, true); ctx.lineTo(3.6, -3.4);
    if (inkStroke(ctx, 1.15, St.s)) {
      ctx.beginPath(); ctx.moveTo(1.9, -0.25); ctx.lineTo(4.0, -0.25); ctx.arc(4.0, -2.0, 1.75, Math.PI / 2, -Math.PI * 0.2, true);
      ctx.lineWidth = 0.35; ctx.strokeStyle = rgba(St.h, 0.8); ctx.stroke();
    }
    ctx.restore();
  } else {
    hand(ctx, P, hx + 0.15, hy + 0.15, 0.9, a);
  }
  if (w === 'orb') {
    const gc = P.glow || '#58e6c8';
    const ox = hx + 0.8, oy = hy - 3.2 + Math.sin(ta * 2.6) * 0.45 - A.orbUp, ok = A.orbK;
    if (INK) { circ(ctx, ox, oy, 2.1); paint(ctx, INK); return; }
    glow(ctx, ox, oy, 7.0 + ok * 5, gc, 0.42 + ok * 0.3);
    circ(ctx, ox, oy, 2.1 + ok * 0.4);
    const g = ctx.createRadialGradient(ox - 0.6, oy - 0.7, 0.2, ox, oy, 2.2);
    g.addColorStop(0, mix(gc, '#ffffff', 0.55)); g.addColorStop(0.35, gc); g.addColorStop(1, mix(gc, '#0c2a2c', 0.75));
    ctx.fillStyle = g; ctx.fill();
    ell(ctx, ox + 0.35, oy + 0.45, 1.1, 0.7, ta * 0.7); ctx.fillStyle = rgba(mix(gc, '#06181a', 0.6), 0.45); ctx.fill();
    circ(ctx, ox - 0.75, oy - 0.8, 0.35); ctx.fillStyle = 'rgba(235,255,250,0.7)'; ctx.fill();
    for (let i = 0; i < 3; i++) {
      const an = ta * 1.8 + (i * TAU) / 3;
      circ(ctx, ox + Math.cos(an) * 3.4, oy + Math.sin(an) * 1.2, 0.22); ctx.fillStyle = rgba(gc, 0.75); ctx.fill();
    }
  }
}
// ph: body phase (radians) - the parrot nods with it and flaps its wings once per cycle
function drawParrot(ctx, P, x, y, ph) {
  const u = ((ph / TAU) % 1 + 1) % 1;
  const flap = u > 0.74 && u < 0.92 ? Math.sin((u - 0.74) * 70) : 0;
  const nod = Math.max(0, Math.sin(ph)) * 0.35;
  const G = P.grey, D = P.greyDark;
  // red tail hanging over the back of the shoulder
  poly(ctx, [[x - 1.1, y - 1.6], [x - 2.3, y + 0.5], [x - 1.6, y + 0.9], [x - 0.5, y - 1.0]]);
  ctx.fillStyle = P.tailRed.s; ctx.fill(); edge(ctx, P.tailRed, 0.35);
  // body
  ell(ctx, x - 0.4, y - 2.9, 1.7, 2.6, -0.35);
  ctx.fillStyle = form(ctx, G, x - 2, y - 5, x + 1.4, y - 0.4, 0.45); ctx.fill(); grain(ctx, 0.25); edge(ctx, G, 0.35);
  // wing with scalloped coverts
  ctx.save(); ctx.translate(x - 0.9, y - 3.6); ctx.rotate(-0.25 - flap * 0.9);
  ell(ctx, -0.2, 1.3, 1.1, 2.3, 0.15); ctx.fillStyle = form(ctx, D, -1, 0, 1, 3, 0.4); ctx.fill(); edge(ctx, D, 0.3);
  ctx.beginPath(); ctx.arc(-0.3, 0.6, 0.6, 0.2, 2.9); ctx.moveTo(0.4, 1.8); ctx.arc(-0.2, 1.8, 0.6, 0.2, 2.9);
  ctx.lineWidth = 0.15; ctx.strokeStyle = rgba(G.h, 0.22); ctx.stroke();
  ctx.restore();
  // head, pale face patch, black beak
  const hx = x + 0.5, hy = y - 5.4 + nod;
  circ(ctx, hx, hy, 1.25); ctx.fillStyle = form(ctx, G, hx - 1, hy - 1, hx + 1, hy + 1, 0.4); ctx.fill(); edge(ctx, G, 0.3);
  ell(ctx, hx + 0.55, hy - 0.05, 0.55, 0.45); ctx.fillStyle = P.bone.l; ctx.fill();
  circ(ctx, hx + 0.6, hy - 0.1, 0.17); ctx.fillStyle = P.eye; ctx.fill();
  ctx.beginPath(); ctx.moveTo(hx + 1.0, hy - 0.55); ctx.quadraticCurveTo(hx + 2.1, hy - 0.5, hx + 1.75, hy + 0.8); ctx.quadraticCurveTo(hx + 1.3, hy + 0.3, hx + 0.95, hy + 0.35); ctx.closePath();
  ctx.fillStyle = P.beak.b; ctx.fill();
  // feet gripping the shoulder
  line(ctx, x - 0.6, y - 0.6, x + 0.2, y + 0.2, 0.45, P.beak.s);
}
function drawGhostTail(ctx, P, L, B, ph, sway) {
  const gc = P.glow || '#7dffd8', C = P.coat;
  for (let k = 2; k >= 0; k--) {
    const p2 = ph * 2 + k * 1.7, sw = sway * (1 + k * 0.3);
    const x0 = -B.hip * 0.6 + k * 1.6, y0 = HIP_Y - 1;
    const ex = -5.5 - k * 1.8 + sw * 1.5 + Math.sin(p2) * 1.2, ey = 13.5 + k * 1.3 - Math.abs(Math.sin(p2 * 0.5)) * 1.5;
    limbPath(ctx, [[x0, y0, B.hip * (k === 0 ? 1.8 : 0.9)], [x0 - 0.8 + Math.sin(p2 + 1.2) * 0.8, (y0 + ey) * 0.5, B.hip * (k === 0 ? 1.2 : 0.6)], [ex, ey, 0.3]]);
    const g = ctx.createLinearGradient(0, y0, ex, ey);
    g.addColorStop(0, rgba(k === 0 ? C.b : C.s, 0.95)); g.addColorStop(0.45, rgba(mix(C.s, gc, 0.35), 0.6)); g.addColorStop(1, rgba(gc, 0));
    ctx.fillStyle = g; ctx.fill();
  }
  // ragged hem lit by its own cold light
  ctx.beginPath();
  for (let i = 0; i <= 6; i++) {
    const x = -B.hip - 0.5 + (i * (2 * B.hip + 1)) / 6, y = HIP_Y + 2.6 + (i % 2 ? 0.7 : 0) + Math.sin(ph * 4 + i) * 0.35;
    if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y);
  }
  ctx.lineWidth = 0.4; ctx.strokeStyle = rgba(gc, 0.18); ctx.stroke();
}

/* ================================= MAIN =================================== */
export const IDLE_PERIOD = 2.6;   // seconds per breathing cycle when drawn live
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
  // the body phase is the stride when moving, else the breathing cycle; both loop, so cached frames do too
  const ph = moving ? walk : anim.idle !== undefined ? +anim.idle : (t / IDLE_PERIOD) * TAU;
  let expr = anim.expr;
  if (expr === undefined) expr = hurt > 0.5 ? 'hurt' : dash > 0 || cast > 0 ? 'shout' : ((t + 0.37) % 3.9) < 0.13 ? 'blink' : '';

  // gait: legs swing in x, the body dips when the feet are spread
  const sn = moving ? Math.sin(walk) : 0, cn = moving ? Math.cos(walk) : 0;
  const stride = 4.4 + dash * 2.0;
  const bob = (moving ? 1.05 * Math.abs(sn) - 0.45 : Math.sin(ph) * 0.22) + flinch * 0.35 - cast * 0.3;
  const lean = (moving ? 0.095 + dash * 0.22 : Math.sin(ph + 1.2) * 0.012) - flinch * 0.17 - cast * 0.08;
  const sway = (moving ? -1.0 - 0.4 * Math.sin(walk * 2) - dash * 2.6 : Math.sin(ph + 0.8) * 0.32) + flinch * 0.9;
  const flut = moving ? Math.sin(walk * 2 + 1) * (0.45 + dash * 0.5) : Math.sin(ph * 2) * 0.13 + flinch * 0.4;
  const hs = B.hs * HEAD_K;
  const headBob = moving ? -0.32 * Math.abs(Math.sin(walk - 0.5)) : Math.sin(ph - 0.7) * 0.1;
  const hx = 0.75 - flinch * 0.4 + dash * 0.3, hy = -20.45 + (1 - hs) * 0.8 + headBob - flinch * 0.25;
  const headRot = -flinch * 0.14 - cast * 0.1 + dash * 0.06;
  const hatLag = moving ? 0.3 * Math.sin(walk * 2 - 1.3) : Math.sin(ph - 1.4) * 0.06;
  const backSwing = moving ? sn * 4.0 - dash * 3.2 : Math.sin(ph) * 0.3 + flinch * 1.6;

  const prevA = BASEA, prevG = GR, prevI = INK, prevW = INKW;
  ctx.save();
  try {
    BASEA = ctx.globalAlpha;
    // grain only where it can be seen (menus, portraits); in game it would be sub-pixel
    const m = ctx.getTransform ? ctx.getTransform() : null;
    GR = m && Math.hypot(m.a, m.b) * B.sc >= 3.2 ? grainFor(ctx) : null;
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    if (B.sc !== 1) { ctx.translate(0, FEET); ctx.scale(B.sc, B.sc); ctx.translate(0, -FEET); }
    if (L.ghost) ctx.translate(0, Math.sin(ph) * 0.9 - 1.4);
    const body = () => { ctx.save(); ctx.translate(0, bob + HIP_Y); ctx.rotate(lean); ctx.translate(0, -HIP_Y); };

    if (parts & BODY) {
      if (L.ghost && P.glow) glow(ctx, -1, -3, 21, P.glow, 0.14);
      // ---- behind the legs
      body();
      drawBackArm(ctx, P, L, B, backSwing, cast);
      if (L.armour) drawPauldron(ctx, P, -B.sh * 0.62, SH_Y + 0.4, 0.85, true);
      if (L.ghost) {
        ctx.globalAlpha = BASEA * 0.92;
        drawGhostTail(ctx, P, L, B, ph, sway);
        ctx.globalAlpha = BASEA;
      } else if (L.coatLen > 3) skirtBack(ctx, P, L, B, L.coatLen, sway, flut);
      ctx.restore();

      // ---- legs (far one first, a little higher: it stands further from the camera)
      const nearX = 1.0 + stride * sn + flinch * -0.8, farX = -1.2 - stride * sn + flinch * -1.4;
      if (!L.ghost) {
        const hipY = HIP_Y + 0.6 + bob;
        drawLeg(ctx, P, B, -1.1, hipY, farX, FEET - 0.8, Math.max(0, -cn) * 3.0, cn < 0 ? -cn * 0.35 - 0.1 : 0, true);
        drawLeg(ctx, P, B, 1.2, hipY, nearX, FEET, Math.max(0, cn) * 3.0, cn > 0 ? cn * 0.35 - 0.1 : 0, false);
      }

      // ---- body and head
      body();
      if (L.ghost) ctx.globalAlpha = BASEA * 0.94;
      if (!L.ghost && L.coatLen > 1) skirtFront(ctx, P, L, B, L.coatLen, sway, flut, nearX - 1.0);
      drawTorso(ctx, P, L, B, t, null);
      drawWaistExtras(ctx, P, L, B, t, sway, flut);
      drawCollar(ctx, P, L, B);
      drawHairBack(ctx, P, L, hx, hy, hs, ph, sway, flut);
      if (L.hat === 'bandana') bandanaTails(ctx, P, hx, hy, hs, sway, flut);
      if (L.accessory === 'parrot') drawParrot(ctx, P, -B.sh * 0.82, SH_Y - 0.2 + (moving ? -Math.abs(cn) * 0.3 : 0), ph);
      if (L.hat === 'hood') hoodBack(ctx, P, hx, hy, hs, sway, flut);
      else drawNeck(ctx, P, hx, hy, hs);
      drawCravat(ctx, P, L, B);
      ctx.save();
      if (headRot) { ctx.translate(hx, hy + 2.6 * hs); ctx.rotate(headRot); ctx.translate(-hx, -hy - 2.6 * hs); }
      drawFace(ctx, P, L, hx, hy, hs, expr);
      if (L.beard) drawBeard(ctx, P, L, hx, hy, hs, expr);
      drawHairCap(ctx, P, L, hx, hy, hs);
      const hy2 = hy + hatLag;
      if (L.hat === 'captain' || L.hat === 'tricorn') {
        tricorn(ctx, P, L, hx - 0.4, hy2 - 2.6 * hs, (L.hat === 'captain' ? 6.9 : 5.9) * hs, t, sway, flut);
      } else if (L.hat === 'bandana') {
        bandana(ctx, P, hx, hy2, hs);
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

/**
 * Draws a whole hero, live (menus, portraits). Origin = character centre, faces right, feet at y = +18.
 * anim: { t, walk, moving, dash, hurt, aim,
 *         flinch, cast (body poses 0..1), expr ('', 'blink', 'hurt', 'shout', 'grin'),
 *         idle (breathing phase, radians), atk, fidget, castArm (weapon-arm motions 0..1), ta (arm clock) }
 */
export function drawCharacter(ctx, look, anim) { render(ctx, look, anim, BODY | ARM, 0); }
/** Everything except the weapon arm: this part is cached as sprite frames in game. */
export function drawHeroBody(ctx, look, anim) { render(ctx, look, anim, BODY, 0); }
/** Only the weapon arm, with an ink contour inkW units wide (drawn live on top of the cached body). */
export function drawHeroArm(ctx, look, anim, inkW) { render(ctx, look, anim, ARM, inkW || 0); }

/* ================================ HEROES ================================== */
export const HERO_LOOKS = {
  mara: { coat: '#c82b2e', coatDark: '#6e1218', trim: '#f5c44c', shirt: '#f8f2e2', pants: '#27344a', boots: '#1f1918', skin: '#e0ab89', hair: '#6b2c14', hat: 'captain', hatColor: '#1d2230', feather: '#fff4dc', build: 'slim', accessory: 'sash', sashColor: '#ff4242', glow: '#4ce6ff' },
  bartley: { coat: '#548238', coatDark: '#2c481c', trim: '#f2be46', shirt: '#efe2c4', pants: '#4d3a2c', boots: '#231b16', skin: '#d89a78', hair: '#4a2a16', hat: 'bandana', bandanaColor: '#d93228', build: 'stout', beard: true, beardColor: '#7a3e1c', accessory: 'powderBelt', glow: '#ff9a38' },
  ishi: { coat: '#26589c', coatDark: '#132e58', trim: '#e0ecfa', shirt: '#f6f2e8', pants: '#202636', boots: '#141720', skin: '#e8bc9e', hair: '#181822', hat: 'tricorn', hatColor: '#1a2338', feather: '#7ad8ff', build: 'slim', eyepatch: true, accessory: 'longcoat', glow: '#66c2ff' },
  nerissa: { coat: '#1e7872', coatDark: '#0e4242', trim: '#70ffe2', shirt: '#d4f2ec', pants: '#18383a', boots: '#112628', skin: '#d4b29e', hair: '#16383a', hat: 'hood', hatColor: '#165a56', build: 'slim', accessory: 'shellNecklace', glow: '#46ffe0' },
  kofi: { coat: '#d4882a', coatDark: '#7a4412', trim: '#ffe066', shirt: '#f8f0dc', pants: '#2b4a34', boots: '#241a12', skin: '#865336', hair: '#151010', hat: 'bandana', bandanaColor: '#289452', build: 'normal', accessory: 'parrot', glow: '#ffe066' },
  jack: { coat: '#6a7888', coatDark: '#36404e', trim: '#eab444', shirt: '#d8d4cc', pants: '#2c3442', boots: '#181c24', skin: '#d4a080', hair: '#b8c0c8', hat: 'helm', hatColor: '#7a8898', build: 'big', beard: true, beardColor: '#c8d0d8', accessory: 'hookHand', sashColor: '#b82c2c', glow: '#a8d0ff' },
  vex: { coat: '#1e4a58', coatDark: '#0e2834', trim: '#6effe2', shirt: '#b0f6ea', pants: '#132a36', boots: '#0a1820', skin: '#b4f4e4', hair: '#dcfff6', hat: 'captain', hatColor: '#16303c', feather: '#68ffe0', build: 'normal', ghost: true, glow: '#64ffe0', accessory: 'none' },
};
