import { TAU } from '../core/math.js';
import { bake } from './atlas.js';
import { withAlpha } from './glow.js';

// Pre-baked effect shapes (rings, discs, crescents, whirlpools...) so that frequently drawn
// effects become cheap, batchable atlas blits instead of per-frame vector paths.
const cache = new Map();
function cached(key, make) { let e = cache.get(key); if (!e) { e = make(); cache.set(key, e); } return e; }

/** Crisp ring outline, radius 60 in a 128px box. */
export const ringSprite = (color, width = 5) => cached('ring' + color + width, () => bake(128, 128, (g) => {
  g.strokeStyle = color; g.lineWidth = width; g.beginPath(); g.arc(64, 64, 60 - width / 2, 0, TAU); g.stroke();
}));

/** Stylized tactical ground ring (dark comic halo + bright rim + subtle floor glow) for instant character/enemy readability. */
export const groundRingSprite = (color, core = '#ffffff') => cached('gring' + color + core, () => bake(128, 128, (g) => {
  const gr = g.createRadialGradient(64, 64, 24, 64, 64, 60);
  gr.addColorStop(0, withAlpha(color, 0.04));
  gr.addColorStop(0.72, withAlpha(color, 0.16));
  gr.addColorStop(0.92, withAlpha(color, 0.42));
  gr.addColorStop(1, withAlpha(color, 0));
  g.fillStyle = gr; g.beginPath(); g.arc(64, 64, 60, 0, TAU); g.fill();
  // crisp dark outer ink ring for separation on any ground brightness
  g.strokeStyle = 'rgba(8,5,12,0.85)'; g.lineWidth = 10; g.beginPath(); g.arc(64, 64, 54, 0, TAU); g.stroke();
  // vivid coloured ring
  g.strokeStyle = color; g.lineWidth = 5.5; g.beginPath(); g.arc(64, 64, 54, 0, TAU); g.stroke();
  // crisp bright core highlight on the rim
  g.strokeStyle = withAlpha(core, 0.85); g.lineWidth = 2.0; g.beginPath(); g.arc(64, 64, 54, 0, TAU); g.stroke();
}));

/** Soft glowing ring (shockwaves). */
export const softRing = (color) => cached('softring' + color, () => bake(128, 128, (g) => {
  const gr = g.createRadialGradient(64, 64, 34, 64, 64, 63);
  gr.addColorStop(0, withAlpha(color, 0)); gr.addColorStop(0.7, withAlpha(color, 0.9)); gr.addColorStop(0.82, '#ffffff'); gr.addColorStop(1, withAlpha(color, 0));
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
}));

/** Danger telegraph: translucent disc with a bright rim. */
export const telegraphSprite = (color) => cached('tele' + color, () => bake(128, 128, (g) => {
  const gr = g.createRadialGradient(64, 64, 20, 64, 64, 61);
  gr.addColorStop(0, withAlpha(color, 0.06)); gr.addColorStop(0.85, withAlpha(color, 0.2)); gr.addColorStop(1, withAlpha(color, 0.28));
  g.fillStyle = gr; g.beginPath(); g.arc(64, 64, 61, 0, TAU); g.fill();
  g.strokeStyle = withAlpha(color, 0.75); g.lineWidth = 2; g.beginPath(); g.arc(64, 64, 61, 0, TAU); g.stroke();
}));

export const discSprite = (color) => cached('disc' + color, () => bake(128, 128, (g) => {
  g.fillStyle = color; g.beginPath(); g.arc(64, 64, 62, 0, TAU); g.fill();
}));

/** Lava / hazard pool. */
export const poolSprite = (color) => cached('pool' + color, () => bake(128, 128, (g) => {
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, '#ffe08a'); gr.addColorStop(0.4, color); gr.addColorStop(0.85, 'rgba(120,30,10,0.9)'); gr.addColorStop(1, 'rgba(60,10,5,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
}));

/** Aura ring used by the lantern weapons. */
export const auraSprite = (color) => cached('aura' + color, () => bake(128, 128, (g) => {
  const gr = g.createRadialGradient(64, 64, 12, 64, 64, 63);
  gr.addColorStop(0, withAlpha(color, 0)); gr.addColorStop(0.75, withAlpha(color, 0.14)); gr.addColorStop(0.97, withAlpha(color, 0.45)); gr.addColorStop(1, withAlpha(color, 0));
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
}));

/** Swirling whirlpool (rotate when drawing): a dark vortex with streaks of foam. */
export const swirlSprite = (deep) => cached('swirl' + deep, () => bake(160, 160, (g) => {
  const c = 80, r = 78;
  const gr = g.createRadialGradient(c, c, 0, c, c, r);
  gr.addColorStop(0, deep ? 'rgba(4,10,14,0.95)' : 'rgba(8,18,22,0.9)');
  gr.addColorStop(0.5, deep ? 'rgba(16,34,40,0.7)' : 'rgba(22,44,48,0.6)');
  gr.addColorStop(1, 'rgba(40,70,72,0)');
  g.fillStyle = gr; g.beginPath(); g.arc(c, c, r, 0, TAU); g.fill();
  g.lineCap = 'round';
  for (let i = 0; i < 9; i++) {
    const a0 = (i * TAU) / 9 + (i % 3) * 0.2;
    for (let s = 0; s < 18; s++) {
      const t0 = s / 18, t1 = (s + 1) / 18;
      const p = (t) => { const a = a0 + t * 3.6, rr = r * (0.92 - t * 0.82); return [c + Math.cos(a) * rr, c + Math.sin(a) * rr]; };
      const [x0, y0] = p(t0), [x1, y1] = p(t1);
      g.globalAlpha = Math.sin(t1 * Math.PI) * (i % 2 ? 0.5 : 0.32);
      g.strokeStyle = i % 2 ? '#d6e2de' : '#9db4b2';
      g.lineWidth = (deep ? 2.6 : 2) * (1 - t1 * 0.6);
      g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
    }
  }
  g.globalAlpha = 1;
}));

/**
 * Blade smear: arc of `span` rad centred on +x (radius 60 in a 128 px box), drawn as many fine
 * concentric streaks that fade toward the tail and the inner radius, with a thin bright leading
 * edge - reads as a fast steel swing rather than a solid cartoon crescent.
 */
export const crescentSprite = (color, edge, thickness = 0.45, span = 2.5) => cached('cres' + color + edge + thickness + span, () => bake(128, 128, (g) => {
  const c = 64, r = 58, steps = 36, inner = r * (1 - thickness * 0.92), lines = 12;
  g.lineCap = 'round';
  // luminous broad crescent wake
  for (let i = 0; i < steps; i++) {
    const t0 = i / steps, t1 = (i + 1) / steps;
    const a0 = -span / 2 + span * t0, a1 = -span / 2 + span * t1 + 0.015;
    const rr = inner + (r - inner) * (0.45 + 0.45 * t1);
    const lw = (r - inner) * (0.2 + 0.85 * Math.pow(t1, 0.85));
    g.globalAlpha = Math.pow(t1, 1.4) * 0.42;
    g.strokeStyle = color; g.lineWidth = lw;
    g.beginPath(); g.arc(c, c, rr, a0, a1); g.stroke();
  }
  // bright energy motion streaks
  for (let j = 0; j < lines; j++) {
    const f = j / (lines - 1), rr = inner + (r - inner) * f;
    const wgt = 0.35 + 0.65 * Math.pow(f, 1.2);
    const jit = ((j * 7919) % 13) / 13;
    g.strokeStyle = j > lines - 4 ? edge : color; g.lineWidth = (r - inner) / lines + 1.3;
    for (let i = 0; i < steps; i++) {
      const t0 = i / steps, t1 = (i + 1) / steps;
      const a0 = -span / 2 + span * t0, a1 = -span / 2 + span * t1 + 0.015;
      if (t1 < 0.1 + jit * 0.25 * (1 - f)) continue;
      g.globalAlpha = (0.08 + 0.38 * t1 * t1) * wgt;
      g.beginPath(); g.arc(c, c, rr, a0, a1); g.stroke();
    }
  }
  // razor-bright leading arc
  for (let i = 0; i < steps; i++) {
    const t0 = i / steps, t1 = (i + 1) / steps;
    g.globalAlpha = Math.pow(t1, 1.6);
    g.strokeStyle = edge; g.lineWidth = 3.2;
    g.beginPath(); g.arc(c, c, r - 1.5, -span / 2 + span * t0, -span / 2 + span * t1 + 0.015); g.stroke();
  }
  g.globalAlpha = 1; g.strokeStyle = '#ffffff'; g.lineWidth = 2.0;
  g.beginPath(); g.arc(c, c, r - 1.5, span / 2 - 0.85, span / 2); g.stroke();
  g.globalAlpha = 1;
}));

/** Small water glint. */
export const glintSprite = () => cached('glint', () => bake(24, 12, (g) => {
  g.strokeStyle = '#ffffff'; g.lineWidth = 1.8; g.lineCap = 'round';
  g.beginPath(); g.moveTo(2, 3); g.lineTo(14, 3); g.moveTo(9, 9); g.lineTo(21, 9); g.stroke();
}));
