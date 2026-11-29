/*
 * Pirate Invasion: Cursed Tides - procedural UI icon art.
 *
 * Every icon is drawn with Canvas 2D vector operations only (paths, gradients,
 * shadows). Icons are authored in a normalised 100 x 100 design box and scaled
 * to the requested size. Rendered icons are cached per pixel size, so calling
 * drawIcon() every frame is cheap.
 *
 * Exports:
 *   drawIcon(ctx, id, size)  - draw icon into [0,size] x [0,size] of ctx's transform
 *   iconCanvas(id, size=64)  - cached HTMLCanvasElement (pixel dims = size * dpr, dpr <= 2)
 *   iconURL(id, size=64)     - cached PNG data URL of iconCanvas()
 *   ICON_IDS                 - every supported id
 */

// ============================================================================
// Core constants & state
// ============================================================================

const TAU = Math.PI * 2;
// Engraved / painted style: a thin, partly transparent dark edge instead of a bold ink outline.
const OUT = 'rgba(18,12,8,0.6)'; // edge colour
const LW = 1.5;                  // edge width in design units
const HI = 'rgba(255,240,214,0.2)';
const LO = 'rgba(12,8,14,0.38)';

let K = 1;      // cumulative uniform scale of nested component transforms
let DS = 1;     // device pixels per design unit for the icon being rendered

// ============================================================================
// Palettes
// ============================================================================

// muted, weathered materials: tarnished brass, gunmetal, old iron, aged wood, parchment, oiled leather
const GOLD = ['#e6d4a0', '#c29e5c', '#8c6a32', '#4c3616'];
const STEEL = ['#d8d6ce', '#a4a6a0', '#6c6f6c', '#373a3b'];
const IRON = ['#8e908c', '#56595a', '#2e3032', '#161718'];
const WOOD = ['#a8845c', '#7a5838', '#4e3522', '#2a1a0e'];
const DKWOOD = ['#7c5c42', '#533826', '#33210f', '#1c1108'];
const PARCH = ['#e4d8b8', '#c9b68a', '#9e865c', '#685436'];
const LEATHER = ['#8a6446', '#5c3e26', '#33200f'];
// flame palettes (emissive accents): [outer tip, outer base, mid tip, mid base, core tip, core base]
const FIRE = ['#e0904a', '#8e3016', '#f0bc6a', '#cc6a28', '#fff0cc', '#f4cc84'];
const GFIRE = ['#a2d07c', '#2c6236', '#d6eeae', '#62a25a', '#f4ffe6', '#d6eebe'];
const SFIRE = ['#96ccd0', '#285e74', '#d0eeee', '#56a2b2', '#f4ffff', '#d6f2f2'];
const PFIRE = ['#c09cdc', '#46287a', '#e6d2f4', '#8c6cbc', '#faf4ff', '#eadaf6'];

// ============================================================================
// Colour & gradient helpers
// ============================================================================

function rgba(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
}

function addStops(g, stops) {
  const n = stops.length;
  for (let i = 0; i < n; i++) {
    const s = stops[i];
    if (Array.isArray(s)) g.addColorStop(s[0], s[1]);
    else g.addColorStop(n < 2 ? 0 : i / (n - 1), s);
  }
  return g;
}
const lin = (c, x0, y0, x1, y1, ...s) => addStops(c.createLinearGradient(x0, y0, x1, y1), s);
const rad = (c, x, y, r, ...s) => addStops(c.createRadialGradient(x, y, 0, x, y, r), s);
const radF = (c, fx, fy, x, y, r, ...s) => addStops(c.createRadialGradient(fx, fy, 0, x, y, r), s);
const goldG = (c, x0, y0, x1, y1) => lin(c, x0, y0, x1, y1, ...GOLD);
const woodG = (c, x0, y0, x1, y1, w = WOOD) => lin(c, x0, y0, x1, y1, ...w);
// spherical shading (light from the top-left)
const sphere = (c, x, y, r, pal) =>
  radF(c, x - r * 0.42, y - r * 0.48, x, y, r * 1.08, pal[0], [0.32, pal[1]], [0.78, pal[2]], [1, pal[3]]);

// ============================================================================
// Path helpers (SVG path strings are turned into cached Path2D objects)
// ============================================================================

const pathCache = new Map();
function P(d) {
  if (typeof d !== 'string') return d;
  let p = pathCache.get(d);
  if (!p) { p = new Path2D(d); pathCache.set(d, p); }
  return p;
}
function pCirc(x, y, r) { const p = new Path2D(); p.arc(x, y, r, 0, TAU); return p; }
function pEll(x, y, rx, ry, rot = 0) { const p = new Path2D(); p.ellipse(x, y, rx, ry, rot, 0, TAU); return p; }
function pArc(x, y, r, a0, a1, ccw = false) { const p = new Path2D(); p.arc(x, y, r, a0, a1, ccw); return p; }
function pEArc(x, y, rx, ry, rot, a0, a1, ccw = false) { const p = new Path2D(); p.ellipse(x, y, rx, ry, rot, a0, a1, ccw); return p; }
function pRR(x, y, w, h, r) {
  const p = new Path2D();
  r = Math.max(0, Math.min(r, w / 2, h / 2));
  p.moveTo(x + r, y);
  p.arcTo(x + w, y, x + w, y + h, r);
  p.arcTo(x + w, y + h, x, y + h, r);
  p.arcTo(x, y + h, x, y, r);
  p.arcTo(x, y, x + w, y, r);
  p.closePath();
  return p;
}
function pPoly(pts, close = true) {
  const p = new Path2D();
  p.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) p.lineTo(pts[i], pts[i + 1]);
  if (close) p.closePath();
  return p;
}
function pLine(pts) { // polyline through [[x,y],...]
  const p = new Path2D();
  p.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) p.lineTo(pts[i][0], pts[i][1]);
  return p;
}
function pStar(x, y, ro, ri, n, rot = -Math.PI / 2) {
  const p = new Path2D();
  for (let i = 0; i < n * 2; i++) {
    const r = i % 2 ? ri : ro, a = rot + (i * Math.PI) / n;
    if (i) p.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
    else p.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
  }
  p.closePath();
  return p;
}
function pUnion(...parts) { const p = new Path2D(); for (const q of parts) p.addPath(P(q)); return p; }

// sample a cubic bezier into points
function cubic(x0, y0, x1, y1, x2, y2, x3, y3, n = 28) {
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, u = 1 - t;
    pts.push([
      u * u * u * x0 + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t * t * t * x3,
      u * u * u * y0 + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t * t * t * y3,
    ]);
  }
  return pts;
}
// join several point runs (drops duplicated joints)
function joinPts(...runs) {
  const out = [];
  for (const r of runs) for (let i = out.length ? 1 : 0; i < r.length; i++) out.push(r[i]);
  return out;
}
// points on an (elliptic) arc
function arcPts(cx, cy, rx, ry, a0, a1, n = 28, rot = 0) {
  const pts = [], cr = Math.cos(rot), sr = Math.sin(rot);
  for (let i = 0; i <= n; i++) {
    const a = a0 + ((a1 - a0) * i) / n, x = Math.cos(a) * rx, y = Math.sin(a) * ry;
    pts.push([cx + x * cr - y * sr, cy + x * sr + y * cr]);
  }
  return pts;
}
// spiral points: angle a0 -> a1 while radius r0 -> r1
function spiralPts(cx, cy, r0, r1, a0, a1, n = 60, sy = 1) {
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, a = a0 + (a1 - a0) * t, r = r0 + (r1 - r0) * t;
    pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r * sy]);
  }
  return pts;
}
// local frame (position, unit tangent, unit normal) at index i of a point run
function frameAt(pts, i) {
  const n = pts.length, a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
  let tx = b[0] - a[0], ty = b[1] - a[1];
  const l = Math.hypot(tx, ty) || 1;
  tx /= l; ty /= l;
  return { x: pts[i][0], y: pts[i][1], tx, ty, nx: -ty, ny: tx };
}
// a filled ribbon along pts whose full width is w(t) (number or function)
function taper(pts, w, caps = false) {
  const n = pts.length, L = [], R = [], W = [];
  for (let i = 0; i < n; i++) {
    const f = frameAt(pts, i);
    const hw = (typeof w === 'function' ? w(i / (n - 1)) : w) / 2;
    W.push(hw);
    L.push([f.x + f.nx * hw, f.y + f.ny * hw]);
    R.push([f.x - f.nx * hw, f.y - f.ny * hw]);
  }
  const p = new Path2D();
  p.moveTo(L[0][0], L[0][1]);
  for (let i = 1; i < n; i++) p.lineTo(L[i][0], L[i][1]);
  if (caps && W[n - 1] > 0.3) {
    const f = frameAt(pts, n - 1), a = Math.atan2(f.ny, f.nx);
    p.arc(f.x, f.y, W[n - 1], a, a - Math.PI, true);
  }
  for (let i = n - 1; i >= 0; i--) p.lineTo(R[i][0], R[i][1]);
  if (caps && W[0] > 0.3) {
    const f = frameAt(pts, 0), a = Math.atan2(-f.ny, -f.nx);
    p.arc(f.x, f.y, W[0], a, a - Math.PI, true);
  }
  p.closePath();
  return p;
}
// width profile: 0 at both ends, peaking at "peak"
const leafW = (w, peak = 0.4, min = 0) => (t) =>
  min + w * Math.sin(Math.PI * (t < peak ? (t / peak) * 0.5 : 0.5 + ((t - peak) / (1 - peak)) * 0.5));

// ============================================================================
// Drawing primitives
// ============================================================================

function withT(c, x, y, rot, s, fn) {
  c.save();
  c.translate(x, y);
  if (rot) c.rotate(rot);
  if (s !== 1) c.scale(s, s);
  const k = K;
  K *= Math.abs(s);
  try { fn(); } finally { K = k; c.restore(); }
}
// place a component authored in the 100x100 box: its centre (50,50) lands at (x,y)
function place(c, x, y, rot, s, fn) { withT(c, x, y, rot, s, () => { c.translate(-50, -50); fn(); }); }
function mirrorX(c, fn) { c.save(); c.translate(100, 0); c.scale(-1, 1); try { fn(); } finally { c.restore(); } }

// Fill with a bold outline drawn *behind* the fill (outer half only), so that
// unions of overlapping sub-paths read as one clean silhouette.
function solid(c, d, fill, lw = LW, stroke = OUT) {
  const p = P(d);
  if (lw > 0) { c.lineWidth = (lw * 2) / K; c.strokeStyle = stroke; c.stroke(p); }
  if (fill) { c.fillStyle = fill; c.fill(p); }
  return p;
}
function fillP(c, d, fill) { const p = P(d); c.fillStyle = fill; c.fill(p); return p; }
function line(c, d, col, w, dash) {
  const p = P(d);
  c.lineWidth = w / K;
  c.strokeStyle = col;
  if (dash) c.setLineDash(dash.map((v) => v / K));
  c.stroke(p);
  if (dash) c.setLineDash([]);
  return p;
}
// an outlined stroke (rope, wire, handle...)
function line2(c, d, col, w, lw = LW * 0.75, outCol = OUT) {
  const p = P(d);
  line(c, p, outCol, w + lw * 2);
  line(c, p, col, w);
  return p;
}

// Re-usable scratch canvas for crescent shading
let scratchCv = null;
function scratchFor(c) {
  const w = c.canvas.width, h = c.canvas.height;
  if (!scratchCv || scratchCv.width !== w || scratchCv.height !== h) scratchCv = makeCanvas(w, h);
  return scratchCv && scratchCv.getContext('2d');
}
// Form shading: a light crescent on the top-left edge and a dark crescent on
// the bottom-right edge of a shape (offset measured in screen design units).
function bevel(c, d, off = 2.5, hi = HI, lo = LO) {
  const p = P(d), s = scratchFor(c);
  if (!s) return;
  const m = c.getTransform();
  for (const [col, o] of [[lo, -off], [hi, off]]) {
    if (!col) continue;
    s.setTransform(1, 0, 0, 1, 0, 0);
    s.globalCompositeOperation = 'source-over';
    s.clearRect(0, 0, s.canvas.width, s.canvas.height);
    s.setTransform(m);
    s.fillStyle = col;
    s.fill(p);
    s.globalCompositeOperation = 'destination-out';
    s.setTransform(1, 0, 0, 1, o * DS, o * DS);
    s.transform(m.a, m.b, m.c, m.d, m.e, m.f);
    s.fillStyle = '#000';
    s.fill(p);
    c.save();
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.drawImage(s.canvas, 0, 0);
    c.restore();
  }
  s.globalCompositeOperation = 'source-over';
}
// soft radial highlight
function shine(c, x, y, rx, ry, rot = 0, a = 0.6, col = '#fff1d8') {
  a *= 0.3; // restrained, matte highlights
  c.save();
  c.translate(x, y);
  c.rotate(rot);
  c.scale(1, ry / rx);
  c.fillStyle = rad(c, 0, 0, rx, rgba(col, a), rgba(col, 0));
  c.beginPath();
  c.arc(0, 0, rx, 0, TAU);
  c.fill();
  c.restore();
}
// crisp specular highlight
function spec(c, x, y, rx, ry, rot = 0, a = 0.95) { fillP(c, pEll(x, y, rx * 0.7, ry * 0.7, rot), 'rgba(255,246,228,' + (a * 0.42).toFixed(3) + ')'); }
// radial glow
function glow(c, x, y, r, col, a = 0.6) {
  a *= 0.55;
  c.fillStyle = rad(c, x, y, r, rgba(col, a), [0.4, rgba(col, a * 0.4)], rgba(col, 0));
  c.beginPath();
  c.arc(x, y, r, 0, TAU);
  c.fill();
}
// silhouette glow (blurred halo in the element colour) around a path
// Soft halo around a path without shadowBlur: a few widening translucent strokes.
function aura(c, d, col, blur = 8, passes = 2) {
  const p = P(d);
  c.save();
  c.lineJoin = 'round';
  const base = col.startsWith('#') ? col : '#ffffff';
  for (let i = 3; i >= 1; i--) { c.lineWidth = (blur * i * 0.55) / K; c.strokeStyle = rgba(base, 0.07 * passes); c.stroke(p); }
  c.fillStyle = col;
  c.fill(p);
  c.restore();
}
function auraLine(c, d, col, w, blur = 8) {
  const p = P(d);
  const base = col.startsWith('#') ? col : '#ffffff';
  for (let i = 3; i >= 1; i--) line(c, p, rgba(base, 0.09), w + blur * i * 0.5);
  line(c, p, col, w);
}
// four-pointed sparkle with glow
function sparkle(c, x, y, r, col = '#ffffff', glowCol = '#fff3b0') {
  // a small, dim glint rather than a cartoon star
  r *= 0.45;
  glow(c, x, y, r * 1.6, glowCol, 0.35);
  col = 'rgba(255,244,222,0.55)';
  const k = r * 0.17;
  c.beginPath();
  c.moveTo(x, y - r);
  c.quadraticCurveTo(x + k, y - k, x + r, y);
  c.quadraticCurveTo(x + k, y + k, x, y + r);
  c.quadraticCurveTo(x - k, y + k, x - r, y);
  c.quadraticCurveTo(x - k, y - k, x, y - r);
  c.closePath();
  c.fillStyle = col;
  c.fill();
}
// background aura for evolved weapons: soft glow + light rays
function evoBack(c, col, o = {}) {
  // evolved weapons: a faint, smoky halo of their cursed colour (no cartoon light rays)
  c.fillStyle = rad(c, 50, 50, 50, rgba(col, 0.32 * (o.a ?? 0.75)), [0.45, rgba(col, 0.12)], rgba(col, 0));
  c.beginPath();
  c.arc(50, 50, 50, 0, TAU);
  c.fill();
}
// gold filigree curl (stroke with outline)
function curl(c, d, w = 2.2) { line2(c, d, '#c29e5c', w, 0.6, 'rgba(50,32,12,0.6)'); }

// ============================================================================
// Re-usable sub-drawings (components)
// ============================================================================

// Skull, centred at (x,y); s=1 is about 36 x 44 design units.
function skullAt(c, x, y, s, o = {}) {
  withT(c, x, y, o.rot || 0, s, () => {
    const head = 'M -16 3 C -20 -15 -10 -23 0 -23 C 10 -23 20 -15 16 3 C 15 7 12 9 11 11 L 11 17 C 11 21 -11 21 -11 17 L -11 11 C -12 9 -15 7 -16 3 Z';
    solid(c, head, o.fill || radF(c, -7, -15, 0, -3, 27, '#fffdf3', '#efe3c4', '#b9a47c'), o.lw ?? LW);
    if (o.bevel !== false) bevel(c, head, 2, 'rgba(255,255,255,0.55)', 'rgba(70,40,10,0.25)');
    const eye = o.eye || '#2a1626';
    for (const sx of [-1, 1]) fillP(c, pEll(sx * 7, -2, 5.6, 6.2, -sx * 0.18), eye);
    if (o.glowEyes) {
      for (const sx of [-1, 1]) { glow(c, sx * 7, -2, 9, o.glowEyes, 0.8); fillP(c, pCirc(sx * 7, -1.5, 2), '#ffffff'); }
    }
    fillP(c, 'M 0 4 L 3.2 9.6 L -3.2 9.6 Z', eye);
    line(c, 'M -5.5 12.5 L -5.5 18.5 M 0 12.5 L 0 19 M 5.5 12.5 L 5.5 18.5', eye, 1.7);
  });
}
// Bone between two points (union of shaft and four knobs)
function boneP(x1, y1, x2, y2, w) {
  const dx = x2 - x1, dy = y2 - y1, l = Math.hypot(dx, dy), ux = dx / l, uy = dy / l, nx = -uy, ny = ux;
  const p = new Path2D(), h = w / 2, r = w * 0.6;
  p.addPath(pPoly([x1 + nx * h, y1 + ny * h, x2 + nx * h, y2 + ny * h, x2 - nx * h, y2 - ny * h, x1 - nx * h, y1 - ny * h]));
  for (const [ex, ey, sg] of [[x1, y1, -1], [x2, y2, 1]]) {
    for (const k of [-1, 1]) p.addPath(pCirc(ex + nx * k * w * 0.5 + ux * sg * r * 0.3, ey + ny * k * w * 0.5 + uy * sg * r * 0.3, r));
  }
  return p;
}
function crossbones(c, x, y, s, lw = LW) {
  withT(c, x, y, 0, s, () => {
    const b = pUnion(boneP(-30, -22, 30, 22, 8), boneP(30, -22, -30, 22, 8));
    solid(c, b, lin(c, -30, -22, 30, 22, '#fffbee', '#e6d8b5', '#b39d72'), lw);
    bevel(c, b, 1.6, 'rgba(255,255,255,0.6)', 'rgba(80,50,10,0.25)');
  });
}

// Gold coin face, (x,y) centre; emblem(c, x, y, r) draws the stamp.
function coinAt(c, x, y, r, emblem, o = {}) {
  const lw = o.lw ?? LW * 0.85;
  const t = o.thick ?? r * 0.14;
  if (t > 0) solid(c, pCirc(x + t * 0.45, y + t, r), lin(c, x - r, y, x + r, y, '#d9901c', '#8a4c06'), lw);
  const pal = o.pal || ['#fff8cf', '#ffd856', '#eba227', '#a9620c'];
  solid(c, pCirc(x, y, r), sphere(c, x, y, r * 1.05, pal), lw);
  fillP(c, pCirc(x, y, r * 0.74), lin(c, x - r, y - r, x + r, y + r, o.dish || '#d8901d', '#f7c94a', '#fff0a6'));
  line(c, pCirc(x, y, r * 0.76), 'rgba(122,66,6,0.85)', Math.max(1, r * 0.06));
  line(c, pArc(x + r * 0.03, y + r * 0.03, r * 0.8, Math.PI * 0.05, Math.PI * 0.95), 'rgba(255,250,210,0.8)', Math.max(0.8, r * 0.04));
  // rim beading
  const nb = Math.max(10, Math.round(r * 0.9));
  for (let i = 0; i < nb; i++) {
    const a = (i / nb) * TAU;
    fillP(c, pCirc(x + Math.cos(a) * r * 0.88, y + Math.sin(a) * r * 0.88, Math.max(0.6, r * 0.035)), 'rgba(140,76,6,0.6)');
  }
  if (emblem) emblem(c, x, y, r);
  shine(c, x - r * 0.38, y - r * 0.42, r * 0.5, r * 0.26, -0.75, 0.55);
  line(c, pArc(x, y, r * 0.86, Math.PI * 1.1, Math.PI * 1.38), 'rgba(255,255,255,0.9)', Math.max(1, r * 0.07));
}
// A tilted coin seen at an angle (ellipse), rot = angle of the major axis
function coinTilt(c, x, y, r, rot, sq = 0.5, o = {}) {
  withT(c, x, y, rot, 1, () => {
    const ry = r * sq, t = r * 0.18;
    solid(c, pEll(0, t, r, ry), '#a8620e', o.lw ?? LW * 0.7);
    solid(c, pEll(0, 0, r, ry), sphere(c, 0, 0, r, GOLD), o.lw ?? LW * 0.7);
    line(c, pEll(0, 0, r * 0.7, ry * 0.68), 'rgba(140,76,6,0.8)', Math.max(0.8, r * 0.08));
    spec(c, -r * 0.35, -ry * 0.35, r * 0.28, ry * 0.18, 0, 0.85);
  });
}
// Stack of coins, bottom coin resting at yb
function coinStack(c, x, yb, rx, n, h, o = {}) {
  const ry = rx * 0.36, lw = o.lw ?? LW * 0.72;
  for (let i = 0; i < n; i++) {
    const y = yb - i * h, cx = x + (o.jitter ? Math.sin(i * 2.7 + x) * rx * 0.1 : 0);
    const side = new Path2D();
    side.moveTo(cx - rx, y - h);
    side.lineTo(cx - rx, y);
    side.ellipse(cx, y, rx, ry, 0, Math.PI, 0, true);
    side.lineTo(cx + rx, y - h);
    side.closePath();
    solid(c, side, lin(c, cx - rx, 0, cx + rx, 0, '#b86d10', [0.28, '#ffd35a'], [0.6, '#e2971f'], [1, '#8a4c06']), lw);
    solid(c, pEll(cx, y - h, rx, ry), radF(c, cx - rx * 0.4, y - h - ry * 0.5, cx, y - h, rx * 1.1, '#fff8cf', '#ffd856', '#e9a026', '#b0670c'), lw);
    line(c, pEll(cx, y - h, rx * 0.7, ry * 0.66), 'rgba(140,76,6,0.75)', 1.2);
    spec(c, cx - rx * 0.4, y - h - ry * 0.3, rx * 0.22, ry * 0.2, 0, 0.8);
  }
}

// Iron sphere (cannonball)
function ball(c, x, y, r, o = {}) {
  const pal = o.pal || ['#b3bccd', '#5d667b', '#272c39', '#12151c'];
  solid(c, pCirc(x, y, r), sphere(c, x, y, r, pal), o.lw ?? LW);
  line(c, pArc(x, y, r * 0.8, Math.PI * 0.05, Math.PI * 0.55), o.rim || 'rgba(150,180,255,0.35)', r * 0.12);
  shine(c, x - r * 0.33, y - r * 0.38, r * 0.48, r * 0.3, -0.75, 0.45);
  spec(c, x - r * 0.42, y - r * 0.47, r * 0.17, r * 0.1, -0.75);
}

// Chain of alternating links along a run of points
function chainAlong(c, pts, link = 9, o = {}) {
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const total = cum[cum.length - 1], step = link * 0.78, count = Math.max(1, Math.floor(total / step));
  const links = [];
  for (let k = 0; k <= count; k++) {
    const d = (k * total) / count;
    let i = 1;
    while (i < cum.length - 1 && cum[i] < d) i++;
    const a = pts[i - 1], b = pts[i], f = (d - cum[i - 1]) / Math.max(1e-6, cum[i] - cum[i - 1]);
    links.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, Math.atan2(b[1] - a[1], b[0] - a[0]), k]);
  }
  const col = o.col || '#8d98ad', hot = o.hot;
  for (const pass of [1, 0]) {
    for (const [x, y, ang, k] of links) {
      if (k % 2 !== pass) continue;
      withT(c, x, y, ang, 1, () => {
        if (pass === 0) {
          const p = pEll(0, 0, link * 0.56, link * 0.34);
          line(c, p, OUT, 3 + LW * 1.3);
          line(c, p, col, 3);
          line(c, pEArc(0, 0, link * 0.56, link * 0.34, 0, Math.PI * 1.05, Math.PI * 1.7), hot || 'rgba(255,255,255,0.75)', 1.2);
        } else {
          const p = 'M ' + (-link * 0.5) + ' 0 L ' + link * 0.5 + ' 0';
          line(c, p, OUT, 3.6 + LW * 1.3);
          line(c, p, o.col2 || '#5d677c', 3.6);
          line(c, p, hot || 'rgba(255,255,255,0.35)', 1);
        }
      });
    }
  }
}

// Classic layered flame. Base centre (x,y), tip at (x+lean, y-h).
function flameP(x, y, w, h, lean = 0) {
  const p = new Path2D(), hw = w / 2;
  p.moveTo(x + lean, y - h);
  p.bezierCurveTo(x + lean * 0.6 + hw * 0.3, y - h * 0.72, x + hw * 1.02, y - h * 0.58, x + hw, y - h * 0.3);
  p.bezierCurveTo(x + hw * 0.98, y - h * 0.08, x + hw * 0.55, y, x, y);
  p.bezierCurveTo(x - hw * 0.55, y, x - hw * 0.98, y - h * 0.08, x - hw, y - h * 0.3);
  p.bezierCurveTo(x - hw * 1.02, y - h * 0.5, x - hw * 0.78, y - h * 0.6, x - hw * 0.55 + lean * 0.3, y - h * 0.8);
  p.bezierCurveTo(x - hw * 0.4 + lean * 0.3, y - h * 0.62, x - hw * 0.12 + lean * 0.3, y - h * 0.56, x - hw * 0.04 + lean * 0.4, y - h * 0.64);
  p.bezierCurveTo(x + lean * 0.4, y - h * 0.8, x + lean * 0.8 - hw * 0.2, y - h * 0.9, x + lean, y - h);
  p.closePath();
  return p;
}
function fireAt(c, x, y, w, h, pal = FIRE, lean = 0, lw = LW) {
  solid(c, flameP(x, y, w, h, lean), lin(c, x, y - h, x, y, pal[0], pal[1]), lw);
  fillP(c, flameP(x, y - h * 0.03, w * 0.68, h * 0.74, lean * 0.7), lin(c, x, y - h * 0.74, x, y, pal[2], pal[3]));
  fillP(c, flameP(x, y - h * 0.06, w * 0.36, h * 0.44, lean * 0.4), lin(c, x, y - h * 0.5, x, y, pal[4], pal[5]));
}

// Lightning zig-zag stroke with glow
function zig(c, pts, w = 2.6, col = '#fffbe0', glowCol = '#9fdcff') {
  const p = pLine(pts);
  auraLine(c, p, glowCol, w + 2, 6);
  line(c, p, OUT, w + 2.6);
  line(c, p, col, w);
}

// Feather along a run of points (quill end first)
function feather(c, pts, w, cols, o = {}) {
  const n = pts.length;
  const p = taper(pts, leafW(w, o.peak ?? 0.45, 0.8));
  const a = pts[0], b = pts[n - 1];
  solid(c, p, lin(c, a[0], a[1], b[0], b[1], ...cols), o.lw ?? LW * 0.8);
  // barbs
  for (let i = 4; i < n - 3; i += 3) {
    const f = frameAt(pts, i), hw = leafW(w, o.peak ?? 0.45, 0.8)(i / (n - 1)) / 2;
    for (const s of [-1, 1]) {
      line(c, 'M ' + f.x + ' ' + f.y + ' L ' + (f.x + f.nx * s * hw * 0.92 + f.tx * hw * 0.7) + ' ' + (f.y + f.ny * s * hw * 0.92 + f.ty * hw * 0.7),
        o.barb || 'rgba(30,10,40,0.35)', 1.1);
    }
  }
  if (o.notch !== false) {
    const f = frameAt(pts, Math.floor(n * 0.62)), hw = leafW(w, o.peak ?? 0.45, 0.8)(0.62) / 2;
    line(c, 'M ' + (f.x + f.nx * hw * 0.3) + ' ' + (f.y + f.ny * hw * 0.3) + ' L ' + (f.x + f.nx * (hw + 1) + f.tx * 3) + ' ' + (f.y + f.ny * (hw + 1) + f.ty * 3), OUT, 1.6);
  }
  line(c, pLine(pts.slice(0, n - 2)), o.quill || 'rgba(255,255,255,0.75)', o.quillW || 1.5);
  return p;
}

// Heart in the design box
const HEART = 'M 50 87 C 21 66 8 50 10 33 C 11.5 19 23 12 34 13 C 42 14 47.5 19.5 50 26 C 52.5 19.5 58 14 66 13 C 77 12 88.5 19 90 33 C 92 50 79 66 50 87 Z';
function heartAt(c, x, y, s, o = {}) {
  place(c, x, y, 0, s, () => {
    const pal = o.pal || ['#c27a6e', '#902c2a', '#5c1418', '#2c080c'];
    solid(c, HEART, radF(c, 36, 30, 50, 46, 50, pal[0], pal[1], pal[2], pal[3]));
    bevel(c, HEART, 3, 'rgba(255,220,200,0.22)', 'rgba(60,0,20,0.35)');
    shine(c, 31, 30, 14, 9, -0.7, 0.6);
    spec(c, 27, 27, 5, 3, -0.75, 0.95);
    spec(c, 70, 24, 2.5, 1.6, -0.5, 0.6);
  });
}

// Cutlass. Local origin at the guard, blade pointing up (-y).
const BLADE = 'M -7 0 C -9 -22 -5 -44 6 -60 C 10 -66 15 -70 22 -73 C 19 -65 16 -58 13 -51 C 9 -40 6.5 -24 6.5 0 Z';
function cutlassAt(c, x, y, rot, s, o = {}) {
  withT(c, x, y, rot, s, () => {
    const bc = o.blade || ['#ffffff', '#e2e9f2', '#a3b0c4', '#66728a'];
    if (o.halo) aura(c, BLADE, o.halo, 10);
    solid(c, BLADE, lin(c, -8, 0, 10, 0, bc[0], [0.35, bc[1]], [0.65, bc[2]], [1, bc[3]]));
    bevel(c, BLADE, 2, 'rgba(255,255,255,0.75)', 'rgba(20,20,60,0.25)');
    line(c, 'M 2.6 -4 C 2.6 -22 4 -38 9.5 -50', 'rgba(50,60,95,0.5)', 2.2);
    line(c, 'M 1.1 -4 C 1.1 -22 2.5 -38 8 -50', 'rgba(255,255,255,0.75)', 1);
    if (o.runes) {
      for (const [ry, rx] of [[-14, 2.3], [-24, 2.6], [-34, 3.6]]) fillP(c, pStar(rx, ry, 2.4, 1, 4, 0), o.runes);
    }
    const g = o.grip || ['#7b4a2c', '#4a2615', '#2c140a'];
    const grip = pRR(-4.6, 3, 9.2, 22, 3);
    solid(c, grip, lin(c, -5, 0, 5, 0, g[0], g[1], g[2]), LW * 0.85);
    for (let i = 0; i < 4; i++) line(c, 'M -4 ' + (5.5 + i * 5) + ' L 4 ' + (8.5 + i * 5), 'rgba(255,220,170,0.35)', 1.4);
    line2(c, 'M 12.5 2 C 20 9 16 24 5 29.5', goldG(c, 0, 0, 20, 30), 3.4);
    const guard = 'M -17 -3 C -10 -6 10 -6 17 -3 C 19.5 -1 19 3 16.5 4 C 10 2 -10 2 -16.5 4 C -19 3 -19.5 -1 -17 -3 Z';
    solid(c, guard, goldG(c, 0, -6, 0, 5), LW * 0.9);
    if (o.ornate) {
      curl(c, 'M -16 -1 C -22 -6 -26 2 -21 5 C -18 7 -16 4 -18 2', 1.8);
      curl(c, 'M 16 -1 C 22 -6 26 2 21 5 C 18 7 16 4 18 2', 1.8);
    }
    solid(c, pEll(0, -0.5, 7.5, 4.8), goldG(c, 0, -5, 0, 4), LW * 0.7);
    if (o.gem) {
      solid(c, pCirc(0, -0.5, 3.4), sphere(c, 0, -0.5, 3.4, ['#ffffff', o.gem, o.gem, '#0b1a40']), 1.2);
      spec(c, -1, -1.6, 1.1, 0.7);
    }
    solid(c, pCirc(0, 30, 5.2), sphere(c, 0, 30, 5.2, GOLD), LW * 0.85);
    spec(c, -1.8, 28.2, 1.6, 1);
  });
}

// Straight broadsword. Local origin at the guard, blade up.
function swordAt(c, x, y, rot, s, o = {}) {
  withT(c, x, y, rot, s, () => {
    const blade = 'M -5.5 0 L -5.5 -50 L 0 -61 L 5.5 -50 L 5.5 0 Z';
    solid(c, blade, lin(c, -6, 0, 6, 0, '#ffffff', [0.45, '#dbe3ee'], [0.5, '#9eabbf'], [1, '#6a768d']));
    line(c, 'M 0 -3 L 0 -52', 'rgba(60,70,100,0.45)', 1.4);
    bevel(c, blade, 1.6, 'rgba(255,255,255,0.7)', null);
    solid(c, pRR(-5, 3, 10, 19, 3), lin(c, -5, 0, 5, 0, '#8a4a2a', '#4f2614', '#2c1309'), LW * 0.8);
    for (let i = 0; i < 3; i++) line(c, 'M -4 ' + (7 + i * 5) + ' L 4 ' + (10 + i * 5), 'rgba(255,220,170,0.35)', 1.3);
    const guard = 'M -19 -4 C -21 -1 -21 2 -18 4 L 18 4 C 21 2 21 -1 19 -4 Z';
    solid(c, guard, goldG(c, 0, -4, 0, 4), LW * 0.85);
    solid(c, pCirc(0, 26, 5), sphere(c, 0, 26, 5, GOLD), LW * 0.8);
    spec(c, -1.6, 24.5, 1.5, 1);
  });
}

// Flintlock pistol authored in the design box, barrel pointing right.
function pistolAt(c, x, y, rot, s, o = {}) {
  place(c, x, y, rot, s, () => {
    const W = o.wood || WOOD, B = o.barrel || ['#d4dbe7', '#8a95a8', '#4c5568', '#262b37'];
    const stock = 'M 84 37 L 84 44 C 70 46 56 45 47 46 C 41 51 37 58 34 66 C 32 72 32 78 30 83 C 25 92 11 91 9 82 C 8 74 13 62 17 53 C 20 45 23 37 29 31 C 32 28 35 27 39 27 L 84 31 Z';
    solid(c, stock, lin(c, 20, 30, 40, 90, W[0], W[1], W[2], W[3]));
    bevel(c, stock, 2.4, 'rgba(255,230,190,0.35)', 'rgba(40,10,0,0.3)');
    line(c, 'M 21 54 C 25 45 30 38 38 34', 'rgba(70,30,10,0.45)', 1.3);
    line(c, 'M 15 74 C 17 64 23 55 29 49', 'rgba(70,30,10,0.4)', 1.2);
    line(c, 'M 50 41 L 82 40', 'rgba(70,30,10,0.35)', 1.2);
    if (o.ornate) {
      curl(c, 'M 22 60 C 18 66 24 72 28 66 C 30 62 26 60 25 63', 1.6);
      curl(c, 'M 60 42 C 64 39 70 39 74 42', 1.4);
    }
    solid(c, 'M 30.5 81 C 25 92 11 91 9 82 C 13 78 25 76 30.5 81 Z', goldG(c, 10, 78, 30, 90), LW * 0.8);
    line2(c, 'M 53 45 C 54 57 41 59 36 52', goldG(c, 36, 45, 54, 58), 3);
    line2(c, 'M 45.5 45 C 46.5 50 45 53 42 54', '#c9d1de', 2.2, 2);
    const barrel = 'M 36 25.5 L 86 26.5 L 86 37.5 L 36 38.5 Z';
    solid(c, barrel, lin(c, 0, 25, 0, 39, B[0], [0.35, B[1]], [0.75, B[2]], [1, B[3]]));
    line(c, 'M 40 28.6 L 84 29.4', 'rgba(255,255,255,0.75)', 1.5);
    if (o.ornate) {
      for (let i = 0; i < 5; i++) line(c, 'M ' + (44 + i * 8) + ' 31 C ' + (46 + i * 8) + ' 28.5 ' + (49 + i * 8) + ' 28.5 ' + (50 + i * 8) + ' 31.5', '#ffd35a', 1.2);
    }
    for (const bx of [58, 74]) solid(c, pRR(bx, 24.5, 3.6, 20.5, 1.2), goldG(c, 0, 24, 0, 45), LW * 0.6);
    if (o.dragon) {
      const jaw = 'M 83 23 L 92 17 L 90.5 25 L 97 28 L 91 32 L 97 36 L 90.5 39 L 92 47 L 83 41 Z';
      solid(c, jaw, goldG(c, 83, 17, 97, 47), LW * 0.8);
      bevel(c, jaw, 1.5);
      fillP(c, 'M 91 29.5 L 97.5 32 L 91 34.5 Z', '#2a0c08');
      solid(c, pCirc(87.5, 27.5, 2.2), '#ff3a1a', 1);
      spec(c, 87, 26.8, 0.8, 0.6);
    } else {
      solid(c, pRR(84, 23.5, 7.5, 17, 2), goldG(c, 0, 23, 0, 41), LW * 0.85);
    }
    const plate = 'M 30 36.5 L 50 36.5 C 53.5 39 53 44.5 48.5 46 L 32 46 C 28 45 27 39.5 30 36.5 Z';
    solid(c, plate, o.ornate ? goldG(c, 0, 36, 0, 46) : lin(c, 0, 36, 0, 46, '#eef2f8', '#9aa6ba', '#5c667c'), LW * 0.8);
    solid(c, 'M 41 35 L 41 24.5 C 41 21 45.5 20.5 46 23.5 L 45 35 Z', lin(c, 40, 0, 46, 0, '#eef2f8', '#8792a6'), LW * 0.7);
    solid(c, 'M 33 38 C 29 32 27.5 26 29.5 20.5 C 30.5 17.5 34.5 16.5 36.5 18.5 C 34.5 22.5 34 26.5 36.5 30 L 40 36 Z', lin(c, 28, 0, 40, 0, '#f4f7fb', '#9aa6ba', '#5c667c'), LW * 0.7);
    solid(c, pRR(26.5, 14, 9.5, 4.8, 1.5), '#4a3f45', LW * 0.6);
    for (const [sx, sy] of [[35, 41.5], [46, 41.5]]) { fillP(c, pCirc(sx, sy, 1.6), '#3a3542'); spec(c, sx - 0.5, sy - 0.5, 0.6, 0.5); }
  });
}

// Deck cannon barrel. Local: breech at x=0, muzzle at x=62, axis y=0.
function cannonBarrel(c, o = {}) {
  const B = o.iron || ['#aab3c5', '#5e687d', '#2c313e', '#171a22'];
  const trim = o.trim;
  solid(c, pRR(-12.5, -2.6, 5, 5.2, 1.2), '#3a404e', LW * 0.7);
  solid(c, pCirc(-13.5, 0, 4.6), sphere(c, -13.5, 0, 4.6, trim ? GOLD : B), LW * 0.8);
  const body = 'M 0 -13 L 50 -9 C 54 -9 55 -11.5 58 -11.5 L 62 -11.5 L 62 11.5 L 58 11.5 C 55 11.5 54 9 50 9 L 0 13 C -6 13 -9.5 8 -9.5 0 C -9.5 -8 -6 -13 0 -13 Z';
  solid(c, body, lin(c, 0, -13, 0, 13, B[0], [0.3, B[1]], [0.72, B[2]], [1, B[3]]));
  bevel(c, body, 1.8, 'rgba(255,255,255,0.35)', 'rgba(0,0,10,0.3)');
  for (const bx of [14, 34]) {
    const t1 = 13 - bx * 0.08, t2 = 13 - (bx + 5) * 0.08;
    const band = 'M ' + bx + ' ' + (-t1 - 1.2) + ' L ' + (bx + 5) + ' ' + (-t2 - 1.2) + ' L ' + (bx + 5) + ' ' + (t2 + 1.2) + ' L ' + bx + ' ' + (t1 + 1.2) + ' Z';
    solid(c, band, trim ? goldG(c, 0, -13, 0, 13) : lin(c, 0, -13, 0, 13, '#c4ccda', '#6b758a', '#2e3340'), LW * 0.6);
  }
  line(c, 'M 2 -8.4 L 48 -5.6', 'rgba(255,255,255,0.6)', 2);
  solid(c, pEll(61.5, 0, 3.4, 11.5), trim ? goldG(c, 58, -11, 64, 11) : lin(c, 58, -11, 64, 11, '#9aa3b5', '#3a404e'), LW * 0.7);
  fillP(c, pEll(62.2, 0, 2, 6.8), '#07060b');
}
function wheelAt(c, x, y, r, o = {}) {
  solid(c, pCirc(x, y, r), sphere(c, x, y, r, o.pal || WOOD), LW * 0.85);
  line(c, pCirc(x, y, r - 1.6), o.rim || '#3a404e', 2.4);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI + 0.3;
    line(c, 'M ' + (x + Math.cos(a) * (r - 3)) + ' ' + (y + Math.sin(a) * (r - 3)) + ' L ' + (x - Math.cos(a) * (r - 3)) + ' ' + (y - Math.sin(a) * (r - 3)), 'rgba(60,25,8,0.55)', 1.6);
  }
  solid(c, pCirc(x, y, r * 0.32), sphere(c, x, y, r * 0.32, o.hub || IRON), LW * 0.5);
}

// Anchor authored in the design box
function anchorPath() {
  const p = new Path2D();
  p.addPath(pRR(26, 23.5, 48, 8.5, 4.2));
  p.addPath(pRR(45, 19, 10, 64, 3));
  const a0 = 0.16 * Math.PI, a1 = 0.84 * Math.PI, cx = 50, cy = 46, ro = 38, ri = 29;
  const arm = new Path2D();
  arm.moveTo(cx + ro * Math.cos(a0), cy + ro * Math.sin(a0));
  arm.arc(cx, cy, ro, a0, a1);
  arm.arc(cx, cy, ri, a1, a0, true);
  arm.closePath();
  p.addPath(arm);
  p.addPath(pPoly([87.5, 46, 89, 69, 69, 60]));
  p.addPath(pPoly([12.5, 46, 11, 69, 31, 60]));
  return p;
}
function anchorAt(c, x, y, rot, s, o = {}) {
  place(c, x, y, rot, s, () => {
    const p = anchorPath();
    if (o.halo) aura(c, p, o.halo, 9);
    line2(c, pCirc(50, 13.5, 6.6), o.ring || lin(c, 44, 7, 56, 20, '#c9d2e0', '#5d677c'), 4.4);
    solid(c, p, o.fill || lin(c, 22, 14, 78, 92, '#c4cfdd', [0.4, '#7c899f'], [0.75, '#465066'], [1, '#262b37']));
    bevel(c, p, 2.6, 'rgba(255,255,255,0.5)', 'rgba(10,5,25,0.35)');
    if (o.trim) {
      for (const bx of [27.5, 66.5]) solid(c, pRR(bx, 23, 6, 9.5, 2), goldG(c, 0, 23, 0, 33), LW * 0.5);
      solid(c, pRR(44, 38, 12, 5, 2), goldG(c, 0, 38, 0, 43), LW * 0.5);
      curl(c, 'M 50 72 C 44 72 40 76 42 80 M 50 72 C 56 72 60 76 58 80', 1.6);
      solid(c, pCirc(50, 66, 3.6), sphere(c, 50, 66, 3.6, ['#ffffff', '#5fffe0', '#0fae9a', '#044a44']), 1.4);
    }
    line(c, 'M 47.5 34 L 47.5 74', 'rgba(255,255,255,0.45)', 1.6);
    for (const bx of [30.5, 69.5]) { fillP(c, pCirc(bx, 27.8, 1.7), '#2b3040'); spec(c, bx - 0.5, 27.2, 0.6, 0.5); }
  });
}

// Ship lantern authored in the design box; o.inner(c) draws inside the glass
function lanternAt(c, o = {}) {
  const M = o.metal || ['#a3acbe', '#5d6678', '#343a48', '#1e222b'];
  const mg = (x0, y0, x1, y1) => lin(c, x0, y0, x1, y1, ...M);
  if (o.glowCol) glow(c, 50, 52, 50, o.glowCol, 0.55);
  line2(c, 'M 40 24 C 40 7 60 7 60 24', mg(40, 8, 60, 24), 3.6);
  const glass = pRR(29, 30, 42, 42, 6);
  solid(c, glass, rad(c, 50, 52, 30, ...o.glass));
  c.save();
  c.clip(glass);
  if (o.inner) o.inner(c);
  fillP(c, pRR(33, 33, 4.5, 36, 2.2), 'rgba(255,255,255,0.4)');
  fillP(c, pRR(39, 33, 1.8, 30, 0.9), 'rgba(255,255,255,0.25)');
  c.restore();
  line(c, 'M 29 51 L 71 51', rgba(M[3], 0.55), 1.4);
  for (const px of [29, 71]) solid(c, pRR(px - 3.2, 28, 6.4, 46, 2.5), mg(px - 3, 0, px + 3, 0), LW * 0.8);
  const cap = 'M 32 29 C 33 20 41 15 50 15 C 59 15 67 20 68 29 Z';
  solid(c, cap, mg(36, 14, 64, 30));
  bevel(c, cap, 2);
  solid(c, pCirc(50, 15, 3.3), mg(47, 12, 53, 18), LW * 0.7);
  solid(c, pRR(25, 26, 50, 7, 3.2), mg(0, 26, 0, 33), LW * 0.9);
  solid(c, pRR(25, 70, 50, 7, 3.2), mg(0, 70, 0, 77), LW * 0.9);
  const base = 'M 29 77 L 71 77 L 67 87 L 33 87 Z';
  solid(c, base, mg(29, 77, 71, 87));
  bevel(c, base, 2);
  line(c, 'M 28 28.2 L 72 28.2', 'rgba(255,255,255,0.45)', 1.2);
  line(c, 'M 28 72.2 L 72 72.2', 'rgba(255,255,255,0.45)', 1.2);
  if (o.ornate) {
    curl(c, 'M 50 81 C 44 79 40 84 44 86 M 50 81 C 56 79 60 84 56 86', 1.5);
    curl(c, 'M 50 24 C 44 22 39 25 41 28 M 50 24 C 56 22 61 25 59 28', 1.4);
    solid(c, pCirc(50, 81.5, 2.6), sphere(c, 50, 81.5, 2.6, ['#ffffff', o.gem || '#c070ff', o.gem || '#c070ff', '#2a0a4a']), 1.2);
  }
}

// Harpoon. Local origin near the shaft centre, head pointing up.
function harpoonAt(c, x, y, rot, s, o = {}) {
  withT(c, x, y, rot, s, () => {
    const shaft = pRR(-3.8, -26, 7.6, 74, 3.4);
    solid(c, shaft, lin(c, -3.8, 0, 3.8, 0, ...(o.wood || WOOD)), LW * 0.85);
    line(c, 'M -1 -20 L -1 44', 'rgba(255,230,190,0.45)', 1.1);
    const head = 'M 0 -65 L 13 -33 L 4 -40.5 L 3.6 -27 L -3.6 -27 L -4 -40.5 L -13 -33 Z';
    if (o.halo) aura(c, head, o.halo, 8);
    solid(c, head, o.gold ? goldG(c, -12, -60, 12, -30) : lin(c, -12, -60, 12, -30, ...STEEL));
    bevel(c, head, 1.6, 'rgba(255,255,255,0.7)', 'rgba(20,20,50,0.3)');
    line(c, 'M 0 -58 L 0 -33', 'rgba(255,255,255,0.65)', 1.3);
    solid(c, pRR(-5.2, -30, 10.4, 9, 2.2), o.gold ? lin(c, 0, -30, 0, -21, '#5d6678', '#262b37') : goldG(c, 0, -30, 0, -21), LW * 0.75);
    solid(c, pRR(-4.4, 45, 8.8, 6.5, 2.2), o.gold ? goldG(c, 0, 45, 0, 51) : lin(c, 0, 45, 0, 51, '#9aa3b5', '#3a404e'), LW * 0.75);
    if (o.ornate) {
      for (const by of [-6, 18]) solid(c, pRR(-4.4, by, 8.8, 3.6, 1.2), goldG(c, 0, by, 0, by + 3.6), LW * 0.5);
      solid(c, pCirc(0, -25.5, 2.4), sphere(c, 0, -25.5, 2.4, ['#ffffff', '#d27aff', '#8a2be2', '#2a0a4a']), 1);
    }
    if (o.rope !== false) {
      for (let i = 0; i < 4; i++) solid(c, pRR(-4.6, 2 + i * 3, 9.2, 2.6, 1.2), '#d9b46e', 1.2);
      const rope = 'M 4 8 C 20 10 28 25 19 35 C 11 43 -1 35 5 27 C 10 20 24 25 25 41 C 26 47 23 51 18 54';
      line2(c, rope, '#dcb56f', 3.4, 1.7);
      line(c, rope, 'rgba(120,70,20,0.65)', 3.4, [1.3, 2.3]);
    }
  });
}

// Round-bellied bottle authored in the design box
const BOTTLE = 'M 43 32 L 43 47 C 29 52 24 63 25 73 C 26 85 37 91 50 91 C 63 91 74 85 75 73 C 76 63 71 52 57 47 L 57 32 Z';
function bottleAt(c, o = {}) {
  const G = o.glass || ['#7a4a1c', '#4a2a10', '#24130a'];
  const L = o.liquid || ['#ffbe55', '#d0701c', '#7a3408'];
  if (o.halo) aura(c, BOTTLE, o.halo, 9);
  solid(c, BOTTLE, lin(c, 25, 40, 75, 90, G[0], G[1], G[2]));
  c.save();
  c.clip(P(BOTTLE));
  const lv = o.level ?? 60;
  const liquid = 'M 10 ' + lv + ' C 30 ' + (lv - 3) + ' 50 ' + (lv + 3) + ' 90 ' + (lv - 1) + ' L 90 100 L 10 100 Z';
  fillP(c, liquid, radF(c, 42, lv + 8, 50, 74, 30, L[0], L[1], L[2]));
  line(c, 'M 10 ' + lv + ' C 30 ' + (lv - 3) + ' 50 ' + (lv + 3) + ' 90 ' + (lv - 1), 'rgba(255,255,255,0.45)', 1.4);
  if (o.inner) o.inner(c);
  c.restore();
  bevel(c, BOTTLE, 2.5, 'rgba(255,255,255,0.18)', 'rgba(0,0,0,0.35)');
  fillP(c, 'M 30.5 66 C 31 58 35.5 54 41 52 C 37.5 58 35.5 64 35.5 73 C 34 74 31 72 30.5 66 Z', 'rgba(255,255,255,0.55)');
  line(c, 'M 46.3 35 L 46.3 46', 'rgba(255,255,255,0.55)', 1.8);
  spec(c, 66, 80, 2.2, 1.2, -0.7, 0.4);
  if (o.label) {
    const lab = 'M 36 67 C 44 65 56 65 64 67 L 63 81 C 55 79 45 79 37 81 Z';
    solid(c, lab, lin(c, 36, 65, 64, 81, ...PARCH), LW * 0.55);
    o.label(c);
  }
  solid(c, pRR(40.5, 27, 19, 6.5, 2.6), o.lip || lin(c, 0, 27, 0, 33, G[0], G[2]), LW * 0.8);
  if (o.neckBand) solid(c, pRR(42, 39, 16, 4, 1.5), goldG(c, 0, 39, 0, 43), LW * 0.5);
}

// Hourglass authored in the design box
function hourglassAt(c, o = {}) {
  const F = o.frame || WOOD, sand = o.sand || ['#fff2b0', '#f2c14e', '#c98a1c'];
  if (o.glow) glow(c, 50, 50, 48, o.glow, 0.65);
  const glass = 'M 33 19 C 33 36 45 43 47.5 50 C 45 57 33 64 33 81 L 67 81 C 67 64 55 57 52.5 50 C 55 43 67 36 67 19 Z';
  solid(c, glass, rgba(o.glassCol || '#cfeaff', 0.32), LW * 0.75);
  c.save();
  c.clip(P(glass));
  const sg = lin(c, 33, 0, 67, 0, sand[1], sand[0], sand[2]);
  fillP(c, 'M 30 33 C 40 36 60 36 70 33 L 70 60 L 30 60 Z', sg);
  fillP(c, 'M 30 82 L 30 77 C 40 72 45 63 50 62 C 55 63 60 72 70 77 L 70 82 Z', sg);
  line(c, 'M 50 48 L 50 70', sand[1], 1.7);
  if (o.sandGlow) { glow(c, 50, 70, 16, o.sandGlow, 0.8); glow(c, 50, 40, 14, o.sandGlow, 0.6); }
  c.restore();
  line(c, 'M 37.5 23 C 37.5 33 42 39 45 44', 'rgba(255,255,255,0.8)', 2.2);
  line(c, 'M 37.5 77 C 37.5 70 40 65 43 61', 'rgba(255,255,255,0.6)', 1.8);
  const fg = (x0, y0, x1, y1) => lin(c, x0, y0, x1, y1, ...F);
  for (const px of [25, 75]) {
    const post = pUnion(pRR(px - 2.6, 18, 5.2, 64, 2), pEll(px, 34, 4.3, 5.2), pEll(px, 66, 4.3, 5.2), pEll(px, 50, 3.5, 4));
    solid(c, post, fg(px - 4, 0, px + 4, 0), LW * 0.8);
  }
  for (const py of [10, 80]) {
    const plate = pRR(18, py, 64, 10, 3.5);
    solid(c, plate, fg(0, py, 0, py + 10));
    bevel(c, plate, 1.6);
  }
  if (o.ornate) {
    for (const py of [15, 85]) solid(c, pCirc(50, py, 2.6), sphere(c, 50, py, 2.6, ['#ffffff', o.gem || '#7fe8ff', o.gem || '#7fe8ff', '#0a3050']), 1.2);
  }
}

// Wooden barrel authored in the design box
function barrelAt(c, o = {}) {
  const W = o.wood || ['#7d4220', '#d08a4c', '#a8612e', '#552a10'];
  const body = 'M 27 20 C 20 36 20 64 27 82 L 73 82 C 80 64 80 36 73 20 Z';
  solid(c, body, lin(c, 22, 0, 78, 0, W[0], [0.3, W[1]], [0.6, W[2]], [1, W[3]]));
  for (const d of ['M 36.5 21 C 33 40 33 62 36.5 81', 'M 50 21 L 50 81.5', 'M 63.5 21 C 67 40 67 62 63.5 81']) line(c, d, 'rgba(50,20,5,0.55)', 1.5);
  for (const d of ['M 35 21 C 31.5 40 31.5 62 35 81', 'M 48.5 21 L 48.5 81.5', 'M 62 21 C 65.5 40 65.5 62 62 81']) line(c, d, 'rgba(255,210,160,0.25)', 1);
  const hoopCol = o.hoop || lin(c, 22, 0, 78, 0, '#8a94a8', '#d6dce6', '#6b7488', '#3a404e');
  for (const y of [30, 72]) line2(c, 'M 22.5 ' + y + ' C 35 ' + (y + 3.5) + ' 65 ' + (y + 3.5) + ' 77.5 ' + y, hoopCol, 3.9, 1.5);
  solid(c, pEll(50, 20.5, 23, 6.5), lin(c, 30, 14, 70, 27, '#e8b27a', '#b06e3a', '#7a4220'), LW * 0.85);
  line(c, pEll(50, 20.5, 19.5, 4.8), 'rgba(70,30,8,0.6)', 1.3);
  line(c, 'M 38 18 L 62 18 M 35 21.5 L 65 21.5', 'rgba(70,30,8,0.35)', 1);
  bevel(c, body, 2.4, 'rgba(255,220,170,0.25)', 'rgba(20,5,0,0.3)');
}

// Tall leather boot authored in the design box (toe to the right)
function bootAt(c, x, y, rot, s, o = {}) {
  place(c, x, y, rot, s, () => {
    const L = o.leather || ['#c07a48', '#874a26', '#4e2511'];
    const leg = 'M 30 31 L 30 71 C 30 77 30.5 80 33 83 L 82 83 C 88 83 90 78 86 74 C 82 69 72 67 64 65 C 59 64 57 60 57 55 L 57 31 Z';
    solid(c, leg, lin(c, 28, 30, 72, 86, L[0], L[1], L[2]));
    bevel(c, leg, 2.6, 'rgba(255,220,180,0.3)', 'rgba(20,5,0,0.3)');
    line(c, 'M 64 70 C 70 70 78 72 82 76', 'rgba(255,220,180,0.35)', 1.5);
    solid(c, 'M 31 82 L 84 82 C 88 82 90 86 87 88.5 L 33 88.5 C 31 88.5 30 85 31 82 Z', '#2e1c14', LW * 0.8);
    solid(c, pRR(30, 84, 14, 7.5, 2), '#3c2519', LW * 0.75);
    solid(c, 'M 29 55 L 58 51.5 L 58 59.5 L 29 63 Z', lin(c, 0, 51, 0, 63, '#5a2e16', '#3a1a0a'), LW * 0.65);
    solid(c, pRR(39, 52, 9.5, 9.5, 1.8), goldG(c, 39, 52, 48, 61), LW * 0.6);
    fillP(c, pRR(41.6, 54.6, 4.3, 4.3, 0.8), '#3a1a0a');
    const cf = o.cuff || ['#d9955c', '#9a5a2e', '#6a3416'];
    const cuff = 'M 23 14 L 64 14 C 65.5 22 63.5 30 61 37 L 26 37 C 24 30 22 22 23 14 Z';
    solid(c, cuff, lin(c, 23, 14, 64, 37, cf[0], cf[1], cf[2]));
    bevel(c, cuff, 2.2, 'rgba(255,230,190,0.35)', 'rgba(30,8,0,0.3)');
    fillP(c, pEll(43.5, 15.5, 19, 2.6), 'rgba(30,10,4,0.75)');
    line(c, 'M 27 20 C 27 26 28 31 29.5 35', 'rgba(255,235,200,0.4)', 1.4);
  });
}

// Four-leaf clover centred at (x,y)
function cloverAt(c, x, y, s, o = {}) {
  const leaf = 'M 0 0 C -3 -5 -18 -9 -19 -21 C -20 -30 -12 -34 -6 -32 C -2 -31 0 -27 0 -25 C 0 -27 2 -31 6 -32 C 12 -34 20 -30 19 -21 C 18 -9 3 -5 0 0 Z';
  withT(c, x, y, o.rot ?? 0.2, s, () => {
    for (let i = 0; i < 4; i++) {
      withT(c, 0, 0, Math.PI / 4 + (i * Math.PI) / 2, 1, () => {
        solid(c, leaf, radF(c, -6, -26, 0, -16, 24, '#c9ff8a', '#5fd04a', '#23913a', '#0f5a2a'), o.lw ?? LW * 0.9);
        line(c, 'M 0 -3 C 0 -10 0 -16 0 -23', 'rgba(220,255,180,0.6)', 1.5);
        spec(c, -10, -24, 3.2, 2, -0.6, 0.6);
      });
    }
    solid(c, pCirc(0, 0, 3.2), '#3fae45', 1.4);
  });
}

// Isometric die. faces: [top, left, right] pip counts
const PIPS = {
  1: [[0.5, 0.5]], 2: [[0.26, 0.26], [0.74, 0.74]], 3: [[0.24, 0.24], [0.5, 0.5], [0.76, 0.76]],
  4: [[0.27, 0.27], [0.73, 0.27], [0.27, 0.73], [0.73, 0.73]],
  5: [[0.25, 0.25], [0.75, 0.25], [0.5, 0.5], [0.25, 0.75], [0.75, 0.75]],
  6: [[0.27, 0.22], [0.27, 0.5], [0.27, 0.78], [0.73, 0.22], [0.73, 0.5], [0.73, 0.78]],
};
function dieAt(c, x, y, s, rot, faces) {
  const R = (vx, vy) => [(vx * Math.cos(rot) - vy * Math.sin(rot)) * s, (vx * Math.sin(rot) + vy * Math.cos(rot)) * s];
  const X = R(0.866, 0.5), Y = R(-0.866, 0.5), Z = R(0, -1);
  const pt = (a, b, cz) => [x + (a - 0.5) * X[0] + (b - 0.5) * Y[0] + (cz - 0.5) * Z[0], y + (a - 0.5) * X[1] + (b - 0.5) * Y[1] + (cz - 0.5) * Z[1]];
  const face = (q) => pPoly(q.flatMap((v) => pt(...v)));
  const top = [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]];
  const right = [[1, 0, 1], [1, 1, 1], [1, 1, 0], [1, 0, 0]];
  const left = [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]];
  solid(c, pUnion(face(top), face(right), face(left)), '#fff', LW);
  fillP(c, face(top), lin(c, x, y - s, x, y, '#ffffff', '#f4ecdc'));
  fillP(c, face(left), lin(c, x - s, y, x, y + s, '#efe4cf', '#d6c6a8'));
  fillP(c, face(right), lin(c, x, y, x + s, y + s, '#cdbb9a', '#a8946f'));
  line(c, pUnion(face(top), face(right)), 'rgba(80,50,30,0.35)', 1.1);
  const drawPips = (o, u, v, n, col) => {
    for (const [a, b] of PIPS[n]) {
      c.save();
      c.transform(u[0], u[1], v[0], v[1], o[0], o[1]);
      c.beginPath();
      c.arc(a, b, 0.1, 0, TAU);
      c.fillStyle = col;
      c.fill();
      c.restore();
    }
  };
  const pipCol = (n) => (n === 1 ? '#d8243a' : '#2a1b2e');
  drawPips(pt(0, 0, 1), X, Y, faces[0], pipCol(faces[0]));
  drawPips(pt(0, 1, 1), X, [-Z[0], -Z[1]], faces[1], pipCol(faces[1]));
  drawPips(pt(1, 0, 1), Y, [-Z[0], -Z[1]], faces[2], pipCol(faces[2]));
  const tp = pt(0.2, 0.25, 1);
  spec(c, tp[0], tp[1], s * 0.12, s * 0.05, rot + 0.5, 0.8);
}

// Small ghost wisp/soul with a trailing tail. dir = direction of travel (radians)
function wispAt(c, x, y, r, dir, col = '#e9c6ff', glowCol = '#b05cff') {
  glow(c, x, y, r * 2.6, glowCol, 0.6);
  const bx = -Math.cos(dir), by = -Math.sin(dir), nx = -by, ny = bx;
  const pts = cubic(x, y, x + bx * r * 1.6 + nx * r * 0.8, y + by * r * 1.6 + ny * r * 0.8, x + bx * r * 2.6 - nx * r * 0.8, y + by * r * 2.6 - ny * r * 0.8, x + bx * r * 3.6 + nx * r * 0.6, y + by * r * 3.6 + ny * r * 0.6, 16);
  const tail = pUnion(taper(pts, (t) => r * 2 * (1 - t) ** 1.2), pCirc(x, y, r));
  solid(c, tail, radF(c, x - r * 0.3, y - r * 0.4, x, y, r * 3.5, '#ffffff', col, rgba(glowCol, 0.9)), LW * 0.55);
  for (const s of [-1, 1]) fillP(c, pEll(x + nx * s * r * 0.38 + Math.cos(dir) * r * 0.15, y + ny * s * r * 0.38 + Math.sin(dir) * r * 0.15, r * 0.17, r * 0.26, dir), '#2a0f3a');
}

// Billowing cloud / puff union
function puffs(list) { return pUnion(...list.map(([x, y, r]) => pCirc(x, y, r))); }

// ============================================================================
// Icon drawings
// ============================================================================

// ---------------------------------------------------------------- weapons

function iCutlass(c) { cutlassAt(c, 30.6, 59.3, 0.6, 0.98); }

function iFlintlock(c) { pistolAt(c, 50, 47, -0.12, 0.98); }

function cannonCarriage(c) {
  const car = 'M 12 74 L 12 61 L 22 61 L 22 55 L 34 55 L 36 50 L 70 50 L 74 57 L 72 70 L 66 76 L 18 78 Z';
  solid(c, car, lin(c, 12, 50, 60, 80, ...WOOD));
  bevel(c, car, 2.2, 'rgba(255,220,170,0.35)', 'rgba(30,8,0,0.3)');
  line(c, 'M 15 67.5 L 71 63.5', 'rgba(60,25,5,0.5)', 1.4);
  for (const [bx, by] of [[18, 70], [64, 66], [30, 60]]) { fillP(c, pCirc(bx, by, 1.6), '#2c2228'); spec(c, bx - 0.5, by - 0.5, 0.6, 0.5); }
}
function iCannon(c) {
  withT(c, 0, -3, 0, 1, () => {
    cannonCarriage(c);
    withT(c, 25, 47, -0.24, 1, () => cannonBarrel(c));
    solid(c, pRR(37, 45.5, 13, 6, 2.5), lin(c, 0, 45, 0, 52, '#9aa3b5', '#3a404e'), LW * 0.6);
    wheelAt(c, 26, 80, 10);
    wheelAt(c, 60, 80, 10);
  });
}

function iAnchor(c) {
  chainAlong(c, cubic(57, 12.5, 71, 5.5, 85, 11, 89.5, 30), 8.5);
  anchorAt(c, 47, 51, 0, 0.94);
}

function iParrot(c) {
  solid(c, taper(cubic(46, 74, 40, 82, 30, 89, 15, 93), (t) => 11 * (1 - t) + 2.5, true), lin(c, 46, 74, 15, 93, '#ff5a3c', '#b8122a'), LW * 0.8);
  solid(c, taper(cubic(50, 76, 46, 85, 40, 91, 30, 95), (t) => 9 * (1 - t) + 2.5, true), lin(c, 50, 76, 30, 95, '#5ac8ff', '#1e5fc8'), LW * 0.8);
  const body = pUnion(pCirc(57, 31, 18), 'M 42 38 C 32 50 32 68 40 80 C 46 88 56 85 60 74 C 66 60 67 47 63 38 Z');
  solid(c, body, radF(c, 50, 22, 52, 44, 52, '#ff9a72', '#eb3b2c', '#a8141f', '#6e0c18'));
  bevel(c, body, 2.5, 'rgba(255,200,170,0.4)', 'rgba(60,0,10,0.3)');
  const wing = 'M 57 42 C 45 42 37 54 35 68 C 34 76 31 84 26 92 C 38 86 50 78 56 66 C 60 58 61 48 57 42 Z';
  solid(c, wing, lin(c, 40, 46, 34, 90, '#62d0ff', '#2276dc', '#123c8f'), LW * 0.85);
  const cov = 'M 57 42 C 47 42 40 50 37.5 60 C 44.5 60.5 53 57.5 59.5 53 C 60 49 59 45 57 42 Z';
  solid(c, cov, lin(c, 42, 42, 54, 60, '#fff58a', '#ffc81e', '#e48c0a'), LW * 0.65);
  line(c, 'M 39 58.5 C 45 59 52 56.5 58.5 52.5', '#3fbf5a', 2.2);
  for (const d of ['M 52 60 C 47 70 41 79 33 87', 'M 56 58 C 52 67 47 74 41 80', 'M 46 61 C 42 70 37 78 30 88']) line(c, d, 'rgba(10,20,70,0.45)', 1.3);
  line(c, 'M 41 52 C 44 47 49 45 54 45', 'rgba(255,255,255,0.6)', 1.4);
  const upper = 'M 69 21 C 82 19 89.5 30 86.5 44 C 85.5 48 81.5 49 81 45.5 C 80.5 39 76.5 35.5 69 35 Z';
  solid(c, upper, lin(c, 70, 20, 86, 46, '#fffaf0', '#e8dcc4', '#9e8e78'), LW * 0.85);
  line(c, 'M 72 23 C 79 22.5 84 27 85.5 33', 'rgba(255,255,255,0.9)', 1.4);
  solid(c, 'M 69 35 C 75 35.5 79.5 39 79 44 C 76 46.5 71 44.5 67.5 41 Z', '#3a3342', LW * 0.75);
  fillP(c, pEll(63, 28.5, 8.6, 7.4, 0.25), lin(c, 56, 22, 70, 36, '#ffffff', '#e8eef5'));
  for (const d of ['M 57 31 C 60 32 63 33 66 33', 'M 58 34 C 61 35 64 35.6 66.5 35.4']) line(c, d, 'rgba(200,40,40,0.55)', 0.9);
  solid(c, pCirc(64.5, 27, 3.9), '#ffd23a', 1.4);
  fillP(c, pCirc(64.9, 27, 2.3), OUT);
  spec(c, 63.6, 25.8, 1, 0.8);
  shine(c, 50, 20, 9, 5, -0.6, 0.45);
  line(c, 'M 44 26 C 41 23 40 20 41 17', OUT, 3.2);
  line(c, 'M 44 26 C 41 23 40 20 41 17', '#ff7a5a', 1.6);
}

function skullEmblem(glowCol) {
  return (c, x, y, r) => skullAt(c, x, y + r * 0.04, r * 0.026, {
    fill: lin(c, -10, -20, 10, 20, '#f0b23a', '#b86c0c'), lw: 1.4, bevel: false, eye: '#5e3406', glowEyes: glowCol,
  });
}
function iDoubloons(c) {
  glow(c, 52, 56, 50, '#4dff8a', 0.42);
  coinStack(c, 28, 85, 17, 4, 5.2);
  coinStack(c, 77, 87, 13, 2, 5);
  coinAt(c, 55, 46, 27, skullEmblem('#5dff9a'));
  for (const [x, y, r] of [[85, 21, 5], [17, 44, 4], [86, 62, 3.4]]) sparkle(c, x, y, r, '#eaffef', '#43ff86');
}

function iWhirlpool(c) {
  line2(c, 'M 20 6 C 29 13 40 17 50 18 C 60 17 71 13 80 6', '#8a5a34', 2.4, 1.5);
  line2(c, pCirc(50, 19, 4.6), goldG(c, 45, 14, 55, 24), 2.8);
  const frame = pCirc(50, 57, 35);
  solid(c, frame, sphere(c, 50, 57, 36, GOLD));
  bevel(c, frame, 2.4);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU;
    solid(c, pCirc(50 + Math.cos(a) * 31.5, 57 + Math.sin(a) * 31.5, 1.7), '#fff1b0', 0.8, '#8a5208');
  }
  solid(c, pCirc(50, 57, 27.5), '#7a4708', LW * 0.6);
  const disc = pCirc(50, 57, 26);
  fillP(c, disc, rad(c, 50, 57, 27, '#020b22', [0.4, '#0b3f8c'], [0.8, '#1f8fe0'], [1, '#6fd3ff']));
  c.save();
  c.clip(disc);
  for (let k = 0; k < 3; k++) {
    const pts = spiralPts(50, 57, 1.5, 30, (k * TAU) / 3, (k * TAU) / 3 + 4.4, 50);
    fillP(c, taper(pts, (t) => 0.6 + 7 * t), k === 0 ? 'rgba(220,250,255,0.9)' : 'rgba(150,225,255,0.65)');
  }
  glow(c, 50, 57, 11, '#a8f6ff', 0.7);
  shine(c, 40, 45, 13, 6.5, -0.65, 0.6);
  c.restore();
  line(c, 'M 30 50 C 32 42 37 37 43 34.5', 'rgba(255,255,255,0.8)', 1.8);
}

function iLightning(c) {
  place(c, 50, 53, 0, 1, () => lanternAt(c, {
    glass: ['#ffffff', '#bfe9ff', '#3f8fd8', '#1b3f86'], glowCol: '#6fc8ff',
    inner: (c) => {
      glow(c, 50, 51, 26, '#e6f6ff', 0.9);
      const bolt = 'M 55.5 32 L 40 53 L 49 54 L 43 71 L 61.5 47.5 L 52.5 46.5 L 59 32 Z';
      aura(c, bolt, '#ffffff', 6);
      solid(c, bolt, lin(c, 40, 32, 60, 70, '#ffffff', '#fff7b0', '#ffd23a'), 1.6, '#204a9a');
    },
  }));
}

function iHarpoon(c) { harpoonAt(c, 47, 53, Math.PI / 4, 0.98); }

function iRumbomb(c) {
  place(c, 50, 52, -0.2, 0.98, () => {
    bottleAt(c, {
      label: (c) => {
        line(c, 'M 45 68.5 L 55 77.5 M 55 68.5 L 45 77.5', OUT, 4.6);
        line(c, 'M 45 68.5 L 55 77.5 M 55 68.5 L 45 77.5', '#d42c2c', 2.4);
      },
    });
    const rag = 'M 44 30 C 41 24 43 18 49 17 C 55 15 60 20 57 30 Z';
    solid(c, rag, lin(c, 44, 16, 58, 30, '#f6e8c8', '#c9a878', '#8f6c45'), LW * 0.75);
    solid(c, 'M 56 27 C 60 31 61.5 37 59 43 C 57 39 55.5 35 53.5 31 Z', lin(c, 54, 27, 61, 43, '#e9d6ae', '#a8875a'), LW * 0.6);
    line(c, 'M 47 22 C 49 20 52 20 54 22', 'rgba(110,80,40,0.6)', 1.1);
    fireAt(c, 50, 22, 23, 19, FIRE, 2, LW * 0.85);
  });
  sparkle(c, 30, 14, 3.2, '#fff7d0', '#ffb040');
  sparkle(c, 75, 22, 2.6, '#fff7d0', '#ffb040');
}

function iLantern(c) {
  place(c, 50, 53, 0, 1, () => lanternAt(c, {
    metal: ['#a6bab0', '#5a6e64', '#2e3b35', '#18201d'],
    glass: ['#e6ffff', '#7ff0ff', '#1aa3c9', '#0b3d55'], glowCol: '#4ff0ff',
    inner: (c) => {
      glow(c, 50, 56, 24, '#bfffff', 0.75);
      fireAt(c, 50, 69, 22, 33, SFIRE, 3, LW * 0.7);
      for (const sx of [-1, 1]) fillP(c, pEll(50.8 + sx * 3.6, 58, 1.6, 2.4), '#0b4a60');
      fillP(c, pEll(50.8, 63, 1.6, 1.3), '#0b4a60');
    },
  }));
}

function iChainshot(c) {
  line(c, pArc(50, 50, 42, -2.6, -1.9), 'rgba(255,255,255,0.35)', 3);
  line(c, pArc(50, 50, 42, 0.55, 1.25), 'rgba(255,255,255,0.35)', 3);
  line(c, pArc(50, 50, 36, -2.5, -2.05), 'rgba(255,255,255,0.25)', 2);
  chainAlong(c, cubic(32, 64, 44, 64, 56, 40, 68, 36), 9);
  for (const [x, y, a] of [[33.5, 63, -0.5], [66.5, 37, -0.5]]) line2(c, pEll(x, y, 3.4, 2.4, a), '#8d98ad', 2, 1.6);
  ball(c, 24, 72, 15.5);
  ball(c, 76, 28, 15.5);
}

// ---------------------------------------------------------------- evolutions

function iTempest(c) {
  evoBack(c, '#58c8ff');
  const swirlBack = taper(arcPts(50, 50, 40, 15, Math.PI * 1.05, Math.PI * 1.95, 30, -0.78), leafW(5, 0.5, 0.4));
  solid(c, swirlBack, 'rgba(225,248,255,0.85)', 1.2, '#2a5fa8');
  cutlassAt(c, 31, 59, 0.6, 0.95, { blade: ['#ffffff', '#e3f7ff', '#8fd3ff', '#3a7fe0'], halo: '#8fe0ff', ornate: true, gem: '#3fb7ff', runes: 'rgba(40,110,220,0.9)' });
  const swirlFront = taper(arcPts(50, 50, 38, 13, Math.PI * 0.05, Math.PI * 0.95, 30, -0.78), leafW(5.5, 0.5, 0.4));
  solid(c, swirlFront, 'rgba(235,252,255,0.92)', 1.2, '#2a5fa8');
  zig(c, [[64, 14], [58, 24], [64, 27], [56, 38]], 2.2);
  zig(c, [[86, 40], [76, 42], [80, 48], [70, 52]], 2);
  zig(c, [[14, 46], [22, 50], [18, 55], [26, 60]], 1.8);
  sparkle(c, 82, 18, 5, '#ffffff', '#9fe4ff');
  sparkle(c, 20, 30, 3.5, '#ffffff', '#9fe4ff');
  sparkle(c, 74, 82, 3, '#ffffff', '#9fe4ff');
}

function iDragonsbreath(c) {
  evoBack(c, '#ff7a2a');
  pistolAt(c, 36, 68, -0.5, 0.64, { ornate: true, dragon: true, wood: ['#c0503a', '#86281c', '#55160f', '#300a06'], barrel: ['#6a6e7e', '#363946', '#1c1e26', '#0d0e12'] });
  withT(c, 56, 43.5, -0.5, 0.8, () => {
    const outer = puffs([[3, 0, 4], [10, -1, 6.5], [19, -2, 9.5], [29, -3, 12], [39, -2, 12.5]]);
    aura(c, outer, '#ff7a1a', 8);
    solid(c, outer, lin(c, 0, -14, 0, 14, '#ffb13b', '#e0331b', '#a8141a'), LW * 0.9);
    for (const [fx, fy, a] of [[22, -11, -1.9], [34, -14, -1.5], [46, -8, -0.8], [36, 9, 1.6]]) {
      withT(c, fx, fy, a + Math.PI / 2, 1, () => solid(c, flameP(0, 4, 9, 13, 1.5), lin(c, 0, -9, 0, 4, '#ffd04a', '#ff6a1a'), LW * 0.7));
    }
    fillP(c, puffs([[5, 0, 2.6], [11, -1, 4.5], [19, -2, 7], [29, -3, 9], [38, -2, 9]]), lin(c, 0, -10, 0, 10, '#ffe46a', '#ff9a1e'));
    fillP(c, puffs([[8, -0.5, 2], [14, -1, 3.2], [21, -2, 4.8], [30, -3, 6], [37, -2.5, 5.5]]), '#fffbe0');
  });
  for (const [x, y, r] of [[20, 20, 3.4], [88, 60, 3], [72, 82, 2.6]]) sparkle(c, x, y, r, '#fff6d0', '#ff8a2a');
  for (const [x, y] of [[92, 40], [78, 10], [60, 18]]) fillP(c, pCirc(x, y, 1.4), '#ffd84a');
}

function iBroadside(c) {
  evoBack(c, '#ff8a3a', { rot: 0 });
  const hull = 'M 4 6 L 22 6 C 31 30 31 70 22 94 L 4 94 Z';
  solid(c, hull, lin(c, 4, 0, 30, 0, '#4a2410', '#a05a2c', '#6a3416'));
  c.save();
  c.clip(P(hull));
  for (const y of [14, 37, 63, 86]) line(c, 'M 0 ' + y + ' L 40 ' + (y + 1), 'rgba(30,8,0,0.55)', 1.3);
  line(c, 'M 19.5 6 C 28 30 28 70 19.5 94', '#ffcf4a', 2.4);
  c.restore();
  bevel(c, hull, 2, 'rgba(255,220,170,0.3)', null);
  const barrel = 'M 0 -8 L 31 -6.2 L 33 -8.4 L 41 -8.4 L 41 8.4 L 33 8.4 L 31 6.2 L 0 8 Z';
  for (const y of [25, 50, 75]) {
    solid(c, pRR(14, y - 10.5, 14, 21, 2.5), goldG(c, 14, y - 10, 28, y + 10), LW * 0.7);
    fillP(c, pRR(16.5, y - 8, 9, 16, 1.5), '#120806');
    withT(c, 20, y, 0, 1, () => {
      c.save();
      c.beginPath();
      c.rect(2, -20, 60, 40);
      c.clip();
      solid(c, barrel, lin(c, 0, -8, 0, 8, '#9aa4b8', [0.35, '#4e566a'], [0.8, '#23272f'], '#121418'), LW * 0.85);
      c.restore();
      solid(c, pRR(31.5, -8.6, 9.5, 17.2, 2), goldG(c, 0, -8.6, 0, 8.6), LW * 0.7);
      line(c, 'M 4 -4.6 L 30 -3.4', 'rgba(255,255,255,0.55)', 1.6);
      fillP(c, pEll(41, 0, 1.8, 5.4), '#07060b');
    });
  }
  for (const y of [25, 50, 75]) {
    const fx = 71, burst = pStar(fx, y, 13, 6, 9, 0.2);
    aura(c, burst, '#ff9a2a', 7);
    solid(c, burst, rad(c, fx - 2, y, 14, '#fffbe0', [0.35, '#ffd84a'], [0.75, '#ff7a1a'], '#d8331a'), LW * 0.7);
    fillP(c, pStar(fx - 2, y, 6.5, 3.2, 7, 0.5), '#ffffff');
    fillP(c, puffs([[fx + 16, y - 4, 4.2], [fx + 20, y + 2, 3.4], [fx + 15, y + 5, 3]]), 'rgba(235,225,215,0.65)');
  }
  sparkle(c, 50, 10, 3.4, '#fff6d0', '#ffb040');
  sparkle(c, 52, 91, 3, '#fff6d0', '#ffb040');
}

function iLeviathan(c) {
  evoBack(c, '#2fe0c8');
  const fill = lin(c, 22, 14, 78, 92, '#c8fff4', [0.35, '#4cc9b8'], [0.75, '#16756f'], [1, '#0a3a3a']);
  anchorAt(c, 50, 52, 0, 0.98, { fill, trim: true, halo: '#4fffe0', ring: goldG(c, 44, 7, 56, 20) });
  const body = joinPts(cubic(20, 74, 36, 86, 66, 78, 62, 63), cubic(62, 63, 59, 52, 38, 54, 38, 44), cubic(38, 44, 38, 35, 52, 31, 62, 25));
  const wf = (t) => 2.5 + 8 * Math.min(1, t * 2.2) - (t > 0.85 ? (t - 0.85) * 10 : 0);
  const bodyP = taper(body, wf, true);
  const sg = lin(c, 20, 20, 70, 90, '#a6ff7a', '#2fb86a', '#0d5a44');
  solid(c, bodyP, sg, LW * 0.85);
  bevel(c, bodyP, 1.8, 'rgba(230,255,200,0.45)', 'rgba(0,30,20,0.35)');
  c.save();
  c.clip(taper(body.slice(26, 52), (t) => wf(0.5) + LW * 2 + 1));
  place(c, 50, 52, 0, 0.98, () => {
    const shank = pRR(45, 19, 10, 64, 3);
    solid(c, shank, fill);
    bevel(c, shank, 2.6, 'rgba(255,255,255,0.5)', 'rgba(10,5,25,0.35)');
  });
  c.restore();
  for (let i = 6; i < body.length - 6; i += 4) {
    const f = frameAt(body, i);
    line(c, 'M ' + (f.x + f.nx * 2) + ' ' + (f.y + f.ny * 2) + ' L ' + (f.x - f.nx * 2 + f.tx * 2) + ' ' + (f.y - f.ny * 2 + f.ty * 2), 'rgba(0,60,40,0.4)', 1.2);
  }
  withT(c, 64, 24, -0.6, 1, () => {
    const head = 'M -6 -6 C 2 -10 12 -8 17 -2 C 13 0 9 1 6 1 C 9 3 13 5 15 8 C 8 9 1 7 -5 5 Z';
    solid(c, head, lin(c, -6, -10, 16, 9, '#c8ff9a', '#3fc070', '#0f6048'), LW * 0.8);
    fillP(c, 'M 6 1 C 9 3 13 5 15 8 C 11 6 8 4 6 1 Z', '#3a0a14');
    solid(c, 'M -4 -6 C -6 -14 0 -16 4 -9 Z', '#ffd35a', LW * 0.55);
    glow(c, 4, -3, 6, '#fff36a', 0.9);
    fillP(c, pEll(4, -3, 2.4, 1.6, -0.2), '#fffbe0');
    fillP(c, pEll(4.3, -3, 0.7, 1.4), OUT);
  });
  sparkle(c, 84, 16, 4, '#ffffff', '#5fffe0');
  sparkle(c, 16, 22, 3, '#ffffff', '#5fffe0');
}

function iPhoenix(c) {
  evoBack(c, '#ff7a1a');
  const fg = rad(c, 50, 50, 50, '#fff7c0', [0.25, '#ffd23a'], [0.6, '#ff7a1a'], '#d4261a');
  const tail = pUnion(
    taper(cubic(48, 62, 44, 74, 38, 84, 28, 93, 20), leafW(13, 0.35, 0)),
    taper(cubic(50, 62, 50, 76, 52, 84, 50, 96, 20), leafW(14, 0.35, 0)),
    taper(cubic(52, 62, 56, 74, 62, 84, 72, 93, 20), leafW(13, 0.35, 0)),
  );
  aura(c, tail, '#ff7a1a', 8);
  solid(c, tail, fg, LW * 0.85);
  const wingR = 'M 54 46 C 64 34 77 21 93 9 C 92 18 90 24 86 29 C 91 29 94 31 96 35 C 89 39 84 41 79 43 C 85 45 88 49 90 54 C 82 54 76 54 71 54 C 73 58 75 62 75 67 C 66 63 60 59 55 55 Z';
  for (const m of [0, 1]) {
    const draw = () => {
      aura(c, wingR, '#ff8a1a', 8);
      solid(c, wingR, rad(c, 55, 50, 48, '#fff7c0', [0.3, '#ffcf3a'], [0.7, '#ff7a1a'], '#d4261a'), LW * 0.85);
      for (const d of ['M 58 48 C 68 38 78 28 88 16', 'M 60 50 C 70 44 80 38 90 33', 'M 61 53 C 70 51 78 50 85 51']) line(c, d, 'rgba(255,250,200,0.8)', 1.5);
    };
    if (m) mirrorX(c, draw); else draw();
  }
  const body = 'M 50 34 C 59 38 61 55 56 66 C 54 71 46 71 44 66 C 39 55 41 38 50 34 Z';
  solid(c, body, lin(c, 42, 34, 58, 70, '#fffbe0', '#ffd24a', '#ff8a1e'), LW * 0.85);
  line(c, 'M 47 44 C 46 52 47 58 49 63', 'rgba(255,255,255,0.7)', 1.4);
  for (const [x, y, a] of [[43, 25, -0.9], [46, 20, -0.5], [50.5, 19, -0.1]]) withT(c, x, y, a, 1, () => solid(c, flameP(0, 4, 7, 14, 1), lin(c, 0, -10, 0, 4, '#ffe066', '#ff5a1a'), LW * 0.6));
  solid(c, pCirc(51, 30, 8.5), sphere(c, 51, 30, 8.5, ['#ffffff', '#ffe27a', '#ffa020', '#c8401a']), LW * 0.85);
  solid(c, 'M 57.5 27.5 L 67 31.5 L 57.5 34.5 Z', goldG(c, 57, 27, 67, 35), LW * 0.6);
  fillP(c, pCirc(54.5, 28.8, 1.8), OUT);
  spec(c, 54, 28.2, 0.6, 0.5);
  for (const [x, y, r] of [[14, 66, 3.4], [86, 70, 3.4], [50, 8, 3]]) sparkle(c, x, y, r, '#fff6d0', '#ff8a2a');
}

function iMidas(c) {
  evoBack(c, '#ffd23a');
  for (let k = 0; k < 3; k++) {
    const pts = spiralPts(50, 50, 3, 46, (k * TAU) / 3, (k * TAU) / 3 + 3.4, 40, 0.9);
    fillP(c, taper(pts, (t) => 1 + 8 * t), 'rgba(255,200,60,0.5)');
    fillP(c, taper(pts, (t) => 0.4 + 2.6 * t), 'rgba(255,250,215,0.85)');
  }
  glow(c, 50, 50, 24, '#fff6c0', 1);
  const coins = [];
  for (let k = 0; k < 3; k++) {
    for (const t of [0.42, 0.86]) {
      const a = (k * TAU) / 3 + t * 3.4 - 0.35, r = 3 + 43 * t;
      coins.push([50 + Math.cos(a) * r, 50 + Math.sin(a) * r * 0.9, 4.5 + 7 * t, a + Math.PI / 2 + 0.25]);
    }
  }
  coins.sort((p, q) => p[2] - q[2]);
  for (const [x, y, r, a] of coins) coinTilt(c, x, y, r, a, 0.58);
  coinAt(c, 50, 50, 9.5, null, { lw: LW * 0.6, thick: 1.6 });
  sparkle(c, 56, 43, 5, '#ffffff', '#ffe066');
  sparkle(c, 84, 14, 4, '#ffffff', '#ffe066');
  sparkle(c, 14, 86, 3.4, '#ffffff', '#ffe066');
}

function iMaelstrom(c) {
  evoBack(c, '#2f7dff');
  const disc = pCirc(50, 50, 42);
  solid(c, disc, rad(c, 50, 50, 42, '#000510', [0.35, '#061a48'], [0.75, '#0f4396'], '#2f8fe8'));
  c.save();
  c.clip(disc);
  for (let k = 0; k < 4; k++) {
    const pts = spiralPts(50, 50, 4, 50, (k * TAU) / 4, (k * TAU) / 4 + 3.4, 50);
    fillP(c, taper(pts, (t) => 1 + 10 * t), 'rgba(40,140,230,0.55)');
    fillP(c, taper(pts, (t) => 0.4 + 3.2 * t), 'rgba(200,245,255,0.85)');
  }
  glow(c, 50, 50, 24, '#37f0ff', 0.75);
  c.restore();
  line(c, pCirc(50, 50, 40.5), 'rgba(200,245,255,0.6)', 2);
  bevel(c, disc, 2.6, 'rgba(180,235,255,0.35)', 'rgba(0,0,20,0.4)');
  const eye = 'M 31 50 Q 50 33 69 50 Q 50 67 31 50 Z';
  aura(c, eye, '#59f6ff', 9);
  solid(c, eye, rad(c, 50, 50, 18, '#fffde0', [0.35, '#b8ff6a'], [0.75, '#21c0a0'], '#08507a'), LW * 0.85);
  fillP(c, 'M 50 40 Q 55 50 50 60 Q 45 50 50 40 Z', OUT);
  spec(c, 44, 46, 2.6, 1.6, -0.4);
  line(c, 'M 34 47 Q 50 36 66 47', 'rgba(255,255,255,0.45)', 1.2);
  sparkle(c, 84, 14, 4, '#ffffff', '#59f6ff');
  sparkle(c, 15, 84, 3.4, '#ffffff', '#59f6ff');
}

function iStormwrath(c) {
  evoBack(c, '#8fa8ff');
  const bolt = 'M 47 46 L 61 46 L 54 62 L 64 62 L 42 95 L 47 70 L 37 70 L 42 46 Z';
  const fork = 'M 56 60 L 62 61 L 77 80 L 66 69 L 70 80 L 58 64 Z';
  aura(c, pUnion(bolt, fork), '#fff27a', 9);
  solid(c, pUnion(bolt, fork), lin(c, 40, 46, 66, 95, '#ffffff', '#fff27a', '#ffc21a'), LW * 0.8);
  line(c, 'M 48 48 L 44 68', 'rgba(255,255,255,0.9)', 1.4);
  const cloud = pUnion(pCirc(29, 41, 15), pCirc(48, 29, 19), pCirc(68, 36, 16), pCirc(81, 47, 10), pRR(16, 38, 72, 19, 9.5));
  solid(c, cloud, lin(c, 0, 10, 0, 58, '#b8b6e6', [0.5, '#6a6896'], [1, '#34315a']));
  bevel(c, cloud, 3, 'rgba(255,255,255,0.4)', 'rgba(10,0,30,0.35)');
  line(c, 'M 22 50 C 30 54 40 52 46 49', 'rgba(20,10,50,0.4)', 1.4);
  line(c, 'M 56 52 C 64 54 74 52 80 50', 'rgba(20,10,50,0.4)', 1.4);
  zig(c, [[38, 30], [44, 36], [40, 39], [48, 44]], 1.4, '#ffffff', '#c8d8ff');
  for (const [x, y] of [[20, 62], [28, 66], [78, 62], [86, 64]]) line(c, 'M ' + x + ' ' + y + ' L ' + (x - 4) + ' ' + (y + 12), 'rgba(140,200,255,0.75)', 2);
  sparkle(c, 86, 18, 4, '#ffffff', '#fff27a');
  sparkle(c, 14, 20, 3, '#ffffff', '#c8d8ff');
}

function iKrakenspear(c) {
  evoBack(c, '#b04dff');
  const tg = lin(c, 10, 90, 70, 30, '#7a1fb0', '#c04de0', '#ff8ad0');
  const t2 = joinPts(cubic(94, 96, 92, 80, 82, 68, 72, 70), cubic(72, 70, 64, 72, 63, 81, 69, 82), cubic(69, 82, 73, 82, 73, 78, 70, 77));
  const wf2 = (t) => 10 * (1 - t) + 1.2;
  solid(c, taper(t2, wf2, true), tg, LW * 0.8);
  for (let i = 3; i < t2.length - 10; i += 5) {
    const f = frameAt(t2, i), ww = wf2(i / (t2.length - 1)) / 2;
    solid(c, pCirc(f.x - f.nx * ww * 0.45, f.y - f.ny * ww * 0.45, Math.max(0.9, ww * 0.32)), '#ffd6f0', 0.9);
  }
  harpoonAt(c, 46.5, 53.5, Math.PI / 4, 0.92, { rope: false, gold: true, ornate: true, halo: '#e08aff', wood: DKWOOD });
  const t1 = joinPts(cubic(10, 95, 12, 76, 26, 68, 38, 72), cubic(38, 72, 50, 76, 54, 62, 46, 56), cubic(46, 56, 40, 52, 44, 42, 52, 44));
  const wf = (t) => 12 * (1 - t) + 1.5;
  const tp = taper(t1, wf, true);
  solid(c, tp, tg, LW * 0.85);
  bevel(c, tp, 1.8, 'rgba(255,220,255,0.45)', 'rgba(30,0,40,0.35)');
  c.save();
  c.clip(taper(t1.slice(30, 44), 12 + LW * 2));
  withT(c, 46.5, 53.5, Math.PI / 4, 0.92, () => {
    const shaft = pRR(-3.3, -26, 6.6, 74, 3);
    solid(c, shaft, lin(c, -3.3, 0, 3.3, 0, ...DKWOOD), LW * 0.85);
  });
  c.restore();
  for (let i = 3; i < t1.length - 4; i += 4) {
    const f = frameAt(t1, i), w = wf(i / (t1.length - 1)) / 2;
    if (i > 28 && i < 46) continue;
    solid(c, pCirc(f.x + f.nx * w * 0.45, f.y + f.ny * w * 0.45, Math.max(0.9, w * 0.32)), '#ffd6f0', 0.9);
  }
  sparkle(c, 84, 18, 4.5, '#ffffff', '#e08aff');
  sparkle(c, 18, 34, 3, '#ffffff', '#e08aff');
  sparkle(c, 76, 52, 2.6, '#ffffff', '#e08aff');
}

function iInfernogrog(c) {
  evoBack(c, '#46ff7a');
  place(c, 50, 54, -0.12, 0.94, () => {
    bottleAt(c, {
      glass: ['#2c6e4a', '#174a30', '#0a2418'], liquid: ['#eaffb0', '#5cf05a', '#11803a'], level: 56, halo: '#5dff8a', neckBand: true,
      lip: goldG(c, 0, 27, 0, 33),
      inner: (c) => {
        glow(c, 50, 74, 22, '#b6ff8a', 0.7);
        for (const [x, y, r] of [[42, 70, 2], [56, 66, 1.4], [50, 80, 2.4], [60, 76, 1.2], [38, 79, 1.2]]) line(c, pCirc(x, y, r), 'rgba(240,255,220,0.8)', 1);
      },
      label: (c) => skullAt(c, 50, 73, 0.27, { lw: 1.4, glowEyes: '#5dff8a', bevel: false }),
    });
    fireAt(c, 50, 31, 30, 32, GFIRE, -3, LW * 0.85);
  });
  sparkle(c, 82, 26, 4, '#ffffff', '#5dff8a');
  sparkle(c, 18, 40, 3.2, '#ffffff', '#5dff8a');
  sparkle(c, 80, 84, 2.8, '#ffffff', '#5dff8a');
}

function iSoulfurnace(c) {
  evoBack(c, '#b05cff');
  line(c, pEArc(50, 58, 46, 14, -0.18, Math.PI, TAU), 'rgba(220,170,255,0.55)', 2);
  wispAt(c, 78, 44, 4.4, Math.PI * 0.9);
  place(c, 50, 53, 0, 0.96, () => lanternAt(c, {
    metal: GOLD, glass: ['#ffffff', '#e6b8ff', '#8a2be2', '#2a0a4a'], glowCol: '#c070ff', ornate: true, gem: '#ff5ad0',
    inner: (c) => {
      glow(c, 50, 56, 24, '#f0d0ff', 0.8);
      fireAt(c, 50, 70, 24, 34, PFIRE, -2, LW * 0.7);
      for (const sx of [-1, 1]) fillP(c, pEll(49 + sx * 3.6, 59, 1.6, 2.4), '#3a0a5a');
    },
  }));
  line(c, pEArc(50, 58, 46, 14, -0.18, 0, Math.PI), 'rgba(235,200,255,0.75)', 2.2);
  wispAt(c, 18, 70, 5.4, -0.3);
  wispAt(c, 70, 84, 4.8, Math.PI * 0.05);
  sparkle(c, 84, 14, 3.6, '#ffffff', '#d08aff');
}

function iChainreaction(c) {
  evoBack(c, '#ff6a2a');
  const burst = pStar(50, 50, 46, 26, 12, 0.1);
  aura(c, burst, '#ff8a2a', 6, 1);
  solid(c, burst, rad(c, 50, 50, 46, '#fffbe0', [0.3, '#ffd84a'], [0.7, '#ff7a1a'], '#c8261a'), LW * 0.8);
  fillP(c, pStar(50, 50, 28, 15, 10, 0.4), 'rgba(255,255,230,0.85)');
  chainAlong(c, cubic(32, 64, 44, 64, 56, 40, 68, 36), 9, { col: '#ffb85a', col2: '#c86a1a', hot: 'rgba(255,255,220,0.9)' });
  const molten = ['#fff6c0', '#ffb030', '#e2461a', '#6a1008'];
  for (const [x, y] of [[24, 72], [76, 28]]) {
    aura(c, pCirc(x, y, 15.5), '#ff6a1a', 9);
    ball(c, x, y, 15.5, { pal: molten, rim: 'rgba(255,240,150,0.6)' });
    for (const d of ['M ' + (x - 6) + ' ' + (y + 2) + ' L ' + (x - 1) + ' ' + (y - 3) + ' L ' + (x + 5) + ' ' + (y + 1), 'M ' + (x + 2) + ' ' + (y + 6) + ' L ' + (x + 6) + ' ' + (y + 9)]) line(c, d, 'rgba(255,250,200,0.9)', 1.3);
  }
  for (let i = 0; i < 9; i++) {
    const a = i * 0.7 + 0.3, r0 = 30 + (i % 3) * 5, r1 = r0 + 8;
    line(c, 'M ' + (50 + Math.cos(a) * r0) + ' ' + (50 + Math.sin(a) * r0) + ' L ' + (50 + Math.cos(a) * r1) + ' ' + (50 + Math.sin(a) * r1), '#fff3b0', 1.8);
  }
  sparkle(c, 84, 76, 4, '#ffffff', '#ffb040');
  sparkle(c, 14, 20, 3.4, '#ffffff', '#ffb040');
}

// ---------------------------------------------------------------- passives

function iCaptainsHat(c) {
  feather(c, cubic(66, 42, 84, 28, 84, 7, 56, 5, 30), 18, ['#c8142a', '#ff4a5a', '#ffe6ea'], { quill: 'rgba(255,240,240,0.9)', barb: 'rgba(90,0,20,0.35)' });
  const crown = 'M 23 50 C 22 27 31 15 50 15 C 69 15 78 27 77 50 Z';
  solid(c, crown, lin(c, 30, 15, 70, 52, '#5f5a94', '#2f2a52', '#17132a'));
  bevel(c, crown, 2.5, 'rgba(200,190,255,0.4)', 'rgba(0,0,0,0.3)');
  line(c, 'M 32 26 C 37 20 43 18 50 17.6', 'rgba(255,255,255,0.4)', 1.8);
  const band = 'M 22.3 31 C 35 27 65 27 77.7 31 L 77.8 39 C 65 35 35 35 22.2 39 Z';
  solid(c, band, lin(c, 0, 27, 0, 39, '#ff7a6a', '#b8142a'), LW * 0.6);
  solid(c, pRR(66, 29.5, 7, 8, 1.5), goldG(c, 66, 29, 73, 38), LW * 0.4);
  const brim = 'M 4 35 C 16 45 34 48 50 50 C 66 48 84 45 96 35 C 95 52 86 63 72 68 C 63 71 56 76 50 86 C 44 76 37 71 28 68 C 14 63 5 52 4 35 Z';
  solid(c, brim, lin(c, 50, 36, 50, 86, '#4a4270', '#221c36', '#100c18'));
  bevel(c, brim, 2.5, 'rgba(200,190,255,0.3)', 'rgba(0,0,0,0.35)');
  line2(c, 'M 5.5 36.8 C 17 46.5 34 49.5 50 51.6 C 66 49.5 83 46.5 94.5 36.8', goldG(c, 0, 36, 0, 52), 3.2, 1.4);
  line(c, 'M 9 50 C 15 59 22 63.5 29 66 C 37 69 44 73.5 50 81 C 56 73.5 63 69 71 66 C 78 63.5 85 59 91 50', '#e9a92c', 1.8);
  skullAt(c, 50, 63.5, 0.38, { lw: 2.2 });
}

function iSpyglass(c) {
  withT(c, 50, 51, -0.62, 1, () => {
    const brass = (h) => lin(c, 0, -h, 0, h, '#fff4c0', [0.3, '#f0bd45'], [0.7, '#b8761a'], '#7a4708');
    solid(c, pRR(-46, -4.5, 9, 9, 2.5), brass(4.5), LW * 0.8);
    solid(c, pRR(-38, -6, 26, 12, 2), brass(6), LW * 0.85);
    solid(c, pRR(-14, -7.6, 4.5, 15.2, 1.5), brass(7.6), LW * 0.7);
    solid(c, pRR(-10, -8.6, 22, 17.2, 2), brass(8.6), LW * 0.85);
    solid(c, pRR(12, -11, 24, 22, 2), lin(c, 0, -11, 0, 11, '#b06a40', '#6e3a1e', '#3e1d0c'), LW * 0.85);
    line(c, 'M 14 -7 L 34 -7 M 14 7 L 34 7', 'rgba(255,220,170,0.55)', 1, [1.6, 1.6]);
    solid(c, pRR(9.5, -12, 5, 24, 1.8), brass(12), LW * 0.7);
    solid(c, pRR(33.5, -12.5, 5, 25, 1.8), brass(12.5), LW * 0.7);
    solid(c, 'M 38 -12.5 L 45 -14.5 L 45 14.5 L 38 12.5 Z', brass(14.5), LW * 0.85);
    solid(c, pEll(45.5, 0, 3.2, 13.5), lin(c, 0, -13, 0, 13, '#e8fbff', '#59b8ff', '#1b4f9e'), LW * 0.7);
    for (const [x0, x1, y] of [[-45, -38, -2.6], [-37, -13, -3.6], [-9, 11, -5.6], [13, 35, -8]]) line(c, 'M ' + x0 + ' ' + y + ' L ' + x1 + ' ' + y, 'rgba(255,255,255,0.7)', 1.3);
  });
  sparkle(c, 84, 22, 5.5, '#ffffff', '#bfeaff');
}

function iCompass(c) {
  line2(c, pCirc(50, 12, 5.6), goldG(c, 44, 6, 56, 18), 3);
  solid(c, pRR(46.5, 15.5, 7, 6, 1.5), goldG(c, 0, 15, 0, 22), LW * 0.7);
  const cs = pCirc(50, 56, 37);
  solid(c, cs, sphere(c, 50, 56, 38, GOLD));
  bevel(c, cs, 2.6);
  solid(c, pCirc(50, 56, 30.5), '#8a5208', LW * 0.5);
  const face = pCirc(50, 56, 29);
  fillP(c, face, radF(c, 44, 48, 50, 56, 30, '#fffdf4', '#f4e7c6', '#d8c093'));
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * TAU, r0 = i % 4 ? 25.5 : 23, r1 = 27.5;
    line(c, 'M ' + (50 + Math.cos(a) * r0) + ' ' + (56 + Math.sin(a) * r0) + ' L ' + (50 + Math.cos(a) * r1) + ' ' + (56 + Math.sin(a) * r1), 'rgba(80,50,20,0.75)', i % 4 ? 1 : 1.6);
  }
  withT(c, 50, 56, Math.PI / 4, 1, () => {
    for (let i = 0; i < 4; i++) withT(c, 0, 0, (i * Math.PI) / 2, 1, () => fillP(c, 'M 0 -15 L 3 -3 L 0 0 Z', 'rgba(120,90,50,0.45)'));
  });
  for (let i = 0; i < 4; i++) {
    withT(c, 50, 56, (i * Math.PI) / 2, 1, () => {
      fillP(c, 'M 0 -21 L 4.2 -4 L 0 0 Z', '#8a7a62');
      fillP(c, 'M 0 -21 L -4.2 -4 L 0 0 Z', '#d8cbb0');
    });
  }
  withT(c, 50, 56, 0.55, 1, () => {
    const north = 'M 0 -24 L 5 0 L -5 0 Z', south = 'M 0 24 L 5 0 L -5 0 Z';
    solid(c, pUnion(north, south), '#fff', 1.6);
    fillP(c, north, lin(c, -5, 0, 5, 0, '#ff6a5a', '#c81e2a'));
    fillP(c, south, lin(c, -5, 0, 5, 0, '#c9d2e0', '#4a5366'));
    line(c, 'M -0.8 -21 L -2.6 -2', 'rgba(255,255,255,0.6)', 1);
  });
  solid(c, pCirc(50, 56, 3.4), sphere(c, 50, 56, 3.4, GOLD), 1.4);
  c.save();
  c.clip(face);
  shine(c, 38, 42, 18, 8, -0.65, 0.45);
  c.restore();
  line(c, pArc(50, 56, 33.5, Math.PI * 1.08, Math.PI * 1.42), 'rgba(255,255,255,0.85)', 2);
}

function iHourglass(c) { hourglassAt(c); }

function iPowderHorn(c) {
  line2(c, 'M 22 77 C 30 98 76 88 79 33', lin(c, 20, 60, 80, 60, '#8a4a26', '#5a2a12'), 3, 1.5);
  const pts = cubic(24, 70, 32, 46, 54, 28, 79, 23, 30);
  const wf = (t) => 31 * Math.pow(1 - t, 0.95) + 6;
  const horn = taper(pts, wf);
  solid(c, horn, lin(c, 20, 76, 80, 22, '#fff6e2', [0.35, '#efdcb4'], [0.75, '#c49a62'], '#6d4220'));
  bevel(c, horn, 2.4, 'rgba(255,255,255,0.55)', 'rgba(60,30,10,0.3)');
  for (const t of [0.22, 0.42, 0.58]) {
    const i = Math.round(t * (pts.length - 1)), f = frameAt(pts, i), hw = wf(t) / 2 + 0.6;
    line2(c, 'M ' + (f.x + f.nx * hw) + ' ' + (f.y + f.ny * hw) + ' L ' + (f.x - f.nx * hw) + ' ' + (f.y - f.ny * hw), goldG(c, f.x - 5, f.y - 5, f.x + 5, f.y + 5), 2.6, 1.3);
  }
  const f0 = frameAt(pts, 0), a0 = Math.atan2(f0.ny, f0.nx);
  solid(c, pEll(24, 70, 18.8, 6.5, a0), goldG(c, 10, 60, 36, 80), LW * 0.85);
  solid(c, pEll(24, 70, 14.5, 4, a0), lin(c, 12, 64, 34, 76, '#b97a44', '#6a3a18'), LW * 0.4);
  spec(c, 18, 67, 3, 1, a0, 0.6);
  const f1 = frameAt(pts, pts.length - 1), a1 = Math.atan2(f1.ty, f1.tx);
  withT(c, 79, 23, a1, 1, () => {
    solid(c, pRR(-2, -4.5, 9, 9, 2), goldG(c, 0, -4.5, 0, 4.5), LW * 0.75);
    solid(c, pRR(7, -2.6, 5.5, 5.2, 1.8), lin(c, 0, -2.6, 0, 2.6, '#9a6232', '#4a2410'), LW * 0.65);
  });
  line(c, 'M 30 58 C 36 46 48 36 62 30', 'rgba(255,255,255,0.65)', 1.8);
}

function iExtraBarrel(c) {
  barrelAt(c);
  const plus = pUnion(pRR(43.5, 37, 13, 32, 2.5), pRR(34, 46.5, 32, 13, 2.5));
  aura(c, plus, '#ffd35a', 5, 1);
  solid(c, plus, goldG(c, 34, 37, 66, 69), LW * 0.85);
  bevel(c, plus, 1.8, 'rgba(255,255,255,0.65)', 'rgba(90,40,0,0.35)');
  for (const [x, y] of [[50, 40.5], [50, 65.5], [37.5, 53], [62.5, 53]]) { fillP(c, pCirc(x, y, 1.5), '#7a4708'); spec(c, x - 0.4, y - 0.5, 0.6, 0.45); }
  spec(c, 41, 44, 2, 1, -0.6, 0.8);
}

function iLuckyCharm(c) {
  line2(c, 'M 20 6 C 28 14 38 20 50 21 C 62 20 72 14 80 6', '#7b4a2a', 2.4, 1.4);
  line2(c, pCirc(50, 23, 4.4), goldG(c, 45, 18, 55, 28), 2.6);
  const fr = pCirc(50, 58, 31);
  solid(c, fr, sphere(c, 50, 58, 32, GOLD));
  bevel(c, fr, 2.2);
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * TAU;
    fillP(c, pCirc(50 + Math.cos(a) * 28, 58 + Math.sin(a) * 28, 1.3), 'rgba(255,250,210,0.85)');
  }
  solid(c, pCirc(50, 58, 24.5), rad(c, 46, 52, 28, '#2f8f55', '#16603a', '#0a3420'), LW * 0.55);
  glow(c, 50, 58, 22, '#b6ff8a', 0.35);
  cloverAt(c, 50, 58, 0.58, { lw: LW * 0.75 });
  c.save();
  c.clip(pCirc(50, 58, 24.5));
  shine(c, 40, 46, 14, 6, -0.6, 0.4);
  c.restore();
  sparkle(c, 76, 34, 3.6, '#ffffff', '#d8ffb0');
}

function iTreasureMap(c) {
  place(c, 50, 50, -0.1, 1, () => {
    const sheet = 'M 20 22 C 36 18 56 26 80 20 L 80 80 C 58 86 38 78 20 82 Z';
    solid(c, sheet, lin(c, 20, 20, 80, 82, ...PARCH));
    c.save();
    c.clip(P(sheet));
    glow(c, 34, 66, 10, '#8a5a24', 0.25);
    glow(c, 68, 32, 8, '#8a5a24', 0.2);
    fillP(c, 'M 26 40 C 28 32 38 30 42 36 C 46 40 40 48 34 47 C 30 46 25 45 26 40 Z', 'rgba(110,150,70,0.45)');
    fillP(c, 'M 56 58 C 60 52 72 54 72 62 C 72 70 62 72 58 68 C 55 65 54 61 56 58 Z', 'rgba(110,150,70,0.45)');
    line(c, 'M 30 70 C 38 62 32 52 44 50 C 54 48 54 62 62 56 C 66 52 64 44 66 40', 'rgba(110,60,20,0.85)', 1.8, [2.4, 2.4]);
    c.restore();
    line(c, 'M 60.5 34 L 71.5 45 M 71.5 34 L 60.5 45', OUT, 7);
    line(c, 'M 60.5 34 L 71.5 45 M 71.5 34 L 60.5 45', '#e0262a', 3.6);
    for (const [rx, gx] of [[14, 13], [74, 73]]) {
      const roll = pRR(rx, 16 + (rx > 50 ? -2 : 2), 12, 66, 6);
      solid(c, roll, lin(c, rx, 0, rx + 12, 0, '#c99a5a', '#fff2d2', '#b78a4c', '#7a5428'), LW * 0.85);
      fillP(c, pEll(gx + 7, (rx > 50 ? 16 : 20) + 3, 4, 2.2), 'rgba(90,60,20,0.5)');
    }
  });
}

function iLodestone(c) {
  glow(c, 50, 52, 48, '#4aa8ff', 0.5);
  for (const s of [-1, 1]) {
    for (const [k, a] of [[0, 0.95], [1, 0.6]]) {
      const ox = 50 + s * (24 + k * 12), cx = 50 + s * (46 + k * 10);
      line(c, 'M ' + (50 + s * 8) + ' ' + (24 - k * 6) + ' C ' + cx + ' ' + (12 - k * 6) + ' ' + cx + ' ' + (92 + k * 6) + ' ' + (50 + s * 8) + ' ' + (82 + k * 6), 'rgba(140,210,255,' + a + ')', 2.2 - k * 0.6, [3, 3]);
      void ox;
    }
  }
  const stone = 'M 30 46 L 40 30 L 60 26 L 74 38 L 74 60 L 60 74 L 38 74 L 26 62 Z';
  aura(c, stone, '#5ab8ff', 7, 1);
  solid(c, stone, lin(c, 28, 26, 74, 74, '#7d889e', '#3e4558', '#1c2030'));
  fillP(c, 'M 30 46 L 40 30 L 60 26 L 52 44 Z', 'rgba(255,255,255,0.22)');
  fillP(c, 'M 52 44 L 74 38 L 74 60 Z', 'rgba(255,255,255,0.08)');
  fillP(c, 'M 52 44 L 74 60 L 60 74 L 38 74 Z', 'rgba(0,0,20,0.25)');
  for (const d of ['M 52 44 L 40 30', 'M 52 44 L 74 38', 'M 52 44 L 38 74']) line(c, d, 'rgba(20,20,40,0.45)', 1.2);
  const cracks = 'M 36 56 L 44 52 L 48 58 L 56 54 M 58 36 L 62 44 L 68 46 M 46 66 L 50 62';
  auraLine(c, cracks, '#6fd0ff', 2, 5);
  line(c, cracks, '#d8f6ff', 1.3);
  for (const [x, y, a] of [[16, 30, 0.6], [86, 70, 0.4], [84, 26, -0.6], [14, 72, -0.4], [50, 10, 1.5]]) {
    withT(c, x, y, a, 1, () => solid(c, pRR(-3.2, -1.1, 6.4, 2.2, 1), '#c9d2e0', 1.2));
  }
  spec(c, 42, 35, 3, 1.5, -0.5, 0.7);
}

function iIronHull(c) {
  const plate = 'M 16 16 C 30 11 70 11 84 16 L 84 48 C 84 70 68 84 50 92 C 32 84 16 70 16 48 Z';
  solid(c, plate, lin(c, 20, 12, 80, 92, '#c6d1e0', [0.35, '#7d8aa1'], [0.75, '#475169'], '#2a303d'));
  bevel(c, plate, 3);
  const inset = 'M 22.5 21 C 34 17.5 66 17.5 77.5 21 L 77.5 48 C 77.5 66 65 78 50 85 C 35 78 22.5 66 22.5 48 Z';
  line(c, inset, 'rgba(20,25,40,0.55)', 1.6);
  line(c, 'M 50 13 L 50 91', 'rgba(20,25,40,0.6)', 1.8);
  line(c, 'M 51.3 13 L 51.3 90', 'rgba(255,255,255,0.3)', 1);
  line(c, 'M 16 46 L 84 46', 'rgba(20,25,40,0.6)', 1.8);
  line(c, 'M 16 47.3 L 84 47.3', 'rgba(255,255,255,0.3)', 1);
  const rivet = (x, y) => { solid(c, pCirc(x, y, 2.2), sphere(c, x, y, 2.2, STEEL), 1); };
  for (const [x, y] of [[26, 24], [38, 21.5], [62, 21.5], [74, 24], [26, 36], [74, 36], [26, 56], [74, 56], [31, 68], [69, 68], [40, 77], [60, 77], [50, 83], [44, 41], [56, 41], [44, 52], [56, 52]]) rivet(x, y);
  line(c, 'M 30 30 L 38 34', 'rgba(255,255,255,0.4)', 1.2);
  line(c, 'M 62 60 C 64 62 66 62 68 60', 'rgba(255,255,255,0.35)', 1.2);
  shine(c, 32, 28, 12, 6, -0.6, 0.35);
}

function iGrogFlask(c) {
  const flask = pUnion(pCirc(50, 63, 27), pRR(42.5, 18, 15, 30, 3));
  solid(c, flask, 'rgba(200,235,255,0.25)');
  c.save();
  c.clip(flask);
  fillP(c, 'M 10 50 C 30 46 60 54 90 49 L 90 100 L 10 100 Z', radF(c, 42, 56, 50, 66, 30, '#eaffb0', '#5cf05a', '#0f7a36'));
  line(c, 'M 10 50 C 30 46 60 54 90 49', 'rgba(255,255,255,0.6)', 1.4);
  glow(c, 50, 60, 16, '#d6ffa0', 0.6);
  for (const [x, y, r] of [[40, 58, 1.8], [56, 56, 1.2], [48, 64, 1.4], [60, 62, 1]]) line(c, pCirc(x, y, r), 'rgba(240,255,220,0.85)', 0.9);
  fillP(c, 'M 0 68 L 100 68 L 100 100 L 0 100 Z', lin(c, 0, 68, 0, 92, ...LEATHER));
  line(c, 'M 20 70.5 L 80 70.5', 'rgba(255,220,170,0.7)', 1, [2, 1.6]);
  line(c, 'M 22 84 C 34 88 66 88 78 84', 'rgba(255,220,170,0.5)', 1, [2, 1.6]);
  c.restore();
  line(c, 'M 23 68 L 77 68', OUT, 2);
  line(c, flask, OUT, LW * 0.6);
  bevel(c, flask, 2.4, 'rgba(255,255,255,0.3)', 'rgba(0,0,0,0.3)');
  fillP(c, 'M 30 56 C 31 48 36 43 42 41 C 38 47 35 52 34.5 60 Z', 'rgba(255,255,255,0.6)');
  line(c, 'M 45.5 21 L 45.5 40', 'rgba(255,255,255,0.6)', 1.6);
  solid(c, pRR(40, 24, 20, 5, 2), lin(c, 0, 24, 0, 29, '#a8653a', '#4a220f'), LW * 0.6);
  solid(c, pRR(43, 9.5, 14, 11, 3), lin(c, 43, 0, 57, 0, '#e2b07a', '#b07a44', '#7a4c22'), LW * 0.75);
  for (const [x, y] of [[47, 13], [52, 16], [49, 18]]) fillP(c, pCirc(x, y, 0.8), 'rgba(80,40,10,0.6)');
}

function iSharkTooth(c) {
  line2(c, 'M 10 6 C 16 30 32 41 50 41 C 68 41 84 30 90 6', '#6e4326', 2.6, 1.5);
  for (const [x, y, col] of [[17.5, 22.5, '#3fc0c0'], [27, 32, '#f3e6c8'], [73, 32, '#f3e6c8'], [82.5, 22.5, '#3fc0c0']]) {
    solid(c, pCirc(x, y, 3.3), sphere(c, x, y, 3.3, ['#ffffff', col, col, '#2a3a3a']), 1.4);
  }
  const tooth = 'M 32 45 C 44 39 58 39 68 44 C 64 57 60 74 55 92 C 48 77 39 61 32 45 Z';
  solid(c, tooth, lin(c, 32, 40, 64, 92, '#ffffff', [0.4, '#f1e8d2'], [1, '#bba57c']));
  c.save();
  c.clip(P(tooth));
  fillP(c, 'M 20 30 L 80 30 L 80 49 C 62 46 40 47 20 51 Z', lin(c, 0, 40, 0, 50, '#c7a978', '#a8865a'));
  c.restore();
  bevel(c, tooth, 2.2, 'rgba(255,255,255,0.7)', 'rgba(90,60,20,0.3)');
  for (let i = 0; i < 6; i++) {
    const t = 0.25 + i * 0.12;
    const lx = 32 + (55 - 32) * t + 1 - t * 3, ly = 45 + (92 - 45) * t;
    const rx = 68 + (55 - 68) * t - 1.5, ry = 44 + (92 - 44) * t;
    line(c, 'M ' + lx + ' ' + ly + ' L ' + (lx + 2) + ' ' + (ly - 0.6), 'rgba(90,60,30,0.6)', 0.9);
    line(c, 'M ' + rx + ' ' + ry + ' L ' + (rx - 2) + ' ' + (ry - 0.6), 'rgba(90,60,30,0.6)', 0.9);
  }
  line(c, 'M 44 52 C 47 64 50 74 53 84', 'rgba(255,255,255,0.8)', 1.6);
  solid(c, pRR(43, 36, 14, 9, 3), lin(c, 0, 36, 0, 45, '#9a5a32', '#5a2e14'), LW * 0.7);
  line(c, 'M 44 39 L 56 39 M 44 42 L 56 42', 'rgba(255,220,170,0.5)', 1);
}

// ---------------------------------------------------------------- stats & shop

function iHeart(c) { heartAt(c, 50, 50, 1); }

function iShield(c) {
  const outer = 'M 50 8 C 62 14 76 16 86 16 C 87 50 76 76 50 92 C 24 76 13 50 14 16 C 24 16 38 14 50 8 Z';
  solid(c, outer, lin(c, 14, 8, 86, 92, '#cfcdc4', [0.35, '#9a9a92'], [0.7, '#5e605c'], '#2c2e2e'));
  bevel(c, outer, 2.4);
  const inner = 'M 50 15.5 C 60 20.5 71 22.5 79 23 C 79 50 70 71 50 84 C 30 71 21 50 21 23 C 29 22.5 40 20.5 50 15.5 Z';
  solid(c, inner, lin(c, 20, 15, 80, 84, '#9a4a40', [0.4, '#6e2422'], [0.8, '#4a1416'], '#2a0a0c'), LW * 0.6);
  c.save();
  c.clip(P(inner));
  const chev = 'M 16 54 L 50 33 L 84 54 L 84 66 L 50 45 L 16 66 Z';
  solid(c, chev, goldG(c, 20, 33, 80, 66), LW * 0.6);
  bevel(c, chev, 1.6, 'rgba(255,245,220,0.3)', 'rgba(50,20,0,0.35)');
  shine(c, 36, 30, 16, 8, -0.6, 0.4);
  c.restore();
  for (const [x, y] of [[50, 11.5], [18, 20], [82, 20], [22, 54], [78, 54], [50, 88]]) { fillP(c, pCirc(x, y, 1.4), '#3a4152'); spec(c, x - 0.4, y - 0.4, 0.5, 0.4); }
  line(c, 'M 20 22 C 21 40 25 54 32 66', 'rgba(255,250,235,0.25)', 1.4);
}

function iRegen(c) {
  heartAt(c, 44, 46, 0.82);
  const plus = pUnion(pRR(64, 53, 13, 35, 3), pRR(53, 64, 35, 13, 3));
  glow(c, 70.5, 70.5, 26, '#7ab88a', 0.4);
  solid(c, plus, lin(c, 53, 53, 88, 88, '#c4d8a8', [0.4, '#6a9460'], '#2a4a2c'), LW * 0.9);
  bevel(c, plus, 2, 'rgba(255,250,230,0.3)', 'rgba(0,50,20,0.35)');
  sparkle(c, 86, 46, 3.6, '#ffffff', '#a8d8b0');
  sparkle(c, 50, 90, 2.6, '#ffffff', '#a8d8b0');
}

function iBoots(c) {
  for (const [y, l, a] of [[30, 16, 0.8], [46, 20, 0.65], [62, 14, 0.5]]) {
    fillP(c, taper([[4, y], [4 + l, y]], (t) => 1 + 3.2 * t, true), 'rgba(230,245,255,' + a + ')');
  }
  bootAt(c, 54, 50, 0, 0.98);
}

function iMagnet(c) {
  withT(c, 0, -3, 0, 1, () => {
    const U = 'M 14 46 C 14 25 30 10 50 10 C 70 10 86 25 86 46 L 86 84 L 64 84 L 64 46 C 64 38 58 32 50 32 C 42 32 36 38 36 46 L 36 84 L 14 84 Z';
    solid(c, U, lin(c, 14, 10, 86, 84, '#b0604e', [0.35, '#7e2a24'], [0.7, '#561616'], '#30090c'));
    bevel(c, U, 2.8, 'rgba(255,220,200,0.22)', 'rgba(60,0,10,0.35)');
    for (const x of [14, 64]) {
      const tip = pRR(x, 66, 22, 18, 1.5);
      solid(c, tip, lin(c, x, 0, x + 22, 0, '#cfcdc4', '#9a9a92', '#4e504e'), LW * 0.8);
      line(c, 'M ' + (x + 3) + ' 69 L ' + (x + 3) + ' 81', 'rgba(255,250,235,0.35)', 1.2);
    }
    line(c, 'M 20 44 C 20 30 32 17 46 15', 'rgba(255,230,210,0.25)', 1.6);
  });
  for (const x of [25, 75]) {
    line(c, 'M ' + (x - 8) + ' 88 Q ' + x + ' 95 ' + (x + 8) + ' 88', 'rgba(150,190,180,0.7)', 1.8);
  }
  sparkle(c, 50, 80, 4, '#ffffff', '#a8c8c0');
  sparkle(c, 90, 90, 2.6, '#ffffff', '#a8c8c0');
}

function iClover(c) {
  solid(c, taper(cubic(52, 50, 60, 64, 62, 78, 74, 92), (t) => 4.5 - t * 1.5, true), lin(c, 50, 50, 74, 92, '#7ad85a', '#2a8a3a'), LW * 0.8);
  cloverAt(c, 50, 45, 1.0);
  sparkle(c, 84, 18, 4.2, '#ffffff', '#d8ffb0');
}

function iGrowth(c) {
  glow(c, 50, 50, 48, '#ffe27a', 0.55);
  c.save();
  for (const [a, w] of [[-1.15, 0.12], [-0.6, 0.1], [0, 0.13], [0.6, 0.1], [1.15, 0.12]]) {
    c.beginPath();
    c.moveTo(50, 62);
    c.arc(50, 62, 56, -Math.PI / 2 + a - w, -Math.PI / 2 + a + w);
    c.closePath();
    c.fillStyle = rad(c, 50, 62, 56, 'rgba(255,240,170,0.55)', 'rgba(255,240,170,0)');
    c.fill();
  }
  c.restore();
  const cover = 'M 50 91 C 38 85 22 85 7 89 L 7 60 C 22 56 38 57 50 63 C 62 57 78 56 93 60 L 93 89 C 78 85 62 85 50 91 Z';
  solid(c, cover, lin(c, 0, 56, 0, 91, '#c0403a', '#7a1a22', '#4a0c14'));
  const lp = 'M 50 61 C 40 53 25 52 11 56 L 11 83 C 25 79 40 80 50 87 Z';
  const rp = 'M 50 61 C 60 53 75 52 89 56 L 89 83 C 75 79 60 80 50 87 Z';
  solid(c, lp, lin(c, 11, 52, 50, 87, '#fffdf2', '#f3e2b8', '#d6b47a'), LW * 0.7);
  solid(c, rp, lin(c, 89, 52, 50, 87, '#fffaf0', '#ecd8aa', '#c9a466'), LW * 0.7);
  for (let i = 0; i < 4; i++) {
    const y = 62 + i * 5;
    line(c, 'M 16 ' + (y - 1.5) + ' C 26 ' + (y - 3.5) + ' 38 ' + (y - 2.5) + ' 45 ' + (y + 1.5), 'rgba(120,90,50,0.45)', 1.2);
    line(c, 'M 55 ' + (y + 1.5) + ' C 62 ' + (y - 2.5) + ' 74 ' + (y - 3.5) + ' 84 ' + (y - 1.5), 'rgba(120,90,50,0.45)', 1.2);
  }
  line(c, 'M 50 62 L 50 86', 'rgba(120,80,40,0.6)', 1.4);
  const star = pStar(50, 30, 18, 7.5, 5);
  aura(c, star, '#fff27a', 8);
  solid(c, star, goldG(c, 36, 14, 64, 46), LW * 0.85);
  bevel(c, star, 1.8, 'rgba(255,255,255,0.7)', 'rgba(120,60,0,0.35)');
  sparkle(c, 22, 30, 4, '#ffffff', '#fff27a');
  sparkle(c, 80, 22, 3.2, '#ffffff', '#fff27a');
  sparkle(c, 72, 44, 2.4, '#ffffff', '#fff27a');
}

function iGreed(c) {
  glow(c, 50, 60, 46, '#ffd23a', 0.4);
  coinStack(c, 26, 88, 15, 5, 5.2);
  coinStack(c, 54, 90, 15, 8, 5.2);
  coinStack(c, 80, 88, 13, 3, 5);
  coinTilt(c, 76, 56, 9, -0.35, 0.6);
  sparkle(c, 60, 30, 5, '#ffffff', '#ffe066');
  sparkle(c, 22, 46, 3.4, '#ffffff', '#ffe066');
}

function iRevive(c) {
  glow(c, 50, 50, 50, '#ffe680', 0.7);
  line(c, pEArc(50, 22, 19, 6.5, 0, Math.PI, TAU), OUT, 3 + LW * 1.2);
  line(c, pEArc(50, 22, 19, 6.5, 0, Math.PI, TAU), '#ffe27a', 3);
  const fp = cubic(36, 92, 38, 66, 48, 40, 62, 12, 30);
  aura(c, taper(fp, leafW(28, 0.5, 0.8)), '#fff0a0', 8);
  feather(c, fp, 28, ['#fff6c8', '#ffd04a', '#d88a14'], { barb: 'rgba(140,70,0,0.45)', quill: '#fffbe6', quillW: 1.8, peak: 0.5 });
  line(c, pEArc(50, 22, 19, 6.5, 0, 0, Math.PI), OUT, 3 + LW * 1.2);
  line(c, pEArc(50, 22, 19, 6.5, 0, 0, Math.PI), '#fff0a0', 3);
  sparkle(c, 78, 40, 4.5, '#ffffff', '#fff0a0');
  sparkle(c, 22, 54, 3.4, '#ffffff', '#fff0a0');
  sparkle(c, 70, 78, 3, '#ffffff', '#fff0a0');
}

function iReroll(c) {
  line(c, pArc(50, 52, 42, -2.7, -1.2), 'rgba(255,220,120,0.9)', 3);
  fillP(c, pPoly([66, 8, 76, 15.5, 64.5, 18.5]), 'rgba(255,220,120,0.9)');
  line(c, pArc(50, 52, 42, 0.45, 1.95), 'rgba(255,220,120,0.9)', 3);
  fillP(c, pPoly([34, 96, 24, 88.5, 35.5, 85.5]), 'rgba(255,220,120,0.9)');
  dieAt(c, 68, 40, 22, 0.25, [5, 3, 2]);
  dieAt(c, 36, 62, 27, -0.12, [1, 4, 6]);
}

function iSkip(c) {
  const chev = (dx) => 'M ' + (12 + dx) + ' 25 L ' + (25 + dx) + ' 16 L ' + (55 + dx) + ' 50 L ' + (25 + dx) + ' 84 L ' + (12 + dx) + ' 75 L ' + (34 + dx) + ' 50 Z';
  for (const dx of [0, 31]) {
    const p = chev(dx);
    solid(c, p, lin(c, 12 + dx, 16, 55 + dx, 84, '#ddd6c2', [0.4, '#9c9a8c'], '#3e403c'));
    bevel(c, p, 2.2, 'rgba(255,245,225,0.3)', 'rgba(10,10,12,0.4)');
  }
}

function iBanish(c) {
  const sheet = pRR(27, 18, 46, 64, 2);
  solid(c, sheet, lin(c, 27, 18, 73, 82, ...PARCH));
  for (let i = 0; i < 6; i++) line(c, 'M 33 ' + (30 + i * 7.5) + ' L ' + (i % 2 ? 60 : 67) + ' ' + (30 + i * 7.5), 'rgba(110,70,30,0.5)', 1.6);
  for (const y of [12, 76]) {
    const roll = pRR(21, y, 58, 12, 6);
    solid(c, roll, lin(c, 0, y, 0, y + 12, '#fff2d2', '#c99a5a', '#7a5428'), LW * 0.85);
    for (const x of [21, 79]) solid(c, pCirc(x, y + 6, 3.6), sphere(c, x, y + 6, 3.6, DKWOOD), LW * 0.6);
  }
  const X = 'M 22 22 L 78 78 M 78 22 L 22 78';
  line(c, X, OUT, 13 + LW * 1.6);
  line(c, X, lin(c, 22, 22, 78, 78, '#b8584a', '#7c2420', '#3c0e0e'), 13);
  line(c, 'M 25 22 L 76 73 M 75 19 L 26 68', 'rgba(240,200,180,0.3)', 2);
}

function iDash(c) {
  for (const [y, l, a] of [[66, 16, 0.8], [77, 20, 0.65], [88, 14, 0.5]]) {
    fillP(c, taper([[4, y], [4 + l, y]], (t) => 1 + 3.6 * t, true), 'rgba(230,245,255,' + a + ')');
  }
  const ax = 42, ay = 44;
  const ends = [[10, 10, 12], [5, 24, 12], [6, 38, 11], [12, 50, 9]];
  const fs = ends.map(([ex, ey, w]) => taper(cubic(ax, ay, ax - 8, ay - 10, ex + 12, ey + 2, ex, ey, 18), leafW(w, 0.4, 0)));
  const wing = pUnion(...fs);
  aura(c, wing, '#bfe8ff', 6, 1);
  solid(c, wing, lin(c, 8, 10, 42, 46, '#ffffff', '#e2f2ff', '#9cc4ec'), LW * 0.8);
  for (let i = 1; i < fs.length; i++) line(c, fs[i], 'rgba(60,100,160,0.45)', 1.1);
  bootAt(c, 58, 53, -0.12, 0.82, { leather: ['#d8925a', '#9a5428', '#5a2a12'] });
  solid(c, pCirc(42.5, 42.5, 3.4), sphere(c, 42.5, 42.5, 3.4, GOLD), LW * 0.5);
  sparkle(c, 88, 22, 3.6, '#ffffff', '#bfe8ff');
}

function iCooldown(c) {
  line2(c, pCirc(50, 11, 5.4), goldG(c, 44, 5, 56, 17), 3);
  solid(c, pRR(45.5, 15, 9, 7, 2), goldG(c, 0, 15, 0, 22), LW * 0.7);
  solid(c, pRR(40, 16.5, 4.5, 5, 1.5), goldG(c, 0, 16, 0, 22), LW * 0.6);
  const cs = pCirc(50, 56, 36);
  solid(c, cs, sphere(c, 50, 56, 37, GOLD));
  bevel(c, cs, 2.6);
  const face = pCirc(50, 56, 28);
  solid(c, face, radF(c, 44, 48, 50, 56, 30, '#ffffff', '#f2f6fb', '#c9d6e6'), LW * 0.55);
  c.save();
  c.beginPath();
  c.moveTo(50, 56);
  c.arc(50, 56, 27, -Math.PI / 2, Math.PI * 0.18);
  c.closePath();
  c.fillStyle = rad(c, 50, 56, 27, 'rgba(70,170,255,0.25)', 'rgba(70,170,255,0.55)');
  c.fill();
  c.restore();
  line(c, pArc(50, 56, 24, -Math.PI / 2, Math.PI * 0.18), '#2a8ae0', 2.4);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU, r0 = i % 3 ? 23.5 : 21, r1 = 26;
    line(c, 'M ' + (50 + Math.cos(a) * r0) + ' ' + (56 + Math.sin(a) * r0) + ' L ' + (50 + Math.cos(a) * r1) + ' ' + (56 + Math.sin(a) * r1), '#2a2030', i % 3 ? 1.2 : 2.2);
  }
  line(c, 'M 50 56 L 38.5 47', OUT, 3.4);
  line(c, 'M 50 56 L 62 41', OUT, 2.4);
  line(c, 'M 50 56 L 50 76', '#d4242a', 1.2);
  solid(c, pCirc(50, 56, 3), sphere(c, 50, 56, 3, GOLD), 1.2);
  c.save();
  c.clip(face);
  shine(c, 38, 42, 16, 7, -0.6, 0.55);
  c.restore();
  line(c, pArc(50, 56, 32, Math.PI * 1.08, Math.PI * 1.42), 'rgba(255,255,255,0.85)', 2);
}

function iArea(c) {
  glow(c, 50, 50, 46, '#6fb0a6', 0.3);
  line2(c, pCirc(50, 50, 13), lin(c, 37, 37, 63, 63, '#dce8e0', '#86b0a6'), 4.4, 1.8);
  line2(c, pCirc(50, 50, 25), lin(c, 25, 25, 75, 75, '#c8dcd4', '#5e9088'), 3.6, 1.6);
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + Math.PI / 4;
    line2(c, pArc(50, 50, 37, a - 0.55, a + 0.55), 'rgba(150,190,180,0.85)', 3, 1.4);
  }
  for (let i = 0; i < 4; i++) {
    withT(c, 50, 50, (i * Math.PI) / 2, 1, () => solid(c, 'M 0 -46 L 6 -38 L -6 -38 Z', '#d8e4dc', LW * 0.55));
  }
  solid(c, pCirc(50, 50, 6), sphere(c, 50, 50, 6, ['#eef4ee', '#bcd4cc', '#6f9a90', '#2a4a46']), LW * 0.6);
}

function iAmount(c) {
  const origin = [16, 86];
  const targets = [[30, 24, 11], [62, 30, 11.5], [76, 64, 11]];
  for (const [x, y, r] of targets) {
    const dx = x - origin[0], dy = y - origin[1], l = Math.hypot(dx, dy);
    const sx = origin[0] + (dx / l) * 6, sy = origin[1] + (dy / l) * 6;
    fillP(c, taper([[sx, sy], [x - (dx / l) * r * 0.5, y - (dy / l) * r * 0.5]], (t) => 1 + r * 1.5 * t), 'rgba(255,200,120,0.45)');
    fillP(c, taper([[sx + (dx / l) * 8, sy + (dy / l) * 8], [x - (dx / l) * r * 0.5, y - (dy / l) * r * 0.5]], (t) => 0.5 + r * 0.7 * t), 'rgba(255,250,220,0.7)');
  }
  const flash = pStar(16, 86, 11, 5, 8, 0.3);
  solid(c, flash, rad(c, 16, 86, 11, '#ffffff', '#ffd84a', '#ff7a1a'), LW * 0.6);
  for (const [x, y, r] of targets) ball(c, x, y, r);
}

function iMight(c) {
  const burst = pStar(50, 46, 46, 30, 12, 0.13);
  fillP(c, burst, rad(c, 50, 46, 46, 'rgba(255,90,60,0.85)', 'rgba(200,20,30,0.55)', 'rgba(200,20,30,0)'));
  swordAt(c, 30, 70, 0.72, 0.95);
  swordAt(c, 70, 70, -0.72, 0.95);
  sparkle(c, 50, 30, 4.5, '#ffffff', '#ffd0a0');
}

function iDuration(c) {
  glow(c, 50, 50, 50, '#b07aff', 0.5);
  line(c, pEArc(50, 50, 44, 14, -0.5, Math.PI * 1.05, Math.PI * 1.85), 'rgba(220,190,255,0.7)', 2.4);
  hourglassAt(c, { frame: GOLD, sand: ['#f6e8ff', '#c38aff', '#7a3ad8'], sandGlow: '#d0a0ff', glassCol: '#e8d8ff', ornate: true, gem: '#c070ff' });
  line(c, pEArc(50, 50, 44, 14, -0.5, Math.PI * 0.05, Math.PI * 0.85), 'rgba(235,215,255,0.85)', 2.4);
  sparkle(c, 86, 22, 4, '#ffffff', '#d0a0ff');
  sparkle(c, 14, 78, 3.2, '#ffffff', '#d0a0ff');
}

function iSpeed(c) {
  const tails = [[cubic(8, 92, 22, 80, 40, 64, 62, 42), 26, 'rgba(255,170,40,0.55)'], [cubic(22, 92, 34, 80, 48, 64, 64, 44), 14, 'rgba(255,230,120,0.65)'], [cubic(6, 74, 22, 66, 40, 54, 60, 40), 12, 'rgba(255,210,90,0.5)']];
  for (const [pts, w, col] of tails) fillP(c, taper(pts, (t) => 0.5 + w * t * t), col);
  fillP(c, taper(cubic(24, 80, 36, 70, 48, 58, 62, 42), (t) => 0.4 + 9 * t * t), 'rgba(255,255,235,0.9)');
  const head = pCirc(67, 36, 15);
  aura(c, head, '#ffc23a', 10);
  solid(c, head, radF(c, 62, 30, 67, 36, 16, '#ffffff', [0.35, '#fff2a0'], [0.75, '#ffb21e'], '#e0641a'), LW * 0.85);
  spec(c, 61, 30, 4, 2.6, -0.7, 0.95);
  for (const [x, y, l] of [[78, 64, 10], [86, 50, 6], [40, 22, 8]]) line(c, 'M ' + x + ' ' + y + ' L ' + (x - l * 0.75) + ' ' + (y + l * 0.66), 'rgba(255,240,190,0.85)', 1.8);
}

function iCrit(c) {
  glow(c, 50, 50, 44, '#902a20', 0.3);
  skullAt(c, 50, 52, 0.98);
  const ring = pCirc(50, 50, 33);
  line(c, ring, OUT, 4 + LW * 1.4);
  line(c, ring, lin(c, 17, 17, 83, 83, '#c06a5a', '#8e2a24', '#4e1210'), 4);
  for (let i = 0; i < 4; i++) {
    withT(c, 50, 50, (i * Math.PI) / 2, 1, () => {
      line(c, 'M 0 -45 L 0 -24', OUT, 4 + LW * 1.4);
      line(c, 'M 0 -45 L 0 -24', '#a03a30', 4);
    });
  }
  line(c, pArc(50, 50, 33, Math.PI * 1.1, Math.PI * 1.4), 'rgba(240,210,190,0.35)', 1.4);
}

function iCoin(c) {
  coinAt(c, 47, 47, 38, (c, x, y, r) => {
    const emb = pUnion(pStar(x, y, r * 0.5, r * 0.18, 4, -Math.PI / 2), pCirc(x, y, r * 0.17));
    solid(c, emb, lin(c, x - r, y - r, x + r, y + r, '#c47a10', '#f8c84a'), 1.6, '#7a4206');
    spec(c, x - r * 0.08, y - r * 0.3, r * 0.05, r * 0.1, 0, 0.9);
  });
  sparkle(c, 82, 20, 5, '#ffffff', '#ffe066');
}

function iChest(c) {
  const body = pRR(13, 48, 74, 38, 4);
  solid(c, body, lin(c, 0, 48, 0, 86, '#c07a40', '#8a4a22', '#542a10'));
  for (const y of [60, 73]) line(c, 'M 15 ' + y + ' L 85 ' + y, 'rgba(40,15,0,0.5)', 1.4);
  const lid = 'M 13 50 L 13 40 C 13 26 30 19 50 19 C 70 19 87 26 87 40 L 87 50 Z';
  solid(c, lid, lin(c, 0, 19, 0, 50, '#d8904c', '#9a5428', '#6a3416'));
  line(c, 'M 14 36 C 26 30 74 30 86 36', 'rgba(40,15,0,0.45)', 1.4);
  bevel(c, lid, 2.4, 'rgba(255,220,170,0.4)', null);
  fillP(c, pRR(15, 47.5, 70, 3, 1.5), '#ffe27a');
  glow(c, 50, 49, 18, '#ffe27a', 0.6);
  const g = goldG(c, 0, 19, 0, 86);
  for (const x of [20, 74]) {
    solid(c, pRR(x, 21 + (x < 50 ? 4 : 4), 6, 63, 2), g, LW * 0.6);
    fillP(c, pCirc(x + 3, 42, 1.2), '#7a4708');
    fillP(c, pCirc(x + 3, 70, 1.2), '#7a4708');
  }
  solid(c, pRR(11, 46, 78, 5, 2), goldG(c, 0, 46, 0, 51), LW * 0.6);
  solid(c, pRR(11, 82, 78, 5.5, 2), goldG(c, 0, 82, 0, 88), LW * 0.6);
  const plate = 'M 41 44 L 59 44 L 59 60 C 59 64 54 67 50 68 C 46 67 41 64 41 60 Z';
  solid(c, plate, goldG(c, 41, 44, 59, 68), LW * 0.75);
  bevel(c, plate, 1.4, 'rgba(255,255,255,0.6)', 'rgba(90,40,0,0.35)');
  fillP(c, pCirc(50, 53, 2.8), '#2a1406');
  fillP(c, 'M 48.6 54 L 51.4 54 L 52.4 61 L 47.6 61 Z', '#2a1406');
  spec(c, 28, 26, 4, 1.8, -0.4, 0.5);
  sparkle(c, 82, 14, 4, '#ffffff', '#ffe066');
}

function iSkull(c) {
  crossbones(c, 50, 64, 1.12);
  skullAt(c, 50, 47, 1.22);
  withT(c, 50, 47, 0, 1.22, () => {
    const band = 'M -17.5 -6 C -20 -17 -11 -24 0 -24 C 11 -24 20 -17 17.5 -6 C 8 -10 -8 -10 -17.5 -6 Z';
    solid(c, band, lin(c, 0, -24, 0, -6, '#9a4a40', '#6e2422', '#3e0e10'), LW * 0.75);
    for (const [x, y] of [[-8, -15], [3, -19], [9, -12], [-2, -12], [13, -18], [-13, -10]]) fillP(c, pCirc(x, y, 1.3), 'rgba(225,210,190,0.6)');
    solid(c, 'M 16 -10 C 22 -12 26 -8 24 -3 C 21 -6 19 -6 16 -6 Z', '#6e2422', LW * 0.5);
    solid(c, 'M 16 -8 C 21 -4 22 2 19 6 C 17 2 16 -2 14 -5 Z', '#5a1a1a', LW * 0.5);
  });
}

function iTrophy(c) {
  for (const s of [0, 1]) {
    const d = () => line2(c, 'M 30 25 C 14 24 12 44 31 47', goldG(c, 12, 24, 31, 47), 4, 1.6);
    if (s) mirrorX(c, d); else d();
  }
  const bowl = 'M 27 16 L 73 16 C 73 44 64 57 50 59 C 36 57 27 44 27 16 Z';
  solid(c, bowl, lin(c, 27, 16, 73, 16, '#fff3b0', [0.3, '#ffd24a'], [0.7, '#e09a22'], '#9a5a0c'));
  bevel(c, bowl, 2.2, 'rgba(255,255,255,0.6)', 'rgba(90,40,0,0.35)');
  solid(c, pEll(50, 16, 23, 4.5), lin(c, 27, 12, 73, 20, '#a8620e', '#5e3806'), LW * 0.75);
  solid(c, 'M 45 58 L 55 58 L 53 70 L 47 70 Z', goldG(c, 45, 58, 55, 70), LW * 0.7);
  solid(c, pRR(35, 69, 30, 7, 2.5), goldG(c, 0, 69, 0, 76), LW * 0.8);
  solid(c, pRR(29, 76, 42, 12, 3), lin(c, 0, 76, 0, 88, '#7a4422', '#4a2410'), LW * 0.85);
  solid(c, pRR(40, 79, 20, 6, 1.4), goldG(c, 40, 79, 60, 85), LW * 0.4);
  const st = pStar(50, 34, 9, 4, 5);
  solid(c, st, lin(c, 40, 25, 60, 43, '#fffbe0', '#ffcf3a'), 1.4, '#9a5a0c');
  line(c, 'M 32.5 22 C 33 36 37 46 43 52', 'rgba(255,255,255,0.75)', 2.2);
  sparkle(c, 80, 14, 4.5, '#ffffff', '#ffe066');
}

function iLock(c) {
  const shackle = 'M 32.5 46 L 32.5 32 C 32.5 20 40 13.5 50 13.5 C 60 13.5 67.5 20 67.5 32 L 67.5 46';
  line(c, shackle, OUT, 8 + LW * 1.6);
  line(c, shackle, lin(c, 30, 14, 70, 46, '#c8c8c0', '#8a8c88', '#44484a'), 8);
  line(c, 'M 30.5 44 L 30.5 32 C 30.5 22 37 16 46 15.5', 'rgba(255,250,235,0.35)', 1.6);
  const body = pRR(21, 42, 58, 46, 8);
  solid(c, body, lin(c, 21, 42, 79, 88, '#e2cc94', [0.35, '#c29e5c'], [0.75, '#8c6a32'], '#4c3616'));
  bevel(c, body, 2.6, 'rgba(255,245,220,0.3)', 'rgba(90,40,0,0.35)');
  line(c, 'M 25 52 L 75 52 M 25 78 L 75 78', 'rgba(130,70,0,0.5)', 1.4);
  for (const [x, y] of [[27, 47.5], [73, 47.5], [27, 82.5], [73, 82.5]]) { fillP(c, pCirc(x, y, 1.6), '#7a4708'); spec(c, x - 0.5, y - 0.5, 0.6, 0.5); }
  fillP(c, pCirc(50, 61, 5), '#2a1406');
  fillP(c, 'M 47.4 62 L 52.6 62 L 54.2 73 L 45.8 73 Z', '#2a1406');
}

function iGem(c) {
  glow(c, 50, 50, 48, '#5fa8a0', 0.4);
  const g = 'M 50 7 L 80 29 L 73 73 L 50 93 L 27 73 L 20 29 Z';
  aura(c, g, '#6fb0a6', 5, 1);
  solid(c, g, lin(c, 20, 7, 80, 93, '#bcdcd4', [0.35, '#5a9890'], [0.7, '#2a5a58'], '#0e2628'));
  fillP(c, 'M 50 7 L 20 29 L 36 33 Z', 'rgba(255,255,245,0.32)');
  fillP(c, 'M 50 7 L 64 33 L 36 33 Z', 'rgba(255,255,255,0.35)');
  fillP(c, 'M 50 7 L 80 29 L 64 33 Z', 'rgba(255,255,255,0.15)');
  fillP(c, 'M 20 29 L 36 33 L 27 73 Z', 'rgba(255,255,255,0.2)');
  fillP(c, 'M 80 29 L 64 33 L 73 73 Z', 'rgba(0,10,60,0.3)');
  fillP(c, 'M 36 33 L 64 33 L 50 93 Z', 'rgba(170,230,215,0.2)');
  fillP(c, 'M 64 33 L 73 73 L 50 93 Z', 'rgba(0,10,60,0.35)');
  line(c, 'M 20 29 L 36 33 L 64 33 L 80 29 M 36 33 L 50 93 L 64 33 M 36 33 L 27 73 M 64 33 L 73 73 M 50 7 L 36 33 M 50 7 L 64 33', 'rgba(8,24,24,0.45)', 1.2);
  spec(c, 36, 22, 5, 2.4, -0.6, 0.9);
  sparkle(c, 70, 20, 5, '#ffffff', '#b8d8d0');
  sparkle(c, 40, 62, 3, '#ffffff', '#b8d8d0');
}

function iFood(c) {
  const bone = pUnion(pRR(-3.8, 0, 7.6, 28, 3.5), pCirc(-4, 30, 5.2), pCirc(4, 30, 5.2));
  withT(c, 60, 60, -0.75, 1, () => {
    solid(c, bone, lin(c, -8, 0, 8, 0, '#ffffff', '#f1e6cc', '#bba57c'));
    bevel(c, bone, 1.6, 'rgba(255,255,255,0.7)', 'rgba(90,60,20,0.3)');
  });
  const meat = 'M 16 38 C 12 20 30 8 48 11 C 66 14 75 30 68 47 C 65 55 60 59 58 63 C 54 66 48 66 44 64 C 30 62 19 52 16 38 Z';
  solid(c, meat, radF(c, 34, 24, 42, 36, 36, '#ffc27a', [0.35, '#e0782e'], [0.75, '#a8401a'], '#5a1c0a'));
  bevel(c, meat, 2.8, 'rgba(255,230,170,0.5)', 'rgba(50,10,0,0.4)');
  for (const d of ['M 26 30 C 30 26 34 24 40 24', 'M 42 18 C 48 17 54 19 58 22', 'M 30 44 C 36 48 44 50 52 48']) line(c, d, 'rgba(90,25,5,0.45)', 1.6);
  spec(c, 30, 21, 6, 3, -0.6, 0.85);
  spec(c, 54, 30, 2.4, 1.5, -0.4, 0.7);
  spec(c, 22, 36, 1.6, 2.6, 0.2, 0.6);
  for (const [x, y] of [[40, 34], [50, 40], [34, 50]]) fillP(c, pCirc(x, y, 1.1), 'rgba(80,20,0,0.5)');
}

function iBomb(c) {
  line2(c, 'M 66 28 C 70 18 78 18 80 12', '#c9a46a', 2.8, 1.5);
  withT(c, 64.5, 33.5, Math.PI / 4, 1, () => {
    solid(c, pRR(-7.5, -6, 15, 9, 2), lin(c, 0, -6, 0, 3, '#c9d2e0', '#5d677c'), LW * 0.8);
  });
  const b = pCirc(45, 58, 32);
  solid(c, b, sphere(c, 45, 58, 33, ['#6a7a9a', '#2c3448', '#141824', '#07080d']));
  line(c, pArc(45, 58, 27, Math.PI * 0.05, Math.PI * 0.6), 'rgba(120,160,255,0.35)', 3);
  shine(c, 33, 45, 14, 8, -0.7, 0.45);
  spec(c, 31, 42, 5, 2.6, -0.75, 0.9);
  const spark = pStar(81, 11, 10, 4, 8, 0.2);
  aura(c, spark, '#ffb030', 7);
  solid(c, spark, rad(c, 81, 11, 10, '#ffffff', '#ffe066', '#ff7a1a'), LW * 0.55);
  for (const [x, y] of [[90, 22], [70, 6], [92, 6]]) fillP(c, pCirc(x, y, 1.3), '#ffe066');
}

function iFreeze(c) {
  glow(c, 50, 50, 48, '#7fe6ff', 0.5);
  let d = '';
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU - Math.PI / 2, ca = Math.cos(a), sa = Math.sin(a);
    const pt = (r, off) => [50 + ca * r - sa * off, 50 + sa * r + ca * off];
    const e = pt(40, 0);
    d += 'M 50 50 L ' + e[0] + ' ' + e[1] + ' ';
    for (const [r, l] of [[18, 9], [29, 8]]) {
      const b = pt(r, 0), l1 = pt(r + l * 0.85, l), l2 = pt(r + l * 0.85, -l);
      d += 'M ' + l1[0] + ' ' + l1[1] + ' L ' + b[0] + ' ' + b[1] + ' L ' + l2[0] + ' ' + l2[1] + ' ';
    }
  }
  line(c, d, OUT, 4.6 + LW * 1.4);
  line(c, d, lin(c, 10, 10, 90, 90, '#ffffff', '#9feaff', '#3aa8e8'), 4.6);
  line(c, d, 'rgba(255,255,255,0.85)', 1.4);
  const hex = pStar(50, 50, 10, 10, 3, -Math.PI / 2);
  const h6 = new Path2D();
  for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU - Math.PI / 2; if (i) h6.lineTo(50 + Math.cos(a) * 10, 50 + Math.sin(a) * 10); else h6.moveTo(50 + Math.cos(a) * 10, 50 + Math.sin(a) * 10); }
  h6.closePath();
  void hex;
  solid(c, h6, lin(c, 40, 40, 60, 60, '#ffffff', '#7fdcff', '#2a8ad8'), LW * 0.8);
  spec(c, 46, 46, 2.6, 1.4, -0.6);
  sparkle(c, 82, 16, 4, '#ffffff', '#bff4ff');
}

function iCrown(c) {
  const crown = 'M 15 66 L 10 27 L 31 45 L 50 14 L 69 45 L 90 27 L 85 66 Z';
  solid(c, crown, lin(c, 10, 14, 90, 66, '#fff3b0', [0.3, '#ffd24a'], [0.7, '#e09a22'], '#9a5a0c'));
  bevel(c, crown, 2.4, 'rgba(255,255,255,0.6)', 'rgba(90,40,0,0.35)');
  const band = pRR(13, 62, 74, 18, 4);
  solid(c, band, goldG(c, 0, 62, 0, 80));
  bevel(c, band, 1.8, 'rgba(255,255,255,0.6)', 'rgba(90,40,0,0.35)');
  for (const [x, y] of [[10, 27], [50, 14], [90, 27]]) {
    solid(c, pCirc(x, y, 5), sphere(c, x, y, 5, ['#ffffff', '#f4f0ff', '#c9c0e0', '#7a7090']), LW * 0.7);
  }
  const gems = [[30, 71, 4.6, '#3a7aff'], [50, 71, 6.5, '#ff2a4a'], [70, 71, 4.6, '#2ad070']];
  for (const [x, y, r, col] of gems) {
    solid(c, pEll(x, y, r, r * 1.1), sphere(c, x, y, r, ['#ffffff', col, col, '#10081a']), LW * 0.6);
    spec(c, x - r * 0.35, y - r * 0.4, r * 0.3, r * 0.2, -0.5);
  }
  solid(c, pEll(50, 46, 4, 5.5), sphere(c, 50, 46, 5, ['#ffffff', '#ff2a4a', '#ff2a4a', '#3a0a14']), LW * 0.5);
  line(c, 'M 16 32 L 19 60', 'rgba(255,255,255,0.7)', 1.6);
  sparkle(c, 80, 12, 4, '#ffffff', '#ffe066');
}

function iAbility(c) {
  glow(c, 50, 50, 50, '#d0a050', 0.5);
  const big = pStar(50, 50, 46, 14, 4, -Math.PI / 2);
  const small = pStar(50, 50, 30, 10, 4, -Math.PI / 4);
  aura(c, big, '#c8964a', 5, 1);
  solid(c, small, lin(c, 20, 20, 80, 80, '#e2cc96', '#b08040', '#6a3e1a'), LW * 0.75);
  solid(c, big, rad(c, 50, 50, 46, '#fff2d8', [0.35, '#ecd29a'], [0.7, '#c29e5c'], '#7a5a2a'), LW * 0.85);
  bevel(c, big, 1.6, 'rgba(255,245,220,0.3)', 'rgba(140,60,0,0.3)');
  glow(c, 50, 50, 14, '#fff0cc', 0.7);
  for (const [x, y, r] of [[78, 22, 4], [22, 78, 3.4], [80, 80, 2.8]]) sparkle(c, x, y, r, '#ffffff', '#d8b070');
}

function iMap(c) {
  const sand = pEll(56, 76, 38, 14);
  solid(c, sand, lin(c, 0, 62, 0, 90, '#ffe2a0', '#e2b062', '#b07a3a'));
  bevel(c, sand, 2, 'rgba(255,255,255,0.45)', 'rgba(80,40,0,0.3)');
  fillP(c, pEll(48, 72, 18, 4.5), 'rgba(255,250,220,0.4)');
  line(c, 'M 8 36 C 18 24 30 38 26 50 C 22 62 36 66 46 68', 'rgba(255,240,210,0.9)', 3.2, [0.1, 6.5]);
  line(c, 'M 8 36 C 18 24 30 38 26 50 C 22 62 36 66 46 68', '#7a3a1a', 2.2, [0.1, 6.5]);
  const X = 'M 42 48 L 72 78 M 72 48 L 42 78';
  line(c, X, OUT, 9 + LW * 1.6);
  line(c, X, lin(c, 42, 48, 72, 78, '#ff6a5a', '#d4182a', '#8a0a1a'), 9);
  line(c, 'M 44 48 L 71 75 M 70 48 L 44 74', 'rgba(255,210,200,0.55)', 1.6);
  const pin = 'M 72 10 C 82 10 88 17 88 25 C 88 34 78 42 72 50 C 66 42 56 34 56 25 C 56 17 62 10 72 10 Z';
  solid(c, pin, lin(c, 56, 10, 88, 50, '#ffe27a', '#ffb21e', '#c86a10'), LW * 0.85);
  bevel(c, pin, 2, 'rgba(255,255,255,0.6)', 'rgba(90,40,0,0.35)');
  skullAt(c, 72, 25, 0.3, { lw: 1.4, bevel: false });
}

function iFlag(c) {
  solid(c, pRR(13, 12, 6.5, 82, 3), lin(c, 13, 0, 19.5, 0, '#d89a5a', '#8a4a22', '#4a2410'), LW * 0.85);
  solid(c, pCirc(16.2, 10, 5), sphere(c, 16.2, 10, 5, GOLD), LW * 0.75);
  const flag = 'M 20 16 C 36 9 54 24 88 14 L 82 30 L 88 46 L 84 59 C 58 68 40 54 20 62 Z';
  solid(c, flag, lin(c, 20, 10, 88, 66, '#3e3850', [0.5, '#211c2e'], '#0c0a12'));
  bevel(c, flag, 2.4, 'rgba(200,190,255,0.25)', 'rgba(0,0,0,0.4)');
  line(c, 'M 30 22 C 40 18 50 26 60 24', 'rgba(255,255,255,0.18)', 3);
  line(c, 'M 22 50 C 36 46 50 56 66 56', 'rgba(0,0,0,0.3)', 3);
  withT(c, 51, 39, -0.06, 1, () => {
    crossbones(c, 0, 4, 0.48, LW * 0.5);
    skullAt(c, 0, -2, 0.5, { lw: LW * 0.5 });
  });
}

function iShip(c) {
  solid(c, pRR(48, 8, 4.5, 56, 1.8), woodG(c, 48, 0, 52.5, 0, DKWOOD), LW * 0.75);
  line2(c, 'M 76 60 L 94 44', '#8a4a22', 2.6, 1.6);
  const jib = 'M 54 18 L 88 49 L 56 52 Z';
  solid(c, jib, lin(c, 54, 18, 88, 52, '#fffaf0', '#e8dcc0', '#b8a47c'), LW * 0.7);
  const sail1 = 'M 28 16 C 38 21 62 21 72 16 C 74 24 74 30 72 36 C 62 32 38 32 28 36 C 26 30 26 24 28 16 Z';
  const sail2 = 'M 25 38 C 37 43 63 43 75 38 C 77 46 77 52 75 58 C 63 54 37 54 25 58 C 23 52 23 46 25 38 Z';
  for (const s of [sail1, sail2]) {
    solid(c, s, lin(c, 25, 16, 75, 58, '#fffdf6', '#efe2c4', '#c4ad84'), LW * 0.75);
    bevel(c, s, 1.8, 'rgba(255,255,255,0.6)', 'rgba(80,50,20,0.3)');
  }
  skullAt(c, 50, 47, 0.24, { lw: 1.2, bevel: false, fill: '#2a1626', eye: '#efe3c4' });
  solid(c, 'M 52 6 L 66 9 L 52 13 Z', '#1a1420', LW * 0.5);
  const hull = 'M 7 58 L 93 56 C 89 72 78 82 62 84 L 34 84 C 21 82 12 72 7 58 Z';
  solid(c, hull, lin(c, 0, 56, 0, 84, '#c07a40', '#8a4a22', '#4a2410'));
  const stern = 'M 7 58 L 6 47 L 27 47 L 29 58 Z';
  solid(c, stern, lin(c, 0, 47, 0, 58, '#b06a36', '#6a3416'), LW * 0.8);
  line(c, 'M 11 64 C 40 66 70 65 90 62', '#ffcf4a', 2.6);
  line(c, 'M 9 58.5 L 92 57', 'rgba(255,230,180,0.55)', 1.4);
  for (const x of [30, 44, 58, 72]) solid(c, pRR(x - 2.5, 68, 5, 4.5, 1), '#1a0c06', 0.8, '#3a1a08');
  const sea = 'M 3 80 C 12 74 22 86 32 80 C 42 74 52 86 62 80 C 72 74 82 86 97 79 L 97 94 L 3 94 Z';
  solid(c, sea, lin(c, 0, 74, 0, 94, '#6fd3ff', '#2a8ad8', '#14508e'), LW * 0.8);
  line(c, 'M 6 81 C 12 77 18 82 26 81 M 40 80 C 46 76 52 82 58 80 M 70 80 C 76 76 82 81 90 79', 'rgba(255,255,255,0.8)', 1.6);
}

function iWave(c) {
  const row = (y, amp, cols, foam) => {
    let d = 'M 4 ' + (y + 30) + ' L 4 ' + y;
    for (let i = 0; i < 3; i++) {
      const x = 4 + i * 30.7;
      d += ' C ' + (x + 8) + ' ' + (y - amp) + ' ' + (x + 22) + ' ' + (y - amp) + ' ' + (x + 26) + ' ' + (y - amp * 0.35) + ' C ' + (x + 24) + ' ' + (y - amp * 0.1) + ' ' + (x + 27) + ' ' + y + ' ' + (x + 30.7) + ' ' + y;
    }
    d += ' L 96 ' + (y + 30) + ' Z';
    solid(c, d, lin(c, 0, y - amp, 0, y + 30, cols[0], cols[1], cols[2]), LW * 0.85);
    for (let i = 0; i < 3; i++) {
      const x = 4 + i * 30.7;
      line(c, 'M ' + (x + 5) + ' ' + (y - amp * 0.45) + ' C ' + (x + 10) + ' ' + (y - amp * 0.95) + ' ' + (x + 20) + ' ' + (y - amp * 0.95) + ' ' + (x + 24) + ' ' + (y - amp * 0.4), foam, 2.4);
    }
  };
  c.save();
  c.beginPath();
  c.rect(0, 0, 100, 92);
  c.clip();
  row(30, 14, ['#bff3ff', '#3ab0e8', '#155a9e'], 'rgba(255,255,255,0.9)');
  row(52, 14, ['#8fe0ff', '#2a8ad8', '#0f4a8a'], 'rgba(255,255,255,0.85)');
  row(74, 14, ['#6fc8ff', '#1f6fc8', '#0b3a78'], 'rgba(255,255,255,0.8)');
  c.restore();
  for (const [x, y, r] of [[30, 12, 2.4], [62, 9, 2], [84, 14, 1.6]]) solid(c, pCirc(x, y, r), '#e6faff', 1.2);
}

function iGhost(c) {
  glow(c, 50, 50, 48, '#6fc8b8', 0.4);
  const body = 'M 22 84 L 22 46 C 22 26 35 12 50 12 C 65 12 78 26 78 46 L 78 84 C 73 78 67 78 64 85 C 60 78 54 78 50 85 C 46 78 40 78 36 85 C 33 78 27 78 22 84 Z';
  withT(c, 50, 50, -0.08, 1, () => {
    c.translate(-50, -50);
    solid(c, 'M 23 56 C 13 57 10 65 17 68 C 21 69 23 66 24 63 Z', 'rgba(190,222,212,0.85)', LW * 0.75);
    solid(c, 'M 77 56 C 87 54 91 61 85 66 C 81 68 78 65 77 62 Z', 'rgba(160,200,190,0.85)', LW * 0.75);
    solid(c, body, radF(c, 40, 28, 50, 46, 50, 'rgba(226,238,228,0.95)', [0.5, 'rgba(170,206,196,0.9)'], 'rgba(70,110,104,0.55)'));
    bevel(c, body, 2.4, 'rgba(255,255,245,0.25)', 'rgba(10,30,30,0.35)');
    // hollow, shadowed sockets with faint cursed pinpoints; a dark gaping mouth
    for (const x of [40, 60]) {
      fillP(c, pEll(x, 42, 6.2, 5.2, x < 50 ? 0.25 : -0.25), 'rgba(14,22,24,0.85)');
      glow(c, x, 42.5, 6, '#8affd8', 0.6);
      fillP(c, pCirc(x, 42.5, 1.3), '#c8fff0');
    }
    fillP(c, 'M 44 56 C 46 53 54 53 56 56 L 54 66 C 52 68 48 68 46 66 Z', 'rgba(14,22,24,0.7)');
    line(c, 'M 30 62 C 36 70 44 74 50 74', 'rgba(20,40,40,0.25)', 1.4);
  });
  sparkle(c, 84, 18, 3.6, '#ffffff', '#bff4ff');
}

function iFire(c) {
  glow(c, 50, 62, 44, '#ff8a2a', 0.55);
  fireAt(c, 50, 92, 62, 84, FIRE, 4);
  for (const [x, y, r] of [[20, 30, 2], [80, 22, 1.6], [76, 44, 1.4]]) fillP(c, pCirc(x, y, r), '#ffd84a');
}

function iStar(c) {
  const st = pStar(50, 52, 44, 19, 5);
  aura(c, st, '#c29e5c', 4, 1);
  solid(c, st, lin(c, 10, 10, 90, 90, '#e6d4a0', '#c29e5c', '#8c6a32', '#4c3616'));
  for (let i = 0; i < 5; i++) {
    const a = -Math.PI / 2 + (i * TAU) / 5, b = a + Math.PI / 5;
    fillP(c, pPoly([50, 52, 50 + Math.cos(a) * 44, 52 + Math.sin(a) * 44, 50 + Math.cos(b) * 19, 52 + Math.sin(b) * 19]), 'rgba(140,70,0,0.28)');
  }
  bevel(c, st, 1.8, 'rgba(255,245,220,0.3)', null);
  spec(c, 38, 36, 4, 2, -0.6, 0.85);
}

// ---------------------------------------------------------------- character abilities

function iRallyingCry(c) {
  for (const [r, a] of [[13, 0.95], [21, 0.75], [29, 0.55]]) {
    line2(c, pArc(60, 39, r, -1.45, 0.3), 'rgba(255,230,140,' + a + ')', 3, 1.3);
  }
  const pts = cubic(13, 88, 18, 68, 34, 52, 57, 42, 30);
  const wf = (t) => 5.5 + 23 * Math.pow(t, 1.7);
  const horn = taper(pts, wf);
  solid(c, horn, lin(c, 13, 88, 58, 40, '#5a3420', [0.45, '#b07a44'], [0.85, '#f0d6a0'], '#fff6e0'));
  bevel(c, horn, 2.2, 'rgba(255,255,255,0.5)', 'rgba(50,20,0,0.35)');
  for (const t of [0.3, 0.6, 0.88]) {
    const i = Math.round(t * (pts.length - 1)), f = frameAt(pts, i), hw = wf(t) / 2 + 0.6;
    line2(c, 'M ' + (f.x + f.nx * hw) + ' ' + (f.y + f.ny * hw) + ' L ' + (f.x - f.nx * hw) + ' ' + (f.y - f.ny * hw), goldG(c, f.x - 5, f.y - 5, f.x + 5, f.y + 5), 2.8, 1.3);
  }
  const fe = frameAt(pts, pts.length - 1), ae = Math.atan2(fe.ny, fe.nx);
  solid(c, pEll(57, 42, 15, 5.5, ae), goldG(c, 45, 30, 69, 54), LW * 0.8);
  solid(c, pEll(57.5, 42.5, 11.5, 3.4, ae), '#2a1406', LW * 0.3);
  solid(c, pRR(9, 85, 8, 8, 2.5), goldG(c, 9, 85, 17, 93), LW * 0.7);
  line2(c, 'M 33 62 C 36 70 36 76 33 81', '#d42c2c', 2, 1.2);
  solid(c, 'M 30 79 L 36 79 L 38 91 L 28 91 Z', lin(c, 28, 79, 38, 91, '#ff5a4a', '#a8141f'), LW * 0.55);
  line(c, 'M 22 72 C 28 62 38 54 50 48', 'rgba(255,255,255,0.6)', 1.6);
  sparkle(c, 86, 72, 3.4, '#ffffff', '#fff0b0');
}

function iPowderKeg(c) {
  place(c, 48, 54, 0, 0.92, () => {
    barrelAt(c, { wood: ['#6a3418', '#b8723a', '#8a4a22', '#42200c'], hoop: lin(c, 22, 0, 78, 0, '#4a5262', '#8a94a8', '#3a404e', '#1e222c') });
    skullAt(c, 50, 52, 0.62, { lw: 2.4 });
  });
  line2(c, 'M 52 33 C 54 22 66 22 70 16', '#3a2a22', 2.6, 1.4);
  line(c, 'M 52 33 C 54 22 66 22 70 16', '#9a8a6a', 1.2, [1.4, 1.6]);
  const spark = pStar(73, 13, 11, 4.2, 8, 0.2);
  aura(c, spark, '#ffb030', 8);
  solid(c, spark, rad(c, 73, 13, 11, '#ffffff', '#ffe066', '#ff7a1a'), LW * 0.55);
  for (const [x, y] of [[86, 8], [86, 24], [62, 6], [90, 15]]) fillP(c, pCirc(x, y, 1.3), '#ffe066');
}

function iDeadeye(c) {
  glow(c, 50, 50, 46, '#902a20', 0.25);
  const eye = 'M 14 50 C 28 30 72 30 86 50 C 72 70 28 70 14 50 Z';
  solid(c, eye, rad(c, 50, 46, 38, '#e2dccb', '#c4bba6', '#8a8070'), LW * 0.9);
  c.save();
  c.clip(P(eye));
  solid(c, pCirc(50, 50, 14), radF(c, 46, 46, 50, 50, 15, '#d8cf98', [0.4, '#7c9052'], [0.85, '#34502a'], '#142012'), LW * 0.5);
  fillP(c, pCirc(50, 50, 6), OUT);
  spec(c, 45, 45, 3, 2, -0.6);
  spec(c, 55, 55, 1.2, 0.9, 0, 0.6);
  fillP(c, 'M 0 0 L 100 0 L 100 40 C 72 26 28 26 0 40 Z', 'rgba(60,20,30,0.25)');
  c.restore();
  const ring = pCirc(50, 50, 38);
  line(c, ring, OUT, 3.6 + LW * 1.3);
  line(c, ring, lin(c, 12, 12, 88, 88, '#c06a5a', '#8e2a24'), 3.6);
  for (let i = 0; i < 4; i++) {
    withT(c, 50, 50, (i * Math.PI) / 2, 1, () => {
      line(c, 'M 0 -47 L 0 -28', OUT, 3.6 + LW * 1.3);
      line(c, 'M 0 -47 L 0 -28', '#a03a30', 3.6);
    });
  }
  line(c, 'M 44 50 L 56 50 M 50 44 L 50 56', 'rgba(200,90,70,0.8)', 1.2);
}

function iTidalSurge(c) {
  glow(c, 50, 50, 50, '#3ad8ff', 0.5);
  const wave = 'M 5 92 C 6 66 18 38 40 24 C 58 13 82 14 92 32 C 95 38 94 46 89 50 C 88 41 82 35 74 36 C 64 37 58 46 61 54 C 63 60 70 62 75 58 C 74 70 64 76 54 76 C 70 80 84 84 96 92 Z';
  solid(c, wave, lin(c, 20, 20, 60, 92, '#9ff0ff', [0.35, '#2fa8e8'], [0.75, '#155aa8'], '#0a2e66'));
  bevel(c, wave, 2.6, 'rgba(255,255,255,0.45)', 'rgba(0,10,40,0.35)');
  const foam = 'M 22 48 C 30 32 44 20 60 18 C 76 16 88 22 92 32 C 88 28 80 26 74 28 C 80 24 70 22 66 24 C 56 24 44 30 36 40 C 30 46 26 50 22 48 Z';
  solid(c, foam, lin(c, 20, 16, 90, 48, '#ffffff', '#d8f8ff'), LW * 0.6);
  line(c, 'M 30 70 C 34 60 40 52 48 46', 'rgba(255,255,255,0.5)', 2);
  line(c, 'M 16 80 C 20 66 26 56 34 48', 'rgba(255,255,255,0.35)', 1.6);
  for (const [x, y, r] of [[22, 30, 3], [32, 20, 2.4], [50, 10, 2.6], [70, 8, 2], [86, 12, 1.8], [14, 42, 2]]) solid(c, pCirc(x, y, r), '#e6faff', 1.2);
  line(c, 'M 66 44 C 68 40 72 39 76 40', 'rgba(255,255,255,0.85)', 1.6);
}

function iSquawkStorm(c) {
  line(c, pArc(50, 56, 42, -2.9, -2.1), 'rgba(255,255,255,0.45)', 2.4);
  line(c, pArc(50, 56, 42, -1.0, -0.2), 'rgba(255,255,255,0.45)', 2.4);
  const fs = [
    [-0.95, 62, ['#ffe066', '#ff9a1e', '#c85a0a']],
    [0.95, 62, ['#7affa0', '#2fb86a', '#0d5a44']],
    [-0.48, 72, ['#7ad0ff', '#2276dc', '#123c8f']],
    [0.48, 72, ['#ffd23a', '#ffb21e', '#c87a0a']],
    [0, 78, ['#ff8a6a', '#e0283a', '#8a0f2a']],
  ];
  for (const [a, len, cols] of fs) {
    const sx = 50, sy = 90, ex = sx + Math.sin(a) * len, ey = sy - Math.cos(a) * len;
    const mx = sx + Math.sin(a) * len * 0.5 + Math.cos(a) * 5, my = sy - Math.cos(a) * len * 0.5 + Math.sin(a) * 5;
    feather(c, cubic(sx, sy, mx, my, mx, my, ex, ey, 26), 17, [cols[2], cols[1], cols[0]], { peak: 0.55 });
  }
  solid(c, pCirc(50, 89, 4), goldG(c, 46, 85, 54, 93), LW * 0.6);
  sparkle(c, 16, 20, 3.6, '#ffffff', '#fff0b0');
  sparkle(c, 86, 30, 3.2, '#ffffff', '#fff0b0');
}

function iSpectralForm(c) {
  glow(c, 50, 50, 50, '#3af0ff', 0.6);
  const body = 'M 22 60 C 22 49 34 45 50 45 C 66 45 78 49 78 60 C 78 70 70 76 65 82 C 61 87 66 92 80 91 C 71 98 52 97 45 89 C 39 82 30 76 26 70 C 23 66 22 63 22 60 Z';
  const armL = 'M 25 55 C 16 61 13 70 17 78 C 21 76 25 70 30 64 Z';
  const armR = 'M 75 55 C 84 61 87 70 83 78 C 79 76 75 70 70 64 Z';
  const fig = pUnion(body, armL, armR, pCirc(50, 37, 11.5));
  aura(c, fig, '#5ff6ff', 10);
  solid(c, fig, lin(c, 0, 26, 0, 96, 'rgba(230,255,255,0.97)', [0.45, 'rgba(120,236,255,0.9)'], 'rgba(30,150,210,0.5)'), LW * 0.8, '#0b3a50');
  bevel(c, fig, 2.2, 'rgba(255,255,255,0.6)', 'rgba(0,60,90,0.25)');
  line(c, 'M 50 49 L 50 76 M 42 49 C 44 56 46 60 50 63 M 58 49 C 56 56 54 60 50 63', 'rgba(11,58,80,0.45)', 1.4);
  for (const y of [57, 65, 72]) fillP(c, pCirc(50, y, 1.3), 'rgba(11,58,80,0.5)');
  const hatC = 'M 34 30 C 34 14 66 14 66 30 Z';
  const hatB = 'M 20 31 C 33 20 67 20 80 31 C 71 36 60 31 50 34 C 40 31 29 36 20 31 Z';
  solid(c, hatC, lin(c, 0, 14, 0, 30, '#c8faff', '#40c4e2'), LW * 0.75, '#0b3a50');
  solid(c, hatB, lin(c, 0, 20, 0, 36, '#eaffff', '#56d4ee'), LW * 0.75, '#0b3a50');
  skullAt(c, 50, 24.5, 0.2, { lw: 0.8, bevel: false, fill: '#0b3a50', eye: '#c8faff' });
  for (const x of [45, 55]) {
    glow(c, x, 39, 6, '#ffffff', 0.95);
    fillP(c, pEll(x, 39, 2.1, 2.8), '#ffffff');
  }
  for (const [x, y, r] of [[12, 28, 3], [88, 22, 3.4], [88, 66, 2.6], [12, 86, 2.4]]) sparkle(c, x, y, r, '#ffffff', '#5ff6ff');
}

function iAnchorDrop(c) {
  for (const [x, y0, y1, a] of [[26, 4, 30, 0.75], [74, 4, 30, 0.75], [38, 2, 16, 0.5], [62, 2, 16, 0.5]]) {
    fillP(c, taper([[x, y0], [x, y1]], (t) => 0.6 + 3.4 * t, true), 'rgba(230,245,255,' + a + ')');
  }
  const flash = pStar(50, 83, 30, 9, 8, 0);
  aura(c, flash, '#ffd27a', 6, 1);
  fillP(c, flash, rad(c, 50, 83, 30, 'rgba(255,250,220,0.95)', 'rgba(255,200,90,0.6)', 'rgba(255,160,60,0)'));
  const ground = 'M 3 84 C 14 82 26 83 36 82 L 50 85 L 64 82 C 74 83 86 82 97 84 L 97 95 L 3 95 Z';
  solid(c, ground, lin(c, 0, 82, 0, 95, '#a8988a', '#5a4a40', '#2e241e'), LW * 0.85);
  anchorAt(c, 50, 56.5, 0, 0.8, { fill: lin(c, 22, 14, 78, 92, '#d4dde8', [0.4, '#8693a8'], [0.75, '#4a5468'], '#262b37') });
  const cracks = 'M 50 85 L 42 89 L 33 87 L 24 92 M 42 89 L 40 94 M 50 85 L 58 90 L 67 88 L 77 93 M 58 90 L 60 95 M 50 85 L 50 94';
  line(c, cracks, OUT, 2.4);
  for (const [r, a] of [[36, 0.85], [46, 0.5]]) line(c, pEArc(50, 84, r, r * 0.2, 0, Math.PI * 1.1, Math.PI * 1.9), 'rgba(255,240,210,' + a + ')', 2.4);
  fillP(c, puffs([[14, 80, 5], [20, 77, 4], [8, 78, 3.4]]), 'rgba(225,212,198,0.85)');
  fillP(c, puffs([[86, 80, 5], [80, 77, 4], [92, 78, 3.4]]), 'rgba(225,212,198,0.85)');
  for (const [x, y, a] of [[24, 70, 0.4], [76, 70, -0.4], [32, 62, 0.8], [68, 62, -0.8]]) withT(c, x, y, a, 1, () => solid(c, pRR(-1.8, -1.8, 3.6, 3.6, 0.8), '#8a7a6a', 1));
}

// ---------------------------------------------------------------- fallback

function iFallback(c) {
  const m = pCirc(50, 50, 40);
  solid(c, m, radF(c, 38, 34, 50, 50, 44, '#5a4a70', '#2e2340', '#170f22'));
  line(c, pCirc(50, 50, 33), goldG(c, 20, 20, 80, 80), 2.4);
  bevel(c, m, 2.6, 'rgba(255,255,255,0.3)', 'rgba(0,0,0,0.35)');
  const q = 'M 38.5 39 C 38.5 26 61.5 26 61.5 39 C 61.5 48 50 48 50 59';
  line(c, q, OUT, 8 + LW * 1.2);
  line(c, q, '#f2e8ff', 8);
  solid(c, pCirc(50, 71, 5), '#f2e8ff', LW * 0.6);
}

// ============================================================================
// Icon table: id -> draw function
// ============================================================================

const ICON_TABLE = {
  // weapons
  cutlass: iCutlass,
  flintlock: iFlintlock,
  cannon: iCannon,
  anchor: iAnchor,
  parrot: iParrot,
  doubloons: iDoubloons,
  whirlpool: iWhirlpool,
  lightning: iLightning,
  harpoon: iHarpoon,
  rumbomb: iRumbomb,
  lantern: iLantern,
  chainshot: iChainshot,
  // evolutions
  tempest: iTempest,
  dragonsbreath: iDragonsbreath,
  broadside: iBroadside,
  leviathan: iLeviathan,
  phoenix: iPhoenix,
  midas: iMidas,
  maelstrom: iMaelstrom,
  stormwrath: iStormwrath,
  krakenspear: iKrakenspear,
  infernogrog: iInfernogrog,
  soulfurnace: iSoulfurnace,
  chainreaction: iChainreaction,
  // passives
  captainsHat: iCaptainsHat,
  spyglass: iSpyglass,
  compass: iCompass,
  hourglass: iHourglass,
  powderHorn: iPowderHorn,
  extraBarrel: iExtraBarrel,
  luckyCharm: iLuckyCharm,
  treasureMap: iTreasureMap,
  lodestone: iLodestone,
  ironHull: iIronHull,
  grogFlask: iGrogFlask,
  sharkTooth: iSharkTooth,
  // stats / misc / shop
  heart: iHeart,
  shield: iShield,
  regen: iRegen,
  boots: iBoots,
  magnet: iMagnet,
  clover: iClover,
  growth: iGrowth,
  greed: iGreed,
  revive: iRevive,
  reroll: iReroll,
  skip: iSkip,
  banish: iBanish,
  dash: iDash,
  cooldown: iCooldown,
  area: iArea,
  amount: iAmount,
  might: iMight,
  duration: iDuration,
  speed: iSpeed,
  crit: iCrit,
  coin: iCoin,
  chest: iChest,
  skull: iSkull,
  trophy: iTrophy,
  lock: iLock,
  gem: iGem,
  food: iFood,
  bomb: iBomb,
  freeze: iFreeze,
  crown: iCrown,
  ability: iAbility,
  map: iMap,
  flag: iFlag,
  ship: iShip,
  wave: iWave,
  ghostIcon: iGhost,
  fire: iFire,
  star: iStar,
  // character abilities
  rallyingCry: iRallyingCry,
  powderKeg: iPowderKeg,
  deadeye: iDeadeye,
  tidalSurge: iTidalSurge,
  squawkStorm: iSquawkStorm,
  spectralForm: iSpectralForm,
  anchorDrop: iAnchorDrop,
};

export const ICON_IDS = Object.freeze(Object.keys(ICON_TABLE));

// ============================================================================
// Rendering, caching & public API
// ============================================================================

function makeCanvas(w, h) {
  if (typeof document !== 'undefined' && document.createElement) {
    const cv = document.createElement('canvas');
    cv.width = w;
    cv.height = h;
    return cv;
  }
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h);
  return null;
}

// Draw the raw vector icon (no drop shadow) filling a px x px canvas context
function renderRaw(c, id, px) {
  const fn = Object.prototype.hasOwnProperty.call(ICON_TABLE, id) ? ICON_TABLE[id] : iFallback;
  const prevK = K, prevDS = DS;
  const run = (f) => {
    K = 1;
    DS = px / 100;
    c.save();
    c.scale(px / 100, px / 100);
    c.lineJoin = 'round';
    c.lineCap = 'round';
    c.miterLimit = 4;
    try { f(c); } finally { c.restore(); }
  };
  try {
    run(fn);
    grade(c, px);
  } catch (err) {
    c.save();
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, c.canvas.width, c.canvas.height);
    c.restore();
    try { run(iFallback); } catch (e) { /* nothing more we can do */ }
    if (typeof console !== 'undefined') console.warn('[icons] failed to draw "' + id + '":', err);
  } finally {
    K = prevK;
    DS = prevDS;
  }
}

const MAX_LAYERS = 360;
const layerCache = new Map(); // "id|px" -> canvas (LRU order)
function layerFor(id, px) {
  const key = id + '|' + px;
  let cv = layerCache.get(key);
  if (cv) {
    layerCache.delete(key);
    layerCache.set(key, cv);
    return cv;
  }
  cv = makeCanvas(px, px);
  if (!cv) return null;
  renderRaw(cv.getContext('2d', { willReadFrequently: true }), id, px);   // CPU-backed: grade() reads the pixels back
  layerCache.set(key, cv);
  if (layerCache.size > MAX_LAYERS) layerCache.delete(layerCache.keys().next().value);
  return cv;
}

// Final grade shared by every icon so the whole set reads as one painted, engraved family:
// matte light from the upper-left, muted saturation (strong emissive colours keep a little more),
// a warm aged tone, softened highlights (nothing pure white) and a fine luminance grain.
function grade(c, px) {
  const cv = c.canvas;
  c.save();
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.globalCompositeOperation = 'source-atop';
  const g = c.createLinearGradient(0, 0, px, px);
  g.addColorStop(0, 'rgba(255,236,204,0.10)');
  g.addColorStop(0.45, 'rgba(0,0,0,0)');
  g.addColorStop(1, 'rgba(10,8,16,0.30)');
  c.fillStyle = g;
  c.fillRect(0, 0, cv.width, cv.height);
  c.restore();
  let img;
  try { img = c.getImageData(0, 0, cv.width, cv.height); } catch (e) { return; }
  const d = img.data, W = cv.width;
  const grain = px >= 64 ? 9 : px >= 40 ? 6 : 3;
  for (let i = 0, p = 0; i < d.length; i += 4, p++) {
    if (d[i + 3] === 0) continue;
    let r = d[i], gg = d[i + 1], b = d[i + 2];
    const mx = Math.max(r, gg, b), mn = Math.min(r, gg, b);
    const l = 0.299 * r + 0.587 * gg + 0.114 * b;
    const sat = mx ? (mx - mn) / mx : 0;
    const em = Math.min(1, Math.max(0, (mx - 185) / 55)) * Math.min(1, Math.max(0, (sat - 0.35) / 0.3));
    const k = (b >= r && b > gg * 0.9 ? 0.34 : 0.46) + 0.3 * em;
    r = l + (r - l) * k; gg = l + (gg - l) * k; b = l + (b - l) * k;
    r = r * 1.03 + 2; gg = gg * 0.99 + 1; b = b * 0.9;
    const soft = 0.55 + 0.3 * em;
    if (r > 178) r = 178 + (r - 178) * soft;
    if (gg > 178) gg = 178 + (gg - 178) * soft;
    if (b > 178) b = 178 + (b - 178) * soft;
    const x = p % W, y = (p / W) | 0;
    let h = Math.imul(x * 374761393 + y * 668265263, 1274126177);
    h = (h ^ (h >>> 13)) >>> 0;
    const n = ((h & 255) / 127.5 - 1) * grain;
    d[i] = r + n; d[i + 1] = gg + n; d[i + 2] = b + n;
  }
  c.putImageData(img, 0, 0);
}

// Drop shadow baked from offset copies of the icon's alpha (no shadowBlur).
const shadowCache = new WeakMap();
function shadowFor(layer) {
  let s = shadowCache.get(layer);
  if (s) return s;
  const w = layer.width, h = layer.height;
  s = makeCanvas(w, h);
  if (!s) return null;
  const g = s.getContext('2d');
  const r = Math.max(1, w * 0.018);
  g.globalAlpha = 0.13;
  for (const [dx, dy] of [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r], [r * 0.7, r * 0.7]]) g.drawImage(layer, dx, dy);
  g.globalAlpha = 1;
  g.globalCompositeOperation = 'source-in';
  g.fillStyle = '#050403';
  g.fillRect(0, 0, w, h);
  shadowCache.set(layer, s);
  return s;
}

function blitWithShadow(ctx, layer, size, px) {
  const sh = shadowFor(layer);
  if (sh) ctx.drawImage(sh, size * 0.012, size * 0.03, size, size);
  ctx.drawImage(layer, 0, 0, size, size);
}

function deviceScale(ctx) {
  try {
    const m = ctx.getTransform();
    const s = Math.sqrt(Math.abs(m.a * m.d - m.b * m.c));
    return s > 0 && isFinite(s) ? s : 1;
  } catch (e) {
    return 1;
  }
}

/**
 * Draw icon "id" into the box [0,size] x [0,size] of ctx's current transform.
 * Unknown ids draw a "?" medallion. Rendering is cached per device pixel size.
 */
export function drawIcon(ctx, id, size) {
  if (!ctx || !(size > 0)) return;
  const px = Math.max(8, Math.min(1024, Math.round(size * deviceScale(ctx))));
  const layer = layerFor(String(id), px);
  if (layer) blitWithShadow(ctx, layer, size, px);
}

function dpr() {
  const d = typeof devicePixelRatio === 'number' && devicePixelRatio > 0 ? devicePixelRatio : 1;
  return Math.min(2, Math.max(1, d));
}

const canvasCache = new Map(); // "id|size|dpr" -> canvas
/**
 * Cached canvas holding icon "id". Its width/height are the pixel dimensions
 * (size * devicePixelRatio, capped at 2); draw it scaled to "size" CSS px.
 */
export function iconCanvas(id, size = 64) {
  const ratio = dpr();
  const key = String(id) + '|' + size + '|' + ratio;
  let cv = canvasCache.get(key);
  if (cv) return cv;
  const px = Math.max(1, Math.round(size * ratio));
  cv = makeCanvas(px, px);
  if (!cv) return null;
  const c = cv.getContext('2d');
  const layer = makeCanvas(px, px);
  renderRaw(layer.getContext('2d', { willReadFrequently: true }), String(id), px);
  c.scale(px / size, px / size);
  blitWithShadow(c, layer, size, px);
  canvasCache.set(key, cv);
  return cv;
}

const urlCache = new Map();
/** Cached PNG data URL of iconCanvas(id, size), for use as an img src. */
export function iconURL(id, size = 64) {
  const key = String(id) + '|' + size + '|' + dpr();
  let url = urlCache.get(key);
  if (url) return url;
  const cv = iconCanvas(id, size);
  url = cv && typeof cv.toDataURL === 'function' ? cv.toDataURL('image/png') : '';
  if (url) urlCache.set(key, url);
  return url;
}
