import { TAU } from '../core/math.js';

// Procedural art for pickups and projectiles (cached by SpriteBank). Each entry: { size, draw(ctx) }
// drawn centred at the origin within ±size/2. Projectiles face right (+x).
//
// Style: grounded and weathered. Light comes from the upper-left; shapes separate through value
// (a lit side, a deep cool shadow side, occlusion where parts meet) instead of ink outlines. Edges
// are at most a thin stroke in a darker shade of the local colour. Saturated colour is kept for
// small emissive accents (embers, cursed glows, crystal cores).

// --- helpers ------------------------------------------------------------------------------------

/** Deterministic PRNG so baked texture is stable between runs. */
function rng(seed) {
  let s = (seed * 2654435761) >>> 0 || 1;
  return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
}

function stopsOn(g, stops) {
  const n = stops.length;
  stops.forEach((c, i) => (Array.isArray(c) ? g.addColorStop(c[0], c[1]) : g.addColorStop(n < 2 ? 0 : i / (n - 1), c)));
  return g;
}
const lin = (ctx, x0, y0, x1, y1, stops) => stopsOn(ctx.createLinearGradient(x0, y0, x1, y1), stops);
const rad = (ctx, x, y, r, stops, fx = x, fy = y) => stopsOn(ctx.createRadialGradient(fx, fy, 0, x, y, r), stops);

function rgba(hex, a) {
  const v = parseInt(hex.slice(1), 16);
  return 'rgba(' + ((v >> 16) & 255) + ',' + ((v >> 8) & 255) + ',' + (v & 255) + ',' + a + ')';
}

/** Thin edge in a darker shade of the local colour (never a uniform ink line). */
function edge(ctx, col, w = 0.5) {
  ctx.lineWidth = w; ctx.strokeStyle = col; ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.stroke();
}
function fillEdge(ctx, fill, edgeCol, w = 0.5) {
  ctx.fillStyle = fill; ctx.fill();
  if (edgeCol) edge(ctx, edgeCol, w);
}
function stroke(ctx, col, w) { ctx.lineWidth = w; ctx.strokeStyle = col; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.stroke(); }

/** Clip to the current path while fn paints texture / shading inside it. */
function inside(ctx, fn) { ctx.save(); ctx.clip(); fn(); ctx.restore(); }

/** Scatter of small marks (grain, pitting, grime) inside the current clip. */
function speckle(ctx, x, y, w, h, n, cols, seed, r0 = 0.2, r1 = 0.55) {
  const r = rng(seed);
  for (let i = 0; i < n; i++) {
    ctx.fillStyle = cols[i % cols.length];
    ctx.beginPath(); ctx.arc(x + r() * w, y + r() * h, r0 + r() * (r1 - r0), 0, TAU); ctx.fill();
  }
}

/** Form shading for a convex shape: lit upper-left, shadowed lower-right (inside current clip). */
function formShade(ctx, x, y, r, lightA = 0.22, darkA = 0.5, dark = '#0c0a10') {
  ctx.fillStyle = rad(ctx, x - r * 0.35, y - r * 0.4, r * 1.5, [rgba('#fff4dc', lightA), [0.35, 'rgba(255,244,220,0)'], [0.7, rgba(dark, darkA * 0.35)], rgba(dark, darkA)]);
  ctx.fillRect(x - r * 1.6, y - r * 1.6, r * 3.2, r * 3.2);
}

// --- XP crystals ---------------------------------------------------------------------------------
// Rough-cut sea-glass crystals with a faint inner light. Tiers keep distinct hues but stay muted.
function gem(pal, s, seed) {
  const [light, mid, dark, core] = pal;
  return {
    size: s * 2.4,
    draw(ctx) {
      const P = [[0, -s], [s * 0.6, -s * 0.38], [s * 0.52, s * 0.42], [s * 0.04, s], [-s * 0.55, s * 0.4], [-s * 0.62, -s * 0.32]];
      const ridge = [-s * 0.06, s * 0.05]; // where the front facets meet
      const poly = (pts) => { ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath(); };
      // body
      poly(P); ctx.fillStyle = mid; ctx.fill();
      // facets: upper-left lit, right in shadow, bottom deepest
      const R = [ridge[0], ridge[1]];
      poly([P[0], P[5], R]); ctx.fillStyle = light; ctx.fill();
      poly([P[0], P[1], R]); ctx.fillStyle = lin(ctx, 0, -s, s * 0.6, 0, [mid, shade(mid, 0.82)]); ctx.fill();
      poly([P[1], P[2], R]); ctx.fillStyle = dark; ctx.fill();
      poly([P[2], P[3], R]); ctx.fillStyle = shade(dark, 0.75); ctx.fill();
      poly([P[3], P[4], R]); ctx.fillStyle = lin(ctx, -s * 0.5, s * 0.4, 0, s, [mid, dark]); ctx.fill();
      poly([P[4], P[5], R]); ctx.fillStyle = lin(ctx, -s * 0.6, -s * 0.3, -s * 0.2, s * 0.4, [shade(light, 0.92), mid]); ctx.fill();
      // inner light (cursed glow inside the glass)
      ctx.save(); poly(P); ctx.clip();
      ctx.fillStyle = rad(ctx, -s * 0.05, s * 0.05, s * 0.75, [rgba(core, 0.75), [0.45, rgba(core, 0.22)], rgba(core, 0)]);
      ctx.fillRect(-s, -s, s * 2, s * 2);
      speckle(ctx, -s, -s, s * 2, s * 2, 6, [rgba(dark, 0.35), rgba(light, 0.3)], seed, s * 0.03, s * 0.07);
      ctx.restore();
      // facet seams and a thin lit edge on the top-left (no white shine blobs)
      ctx.beginPath(); ctx.moveTo(P[0][0], P[0][1]); ctx.lineTo(R[0], R[1]); ctx.lineTo(P[3][0], P[3][1]);
      ctx.moveTo(P[5][0], P[5][1]); ctx.lineTo(R[0], R[1]); ctx.lineTo(P[1][0], P[1][1]);
      stroke(ctx, rgba(shade(dark, 0.6), 0.45), Math.max(0.3, s * 0.045));
      ctx.beginPath(); ctx.moveTo(P[5][0] + s * 0.06, P[5][1]); ctx.lineTo(P[0][0], P[0][1] + s * 0.08);
      stroke(ctx, rgba('#fff8e8', 0.55), Math.max(0.35, s * 0.06));
      poly(P); edge(ctx, rgba(shade(dark, 0.55), 0.6), Math.min(0.6, s * 0.07));
    },
  };
}

// --- coins ---------------------------------------------------------------------------------------
// Struck doubloon of tarnished gold, seen slightly from above, with a stamped cross.
function drawCoin(ctx, r, o = {}) {
  const face = o.face || ['#e2c27a', '#b48a3c', '#6a4a1c'];
  const ry = r * 0.9, t = r * 0.2;
  // milled edge (thickness) below the face
  ctx.beginPath(); ctx.ellipse(0, t, r, ry, 0, 0, TAU);
  fillEdge(ctx, lin(ctx, -r, 0, r, 0, [shade(face[2], 1.1), face[2], shade(face[2], 0.6)]), rgba(shade(face[2], 0.5), 0.6), Math.min(0.5, r * 0.07));
  // face
  ctx.beginPath(); ctx.ellipse(0, 0, r, ry, 0, 0, TAU);
  ctx.fillStyle = rad(ctx, -r * 0.1, -r * 0.1, r * 1.1, [face[0], [0.55, face[1]], face[2]], -r * 0.45, -r * 0.5); ctx.fill();
  inside(ctx, () => {
    // worn, uneven strike + grime in the low relief
    speckle(ctx, -r, -r, r * 2, r * 2, Math.round(r * 2.2), [rgba(face[2], 0.35), rgba('#3a2a14', 0.25), rgba(face[0], 0.35)], o.seed || 7, r * 0.04, r * 0.11);
    if (o.tarnish) { ctx.fillStyle = rad(ctx, r * 0.3, r * 0.3, r * 1.1, [rgba(o.tarnish, 0), rgba(o.tarnish, 0.55)]); ctx.fillRect(-r, -r, r * 2, r * 2); }
  });
  // raised rim
  ctx.beginPath(); ctx.ellipse(0, 0, r * 0.8, ry * 0.8, 0, 0, TAU);
  stroke(ctx, rgba(shade(face[2], 0.7), 0.6), r * 0.09);
  ctx.beginPath(); ctx.ellipse(0, 0, r * 0.8, ry * 0.8, 0, Math.PI * 1.05, Math.PI * 1.55);
  stroke(ctx, rgba('#fff1c8', 0.45), r * 0.06);
  // stamped cross: dark recess plus a lit lower-right lip (engraved)
  const k = r * 0.17, L = r * 0.5;
  const cross = (dx, dy) => { ctx.beginPath(); ctx.rect(-k / 2 + dx, -L * 0.9 + dy, k, L * 1.8); ctx.rect(-L * 0.9 + dx, -k / 2 + dy, L * 1.8, k); };
  cross(r * 0.05, r * 0.05); ctx.fillStyle = rgba('#fff0c0', 0.35); ctx.fill();
  cross(0, 0); ctx.fillStyle = rgba(shade(face[2], 0.6), 0.7); ctx.fill();
  // small specular glint on the rim, upper-left
  ctx.beginPath(); ctx.ellipse(0, 0, r * 0.97, ry * 0.97, 0, Math.PI * 1.12, Math.PI * 1.36);
  stroke(ctx, rgba('#fff6dc', 0.7), Math.max(0.3, r * 0.08));
  ctx.beginPath(); ctx.ellipse(0, 0, r, ry, 0, 0, TAU);
  edge(ctx, rgba(shade(face[2], 0.5), 0.55), Math.min(0.5, r * 0.07));
}
function coin(r, o) { return { size: r * 2.5, draw(ctx) { drawCoin(ctx, r, o); } }; }

// --- treasure chest (3/4 view from above-front) -------------------------------------------------
function drawChest(ctx, o) {
  const { wood, band, metal, seed } = o;
  const W = 15, frontTop = -2, frontBot = 13, lidBack = -15;
  // body front
  ctx.beginPath(); ctx.rect(-W, frontTop, W * 2, frontBot - frontTop);
  ctx.fillStyle = lin(ctx, 0, frontTop, 0, frontBot, [shade(wood, 1.05), wood, shade(wood, 0.62)]); ctx.fill();
  inside(ctx, () => {
    // planks and grain
    for (let i = 1; i < 3; i++) { ctx.beginPath(); ctx.moveTo(-W, frontTop + i * 5); ctx.lineTo(W, frontTop + i * 5); stroke(ctx, rgba(shade(wood, 0.45), 0.55), 0.45); }
    const r = rng(seed);
    for (let i = 0; i < 14; i++) { const y = frontTop + r() * 15, x = -W + r() * W * 2; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 2 + r() * 5, y + (r() - 0.5) * 0.4); stroke(ctx, rgba(shade(wood, i % 2 ? 0.6 : 1.3), 0.35), 0.3); }
    // occlusion under the lid and at the ground
    ctx.fillStyle = lin(ctx, 0, frontTop, 0, frontTop + 4, ['rgba(10,6,4,0.55)', 'rgba(10,6,4,0)']); ctx.fillRect(-W, frontTop, W * 2, 4);
    ctx.fillStyle = lin(ctx, -W, 0, W, 0, ['rgba(255,240,210,0.08)', 'rgba(0,0,0,0)', 'rgba(8,6,10,0.35)']); ctx.fillRect(-W, frontTop, W * 2, 16);
  });
  // lid: curved top surface seen from above
  ctx.beginPath();
  ctx.moveTo(-W, frontTop); ctx.lineTo(-W, -6); ctx.bezierCurveTo(-W, -12, -W * 0.7, lidBack, 0, lidBack); ctx.bezierCurveTo(W * 0.7, lidBack, W, -12, W, -6); ctx.lineTo(W, frontTop); ctx.closePath();
  ctx.fillStyle = lin(ctx, -W, lidBack, W * 0.6, frontTop, [shade(wood, 1.45), shade(wood, 1.15), shade(wood, 0.85)]); ctx.fill();
  inside(ctx, () => {
    for (const x of [-7.5, 0, 7.5]) { ctx.beginPath(); ctx.moveTo(x, lidBack); ctx.lineTo(x * 1.05, frontTop); stroke(ctx, rgba(shade(wood, 0.5), 0.5), 0.45); }
    speckle(ctx, -W, lidBack, W * 2, 14, 18, [rgba(shade(wood, 0.5), 0.35), rgba(shade(wood, 1.6), 0.25)], seed + 3, 0.2, 0.5);
    ctx.fillStyle = lin(ctx, 0, -6, 0, frontTop, ['rgba(0,0,0,0)', 'rgba(8,5,4,0.35)']); ctx.fillRect(-W, -6, W * 2, 5);
  });
  // lid lip shadow line
  ctx.beginPath(); ctx.moveTo(-W, frontTop); ctx.lineTo(W, frontTop); stroke(ctx, 'rgba(12,8,6,0.75)', 0.9);
  // iron/brass bands: vertical straps over lid and body, plus corner caps
  for (const x of [-10.5, 8]) {
    ctx.beginPath(); ctx.moveTo(x, frontBot); ctx.lineTo(x, frontTop); ctx.lineTo(x, -6); ctx.quadraticCurveTo(x * 0.98, lidBack + 1.5, x * 0.9, lidBack + 1.2);
    stroke(ctx, shade(band, 0.55), 3.4); stroke(ctx, band, 2.6);
    ctx.beginPath(); ctx.moveTo(x - 1, frontBot); ctx.lineTo(x - 1, -6); stroke(ctx, rgba(shade(band, 1.6), 0.45), 0.5);
    for (const y of [frontTop + 2.5, frontBot - 2.5, -8]) { ctx.beginPath(); ctx.arc(x, y, 0.55, 0, TAU); ctx.fillStyle = shade(band, 1.5); ctx.fill(); }
  }
  for (const sx of [-1, 1]) { ctx.beginPath(); ctx.rect(sx < 0 ? -W : W - 2.6, frontBot - 3.2, 2.6, 3.2); ctx.fillStyle = shade(band, 0.8); ctx.fill(); }
  // lock plate and hasp
  ctx.beginPath(); ctx.moveTo(-3, -4); ctx.lineTo(3, -4); ctx.lineTo(3.4, 3); ctx.quadraticCurveTo(0, 5.4, -3.4, 3); ctx.closePath();
  fillEdge(ctx, lin(ctx, -3, -4, 3, 4, [shade(metal, 1.25), metal, shade(metal, 0.55)]), rgba(shade(metal, 0.4), 0.7), 0.45);
  ctx.beginPath(); ctx.arc(0, -0.2, 0.9, 0, TAU); ctx.moveTo(-0.45, 0.2); ctx.lineTo(0.45, 0.2); ctx.lineTo(0.25, 2.2); ctx.lineTo(-0.25, 2.2); ctx.closePath();
  ctx.fillStyle = o.keyhole || '#140c08'; ctx.fill();
  ctx.beginPath(); ctx.moveTo(-2.4, -3.4); ctx.lineTo(2.2, -3.4); stroke(ctx, rgba('#fff0c8', 0.4), 0.45);
  // faint seam light from inside (cursed chests)
  if (o.seam) { ctx.beginPath(); ctx.moveTo(-W + 1, frontTop + 0.2); ctx.lineTo(W - 1, frontTop + 0.2); stroke(ctx, rgba(o.seam, 0.85), 0.5); }
  // thin overall edge
  ctx.beginPath(); ctx.rect(-W, frontTop, W * 2, frontBot - frontTop); edge(ctx, rgba(shade(wood, 0.35), 0.6), 0.5);
}

// --- anchor (shank along x, crown to the right) -------------------------------------------------
function drawAnchor(ctx, s, pal) {
  const { light, mid, dark, accent } = pal;
  ctx.save(); ctx.scale(s, s); ctx.rotate(Math.PI / 2);
  const metal = lin(ctx, -14, -10, 14, 12, [light, mid, dark]);
  // ring
  ctx.beginPath(); ctx.arc(0, -14.5, 3.6, 0, TAU);
  stroke(ctx, shade(dark, 0.7), 2.4); stroke(ctx, mid, 1.6);
  ctx.beginPath(); ctx.arc(0, -14.5, 3.6, Math.PI * 1.05, Math.PI * 1.6); stroke(ctx, rgba('#f4ead8', 0.35), 0.6);
  // stock (crossbar)
  ctx.beginPath(); ctx.moveTo(-8.5, -8.4); ctx.lineTo(8.5, -8.4); ctx.lineTo(8, -5.6); ctx.lineTo(-8, -5.6); ctx.closePath();
  fillEdge(ctx, metal, rgba(shade(dark, 0.6), 0.6), 0.45);
  for (const x of [-8.6, 8.6]) { ctx.beginPath(); ctx.arc(x, -7, 1.5, 0, TAU); ctx.fillStyle = mid; ctx.fill(); }
  // shank
  ctx.beginPath(); ctx.moveTo(-1.9, -11); ctx.lineTo(1.9, -11); ctx.lineTo(2.3, 12); ctx.lineTo(-2.3, 12); ctx.closePath();
  fillEdge(ctx, lin(ctx, -2.3, 0, 2.3, 0, [light, mid, dark]), rgba(shade(dark, 0.6), 0.6), 0.45);
  // arms and flukes
  ctx.beginPath();
  ctx.moveTo(-13.5, 2.5); ctx.quadraticCurveTo(-12, 14, 0, 15.2); ctx.quadraticCurveTo(12, 14, 13.5, 2.5);
  ctx.lineTo(16.5, 5.5); ctx.lineTo(14.5, -2); ctx.lineTo(9.2, 1.4); ctx.lineTo(11.2, 3.4); ctx.quadraticCurveTo(9.5, 10.4, 0, 11);
  ctx.quadraticCurveTo(-9.5, 10.4, -11.2, 3.4); ctx.lineTo(-9.2, 1.4); ctx.lineTo(-14.5, -2); ctx.lineTo(-16.5, 5.5); ctx.closePath();
  ctx.fillStyle = metal; ctx.fill();
  inside(ctx, () => {
    ctx.fillStyle = lin(ctx, 0, 8, 0, 16, ['rgba(0,0,0,0)', rgba(shade(dark, 0.5), 0.6)]); ctx.fillRect(-17, 8, 34, 8);
    speckle(ctx, -17, -3, 34, 19, 26, [rgba(accent, 0.55), rgba(shade(dark, 0.6), 0.45)], 11, 0.3, 1.1);
  });
  edge(ctx, rgba(shade(dark, 0.6), 0.6), 0.45);
  // pitting / rust on the shank
  ctx.save(); ctx.beginPath(); ctx.rect(-2.3, -11, 4.6, 23); ctx.clip();
  speckle(ctx, -2.3, -11, 4.6, 23, 12, [rgba(accent, 0.5), rgba(shade(dark, 0.6), 0.4)], 5, 0.25, 0.8);
  ctx.restore();
  // lit edge along the upper-left of the arm
  ctx.beginPath(); ctx.moveTo(-12.6, 4); ctx.quadraticCurveTo(-11, 13, -2, 14.6); stroke(ctx, rgba('#f2ece0', 0.22), 0.6);
  if (pal.rune) {
    ctx.beginPath(); ctx.moveTo(0, -9); ctx.lineTo(0, 9); ctx.moveTo(-1, -2); ctx.lineTo(1, 0); ctx.lineTo(-1, 2); ctx.lineTo(1, 4);
    ctx.moveTo(-9, 9); ctx.quadraticCurveTo(0, 13.6, 9, 9);
    stroke(ctx, rgba(pal.rune, 0.35), 1.4); stroke(ctx, rgba(pal.rune, 0.9), 0.5);
  }
  ctx.restore();
}

// --- harpoon (head to the right) ----------------------------------------------------------------
function drawHarpoon(ctx, o) {
  // rope tail fluttering behind
  ctx.beginPath(); ctx.moveTo(-26, 0); ctx.bezierCurveTo(-29, -2.5, -31, 2.5, -27.5, 3.5);
  stroke(ctx, shade(o.rope, 0.6), 1.3); stroke(ctx, o.rope, 0.8);
  // shaft
  ctx.beginPath(); ctx.rect(-26, -1.25, 35, 2.5);
  ctx.fillStyle = lin(ctx, 0, -1.25, 0, 1.25, [shade(o.shaft, 1.35), o.shaft, shade(o.shaft, 0.55)]); ctx.fill();
  inside(ctx, () => { const r = rng(o.seed || 3); for (let i = 0; i < 10; i++) { const x = -26 + r() * 35; ctx.beginPath(); ctx.moveTo(x, -0.6 + r()); ctx.lineTo(x + 3 + r() * 4, -0.6 + r()); stroke(ctx, rgba(shade(o.shaft, 0.5), 0.45), 0.25); } });
  edge(ctx, rgba(shade(o.shaft, 0.4), 0.6), 0.4);
  // lashing where the head is seated
  for (let x = 5; x <= 9; x += 1.1) { ctx.beginPath(); ctx.moveTo(x, -1.6); ctx.lineTo(x + 0.6, 1.6); stroke(ctx, shade(o.rope, 0.7), 0.7); }
  // barbed head
  ctx.beginPath(); ctx.moveTo(27, 0); ctx.lineTo(15.5, -2.6); ctx.lineTo(11, -6); ctx.lineTo(12.4, -1.5); ctx.lineTo(9, -1.3); ctx.lineTo(9, 1.3); ctx.lineTo(12.4, 1.5); ctx.lineTo(11, 6); ctx.lineTo(15.5, 2.6); ctx.closePath();
  ctx.fillStyle = lin(ctx, 9, -6, 22, 5, [o.metal[0], o.metal[1], o.metal[2]]); ctx.fill();
  inside(ctx, () => { ctx.fillStyle = rgba(shade(o.metal[2], 0.6), 0.5); ctx.fillRect(9, 0, 19, 7); });
  edge(ctx, rgba(shade(o.metal[2], 0.5), 0.6), 0.4);
  ctx.beginPath(); ctx.moveTo(26, -0.2); ctx.lineTo(15.5, -2.3); stroke(ctx, rgba('#f2f0ea', o.glint ?? 0.55), 0.4);
  if (o.glow) { ctx.beginPath(); ctx.moveTo(27, 0); ctx.lineTo(15.5, -2.6); ctx.lineTo(11, -6); ctx.moveTo(27, 0); ctx.lineTo(15.5, 2.6); ctx.lineTo(11, 6); stroke(ctx, rgba(o.glow, 0.3), 1.6); stroke(ctx, rgba(o.glow, 0.85), 0.45); }
}

// --- bottle firebomb ----------------------------------------------------------------------------
function drawBottle(ctx, glass, flame) {
  ctx.save(); ctx.rotate(-0.4);
  const body = () => { ctx.beginPath(); ctx.moveTo(-2.4, -9); ctx.lineTo(2.4, -9); ctx.lineTo(2.6, -4.6); ctx.quadraticCurveTo(7, -2.8, 7, 2.6); ctx.lineTo(7, 8.6); ctx.quadraticCurveTo(0, 11.4, -7, 8.6); ctx.lineTo(-7, 2.6); ctx.quadraticCurveTo(-7, -2.8, -2.6, -4.6); ctx.closePath(); };
  body();
  ctx.fillStyle = lin(ctx, -7, 0, 7, 0, [shade(glass[0], 1.1), glass[0], glass[1], glass[2]]); ctx.fill();
  inside(ctx, () => {
    // liquid line and grime
    ctx.fillStyle = rgba(glass[2], 0.55); ctx.fillRect(-8, 2.5, 16, 10);
    speckle(ctx, -7, -9, 14, 20, 14, [rgba('#1a120c', 0.35), rgba('#d8c8a0', 0.18)], 9, 0.2, 0.6);
  });
  edge(ctx, rgba(shade(glass[2], 0.5), 0.7), 0.5);
  // faded paper label
  ctx.beginPath(); ctx.moveTo(-6, 0.6); ctx.lineTo(6, 0.6); ctx.lineTo(6, 5.6); ctx.lineTo(-6, 5.6); ctx.closePath();
  ctx.fillStyle = lin(ctx, -6, 0, 6, 0, ['#c9b48a', '#a8916a', '#6e5c40']); ctx.fill();
  ctx.beginPath(); ctx.moveTo(-4, 2.4); ctx.lineTo(3, 2.4); ctx.moveTo(-4, 3.8); ctx.lineTo(1.5, 3.8); stroke(ctx, 'rgba(50,30,20,0.45)', 0.4);
  // narrow glass reflection
  ctx.beginPath(); ctx.moveTo(-5.4, -1.8); ctx.quadraticCurveTo(-5.8, 3, -5.2, 7.6); stroke(ctx, 'rgba(255,248,230,0.28)', 0.7);
  // rag wick
  ctx.beginPath(); ctx.moveTo(-1.8, -9); ctx.lineTo(1.8, -9); ctx.lineTo(2.6, -11.4); ctx.lineTo(-1.2, -12.2); ctx.closePath();
  ctx.fillStyle = '#8a7a62'; ctx.fill(); edge(ctx, 'rgba(40,30,20,0.6)', 0.4);
  // flame (emissive accent)
  ctx.beginPath(); ctx.moveTo(-1.6, -11.6); ctx.bezierCurveTo(-4.4, -14.5, -1.2, -16.6, 0.4, -19.5); ctx.bezierCurveTo(0.8, -16.6, 3.8, -15, 1.8, -11.4); ctx.closePath();
  ctx.fillStyle = lin(ctx, 0, -19.5, 0, -11.5, [rgba(flame[0], 0.2), flame[0], flame[1]]); ctx.fill();
  ctx.beginPath(); ctx.moveTo(-0.6, -11.8); ctx.quadraticCurveTo(-1.4, -14, 0.2, -16); ctx.quadraticCurveTo(1.6, -14, 0.8, -11.8); ctx.closePath();
  ctx.fillStyle = flame[2]; ctx.fill();
  ctx.restore();
}

// --- iron ball ----------------------------------------------------------------------------------
function ironBall(ctx, x, y, r, o = {}) {
  const pal = o.pal || ['#5e5c58', '#34332f', '#151413'];
  ctx.beginPath(); ctx.arc(x, y, r, 0, TAU);
  ctx.fillStyle = rad(ctx, x, y, r, [pal[0], [0.5, pal[1]], pal[2]], x - r * 0.42, y - r * 0.45); ctx.fill();
  inside(ctx, () => {
    speckle(ctx, x - r, y - r, r * 2, r * 2, Math.round(r * 3), ['rgba(10,9,8,0.4)', 'rgba(150,140,125,0.18)'], o.seed || 1, r * 0.05, r * 0.13);
    if (o.heat) { ctx.fillStyle = rad(ctx, x + r * 0.3, y + r * 0.3, r * 1.1, [rgba(o.heat, 0), [0.6, rgba(o.heat, 0.1)], rgba(o.heat, 0.55)]); ctx.fillRect(x - r, y - r, r * 2, r * 2); }
  });
  // small matte specular, upper-left
  ctx.beginPath(); ctx.arc(x - r * 0.38, y - r * 0.42, r * 0.22, 0, TAU);
  ctx.fillStyle = rad(ctx, x - r * 0.38, y - r * 0.42, r * 0.24, ['rgba(230,225,215,0.4)', 'rgba(230,225,215,0)']); ctx.fill();
  ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); edge(ctx, rgba(shade(pal[2], 0.6), 0.6), Math.min(0.5, r * 0.08));
}

/** Layered emissive orb (enemy magic). pal: [core, mid, rim] */
function orbAt(ctx, r, pal, seed) {
  ctx.beginPath(); ctx.arc(0, 0, r * 1.25, 0, TAU);
  ctx.fillStyle = rad(ctx, 0, 0, r * 1.25, [rgba(pal[1], 0.5), [0.7, rgba(pal[2], 0.25)], rgba(pal[2], 0)]); ctx.fill();
  ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU);
  ctx.fillStyle = rad(ctx, 0, 0, r, [pal[0], [0.35, pal[1]], [0.85, shade(pal[2], 1.1)], rgba(pal[2], 0.85)], -r * 0.2, -r * 0.2); ctx.fill();
  // swirling filaments
  const g = rng(seed);
  for (let i = 0; i < 3; i++) {
    const a = g() * TAU;
    ctx.beginPath(); ctx.arc(0, 0, r * (0.45 + g() * 0.35), a, a + 1.6 + g());
    stroke(ctx, rgba(pal[0], 0.45), r * 0.11);
  }
  ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); edge(ctx, rgba(shade(pal[2], 0.5), 0.55), 0.45);
}

// --- the sprites -------------------------------------------------------------------------------
export const ITEM_ART = {
  gem1: gem(['#a9d8cf', '#4f9690', '#1f4448', '#d4fff4'], 6, 1),
  gem2: gem(['#b3d39a', '#5b8a4c', '#223a22', '#e4ffc4'], 7.5, 2),
  gem3: gem(['#d9978c', '#94363a', '#3c1016', '#ffc4b4'], 9, 3),
  gem4: gem(['#ecc884', '#b07a32', '#563010', '#fff0c4'], 12, 4),
  coin: coin(6, { seed: 5 }),
  bigCoin: {
    size: 34,
    draw(ctx) {
      // oiled-leather purse tied with tarred cord, coins spilling out at its foot
      const leather = ['#7a5636', '#523822', '#2c1e14'];
      ctx.save(); ctx.translate(-7, 6); drawCoin(ctx, 4.6, { seed: 21 }); ctx.restore();
      ctx.beginPath();
      ctx.moveTo(-6, -6.5); ctx.bezierCurveTo(-14, -3, -14, 11, -2, 12.5); ctx.bezierCurveTo(10, 13, 13, 4, 7, -6.5); ctx.quadraticCurveTo(0, -4.5, -6, -6.5); ctx.closePath();
      ctx.fillStyle = rad(ctx, -1, 3, 14, [leather[0], [0.6, leather[1]], leather[2]], -5, -1); ctx.fill();
      inside(ctx, () => {
        for (const [x0, y0, x1, y1] of [[-4, -4, -7, 8], [1, -4, 0, 10], [5, -4, 6, 7]]) { ctx.beginPath(); ctx.moveTo(x0, y0); ctx.quadraticCurveTo((x0 + x1) / 2 - 1.5, (y0 + y1) / 2, x1, y1); stroke(ctx, rgba(leather[2], 0.45), 0.7); }
        speckle(ctx, -14, -7, 28, 20, 26, [rgba('#120a06', 0.3), rgba('#b08a62', 0.2)], 31, 0.2, 0.6);
        ctx.beginPath(); ctx.moveTo(-9, 7); ctx.lineTo(-5, 8.6); ctx.lineTo(-6.6, 10.2); stroke(ctx, rgba('#c8b090', 0.35), 0.35); // stitching
      });
      edge(ctx, rgba('#1a110a', 0.6), 0.5);
      // gathered neck and cord
      ctx.beginPath(); ctx.moveTo(-5.5, -7); ctx.quadraticCurveTo(-7.5, -12.5, -3.5, -13.5); ctx.lineTo(3.5, -13.5); ctx.quadraticCurveTo(7.5, -12.5, 5.5, -7); ctx.closePath();
      fillEdge(ctx, lin(ctx, -6, -13, 6, -7, [leather[0], leather[1], leather[2]]), rgba('#1a110a', 0.55), 0.45);
      ctx.beginPath(); ctx.moveTo(-6.4, -7.2); ctx.quadraticCurveTo(0, -5.4, 6.4, -7.2); stroke(ctx, '#2a2218', 1.5); stroke(ctx, '#6a5a40', 0.8);
      ctx.beginPath(); ctx.moveTo(4, -6.6); ctx.quadraticCurveTo(8, -4, 7, 0); stroke(ctx, '#4a3c2a', 0.8);
      ctx.save(); ctx.translate(7.5, 7.5); drawCoin(ctx, 5, { seed: 22 }); ctx.restore();
    },
  },
  food: {
    size: 32,
    draw(ctx) {
      // roasted haunch on the bone
      ctx.save(); ctx.rotate(-0.5);
      // bone
      ctx.beginPath(); ctx.moveTo(5, -1.7); ctx.lineTo(12.2, -1.4); ctx.lineTo(12.2, 1.4); ctx.lineTo(5, 1.7); ctx.closePath();
      ctx.fillStyle = lin(ctx, 0, -1.7, 0, 1.7, ['#ddd2b8', '#b8a888', '#7a6c54']); ctx.fill();
      for (const y of [-2.4, 2.4]) { ctx.beginPath(); ctx.arc(13.6, y, 2.4, 0, TAU); ctx.fillStyle = rad(ctx, 13.6, y, 2.4, ['#e2d8c0', '#a8987a', '#6e624c'], 12.8, y - 0.9); ctx.fill(); edge(ctx, 'rgba(70,60,45,0.55)', 0.4); }
      // meat
      ctx.beginPath(); ctx.moveTo(6, -3.5); ctx.bezierCurveTo(2, -10, -13, -9.5, -13.2, -0.5); ctx.bezierCurveTo(-13.4, 8, -2, 9.5, 6, 3.6); ctx.quadraticCurveTo(7.4, 0, 6, -3.5); ctx.closePath();
      ctx.fillStyle = rad(ctx, -4, 0, 12, ['#9a5a34', [0.55, '#6e3a20'], '#3a1c10'], -7, -4); ctx.fill();
      inside(ctx, () => {
        // char and crackling
        speckle(ctx, -14, -10, 21, 20, 34, ['rgba(26,12,6,0.55)', 'rgba(196,130,80,0.35)', 'rgba(60,26,12,0.5)'], 41, 0.3, 1.1);
        for (const [x, y] of [[-9, -3], [-6, 2], [-2, -5], [-1, 3]]) { ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 3, y + 1.2); stroke(ctx, 'rgba(30,14,6,0.55)', 0.5); }
        ctx.fillStyle = lin(ctx, -13, -9, 6, 8, ['rgba(255,220,170,0.12)', 'rgba(0,0,0,0)', 'rgba(15,6,3,0.45)']); ctx.fillRect(-14, -10, 21, 20);
      });
      edge(ctx, 'rgba(36,16,8,0.6)', 0.5);
      // fat sheen (small, wet)
      ctx.beginPath(); ctx.moveTo(-10, -3.5); ctx.quadraticCurveTo(-8, -7, -3, -7.4); stroke(ctx, 'rgba(255,226,180,0.35)', 0.7);
      ctx.restore();
    },
  },
  magnet: {
    size: 32,
    draw(ctx) {
      // forged horseshoe lodestone-magnet, oxblood paint worn back to the iron
      const U = () => { ctx.beginPath(); ctx.arc(0, -1, 10, Math.PI, 0); ctx.lineTo(10, 9); ctx.lineTo(4.2, 9); ctx.lineTo(4.2, -1); ctx.arc(0, -1, 4.2, 0, Math.PI, true); ctx.lineTo(-4.2, 9); ctx.lineTo(-10, 9); ctx.closePath(); };
      U(); ctx.fillStyle = lin(ctx, -10, -11, 10, 9, ['#9a4a3e', '#6e2a24', '#3a1412']); ctx.fill();
      inside(ctx, () => {
        speckle(ctx, -10, -11, 20, 20, 30, ['rgba(70,66,62,0.75)', 'rgba(20,12,10,0.4)', 'rgba(150,120,100,0.25)'], 61, 0.3, 0.9);
        ctx.fillStyle = lin(ctx, 0, -11, 0, 9, ['rgba(0,0,0,0)', 'rgba(10,5,5,0.3)']); ctx.fillRect(-10, -11, 20, 20);
        ctx.beginPath(); ctx.arc(0, -1, 7.1, Math.PI, 0); stroke(ctx, 'rgba(20,8,8,0.35)', 0.5);
      });
      edge(ctx, 'rgba(30,10,10,0.6)', 0.5);
      // bare steel poles
      for (const x of [-10, 4.2]) {
        ctx.beginPath(); ctx.rect(x, 4.6, 5.8, 4.4);
        fillEdge(ctx, lin(ctx, x, 4.6, x + 5.8, 9, ['#c2c2ba', '#83847e', '#4a4b48']), 'rgba(30,30,30,0.6)', 0.45);
        ctx.beginPath(); ctx.moveTo(x + 0.6, 5.2); ctx.lineTo(x + 5.2, 5.2); stroke(ctx, 'rgba(255,255,250,0.35)', 0.4);
      }
      // lit rim on the bow
      ctx.beginPath(); ctx.arc(0, -1, 9.5, Math.PI * 1.1, Math.PI * 1.45); stroke(ctx, 'rgba(255,220,200,0.25)', 0.7);
    },
  },
  bomb: {
    size: 34,
    draw(ctx) {
      // powder keg: tarred staves, iron hoops, a branded mark and a lit fuse
      const body = () => { ctx.beginPath(); ctx.moveTo(-8.5, -9); ctx.quadraticCurveTo(-11.2, 2, -8.5, 13); ctx.lineTo(8.5, 13); ctx.quadraticCurveTo(11.2, 2, 8.5, -9); ctx.closePath(); };
      body(); ctx.fillStyle = lin(ctx, -10, 0, 10, 0, ['#5a3e26', '#7c5838', '#5e4028', '#2c1c10']); ctx.fill();
      inside(ctx, () => {
        for (const x of [-5.5, -2, 1.6, 5.2]) { ctx.beginPath(); ctx.moveTo(x * 0.85, -9); ctx.quadraticCurveTo(x * 1.12, 2, x * 0.85, 13); stroke(ctx, 'rgba(20,12,6,0.5)', 0.45); }
        speckle(ctx, -11, -9, 22, 22, 26, ['rgba(16,10,6,0.4)', 'rgba(170,130,90,0.18)'], 71, 0.2, 0.6);
        ctx.fillStyle = 'rgba(28,18,12,0.55)'; ctx.font = '700 6px Georgia, serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('XXX', 0.4, 2.6);
      });
      // top lid seen from above
      ctx.beginPath(); ctx.ellipse(0, -9, 8.5, 2.8, 0, 0, TAU); fillEdge(ctx, lin(ctx, -8, -11, 8, -7, ['#8a6a4a', '#5a4028']), 'rgba(24,14,8,0.6)', 0.45);
      ctx.beginPath(); ctx.ellipse(0, -9, 6.2, 1.9, 0, 0, TAU); stroke(ctx, 'rgba(30,20,10,0.45)', 0.4);
      // hoops
      for (const [y, w] of [[-5.6, 9.7], [9.6, 9.6]]) {
        ctx.beginPath(); ctx.ellipse(0, y, w, 2.2, 0, 0.05, Math.PI - 0.05);
        stroke(ctx, '#1e1c1a', 2.2); stroke(ctx, '#4a4844', 1.3);
        ctx.beginPath(); ctx.ellipse(0, y, w, 2.2, 0, Math.PI * 0.55, Math.PI * 0.9); stroke(ctx, 'rgba(220,210,190,0.3)', 0.5);
      }
      body(); edge(ctx, 'rgba(22,12,6,0.6)', 0.5);
      // fuse (tarred cord) and ember
      ctx.beginPath(); ctx.moveTo(1, -9.4); ctx.bezierCurveTo(3.5, -13, 0.5, -14.5, 3, -16.5); stroke(ctx, '#2a241c', 1.3); stroke(ctx, '#7a6a52', 0.6);
      ctx.beginPath(); ctx.arc(3, -16.6, 2.2, 0, TAU); ctx.fillStyle = rad(ctx, 3, -16.6, 2.2, ['#fff0c0', '#ff9a3a', 'rgba(200,60,20,0)']); ctx.fill();
    },
  },
  freeze: {
    size: 32,
    draw(ctx) {
      // a six-armed frost crystal of clouded ice
      for (let pass = 0; pass < 2; pass++) {
        ctx.save();
        for (let i = 0; i < 6; i++) {
          ctx.rotate(TAU / 6);
          ctx.beginPath(); ctx.moveTo(-1.3, 0); ctx.lineTo(-1.1, -10.5); ctx.lineTo(0, -12.8); ctx.lineTo(1.1, -10.5); ctx.lineTo(1.3, 0); ctx.closePath();
          ctx.moveTo(0, -5.5); ctx.lineTo(-4.2, -8.6); ctx.lineTo(-3.6, -9.6); ctx.lineTo(0, -7.6); ctx.lineTo(3.6, -9.6); ctx.lineTo(4.2, -8.6); ctx.closePath();
          if (pass === 0) { stroke(ctx, 'rgba(30,52,64,0.55)', 1.1); }
          else { ctx.fillStyle = lin(ctx, 0, -12, 0, 0, ['#e6f0f0', '#9ebcc4', '#5e8494']); ctx.fill(); }
        }
        ctx.restore();
      }
      // a lit facet line on the upper-left arms
      ctx.save(); ctx.rotate(-Math.PI / 3);
      ctx.beginPath(); ctx.moveTo(-0.5, -1); ctx.lineTo(-0.4, -10.5); stroke(ctx, 'rgba(255,255,255,0.5)', 0.45);
      ctx.restore();
      ctx.beginPath(); for (let i = 0; i < 6; i++) { const a = i * TAU / 6; ctx.lineTo(Math.cos(a) * 3.4, Math.sin(a) * 3.4); } ctx.closePath();
      fillEdge(ctx, rad(ctx, 0, 0, 3.4, ['#f4fbfb', '#a8ccd4', '#557c8a'], -1, -1), 'rgba(30,52,64,0.6)', 0.45);
    },
  },
  charge: {
    size: 30,
    draw(ctx) {
      // a dark slate rune-stone with an ember-bright star sigil (ability charge)
      const stone = () => { ctx.beginPath(); ctx.moveTo(-9.5, -3); ctx.quadraticCurveTo(-9, -10, -1, -10.5); ctx.quadraticCurveTo(9, -10.5, 10, -2); ctx.quadraticCurveTo(10.6, 8, 1, 10); ctx.quadraticCurveTo(-9.5, 10.5, -9.5, -3); ctx.closePath(); };
      stone(); ctx.fillStyle = rad(ctx, 0, 0, 12, ['#6a6660', [0.55, '#3e3b38'], '#1c1a19'], -4, -5); ctx.fill();
      inside(ctx, () => speckle(ctx, -10, -11, 21, 22, 30, ['rgba(12,10,9,0.4)', 'rgba(170,160,145,0.18)'], 81, 0.2, 0.7));
      edge(ctx, 'rgba(14,12,11,0.65)', 0.5);
      // carved sigil: dark groove then the glowing fill
      const star = (ro, ri) => { ctx.beginPath(); for (let i = 0; i < 16; i++) { const r = i % 2 ? ri : ro, a = -Math.PI / 2 + (i * TAU) / 16; ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); } ctx.closePath(); };
      star(7.4, 2.6); ctx.fillStyle = 'rgba(12,8,6,0.7)'; ctx.fill();
      star(6.6, 2.2); ctx.fillStyle = rad(ctx, 0, 0, 7, ['#fff2c8', [0.35, '#ffc24a'], [0.8, '#d06a1a'], '#7a2a0a']); ctx.fill();
      ctx.beginPath(); ctx.arc(0, 0, 1.3, 0, TAU); ctx.fillStyle = '#fff8e0'; ctx.fill();
    },
  },
  chest: {
    size: 44,
    draw(ctx) { drawChest(ctx, { wood: '#6a4426', band: '#3c3a36', metal: '#a08048', seed: 3 }); },
  },
  chestGold: {
    size: 48,
    draw(ctx) { ctx.scale(1.12, 1.12); drawChest(ctx, { wood: '#3e2a28', band: '#9a7a3a', metal: '#c8a458', seed: 9, keyhole: '#c9a2ff', seam: '#c9a2ff' }); },
  },

  // --- projectiles ----------------------------------------------------------
  bullet: {
    size: 16,
    draw(ctx) {
      // lead ball with a hot powder streak behind it
      ctx.beginPath(); ctx.moveTo(4, -1.9); ctx.quadraticCurveTo(-3, -1.4, -7.5, 0); ctx.quadraticCurveTo(-3, 1.4, 4, 1.9); ctx.closePath();
      ctx.fillStyle = lin(ctx, -7.5, 0, 4, 0, ['rgba(255,200,130,0)', 'rgba(255,190,120,0.55)', 'rgba(255,236,200,0.95)']); ctx.fill();
      ironBall(ctx, 3.6, 0, 2.6, { pal: ['#c8c4b8', '#7e7a72', '#34322e'], seed: 4 });
    },
  },
  fireShot: {
    size: 20,
    draw(ctx) {
      // tongue of flame, dark red at the fringe, pale at the core
      const tongue = (x0, len, w) => { ctx.beginPath(); ctx.moveTo(x0, 0); ctx.bezierCurveTo(x0 - len * 0.25, -w, x0 - len * 0.7, -w * 0.6, x0 - len, -w * 0.15); ctx.quadraticCurveTo(x0 - len * 0.8, 0, x0 - len, w * 0.2); ctx.bezierCurveTo(x0 - len * 0.7, w * 0.7, x0 - len * 0.25, w, x0, 0); ctx.closePath(); };
      tongue(8.5, 17, 5.5); ctx.fillStyle = lin(ctx, 8, 0, -9, 0, ['rgba(220,90,30,0.95)', 'rgba(150,40,16,0.7)', 'rgba(70,20,10,0)']); ctx.fill();
      tongue(8, 12, 3.6); ctx.fillStyle = lin(ctx, 8, 0, -4, 0, ['#ffb85a', 'rgba(230,110,40,0.85)', 'rgba(200,70,20,0)']); ctx.fill();
      tongue(7.5, 7, 1.8); ctx.fillStyle = lin(ctx, 7.5, 0, 0, 0, ['#fff0c8', 'rgba(255,200,110,0)']); ctx.fill();
    },
  },
  cannonball: {
    size: 22,
    draw(ctx) { ironBall(ctx, 0, 0, 8, { seed: 12 }); },
  },
  shell: { // heavy broadside shell: iron casing, brass fuse plug, ember at the fuse
    size: 26,
    draw(ctx) {
      ironBall(ctx, 0, 0, 10, { pal: ['#5a4e48', '#2e2624', '#120e0d'], seed: 13, heat: '#b0401a' });
      ctx.beginPath(); ctx.arc(0, 0, 10, Math.PI * 0.95, Math.PI * 1.55); stroke(ctx, 'rgba(240,220,200,0.15)', 0.6);
      ctx.beginPath(); ctx.ellipse(-3.2, -6.4, 2.4, 1.6, -0.45, 0, TAU); fillEdge(ctx, lin(ctx, -5, -8, -1, -5, ['#c8a458', '#7a5a26']), 'rgba(40,24,10,0.6)', 0.4);
      ctx.beginPath(); ctx.arc(-3.4, -6.6, 1.3, 0, TAU); ctx.fillStyle = rad(ctx, -3.4, -6.6, 1.4, ['#fff0c0', '#ff8a2a', 'rgba(180,50,10,0.4)']); ctx.fill();
    },
  },
  anchor: {
    size: 44,
    draw(ctx) { drawAnchor(ctx, 1, { light: '#8a8c88', mid: '#55565a', dark: '#26272a', accent: '#7a4a2a' }); },
  },
  anchorBig: {
    size: 80,
    draw(ctx) { drawAnchor(ctx, 1.8, { light: '#7fa092', mid: '#466a60', dark: '#1c2e2c', accent: '#2e5a50', rune: '#8affe0' }); },
  },
  harpoon: {
    size: 56,
    draw(ctx) { drawHarpoon(ctx, { shaft: '#6a4a2e', rope: '#a08a64', metal: ['#a8aaa4', '#6c6e6a', '#2e302e'], seed: 3 }); },
  },
  krakenspear: {
    size: 64,
    draw(ctx) { ctx.scale(1.12, 1.12); drawHarpoon(ctx, { shaft: '#3a2a36', rope: '#5a4a5a', metal: ['#e0d6c0', '#a89c84', '#4a4038'], seed: 8, glow: '#c49aff', glint: 0.4 }); },
  },
  shard: {
    size: 20,
    draw(ctx) {
      // splinter of dark cursed glass, lit along its edge
      ctx.beginPath(); ctx.moveTo(8, 0); ctx.lineTo(-2.5, -3.4); ctx.lineTo(-7, -0.6); ctx.lineTo(-4.5, 3.2); ctx.closePath();
      ctx.fillStyle = lin(ctx, -7, 0, 8, 0, ['#2e1e3a', '#5e4278', '#a688c4']); ctx.fill();
      ctx.beginPath(); ctx.moveTo(8, 0); ctx.lineTo(-2.5, -3.4); ctx.lineTo(-3.4, 0.4); ctx.closePath(); ctx.fillStyle = 'rgba(220,200,240,0.28)'; ctx.fill();
      ctx.beginPath(); ctx.moveTo(8, 0); ctx.lineTo(-2.5, -3.4); ctx.lineTo(-7, -0.6); ctx.lineTo(-4.5, 3.2); ctx.closePath(); edge(ctx, 'rgba(24,12,34,0.6)', 0.45);
      ctx.beginPath(); ctx.moveTo(7.4, 0); ctx.lineTo(-3.6, 0.3); stroke(ctx, 'rgba(230,200,255,0.75)', 0.5);
    },
  },
  bottle: {
    size: 28,
    draw(ctx) { drawBottle(ctx, ['#8a5a2a', '#5a3414', '#2e1a0a'], ['#ffb050', '#d0541a', '#fff0c0']); },
  },
  bottleGreen: {
    size: 28,
    draw(ctx) { drawBottle(ctx, ['#4e6a44', '#2c4228', '#142012'], ['#a8f07a', '#3a9a3a', '#f0ffd8']); },
  },
  doubloon: coin(8, { seed: 15 }),
  doubloonCursed: {
    size: 24,
    draw(ctx) {
      drawCoin(ctx, 8, { seed: 16, face: ['#c8b47a', '#8a7a44', '#3e3a20'], tarnish: '#2e5a4a' });
      ctx.beginPath(); ctx.ellipse(0, 0, 8.6, 7.8, 0, 0, TAU); stroke(ctx, 'rgba(110,240,190,0.25)', 1.6); stroke(ctx, 'rgba(150,255,210,0.7)', 0.45);
    },
  },
  chainball: {
    size: 40,
    draw(ctx) {
      // two iron balls bound by a short chain
      for (let i = -7; i <= 7; i += 3.5) {
        const flat = Math.round(i / 3.5) % 2 === 0;
        ctx.beginPath(); ctx.ellipse(i, 0, 2.3, flat ? 1.5 : 0.7, 0, 0, TAU);
        stroke(ctx, '#1e1d1c', 1.5); stroke(ctx, '#6e6c68', 0.8);
      }
      ironBall(ctx, -12, 0, 6, { seed: 17 });
      ironBall(ctx, 12, 0, 6, { seed: 18 });
    },
  },
  // --- enemy projectiles ----------------------------------------------------
  musketBall: {
    size: 16,
    draw(ctx) {
      // red-hot shot: reads as a threat against any ground
      ctx.beginPath(); ctx.arc(0, 0, 5.6, 0, TAU); ctx.fillStyle = rad(ctx, 0, 0, 5.6, ['rgba(255,120,80,0.45)', 'rgba(200,40,20,0)']); ctx.fill();
      ironBall(ctx, 0, 0, 3.8, { pal: ['#8a6a60', '#4a2e2a', '#1e1210'], seed: 19, heat: '#ff5a2a' });
      ctx.beginPath(); ctx.arc(0.3, 0.3, 1.5, 0, TAU); ctx.fillStyle = rad(ctx, 0.3, 0.3, 1.6, ['rgba(255,210,160,0.9)', 'rgba(255,90,40,0)']); ctx.fill();
    },
  },
  orb: {
    size: 22,
    draw(ctx) { orbAt(ctx, 6.5, ['#f2dcff', '#b06ae0', '#3a1250'], 5); },
  },
  seaOrb: {
    size: 22,
    draw(ctx) { orbAt(ctx, 6.5, ['#dcfff4', '#4ac8b4', '#0c3a3e'], 6); },
  },
  barnacleShell: {
    size: 20,
    draw(ctx) {
      // a torn-off barnacle: ridged chalky plates around a dark opening
      ctx.beginPath(); ctx.moveTo(-6.5, 4.5); ctx.quadraticCurveTo(-5.5, -3.5, -2.2, -5.5); ctx.lineTo(2.2, -5.5); ctx.quadraticCurveTo(5.5, -3.5, 6.5, 4.5); ctx.quadraticCurveTo(0, 6.5, -6.5, 4.5); ctx.closePath();
      ctx.fillStyle = lin(ctx, -6, -5, 6, 5, ['#d8cdb4', '#a09276', '#5a4e3e']); ctx.fill();
      inside(ctx, () => {
        for (const x of [-3.6, -1.2, 1.2, 3.6]) { ctx.beginPath(); ctx.moveTo(x * 0.55, -5.3); ctx.lineTo(x * 1.6, 5.5); stroke(ctx, 'rgba(60,50,38,0.55)', 0.4); }
        speckle(ctx, -7, -6, 14, 12, 14, ['rgba(40,60,50,0.35)', 'rgba(240,235,220,0.3)'], 23, 0.2, 0.6);
      });
      edge(ctx, 'rgba(50,40,30,0.6)', 0.45);
      ctx.beginPath(); ctx.ellipse(0, -5.3, 2.4, 0.9, 0, 0, TAU); ctx.fillStyle = '#1e1814'; ctx.fill();
    },
  },
  rock: {
    size: 30,
    draw(ctx) {
      // chunk of basalt with lava still glowing in its cracks
      const shape = () => { ctx.beginPath(); ctx.moveTo(-9, -3); ctx.lineTo(-4.5, -9); ctx.lineTo(5.5, -8.4); ctx.lineTo(10, -0.5); ctx.lineTo(5.6, 8); ctx.lineTo(-5.4, 8.4); ctx.lineTo(-9.6, 3); ctx.closePath(); };
      shape(); ctx.fillStyle = lin(ctx, -9, -9, 9, 9, ['#5e5650', '#36302c', '#161312']); ctx.fill();
      inside(ctx, () => {
        speckle(ctx, -10, -10, 20, 20, 24, ['rgba(10,8,7,0.45)', 'rgba(150,130,115,0.18)'], 29, 0.3, 0.9);
        ctx.beginPath(); ctx.moveTo(-4.5, -9); ctx.lineTo(-1.5, -1.5); ctx.lineTo(10, -0.5); ctx.moveTo(-1.5, -1.5); ctx.lineTo(-5.4, 8.4);
        stroke(ctx, 'rgba(10,8,7,0.45)', 0.6);
        ctx.fillStyle = rad(ctx, 3, 3, 9, ['rgba(255,110,40,0.25)', 'rgba(255,110,40,0)']); ctx.fillRect(-10, -10, 20, 20);
      });
      edge(ctx, 'rgba(12,10,9,0.6)', 0.5);
      ctx.beginPath(); ctx.moveTo(-3.5, -2.5); ctx.lineTo(1, 0.8); ctx.lineTo(0.2, 5.2); ctx.moveTo(1, 0.8); ctx.lineTo(5.2, 2.2);
      stroke(ctx, 'rgba(180,50,10,0.8)', 1.5); stroke(ctx, '#ffb04a', 0.6);
    },
  },
  fireball: {
    size: 26,
    draw(ctx) {
      // roiling ball of fire with a darker smoky fringe
      const g = rng(37);
      ctx.beginPath();
      for (let i = 0; i <= 14; i++) { const a = (i / 14) * TAU, r = 8.2 + (i % 2 ? 1.6 : -0.4) + g() * 0.8; ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
      ctx.closePath();
      ctx.fillStyle = rad(ctx, 0, 0, 10, ['rgba(255,150,60,0.9)', [0.7, 'rgba(170,50,16,0.75)'], 'rgba(60,20,10,0)']); ctx.fill();
      ctx.beginPath(); ctx.arc(0, 0, 6.4, 0, TAU);
      ctx.fillStyle = rad(ctx, -0.8, -0.8, 6.4, ['#fff2c8', [0.4, '#ffc25a'], [0.8, '#e0641e'], 'rgba(180,50,16,0.6)']); ctx.fill();
    },
  },
};

export function shade(hex, k) {
  const v = parseInt(hex.slice(1), 16);
  const f = (c) => Math.max(0, Math.min(255, Math.round(c * k)));
  return '#' + [f((v >> 16) & 255), f((v >> 8) & 255), f(v & 255)].map((c) => c.toString(16).padStart(2, '0')).join('');
}
