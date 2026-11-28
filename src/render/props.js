import { bake, blit } from './atlas.js';
import { getShadowSprite } from './glow.js';
import { TAU } from '../core/math.js';

// Standing terrain props (rocks, wrecks, palms, tombs, crypts, basalt columns, braziers...).
// They are painted once into the texture atlas and drawn y-sorted with the actors, so creatures
// walk behind and in front of them; their colliders live in game/TerrainMap.js.
// Art direction: weathered, matte, no ink outlines, light from the upper left.
const RES = 2;
const cache = new Map();

let noiseCanvas = null;
function noise() {
  if (noiseCanvas) return noiseCanvas;
  noiseCanvas = document.createElement('canvas');
  noiseCanvas.width = noiseCanvas.height = 96;
  const g = noiseCanvas.getContext('2d'), img = g.createImageData(96, 96);
  let s = 12345;
  for (let i = 0; i < img.data.length; i += 4) {
    s = (s * 1103515245 + 12345) & 0x7fffffff;
    const v = (s >> 8) & 255;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v; img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return noiseCanvas;
}
/** Grain over everything already painted (keeps alpha). */
function grain(g, a = 0.12, scale = 0.5) {
  g.save();
  g.globalCompositeOperation = 'source-atop';
  g.globalAlpha = a * 0.6;
  const p = g.createPattern(noise(), 'repeat');
  p.setTransform(new DOMMatrix().scale(scale));
  g.fillStyle = p;
  g.fillRect(-400, -400, 800, 800);
  g.restore();
}
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const lin = (g, x0, y0, x1, y1, stops) => { const gr = g.createLinearGradient(x0, y0, x1, y1); stops.forEach(([o, c]) => gr.addColorStop(o, c)); return gr; };
function poly(g, pts) { g.beginPath(); g.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]); g.closePath(); }
function smoothPoly(g, pts) {
  const n = pts.length; g.beginPath();
  g.moveTo((pts[n - 1][0] + pts[0][0]) / 2, (pts[n - 1][1] + pts[0][1]) / 2);
  for (let i = 0; i < n; i++) { const a = pts[i], b = pts[(i + 1) % n]; g.quadraticCurveTo(a[0], a[1], (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); }
  g.closePath();
}
function aoBase(g, w, h, a = 0.45) {   // contact darkening where the object meets the ground
  const gr = g.createRadialGradient(0, 0, 0, 0, 0, w);
  gr.addColorStop(0, 'rgba(12,10,8,' + a + ')'); gr.addColorStop(1, 'rgba(12,10,8,0)');
  g.save(); g.scale(1, h / w); g.fillStyle = gr; g.beginPath(); g.arc(0, 0, w, 0, TAU); g.fill(); g.restore();
}

const PAL = {
  shores: { hi: '#8f897c', mid: '#6d675d', lo: '#3e3a35', lichen: 'rgba(150,145,95,0.55)', wet: 'rgba(30,34,32,0.5)' },
  cove: { hi: '#6f726f', mid: '#4f5250', lo: '#2a2c2c', lichen: 'rgba(80,100,60,0.6)', wet: 'rgba(20,24,22,0.5)' },
  caldera: { hi: '#4a4442', mid: '#2e2a29', lo: '#151312', lichen: 'rgba(120,60,30,0.0)', wet: 'rgba(0,0,0,0)' },
};

// --------------------------------------------------------------------------------------------
// Painters. Each draws with (0, 0) at the ground contact point, y up = negative.
function paintRock(g, v, tint) {
  const P = PAL[tint] || PAL.shores, R = rng(v * 977 + 13);
  const w = 20 + R() * 4, h = 15 + R() * 6, n = 9;
  const pts = [];
  for (let i = 0; i < n; i++) {
    const a = Math.PI + (i / (n - 1)) * Math.PI;           // upper half outline
    const r = 1 - R() * 0.18;
    pts.push([Math.cos(a) * w * r, -4 + Math.sin(a) * h * r * (0.8 + R() * 0.3)]);
  }
  pts.push([w * 0.95, 0], [w * 0.5, 3], [-w * 0.4, 3.5], [-w * 0.98, 0]);
  aoBase(g, w * 1.15, 6, 0.5);
  smoothPoly(g, pts);
  g.fillStyle = lin(g, -w * 0.7, -h, w * 0.6, 4, [[0, P.hi], [0.45, P.mid], [1, P.lo]]);
  g.fill();
  g.save(); smoothPoly(g, pts); g.clip();
  // faceted top plane catching the light
  g.beginPath(); g.ellipse(-w * 0.18, -h * 0.72, w * 0.62, h * 0.32, -0.15, 0, TAU);
  g.fillStyle = 'rgba(255,248,230,0.10)'; g.fill();
  // shadowed lower-right flank
  g.beginPath(); g.ellipse(w * 0.55, -h * 0.1, w * 0.6, h * 0.8, 0.3, 0, TAU);
  g.fillStyle = 'rgba(8,8,10,0.22)'; g.fill();
  // cracks
  g.strokeStyle = 'rgba(15,13,12,0.5)'; g.lineWidth = 0.6; g.lineCap = 'round';
  for (let k = 0; k < 3; k++) {
    let x = (R() - 0.5) * w * 1.2, y = -h * (0.2 + R() * 0.6);
    g.beginPath(); g.moveTo(x, y);
    for (let s = 0; s < 4; s++) { x += (R() - 0.3) * 6; y += 2 + R() * 3; g.lineTo(x, y); }
    g.stroke();
  }
  // lichen / moss / wet base
  for (let k = 0; k < 7; k++) { g.beginPath(); g.ellipse((R() - 0.5) * w * 1.4, -h * (0.3 + R() * 0.6), 1 + R() * 3, 0.8 + R() * 1.8, R() * 3, 0, TAU); g.fillStyle = P.lichen; g.fill(); }
  g.fillStyle = lin(g, 0, -4, 0, 4, [[0, 'rgba(0,0,0,0)'], [1, P.wet]]); g.fillRect(-w - 2, -5, w * 2 + 4, 10);
  g.restore();
  grain(g, 0.22, 0.45);
}

function paintPalm(g, lean, h) {
  aoBase(g, 9, 3.5, 0.45);
  const tx = lean * 26, n = 16;
  const pts = [];
  for (let i = 0; i <= n; i++) { const t = i / n; pts.push([tx * (t * t * 0.75 + t * 0.25), -h * t]); }
  for (let i = 0; i <= n; i++) {
    const t = i / n, [x, y] = pts[i], r = 4.6 - t * 1.6;
    // trunk ring segment: dark lower lip, lit upper face
    g.beginPath(); g.ellipse(x, y, r, r * 0.55, 0, 0, TAU);
    g.fillStyle = lin(g, x - r, y, x + r, y, [[0, '#7d6a54'], [0.45, '#5e4e3d'], [1, '#2f261e']]);
    g.fill();
    g.beginPath(); g.ellipse(x - 0.3, y - 0.8, r * 0.92, r * 0.42, 0, Math.PI, TAU);
    g.strokeStyle = 'rgba(40,30,22,0.6)'; g.lineWidth = 0.7; g.stroke();
  }
  // fibrous husk at the crown
  const [cx, cy] = pts[n];
  g.beginPath(); g.ellipse(cx, cy + 1, 5, 3.5, 0, 0, TAU); g.fillStyle = '#4a3b2c'; g.fill();
  grain(g, 0.18, 0.4);
}

function paintWreck(g, v) {
  const R = rng(v * 131 + 7);
  aoBase(g, 70, 12, 0.5);
  g.save(); g.scale(v ? -1 : 1, 1);
  // hull side lying on the beach: a curved wall of planks seen from above-front
  const L = 66;
  for (let i = 0; i < 7; i++) {
    const y0 = -30 + i * 5.2, sag = 7 + i * 0.8, len = L - Math.abs(i - 3) * 4 - R() * 8;
    g.beginPath();
    g.moveTo(-len, y0); g.quadraticCurveTo(0, y0 + sag * 0.6, len * 0.85, y0 - 2);
    g.lineTo(len * 0.85 - 1, y0 + 5.4); g.quadraticCurveTo(0, y0 + sag * 0.6 + 5.4, -len + 1.5, y0 + 5.6); g.closePath();
    const base = i % 2 ? '#5b4836' : '#4e3d2e';
    g.fillStyle = lin(g, 0, y0, 0, y0 + 6, [[0, '#6f5b46'], [0.4, base], [1, '#2a2119']]);
    g.fill();
    // broken plank ends and nail heads
    g.fillStyle = 'rgba(20,15,10,0.6)';
    for (let k = -2; k <= 2; k++) { g.beginPath(); g.arc(k * 22 + R() * 4, y0 + 3 + k * 0.4, 0.6, 0, TAU); g.fill(); }
  }
  // gap torn through the planking
  g.beginPath(); g.moveTo(10, -26); g.lineTo(24, -20); g.lineTo(18, -8); g.lineTo(30, 2); g.lineTo(6, 4); g.lineTo(-2, -12); g.closePath();
  g.fillStyle = '#16110d'; g.fill();
  // ribs (frames) standing out of the hull
  for (const rx of [-44, -22, 0, 26]) {
    g.beginPath(); g.moveTo(rx - 2.5, -32); g.quadraticCurveTo(rx + 5, -12, rx - 1, 6); g.lineTo(rx + 3, 6); g.quadraticCurveTo(rx + 9, -12, rx + 1.5, -34); g.closePath();
    g.fillStyle = lin(g, rx - 3, 0, rx + 4, 0, [[0, '#5a4633'], [1, '#231b14']]); g.fill();
  }
  // keel beam on top
  g.beginPath(); g.moveTo(-62, -33); g.quadraticCurveTo(0, -27, 58, -36); g.lineTo(58, -31); g.quadraticCurveTo(0, -22, -62, -28); g.closePath();
  g.fillStyle = lin(g, 0, -34, 0, -24, [[0, '#7a6550'], [1, '#2e241b']]); g.fill();
  // barnacles and weed toward the waterline
  for (let k = 0; k < 40; k++) {
    const x = (R() - 0.5) * 110, y = -4 + R() * 9;
    g.beginPath(); g.arc(x, y, 0.6 + R() * 1.3, 0, TAU);
    g.fillStyle = R() < 0.6 ? 'rgba(190,185,170,0.7)' : 'rgba(55,70,40,0.75)'; g.fill();
  }
  // drifted sand burying the base
  g.beginPath(); g.moveTo(-72, 8); g.quadraticCurveTo(-40, -3, -10, 2); g.quadraticCurveTo(20, -4, 70, 6); g.lineTo(70, 12); g.lineTo(-72, 12); g.closePath();
  g.fillStyle = lin(g, 0, -2, 0, 10, [[0, 'rgba(168,152,124,0.95)'], [1, 'rgba(150,136,110,0)']]); g.fill();
  g.restore();
  grain(g, 0.2, 0.45);
}

function paintPost(g, v) {
  const R = rng(v * 41 + 3), h = 24 + R() * 10, r = 3.6;
  aoBase(g, 6, 2.5, 0.4);
  g.fillStyle = lin(g, -r, 0, r, 0, [[0, '#6a5946'], [0.5, '#4a3e31'], [1, '#221c16']]);
  g.fillRect(-r, -h, r * 2, h);
  g.beginPath(); g.ellipse(0, -h, r, r * 0.55, 0, 0, TAU); g.fillStyle = '#7d6c58'; g.fill();
  g.strokeStyle = 'rgba(30,22,16,0.7)'; g.lineWidth = 0.5;
  g.beginPath(); g.ellipse(0, -h, r * 0.6, r * 0.3, 0, 0, TAU); g.stroke();
  g.fillStyle = 'rgba(40,55,35,0.75)'; g.fillRect(-r, -7, r * 2, 7);   // weed at the waterline
  for (let k = 0; k < 8; k++) { g.beginPath(); g.arc((R() - 0.5) * r * 1.8, -4 - R() * 6, 0.5 + R() * 0.6, 0, TAU); g.fillStyle = 'rgba(200,195,180,0.7)'; g.fill(); }
  grain(g, 0.2, 0.4);
}

function paintAnchor(g) {
  aoBase(g, 22, 6, 0.45);
  g.save(); g.rotate(-0.35);
  const iron = (x0, y0, x1, y1) => lin(g, x0, y0, x1, y1, [[0, '#6e5a4a'], [0.5, '#4a3a2f'], [1, '#231a15']]);
  // shank
  g.fillStyle = iron(-3, 0, 3, 0); g.fillRect(-2.6, -30, 5.2, 30);
  // stock (crossbar) near the top
  g.fillStyle = iron(0, -30, 0, -26); g.fillRect(-13, -29, 26, 3.6);
  // ring
  g.beginPath(); g.arc(0, -34, 4.5, 0, TAU); g.lineWidth = 2; g.strokeStyle = '#3a2d24'; g.stroke();
  // arms and flukes, half sunk in the sand
  g.beginPath(); g.moveTo(-2.5, -2); g.quadraticCurveTo(-14, -2, -17, -12); g.lineTo(-13, -12); g.quadraticCurveTo(-11, -6, -2, -6); g.closePath();
  g.moveTo(2.5, -2); g.quadraticCurveTo(14, -2, 17, -12); g.lineTo(13, -12); g.quadraticCurveTo(11, -6, 2, -6); g.closePath();
  g.fillStyle = iron(-17, -12, 17, 0); g.fill();
  poly(g, [[-17, -12], [-21, -18], [-12, -14]]); g.fill();
  poly(g, [[17, -12], [21, -18], [12, -14]]); g.fill();
  // rust bloom
  for (let k = 0; k < 18; k++) { g.beginPath(); g.arc((Math.sin(k * 7.1) * 10), -Math.abs(Math.cos(k * 3.3)) * 30, 0.6 + (k % 3) * 0.4, 0, TAU); g.fillStyle = 'rgba(140,70,35,0.55)'; g.fill(); }
  g.restore();
  // chain trailing away
  g.strokeStyle = '#2b221c'; g.lineWidth = 1.4;
  for (let i = 0; i < 6; i++) { g.beginPath(); g.ellipse(12 + i * 4.2, -12 + i * 2.2, 2.2, 1.3, 0.5, 0, TAU); g.stroke(); }
  g.beginPath(); g.ellipse(0, 2, 22, 4, 0, 0, TAU); g.fillStyle = 'rgba(160,145,118,0.5)'; g.fill();
  grain(g, 0.2, 0.4);
}

function paintRibs(g) {
  aoBase(g, 40, 7, 0.35);
  for (const [x, h, lean] of [[-30, 26, -0.25], [-10, 34, -0.1], [10, 34, 0.1], [30, 26, 0.25]]) {
    g.beginPath();
    g.moveTo(x - 2.4, 0); g.quadraticCurveTo(x + lean * 40 - 8, -h * 0.7, x + lean * 60 + 2, -h);
    g.lineTo(x + lean * 60 + 4, -h + 2); g.quadraticCurveTo(x + lean * 40 - 3, -h * 0.65, x + 2.4, 0); g.closePath();
    g.fillStyle = lin(g, x - 4, -h, x + 4, 0, [[0, '#c9c1ab'], [0.6, '#9c937e'], [1, '#5c5546']]); g.fill();
  }
  g.beginPath(); g.ellipse(0, 1, 40, 4, 0, 0, TAU); g.fillStyle = 'rgba(160,145,118,0.55)'; g.fill();
  grain(g, 0.25, 0.4);
}

function paintTomb(g, v) {
  const R = rng(v * 59 + 11);
  aoBase(g, 13, 4, 0.5);
  // grave mound
  g.beginPath(); g.ellipse(0, 6, 11, 5, 0, 0, TAU); g.fillStyle = 'rgba(42,36,28,0.8)'; g.fill();
  const stone = (x0, x1) => lin(g, x0, 0, x1, 0, [[0, '#7d7f7b'], [0.45, '#5f615e'], [1, '#30322f']]);
  if (v === 1) { // weathered cross
    g.fillStyle = stone(-2.5, 2.5); g.fillRect(-2.3, -27, 4.6, 27);
    g.fillStyle = stone(-9, 9); g.fillRect(-8.5, -21, 17, 4.2);
  } else if (v === 2) { // obelisk
    poly(g, [[-5, 0], [-4, -26], [0, -31], [4, -26], [5, 0]]); g.fillStyle = stone(-5, 5); g.fill();
    g.fillStyle = '#3f413e'; g.fillRect(-7, -3, 14, 3);
  } else { // slab with a rounded head (v 0) or broken top (v 3)
    const w = 8 + R() * 2, h = 22 + R() * 6;
    g.beginPath(); g.moveTo(-w, 0); g.lineTo(-w, -h + w);
    if (v === 3) { g.lineTo(-w * 0.3, -h + 2); g.lineTo(w * 0.2, -h + 7); g.lineTo(w, -h + 4); }
    else g.arc(0, -h + w, w, Math.PI, 0);
    g.lineTo(w, 0); g.closePath();
    g.fillStyle = stone(-w, w); g.fill();
    // top face catching light
    g.beginPath(); g.moveTo(-w, -h + w); if (v === 3) g.lineTo(-w * 0.3, -h + 2); else g.arc(0, -h + w, w, Math.PI, Math.PI * 1.5);
    g.strokeStyle = 'rgba(210,210,200,0.25)'; g.lineWidth = 1; g.stroke();
    // worn inscription
    g.fillStyle = 'rgba(20,20,20,0.35)';
    for (let k = 0; k < 3; k++) g.fillRect(-w * 0.5, -h * 0.62 + k * 3.2, w * (0.7 + R() * 0.3), 0.9);
  }
  // moss creeping up from the ground
  for (let k = 0; k < 10; k++) { g.beginPath(); g.ellipse((R() - 0.5) * 14, -R() * 9, 1 + R() * 2, 0.8 + R(), 0, 0, TAU); g.fillStyle = 'rgba(60,82,44,0.7)'; g.fill(); }
  grain(g, 0.25, 0.4);
}

function paintFence(g, v) {
  aoBase(g, 13, 3, 0.35);
  g.strokeStyle = '#26221f'; g.lineWidth = 1.2;
  g.beginPath(); g.moveTo(-12, -6); g.lineTo(12, -6); g.moveTo(-12, -20); g.lineTo(12, -20); g.stroke();
  for (let i = 0; i < 6; i++) {
    const x = -10 + i * 4, bent = v === 2 && i === 3 ? 4 : 0;
    g.beginPath(); g.moveTo(x, 0); g.lineTo(x + bent, -24); g.strokeStyle = '#1f1c1a'; g.lineWidth = 1.1; g.stroke();
    poly(g, [[x + bent - 1.2, -24], [x + bent, -27.5], [x + bent + 1.2, -24]]); g.fillStyle = '#2c2724'; g.fill();
  }
  g.fillStyle = 'rgba(120,70,40,0.4)'; g.fillRect(-12, -20.6, 24, 1);
  if (v === 0) { g.fillStyle = lin(g, -15, 0, -9, 0, [[0, '#6b6d69'], [1, '#30322f']]); g.fillRect(-15, -28, 5, 28); }
}

function paintCrypt(g) {
  aoBase(g, 48, 10, 0.55);
  const stone = lin(g, -40, 0, 40, 0, [[0, '#6d6f6b'], [0.5, '#555753'], [1, '#2c2e2b']]);
  // front wall
  g.fillStyle = stone; g.fillRect(-36, -40, 72, 40);
  // pitched roof seen from above: two sloped planes
  poly(g, [[-42, -40], [0, -62], [42, -40], [36, -36], [-36, -36]]);
  g.fillStyle = lin(g, 0, -62, 0, -36, [[0, '#5a5c58'], [1, '#353734']]); g.fill();
  poly(g, [[-42, -40], [0, -62], [0, -58], [-36, -38]]); g.fillStyle = 'rgba(220,220,210,0.08)'; g.fill();
  // pediment and columns
  g.fillStyle = '#4a4c48'; g.fillRect(-36, -40, 72, 4);
  for (const x of [-28, 22]) { g.fillStyle = lin(g, x, 0, x + 6, 0, [[0, '#7a7c77'], [1, '#3b3d3a']]); g.fillRect(x, -36, 6, 36); }
  // door with a faint cold glow beyond
  g.beginPath(); g.moveTo(-10, 0); g.lineTo(-10, -22); g.arc(0, -22, 10, Math.PI, 0); g.lineTo(10, 0); g.closePath();
  g.fillStyle = '#0d1211'; g.fill();
  g.fillStyle = 'rgba(80,200,180,0.12)'; g.fillRect(-7, -20, 14, 20);
  g.strokeStyle = 'rgba(30,30,28,0.8)'; g.lineWidth = 0.8;
  for (let y = -32; y < 0; y += 8) { g.beginPath(); g.moveTo(-36, y); g.lineTo(-11, y); g.moveTo(11, y); g.lineTo(36, y); g.stroke(); }
  // moss and stains
  for (let k = 0; k < 30; k++) { g.beginPath(); g.ellipse(Math.sin(k * 12.9) * 38, -Math.abs(Math.cos(k * 4.1)) * 14, 1.5 + (k % 3), 1, 0, 0, TAU); g.fillStyle = 'rgba(55,78,42,0.65)'; g.fill(); }
  grain(g, 0.25, 0.4);
}

function paintDeadTree(g, v) {
  aoBase(g, 14, 4, 0.5);
  const h = 62;
  // root flare
  for (const [dx, dy] of [[-9, 1], [8, 2], [-2, 3], [12, -1], [-13, -1]]) {
    g.beginPath(); g.moveTo(0, -6); g.quadraticCurveTo(dx * 0.6, -2, dx, dy); g.lineWidth = 3; g.strokeStyle = '#2c2420'; g.lineCap = 'round'; g.stroke();
  }
  // trunk, twisting
  const sway = v ? 5 : -4;
  g.beginPath(); g.moveTo(-6, 0); g.bezierCurveTo(-7, -h * 0.4, -2 + sway, -h * 0.7, -1 + sway * 0.4, -h);
  g.lineTo(4 + sway * 0.4, -h); g.bezierCurveTo(4 + sway, -h * 0.7, 6, -h * 0.4, 6, 0); g.closePath();
  g.fillStyle = lin(g, -7, 0, 7, 0, [[0, '#5d524a'], [0.45, '#3d342f'], [1, '#191514']]); g.fill();
  // bark furrows
  g.strokeStyle = 'rgba(15,12,10,0.6)'; g.lineWidth = 0.6;
  for (let k = 0; k < 5; k++) { g.beginPath(); g.moveTo(-4 + k * 2, -2); g.quadraticCurveTo(-3 + k * 2 + sway * 0.5, -h * 0.5, -1 + k * 1.2 + sway * 0.4, -h + 3); g.stroke(); }
  // hollow
  g.beginPath(); g.ellipse(0.5 + sway * 0.3, -h * 0.45, 2, 3.4, 0, 0, TAU); g.fillStyle = '#0f0c0b'; g.fill();
  grain(g, 0.22, 0.4);
}

function paintLantern(g) {
  aoBase(g, 7, 2.5, 0.45);
  g.fillStyle = lin(g, -2, 0, 2, 0, [[0, '#4a4440'], [1, '#1c1917']]);
  g.fillRect(-1.8, -46, 3.6, 46);
  g.fillRect(-1.8, -47, 13, 2);
  g.strokeStyle = '#1c1917'; g.lineWidth = 0.8; g.beginPath(); g.moveTo(9, -45); g.lineTo(9, -43); g.stroke();
  // lantern cage
  g.fillStyle = '#231f1c'; g.fillRect(5.5, -43, 7, 1.5); g.fillRect(5.5, -35, 7, 1.5);
  g.fillStyle = 'rgba(255,190,110,0.85)'; g.fillRect(6.3, -41.5, 5.4, 6.5);
  g.fillStyle = '#231f1c'; g.fillRect(8.6, -41.5, 0.8, 6.5);
}

function paintBasalt(g, v) {
  const R = rng(v * 71 + 5);
  aoBase(g, 26, 7, 0.55);
  const cols = [];
  for (let i = 0; i < 5; i++) cols.push({ x: (i - 2) * 8 + (R() - 0.5) * 3, y: (i % 2) * 4 - 2, h: 14 + R() * 26, r: 5 + R() * 1.6 });
  cols.sort((a, b) => a.y - b.y);
  for (const c of cols) {
    const hx = (a) => [c.x + Math.cos(a) * c.r, c.y + Math.sin(a) * c.r * 0.55];
    // sides
    for (let k = 0; k < 6; k++) {
      const a0 = (k / 6) * TAU, a1 = ((k + 1) / 6) * TAU;
      if (Math.sin((a0 + a1) / 2) < 0) continue;
      const p0 = hx(a0), p1 = hx(a1);
      poly(g, [[p0[0], p0[1] - c.h], [p1[0], p1[1] - c.h], [p1[0], p1[1]], [p0[0], p0[1]]]);
      const lightK = 0.35 - Math.cos((a0 + a1) / 2) * 0.35;
      g.fillStyle = 'rgb(' + [28 + lightK * 40, 25 + lightK * 36, 24 + lightK * 34].map((x) => x | 0).join(',') + ')';
      g.fill();
    }
    const top = []; for (let k = 0; k < 6; k++) { const p = hx((k / 6) * TAU); top.push([p[0], p[1] - c.h]); }
    poly(g, top); g.fillStyle = '#4b4542'; g.fill();
    g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = 0.5; g.stroke();
  }
  grain(g, 0.22, 0.4);
}

function paintSpire(g, v) {
  const R = rng(v * 37 + 9);
  aoBase(g, 14, 4, 0.55);
  const shards = 3 + ((R() * 2) | 0);
  for (let i = 0; i < shards; i++) {
    const x = (i - (shards - 1) / 2) * 6 + (R() - 0.5) * 3, h = (i === 1 ? 46 : 22 + R() * 18), w = 4 + R() * 3, lean = (i - 1) * 0.18 + (R() - 0.5) * 0.15;
    const tip = [x + Math.sin(lean) * h, -h];
    poly(g, [[x - w, 0], [tip[0], tip[1]], [x + w, 0]]);
    g.fillStyle = lin(g, x - w, 0, x + w, 0, [[0, '#3a3440'], [0.5, '#1d1a22'], [1, '#0b0a0d']]); g.fill();
    // glassy lit edge
    g.beginPath(); g.moveTo(x - w * 0.9, -1); g.lineTo(tip[0] - 0.4, tip[1] + 2);
    g.strokeStyle = 'rgba(190,175,210,0.45)'; g.lineWidth = 0.7; g.stroke();
  }
  grain(g, 0.15, 0.4);
}

function paintBrazier(g) {
  aoBase(g, 14, 4, 0.55);
  // carved pillar
  g.fillStyle = lin(g, -7, 0, 7, 0, [[0, '#4f4945'], [0.5, '#37322f'], [1, '#191614']]);
  g.fillRect(-6, -40, 12, 40);
  g.fillStyle = '#2a2623'; g.fillRect(-8, -4, 16, 4); g.fillRect(-8, -42, 16, 3);
  // eroded glyphs
  g.strokeStyle = 'rgba(10,8,8,0.6)'; g.lineWidth = 0.8;
  for (let k = 0; k < 4; k++) { g.beginPath(); g.arc(0, -31 + k * 7, 2, 0.3, Math.PI * 1.7); g.stroke(); }
  // iron fire bowl
  g.beginPath(); g.ellipse(0, -44, 10, 3.5, 0, 0, Math.PI); g.lineTo(-10, -44); g.fillStyle = '#1e1a18'; g.fill();
  g.beginPath(); g.ellipse(0, -44, 10, 3.5, 0, Math.PI, TAU); g.fillStyle = '#3a1a10'; g.fill();
  g.beginPath(); g.ellipse(0, -44.5, 7, 2.2, 0, 0, TAU); g.fillStyle = 'rgba(255,140,50,0.8)'; g.fill();
  grain(g, 0.2, 0.4);
}

// --------------------------------------------------------------------------------------------
// Registry: box size (world units) and anchor (ground contact point inside the box).
const ART = {
  rock: { w: 56, h: 44, ax: 28, ay: 36, paint: (g, p) => paintRock(g, p.v, p.tint || 'shores'), key: (p) => p.tint + p.v },
  palm: { w: 70, h: 116, ax: 35, ay: 108, paint: (g, p) => paintPalm(g, p.lean, p.h), key: (p) => Math.round(p.lean * 4) + ':' + Math.round(p.h / 8) },
  wreck: { w: 160, h: 64, ax: 80, ay: 50, paint: (g, p) => paintWreck(g, p.v), key: (p) => p.v },
  post: { w: 12, h: 40, ax: 6, ay: 36, paint: (g, p) => paintPost(g, p.v), key: (p) => p.v },
  anchor: { w: 56, h: 52, ax: 26, ay: 42, paint: (g) => paintAnchor(g), key: () => 0 },
  ribs: { w: 96, h: 46, ax: 48, ay: 40, paint: (g) => paintRibs(g), key: () => 0 },
  tomb: { w: 30, h: 40, ax: 15, ay: 34, paint: (g, p) => paintTomb(g, p.v), key: (p) => p.v },
  fence: { w: 32, h: 34, ax: 16, ay: 30, paint: (g, p) => paintFence(g, p.v), key: (p) => p.v },
  crypt: { w: 100, h: 76, ax: 50, ay: 68, paint: (g) => paintCrypt(g), key: () => 0 },
  deadtree: { w: 44, h: 76, ax: 22, ay: 70, paint: (g, p) => paintDeadTree(g, p.v), key: (p) => p.v },
  lantern: { w: 22, h: 54, ax: 8, ay: 50, paint: (g) => paintLantern(g), key: () => 0 },
  basalt: { w: 64, h: 64, ax: 32, ay: 54, paint: (g, p) => paintBasalt(g, p.v), key: (p) => p.v },
  spire: { w: 50, h: 60, ax: 25, ay: 54, paint: (g, p) => paintSpire(g, p.v), key: (p) => p.v },
  brazier: { w: 28, h: 56, ax: 14, ay: 52, paint: (g) => paintBrazier(g), key: () => 0 },
};

function sprite(p) {
  const art = ART[p.kind];
  if (!art) return null;
  const key = p.kind + ':' + art.key(p);
  let e = cache.get(key);
  if (!e) {
    e = bake(art.w * RES, art.h * RES, (g) => { g.scale(RES, RES); g.translate(art.ax, art.ay); art.paint(g, p); });
    cache.set(key, e);
  }
  return e;
}

/** Soft cast shadow toward the lower right (drawn on the ground pass). */
export function drawPropShadow(ctx, p) {
  const art = ART[p.kind];
  if (!art) return;
  const s = p.s || 1, w = art.w * 0.55 * s, h = Math.min(art.h, art.w) * 0.22 * s;
  ctx.globalAlpha = 0.55;
  blit(ctx, getShadowSprite(), p.x - w * 0.35, p.y - h * 0.35, w * 1.4, h * 1.2);
  ctx.globalAlpha = 1;
}

/** Draws a prop y-sorted with actors. fadeFor: {x, y} of the player (props hiding them turn translucent). */
export function drawProp(ctx, p, player) {
  const art = ART[p.kind];
  const e = sprite(p);
  if (!e) return;
  const s = p.s || 1;
  let alpha = 1;
  if (player && player.y < p.y && player.y > p.y - art.h * s * 0.9 && Math.abs(player.x - p.x) < art.w * s * 0.45) alpha = 0.55;
  p._a = p._a === undefined ? alpha : p._a + (alpha - p._a) * 0.15;
  ctx.globalAlpha = p._a;
  const m = ctx.getTransform();
  ctx.translate(p.x, p.y);
  if (p.tilt) ctx.rotate(p.tilt);
  if (p.flip) ctx.scale(-s, s); else ctx.scale(s, s);
  blit(ctx, e, -art.ax, -art.ay, art.w, art.h);
  ctx.setTransform(m);
  ctx.globalAlpha = 1;
}

/** Bounding height used for culling. */
export function propHeight(p) { const a = ART[p.kind]; return a ? a.h * (p.s || 1) : 60; }
