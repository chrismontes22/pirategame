// Sound-effect bank for "Pirate Invasion: Cursed Tides".
//
// Every effect is designed as a small layered synthesis patch, rendered ONCE (several random variants)
// into AudioBuffers with an OfflineAudioContext. At runtime the engine only plays buffers, with
// playbackRate pitch variation, so even a hundred hits a second cost almost nothing.
//
// Impacts are built from layers: a 1-3 ms transient click, a body thump (a sine whose pitch falls,
// roughly 120 Hz -> 50 Hz over ~70 ms), a material texture (wet smack, bone clack, steel ring, stone
// crunch, spectral whoosh) and light tanh saturation on the variant bus for weight.
//
// Def fields: len (s rendered), n (variants), st (stereo), drive (bus saturation), room (send to a
// short body room), vol (runtime gain after loudness normalisation), gap (ms between plays),
// vary (± random pitch), pri (0 spammy, 1 normal, 2 important), wet (runtime reverb send),
// poly (max simultaneous plays of this sound), fn(v, variantIndex).

import { Rig, impulse, offlineCtor, yieldMain, VOWELS, noteMidi, mtof } from './audioKit.js';
import { INST } from './instruments.js';

export const SFX_RATE = 44100;
export const REF_LOUD = 0.25;          // every sound is normalised so its loudest 25 ms has this RMS
const SLOT_TAIL = 0.45;                // silence between rendered slots (room tail)

const N = noteMidi;

/** Voice helper: the Rig, offset to a slot time and routed to the slot bus. */
function makeVoice(R, t0, out) {
  const fix = (o) => Object.assign({}, o, { t: t0 + (o.t || 0), to: o.to || out });
  const v = {
    R, out,
    r: () => R.r(), rr: (a, b) => R.rr(a, b), pick: (a) => R.pick(a),
    tone: (o) => R.tone(fix(o)),
    noise: (o) => R.noise(fix(o)),
    modes: (t, list, o = {}) => R.modes(t0 + t, list, Object.assign({}, o, { to: o.to || out })),
    click: (t, g, hp, o = {}) => R.click(t0 + t, g, hp, Object.assign({}, o, { to: o.to || out })),
    thump: (t, f0, f1, gt, d, g, o = {}) => R.thump(t0 + t, f0, f1, gt, d, g, Object.assign({}, o, { to: o.to || out })),
    formant: (vowel, gain = 1, dry = 0.12) => R.formant(vowel, out, gain, dry),
    inst: (name, t, m, dur, vel, o = {}) => INST[name](R, o.to || out, t0 + t, m, dur, vel, o),
    /** Rising-pitch sine blip: an air bubble / water droplet. */
    bubble: (t, f, d, g, o = {}) => R.tone({ t: t0 + t, f, f2: f * (o.rise ?? 1.8), gt: d, a: 0.002, d, g, to: o.to || out, pan: o.pan }),
    /** Band-passed noise grain (crunch, debris, crackle). */
    grain: (t, f, d, g, q = 2, o = {}) => R.noise({ t: t0 + t, c: o.c || 'white', a: 0.0008, d, g, bp: [f, null, q], to: o.to || out, pan: o.pan }),
    /** Small metal disc (coin) strike. */
    coin: (t, f, g, o = {}) => {
      R.click(t0 + t, g * 0.25, 5000, { to: o.to || out, pan: o.pan });
      return R.modes(t0 + t, [[f, 0.3, 1], [f * 2.32, 0.2, 0.55], [f * 3.87, 0.13, 0.35], [f * 5.21, 0.09, 0.2], [f * 6.9, 0.06, 0.12]], { g, to: o.to || out, pan: o.pan });
    },
    /** Dry bone / wood clack. */
    clack: (t, f, g, o = {}) => {
      R.noise({ t: t0 + t, d: 0.008, g: g * 0.5, hp: [2500], to: o.to || out, pan: o.pan });
      return R.modes(t0 + t, [[f, 0.035, 1], [f * 1.83, 0.025, 0.55], [f * 2.91, 0.016, 0.3]], { g, to: o.to || out, pan: o.pan });
    },
  };
  return v;
}

// ═══════════════════════════════════════════════════════════════════════════
// Sound table
// ═══════════════════════════════════════════════════════════════════════════

export const SFX = {
  // ── Combat impacts (dopamine-tuned: tight sub-punch + crisp tactile crunch + harmonic hit-confirm) ──
  hitFlesh: { len: 0.32, n: 4, drive: 2.6, room: 0.12, vol: 0.56, gap: 26, vary: 0.05, pri: 0, poly: 6, fn: (v) => {
    v.click(0, 0.95, 2800);
    v.thump(0, v.rr(148, 172), v.rr(48, 58), 0.068, 0.13, 1.15, { h2: 0.28 });                         // meaty chest punch
    v.noise({ c: 'pink', a: 0.0008, d: 0.075, g: 0.85, lp: [v.rr(3400, 4400), 420, 2.2, 0.055] });     // crisp wet smack
    v.noise({ t: 0.002, a: 0.001, d: 0.045, g: 0.42, bp: [v.rr(1600, 2300), 750, 2.4, 0.04] });        // snappy slash bite
    v.tone({ type: 'triangle', f: v.rr(280, 340), f2: 145, gt: 0.035, a: 0.001, d: 0.045, g: 0.36 });  // tactile knock
    // subtle bright harmonic hit-confirm tick that rewards the brain
    const cf = v.rr(1450, 1750);
    v.modes(0.002, [[cf, 0.032, 1], [cf * 1.5, 0.022, 0.55]], { g: 0.16 });
    for (let i = 0; i < 3; i++) v.grain(v.rr(0.006, 0.038), v.rr(1800, 3800), v.rr(0.008, 0.018), v.rr(0.08, 0.16), 4);
  } },
  hitBone: { len: 0.28, n: 4, drive: 2.0, room: 0.12, vol: 0.56, gap: 26, vary: 0.06, pri: 0, poly: 6, fn: (v) => {
    v.click(0, 1.0, 3600);
    const f = v.rr(980, 1280);
    v.clack(0, f, 0.72);
    v.modes(0, [[f * 2.5, 0.022, 0.65], [f * 3.9, 0.014, 0.42]], { g: 0.48 });                         // crisp skull-snap pop
    v.noise({ a: 0.0006, d: 0.032, g: 0.56, bp: [3800, 1900, 1.3, 0.03] });                            // sharp bone crack
    v.thump(0, v.rr(175, 210), 68, 0.05, 0.09, 0.75, { h2: 0.22 });                                    // punchy body behind snap
    v.clack(v.rr(0.01, 0.018), f * v.rr(1.22, 1.45), 0.32);                                            // crisp rebound clack
  } },
  hitMetal: { len: 0.6, n: 4, drive: 1.8, room: 0.18, vol: 0.54, gap: 30, vary: 0.05, pri: 0, poly: 5, fn: (v) => {
    v.click(0, 1.0, 3600);
    const b = v.rr(560, 680), tw = 1 + v.rr(0.003, 0.006);
    v.modes(0, [[b, 0.34, 0.55], [b * tw, 0.3, 0.35], [b * 2.71, 0.24, 0.5], [b * 4.13, 0.16, 0.4],
      [b * 5.84, 0.11, 0.28], [b * 7.3, 0.08, 0.18]], { g: 0.45 });
    v.noise({ a: 0.0006, d: 0.038, g: 0.62, bp: [4800, 2600, 1.1, 0.038] });                           // bright steel spark clank
    v.thump(0, 165, 58, 0.055, 0.11, 0.88, { h2: 0.2 });
  } },
  hitEthereal: { len: 0.52, n: 3, drive: 1.5, room: 0.28, vol: 0.50, gap: 30, vary: 0.06, pri: 0, poly: 5, wet: 0.28, fn: (v) => {
    v.click(0, 0.7, 4000);
    v.thump(0, 130, 48, 0.075, 0.15, 0.88, { h2: 0.15 });
    v.noise({ c: 'pink', a: 0.008, d: 0.24, g: 0.62, bp: [v.rr(2400, 3200), 520, 2.2, 0.2] });         // spectral slice
    const f = v.rr(820, 980);
    v.modes(0, [[f, 0.18, 0.8], [f * 1.5, 0.14, 0.55], [f * 2.0, 0.1, 0.35]], { g: 0.28 });            // bright emerald chime-pop
  } },
  hitStone: { len: 0.38, n: 4, drive: 2.2, room: 0.14, vol: 0.54, gap: 28, vary: 0.06, pri: 0, poly: 6, fn: (v) => {
    v.click(0, 1.0, 2200);
    v.thump(0, v.rr(125, 148), 42, 0.07, 0.14, 1.05, { h2: 0.25 });
    for (let i = 0; i < 10; i++) v.grain(i * 0.005 + v.rr(0, 0.004), v.rr(1500, 4400), v.rr(0.008, 0.02), v.rr(0.28, 0.52) * (1 - i / 12), 2.0);
    v.noise({ c: 'brown', a: 0.001, d: 0.15, g: 0.8, lp: [1100, 220, 1, 0.11] });
    v.modes(0, [[v.rr(780, 940), 0.035, 1], [v.rr(1650, 1950), 0.025, 0.6]], { g: 0.32 });
  } },
  hitCrit: { len: 0.85, n: 3, st: true, drive: 3.0, room: 0.24, vol: 0.88, gap: 36, vary: 0.03, pri: 1, poly: 5, wet: 0.18, fn: (v) => {
    // 1. razor-sharp transient crack + steel shing
    v.click(0, 1.15, 4200);
    v.noise({ a: 0.0004, d: 0.014, g: 1.0, hp: [3000] });
    v.noise({ t: 0.002, a: 0.001, d: 0.055, g: 0.68, bp: [3400, 1400, 1.3, 0.05] });
    // 2. massive double-layered bass punch & sub-drop
    v.thump(0, 195, 52, 0.075, 0.17, 1.15, { h2: 0.3 });
    v.thump(0, 88, 30, 0.18, 0.42, 1.1, { h2: 0.2 });
    v.noise({ c: 'pink', a: 0.001, d: 0.12, g: 0.72, lp: [3800, 340, 2, 0.1] });
    // 3. ADDICTIVE DOPAMINE GOLDEN CHIME (bright major-fifth bell harmonic shimmer!)
    const root = mtof(N('A5')) * v.rr(0.99, 1.01);
    v.modes(0.003, [[root, 0.38, 0.85], [root * 1.5, 0.32, 0.72], [root * 2.0, 0.24, 0.55], [root * 3.0, 0.15, 0.35]], { g: 0.36, pan: -0.22 });
    v.modes(0.018, [[root * 1.5, 0.32, 0.7], [root * 2.0, 0.28, 0.6], [root * 3.0, 0.18, 0.38]], { g: 0.28, pan: 0.22 });
  } },

  // ── Kills (snappy pop + cascading debris + rewarding confirm) ─────────────
  killFlesh: { len: 0.62, n: 4, drive: 2.4, room: 0.18, vol: 0.55, gap: 22, vary: 0.06, pri: 0, poly: 5, fn: (v) => {
    v.click(0, 0.9, 2800);
    v.thump(0, v.rr(135, 160), 38, 0.11, 0.22, 1.15, { h2: 0.25 });
    v.noise({ c: 'pink', a: 0.001, d: 0.16, g: 0.88, lp: [3800, 300, 2.8, 0.13] });                    // juicy pop-splat
    v.noise({ t: v.rr(0.018, 0.03), c: 'pink', a: 0.001, d: 0.11, g: 0.52, lp: [2600, 340, 2.6, 0.09] });
    // satisfying crisp pop-confirm harmonic
    const pf = v.rr(520, 620);
    v.tone({ f: pf, f2: pf * 1.45, gt: 0.055, a: 0.001, d: 0.07, g: 0.22 });
    for (let i = 0; i < 6; i++) v.grain(v.rr(0.03, 0.24), v.rr(1400, 3200), v.rr(0.01, 0.026), v.rr(0.08, 0.18), 4, { c: 'pink' });
    v.noise({ t: 0.02, c: 'brown', a: 0.004, d: 0.24, g: 0.52, lp: [580, null, 0.7] });
  } },
  killBone: { len: 0.95, n: 4, st: true, drive: 1.8, room: 0.16, vol: 0.58, gap: 25, vary: 0.05, pri: 0, poly: 5, fn: (v) => {
    v.click(0, 1.0, 3600);
    v.thump(0, 195, 58, 0.06, 0.14, 0.85, { h2: 0.2 });
    v.noise({ a: 0.0006, d: 0.055, g: 0.75, bp: [3400, 1400, 1.1, 0.05] });                            // crisp skull shatter!
    v.clack(0, v.rr(950, 1180), 0.78);
    v.clack(0.004, v.rr(1650, 2150), 0.58);
    let t = 0.022;
    const n = 16 + Math.floor(v.rr(0, 7));
    for (let i = 0; i < n; i++) {                                                                      // bright cascading bone clatter!
      t += v.rr(0.009, 0.042) * (1 + i * 0.055);
      v.clack(t, v.rr(780, 3100), 0.62 * Math.exp(-i / 7.5) + 0.05, { pan: v.rr(-0.65, 0.65) });
    }
    v.noise({ t: 0.025, c: 'pink', a: 0.008, d: 0.28, g: 0.16, bp: [2400, 1000, 1, 0.28] });
  } },
  killEthereal: { len: 1.1, n: 3, st: true, drive: 1.4, room: 0.3, vol: 0.54, gap: 28, vary: 0.05, pri: 0, poly: 4, wet: 0.42, fn: (v) => {
    v.click(0, 0.75, 4200);
    v.thump(0, 120, 42, 0.1, 0.22, 0.82);
    v.noise({ c: 'pink', a: 0.015, d: 0.65, g: 0.55, bp: [420, 4200, 2.8, 0.55] });
    const b = v.rr(700, 820);
    [[1, -0.45], [1.5, 0.45], [2.0, 0]].forEach(([k, pan], j) =>
      v.modes(0.01 + j * 0.02, [[b * k, 0.45, 0.7], [b * k * 2, 0.25, 0.3]], { g: 0.2, pan }));        // glistening spirit pop
  } },
  killStone: { len: 0.95, n: 3, st: true, drive: 2.2, room: 0.18, vol: 0.56, gap: 28, vary: 0.05, pri: 0, poly: 4, fn: (v) => {
    v.click(0, 1.05, 2000);
    v.thump(0, 118, 34, 0.12, 0.28, 1.15, { h2: 0.25 });
    v.noise({ a: 0.0006, d: 0.035, g: 0.85, bp: [2600, 1000, 1.2, 0.035] });
    v.noise({ c: 'brown', a: 0.002, d: 0.42, g: 0.85, lp: [1800, 160, 1, 0.3] });
    for (let i = 0; i < 22; i++) {
      const t = 0.018 + Math.pow(v.r(), 1.5) * 0.55, k = 1 - t / 0.65;
      v.grain(t, v.rr(650, 3200), v.rr(0.01, 0.038), v.rr(0.16, 0.42) * k, 2, { pan: v.rr(-0.65, 0.65) });
      if (i % 4 === 0) v.modes(t, [[v.rr(340, 740), 0.045, 1]], { g: 0.3 * k, pan: v.rr(-0.55, 0.55) });
    }
  } },
  eliteDie: { len: 1.5, n: 2, st: true, drive: 2.5, room: 0.28, vol: 1.45, gap: 60, vary: 0.04, pri: 1, wet: 0.22, fn: (v) => {
    v.click(0, 1.1, 2400);
    v.noise({ a: 0.0005, d: 0.018, g: 0.95, hp: [2400] });
    v.thump(0, 145, 36, 0.14, 0.28, 1.15, { h2: 0.25 });
    v.thump(0, 76, 25, 0.32, 0.75, 1.1, { h2: 0.15 });                                                 // cinematic bass drop
    v.noise({ c: 'pink', a: 0.001, d: 0.26, g: 0.85, lp: [4000, 240, 2.2, 0.2] });
    v.noise({ c: 'brown', a: 0.004, d: 0.9, g: 0.8, lp: [760, 90, 0.8, 0.7], pan: -0.35 });
    v.noise({ c: 'brown', a: 0.004, d: 0.85, g: 0.68, lp: [700, 90, 0.8, 0.7], pan: 0.35 });
    // triumphant brass & bell jackpot hit on elite takedown!
    ['D4', 'A4', 'D5'].forEach((n, i) => v.inst('bell', 0.02 + i * 0.035, N(n), 0, 0.48, { len: 1.2, pan: -0.3 + i * 0.3 }));
    for (let i = 0; i < 6; i++) v.coin(0.06 + i * 0.04, v.rr(2200, 3200), 0.22, { pan: v.rr(-0.6, 0.6) });
  } },
  bossDie: { len: 3.4, n: 1, st: true, drive: 2.4, room: 0.3, vol: 2.0, gap: 500, pri: 2, wet: 0.45, fn: (v) => {
    const blast = (t, k, pan) => {
      v.click(t, k, 1500, { pan });
      v.noise({ t, a: 0.0005, d: 0.02, g: 0.8 * k, hp: [1800], pan });
      v.thump(t, 95, 26, 0.35, 0.9, k, { h2: 0.15, pan });
      v.noise({ t, a: 0.002, d: 0.9, g: 0.8 * k, lp: [4500, 160, 0.8, 0.8], pan });
    };
    blast(0, 1, 0); blast(0.24, 0.85, -0.4); blast(0.52, 0.8, 0.4); blast(0.95, 0.9, 0);
    v.noise({ c: 'brown', a: 0.01, d: 3.0, g: 1, lp: [900, 60, 0.8, 2.4], pan: -0.4 });
    v.noise({ c: 'brown', a: 0.01, d: 2.9, g: 0.9, lp: [850, 60, 0.8, 2.4], pan: 0.4 });
    v.tone({ type: 'sawtooth', det: [-12, 0, 14], f: 110, f2: 40, gt: 2.4, a: 0.05, d: 2.6, g: 0.06, lp: [1400, 120, 1, 2.2], spread: 0.6 });  // dying groan
    for (let i = 0; i < 28; i++) v.grain(v.rr(0.05, 2.2), v.rr(700, 4500), v.rr(0.01, 0.04), v.rr(0.08, 0.25), 2.5, { pan: v.rr(-0.8, 0.8) });
  } },

  // ── Explosions & heavy weapons ──────────────────────────────────────────
  explosion: { len: 1.5, n: 3, st: true, drive: 2.6, room: 0.2, vol: 1.27, gap: 50, vary: 0.07, pri: 1, wet: 0.2, fn: (v) => {
    v.click(0, 1, 1500);
    v.noise({ a: 0.0005, d: 0.02, g: 0.9, hp: [1600] });                                               // crack
    v.thump(0, v.rr(100, 120), 30, 0.25, 0.55, 1.0, { h2: 0.2 });                                      // sub punch
    v.noise({ a: 0.002, d: 0.7, g: 0.9, lp: [5200, 180, 0.8, 0.6] });                                  // blast
    v.noise({ c: 'brown', a: 0.01, d: 1.2, g: 0.85, lp: [700, 90, 0.8, 1.0], pan: -0.35 });          // rumble
    v.noise({ c: 'brown', a: 0.01, d: 1.1, g: 0.75, lp: [650, 90, 0.8, 1.0], pan: 0.35 });
    for (let i = 0; i < 10; i++) v.grain(v.rr(0.05, 0.6), v.rr(2500, 6000), v.rr(0.004, 0.015), v.rr(0.05, 0.16), 1.5, { pan: v.rr(-0.7, 0.7) });
  } },
  bigExplosion: { len: 2.5, n: 2, st: true, drive: 2.8, room: 0.25, vol: 2, gap: 90, vary: 0.05, pri: 1, wet: 0.32, fn: (v) => {
    v.click(0, 1, 1200);
    v.noise({ a: 0.0005, d: 0.025, g: 1, hp: [1400] });
    v.thump(0, 95, 24, 0.4, 0.9, 1.0, { h2: 0.2 });
    v.noise({ a: 0.003, d: 1.1, g: 1, lp: [5000, 140, 0.8, 1.0] });
    v.thump(0.12, 70, 24, 0.35, 0.8, 0.75, { h2: 0.1 });                                               // second boom
    v.noise({ t: 0.12, a: 0.003, d: 1.0, g: 0.6, lp: [2600, 140, 0.8, 0.9] });
    v.noise({ c: 'brown', a: 0.02, d: 2.1, g: 1, lp: [800, 60, 0.8, 1.8], pan: -0.4 });
    v.noise({ c: 'brown', a: 0.02, d: 2.0, g: 0.9, lp: [750, 60, 0.8, 1.8], pan: 0.4 });
    for (let i = 0; i < 18; i++) v.grain(v.rr(0.04, 1.2), v.rr(1500, 6000), v.rr(0.004, 0.025), v.rr(0.05, 0.18), 1.5, { pan: v.rr(-0.8, 0.8) });
  } },
  cannon: { len: 1.4, n: 3, st: true, drive: 2.6, room: 0.25, vol: 1.52, gap: 70, vary: 0.05, pri: 1, wet: 0.25, fn: (v) => {
    v.click(0, 1, 1200);
    v.noise({ a: 0.0005, d: 0.012, g: 0.85, hp: [2000] });                                             // muzzle crack
    v.thump(0, v.rr(85, 98), 27, 0.2, 0.6, 1, { h2: 0.2 });
    v.thump(0, 185, 60, 0.04, 0.09, 0.5, { h2: 0 });                                                   // punch
    v.noise({ c: 'pink', a: 0.001, d: 0.55, g: 0.85, lp: [2800, 120, 0.9, 0.42] });                    // blast
    v.noise({ t: 0.02, c: 'brown', a: 0.01, d: 1.05, g: 0.6, lp: [420, 70, 0.8, 0.9], pan: -0.3 });
    v.noise({ t: 0.03, c: 'brown', a: 0.01, d: 1.0, g: 0.5, lp: [400, 70, 0.8, 0.9], pan: 0.3 });
  } },
  pistol: { len: 0.6, n: 4, drive: 2.0, room: 0.25, vol: 0.31, gap: 40, vary: 0.05, pri: 0, poly: 5, wet: 0.12, fn: (v) => {
    v.modes(0, [[v.rr(2400, 2800), 0.008, 1], [v.rr(4200, 4600), 0.006, 0.6]], { g: 0.2 });           // flint snap
    const s = v.rr(0.008, 0.014);
    v.click(s, 1, 2000);
    v.noise({ t: s, a: 0.0005, d: 0.018, g: 1, hp: [1500] });                                          // crack
    v.noise({ t: s, c: 'pink', a: 0.001, d: 0.16, g: 0.6, bp: [1050, 380, 0.8, 0.12] });               // body
    v.thump(s, 165, 55, 0.05, 0.1, 0.6);
    v.noise({ t: s + 0.01, c: 'pink', a: 0.005, d: 0.36, g: 0.2, lp: [1200, 300, 0.7, 0.3] });        // smoke tail
  } },

  // ── Blades & throws ─────────────────────────────────────────────────────
  slash: { len: 0.36, n: 4, room: 0.1, vol: 0.36, gap: 36, vary: 0.06, pri: 0, poly: 4, fn: (v) => {
    v.noise({ c: 'pink', a: v.rr(0.03, 0.045), d: 0.12, g: 0.9, bp: [v.rr(650, 900), v.rr(3600, 4600), 1.5, 0.055] });
    v.noise({ a: 0.03, d: 0.08, g: 0.24, hp: [5200] });
    v.modes(0.032, [[v.rr(3200, 3500), 0.16, 1], [v.rr(4900, 5200), 0.11, 0.75], [v.rr(6600, 7000), 0.07, 0.55]], { g: 0.12, a: 0.008 });   // bright steel shing!
  } },
  slashSwing: { len: 0.36, n: 4, room: 0.08, vol: 0.38, gap: 36, vary: 0.07, pri: 0, poly: 4, fn: (v) => {
    v.noise({ c: 'pink', a: v.rr(0.035, 0.05), d: 0.13, g: 0.95, bp: [v.rr(420, 560), v.rr(2400, 3200), 1.4, 0.06, 800, 0.1] });
    v.noise({ c: 'pink', a: 0.035, d: 0.09, g: 0.45, lp: [480, null, 0.7] });
    v.modes(0.028, [[v.rr(2800, 3200), 0.14, 0.9], [v.rr(4400, 4900), 0.1, 0.6]], { g: 0.1, a: 0.006 });  // crisp swashbuckling blade ring
  } },
  throw: { len: 0.32, n: 4, vol: 0.11, gap: 40, vary: 0.08, pri: 0, poly: 4, fn: (v) => {
    v.noise({ c: 'pink', a: 0.03, d: 0.12, g: 0.8, bp: [600, 1900, 1.6, 0.08], trem: [v.rr(18, 26), 0.6] });   // spinning flutter
  } },
  whoosh: { len: 0.6, n: 3, st: true, vol: 0.19, gap: 80, vary: 0.06, pri: 1, fn: (v) => {
    const p = v.rr(-0.5, 0.5);
    v.noise({ c: 'pink', a: 0.14, d: 0.32, g: 0.9, bp: [250, 1800, 1.4, 0.18, 500, 0.3], pan: p });
    v.noise({ a: 0.12, d: 0.2, g: 0.15, hp: [4000], pan: -p });
  } },

  // ── Elemental weapons ───────────────────────────────────────────────────
  thunder: { len: 2.8, n: 2, st: true, drive: 1.8, room: 0.2, vol: 0.94, gap: 90, vary: 0.05, pri: 1, wet: 0.45, fn: (v) => {
    for (let i = 0; i < 9; i++) v.noise({ t: v.rr(0, 0.16), a: 0.0005, d: v.rr(0.02, 0.07), g: v.rr(0.35, 0.6), hp: [v.rr(1500, 4500)], pan: v.rr(-0.6, 0.6) });
    v.click(0, 1, 1000);
    v.noise({ a: 0.001, d: 0.3, g: 0.6, bp: [2400, 500, 0.7, 0.25] });
    v.noise({ t: 0.04, c: 'brown', a: 0.06, d: 2.2, g: 1, lp: [520, 70, 0.7, 1.8], pan: -0.35, trem: [v.rr(3, 5), 0.35] });
    v.noise({ t: 0.06, c: 'brown', a: 0.06, d: 2.1, g: 0.9, lp: [480, 70, 0.7, 1.8], pan: 0.35, trem: [v.rr(2.5, 4), 0.35] });
    v.thump(0.04, 62, 28, 0.6, 1.3, 0.7, { h2: 0 });
  } },
  zap: { len: 0.35, n: 4, drive: 2.5, vol: 0.11, gap: 40, vary: 0.08, pri: 0, poly: 4, fn: (v) => {
    for (let i = 0; i < 14; i++) v.noise({ t: Math.pow(v.r(), 1.4) * 0.14, a: 0.0004, d: v.rr(0.002, 0.008), g: v.rr(0.3, 0.8), hp: [v.rr(2000, 5000)] });   // arc crackle
    v.tone({ type: 'sawtooth', f: v.rr(100, 130), a: 0.002, d: 0.14, g: 0.35, bp: [1500, 700, 1.2, 0.12], trem: [v.rr(50, 70), 0.6], tremType: 'square' });
    v.noise({ a: 0.002, d: 0.16, g: 0.22, hp: [4000], trem: [60, 0.5] });                              // sizzle
  } },
  pulse: { len: 0.7, n: 3, drive: 1.4, room: 0.2, vol: 0.42, gap: 60, vary: 0.04, pri: 0, poly: 3, fn: (v) => {
    v.tone({ f: 55, a: 0.03, h: 0.06, d: 0.35, g: 0.8 });
    v.tone({ type: 'sawtooth', f: 110, det: [-10, 10], a: 0.02, h: 0.06, d: 0.3, g: 0.12, lp: [1800, 260, 1.5, 0.3], trem: [14, 0.5] });
    v.tone({ f: 340, f2: 150, gt: 0.3, a: 0.01, d: 0.3, g: 0.12, vib: [9, 60, 0, 0.05] });             // watery throb
    v.noise({ c: 'pink', a: 0.01, d: 0.25, g: 0.25, lp: [900, 300, 2, 0.25] });
  } },
  fire: { len: 0.65, n: 3, drive: 1.6, room: 0.12, vol: 0.37, gap: 60, vary: 0.06, pri: 0, poly: 3, fn: (v) => {
    v.noise({ c: 'pink', a: 0.05, d: 0.45, g: 0.85, lp: [250, 2600, 1.1, 0.1, 600, 0.35] });           // whoomph
    v.tone({ f: 85, f2: 45, gt: 0.25, a: 0.02, d: 0.25, g: 0.5 });
    for (let i = 0; i < 9; i++) v.noise({ t: v.rr(0.05, 0.5), a: 0.0004, d: v.rr(0.002, 0.006), g: v.rr(0.15, 0.4), hp: [v.rr(1500, 4000)] });   // crackle
  } },
  chain: { len: 0.45, n: 4, drive: 1.2, room: 0.12, vol: 0.13, gap: 60, vary: 0.05, pri: 0, poly: 3, fn: (v) => {
    v.click(0, 0.6, 2500);
    v.modes(0, [[v.rr(800, 1100), 0.12, 1], [v.rr(2100, 2500), 0.08, 0.6], [v.rr(3300, 3800), 0.05, 0.4]], { g: 0.25 });   // heavy link clank
    let t = 0;
    for (let i = 0; i < 8; i++) {
      t += v.rr(0.012, 0.035);
      const f = v.rr(1800, 3600);
      v.modes(t, [[f, 0.05, 1], [f * 2.1, 0.035, 0.5], [f * 3.4, 0.02, 0.3]], { g: 0.18 * (1 - i / 10) });
      v.noise({ t, a: 0.0005, d: 0.006, g: 0.2, hp: [4000] });
    }
  } },
  freeze: { len: 1.2, n: 2, st: true, room: 0.2, vol: 0.23, gap: 100, vary: 0.04, pri: 1, wet: 0.45, fn: (v) => {
    v.click(0, 0.9, 2500);
    v.noise({ a: 0.0008, d: 0.035, g: 0.8, bp: [3500, 1800, 1.5, 0.03] });                              // ice crack
    for (let i = 0; i < 5; i++) v.noise({ t: v.rr(0.01, 0.12), a: 0.0005, d: 0.01, g: 0.4, hp: [3000], pan: v.rr(-0.5, 0.5) });
    for (let i = 0; i < 11; i++) { const f = v.rr(2400, 5200); v.modes(v.rr(0.02, 0.45), [[f, 0.4, 1], [f * 2.76, 0.2, 0.3]], { g: 0.07, pan: v.rr(-0.7, 0.7) }); }
    v.noise({ a: 0.05, d: 0.7, g: 0.12, hp: [6000, 9000, 0.7, 0.5] });                                 // frost hiss
    v.thump(0, 200, 120, 0.05, 0.3, 0.35);
  } },
  ghost: { len: 1.5, n: 2, st: true, room: 0.3, vol: 0.26, gap: 120, vary: 0.05, pri: 1, wet: 0.55, fn: (v) => {
    const f = v.rr(320, 380), form = v.formant(VOWELS.oo, 1.4);
    v.tone({ type: 'sawtooth', f, f2: f * 0.68, gt: 1.1, det: [-9, 8], spread: 0.4, a: 0.25, h: 0.25, d: 0.8, g: 0.3, vib: [5.5, 32, 0.1, 0.3], to: form });
    v.noise({ c: 'pink', a: 0.3, d: 0.8, g: 0.18, bp: [1200, 2400, 4, 0.9], pan: v.rr(-0.5, 0.5) });   // whisper
  } },
  splash: { len: 0.85, n: 4, room: 0.1, vol: 0.19, gap: 50, vary: 0.06, pri: 0, poly: 3, wet: 0.18, fn: (v) => {
    v.noise({ a: 0.004, d: 0.32, g: 0.6, bp: [v.rr(1800, 2600), 500, 0.9, 0.25] });                     // spray
    v.noise({ c: 'pink', a: 0.002, d: 0.18, g: 0.6, lp: [1300, 250, 1.5, 0.15] });                     // body
    v.thump(0, 230, 110, 0.05, 0.08, 0.3, { h2: 0 });                                                   // plunk
    for (let i = 0; i < 7; i++) v.bubble(v.rr(0.03, 0.38), v.rr(500, 1800), v.rr(0.02, 0.06), v.rr(0.05, 0.12));
  } },
  splashBig: { len: 1.9, n: 3, st: true, room: 0.15, vol: 0.43, gap: 90, vary: 0.05, pri: 1, wet: 0.28, fn: (v) => {
    v.thump(0, 125, 44, 0.12, 0.26, 0.85);                                                              // whump
    v.noise({ c: 'pink', a: 0.003, d: 0.26, g: 0.8, lp: [950, 150, 1, 0.22] });
    v.noise({ a: 0.01, d: 1.0, g: 0.5, bp: [1500, 600, 0.7, 0.8], pan: -0.35 });                       // spray wash
    v.noise({ a: 0.015, d: 1.05, g: 0.45, bp: [1700, 650, 0.7, 0.8], pan: 0.35 });
    v.noise({ t: 0.2, a: 0.2, d: 0.9, g: 0.22, hp: [3000], pan: v.rr(-0.3, 0.3) });                   // falling droplets
    for (let i = 0; i < 20; i++) v.bubble(v.rr(0.05, 1.3), v.rr(400, 2000), v.rr(0.02, 0.07), v.rr(0.04, 0.11), { pan: v.rr(-0.7, 0.7) });
  } },
  wade: { len: 0.45, n: 6, vol: 0.08, gap: 90, vary: 0.08, pri: 0, poly: 2, fn: (v) => {
    v.noise({ c: 'pink', a: v.rr(0.03, 0.06), d: v.rr(0.18, 0.28), g: 0.7, lp: [v.rr(450, 650), v.rr(1300, 1900), 1.3, 0.06, 420, 0.2] });   // slosh
    v.noise({ a: 0.02, d: 0.14, g: 0.08, bp: [v.rr(2500, 3500), null, 1.5] });                         // trickle
    for (let i = 0; i < 3; i++) v.bubble(v.rr(0.03, 0.2), v.rr(500, 1300), v.rr(0.02, 0.05), v.rr(0.03, 0.07));
  } },

  // ── Creatures ───────────────────────────────────────────────────────────
  squawk: { len: 0.5, n: 3, drive: 1.6, vol: 0.24, gap: 120, vary: 0.06, pri: 0, fn: (v) => {
    const f = v.rr(850, 960);
    v.tone({ type: 'sawtooth', f, f2: f * 1.5, gt: 0.05, f3: f * 1.15, gt2: 0.05, a: 0.006, h: 0.04, d: 0.08, g: 0.4, bp: [2100, 1600, 2.5, 0.1], trem: [v.rr(40, 55), 0.55] });
    v.tone({ t: 0.13, type: 'sawtooth', f: f * 1.5, f2: f * 0.85, gt: 0.12, a: 0.006, h: 0.05, d: 0.1, g: 0.34, bp: [1900, 1400, 2.5, 0.15], trem: [v.rr(40, 55), 0.55] });
    v.noise({ a: 0.005, h: 0.03, d: 0.06, g: 0.1, bp: [3000, null, 2] });
    v.noise({ t: 0.13, a: 0.005, h: 0.03, d: 0.08, g: 0.08, bp: [2800, null, 2] });
  } },
  bossRoar: { len: 2.6, n: 1, st: true, drive: 2.6, room: 0.25, vol: 1.43, gap: 1000, pri: 2, wet: 0.4, fn: (v) => {
    const form = v.formant([[520, 4, 1], [920, 5, 0.7], [2000, 6, 0.35], [2900, 8, 0.15]], 1.6, 0.25);
    v.tone({ type: 'sawtooth', det: [-22, -6, 9, 24], spread: 0.5, f: 68, f2: 96, gt: 0.35, f3: 50, gt2: 1.6, a: 0.25, h: 0.55, d: 1.1, g: 0.5,
      trem: [31, 0.45], vib: [6, 25, 0.3, 0.5], to: form });
    v.tone({ f: 46, f2: 30, gt: 1.8, a: 0.2, h: 0.5, d: 1.0, g: 0.6 });                                // sub
    v.noise({ c: 'pink', a: 0.25, h: 0.5, d: 1.0, g: 0.35, bp: [700, 400, 1.4, 1.6], trem: [31, 0.4] }); // breath
    v.noise({ a: 0.3, h: 0.4, d: 0.8, g: 0.12, bp: [1600, 1100, 3, 1.4], trem: [29, 0.5] });           // throat rasp
  } },

  // ── Pickups (sparkling crystal arpeggio & gleaming doubloon cascades) ────
  gem: { len: 0.38, n: 3, room: 0.12, vol: 0.48, gap: 18, pri: 0, poly: 7, wet: 0.16, fn: (v) => {
    const f = mtof(N('D5')) * v.rr(0.998, 1.002);
    v.modes(0, [[f, 0.28, 1], [f * 2.0, 0.16, 0.42], [f * 3.0, 0.1, 0.22], [f * 4.0, 0.06, 0.12]], { g: 0.62, a: 0.0015 });
    v.noise({ a: 0.0004, d: 0.006, g: 0.2, hp: [6500] });                                              // bright crystal sparkle
  } },
  gold: { len: 0.65, n: 4, st: true, room: 0.14, vol: 0.54, gap: 36, vary: 0.03, pri: 0, poly: 4, wet: 0.14, fn: (v) => {
    const f1 = v.rr(2250, 2550), f2 = f1 * v.rr(1.18, 1.28), f3 = f2 * 1.25;
    v.coin(0, f1, 0.44, { pan: -0.2 });
    v.coin(v.rr(0.035, 0.055), f2, 0.42, { pan: 0.2 });
    v.coin(v.rr(0.075, 0.1), f3, 0.32, { pan: 0 });                                                    // joyful cha-ching cascade!
    v.noise({ c: 'pink', a: 0.001, d: 0.04, g: 0.12, lp: [1100] });
  } },
  coin: { len: 0.42, n: 4, room: 0.12, vol: 0.28, gap: 50, vary: 0.05, pri: 0, poly: 3, fn: (v) => {
    v.coin(0, v.rr(2300, 2800), 0.5);
  } },
  heal: { len: 1.6, n: 1, st: true, room: 0.2, vol: 0.47, gap: 150, pri: 1, wet: 0.4, fn: (v) => {
    ['D4', 'F#4', 'A4', 'D5', 'F#5'].forEach((n, i) => v.inst('harp', i * 0.07, N(n), 0.6, 0.8, { pan: -0.4 + i * 0.2, d: 1.3 }));
    const form = v.formant(VOWELS.ah, 1.2);
    ['D4', 'A4', 'F#5'].forEach((n) => v.inst('choir', 0.05, N(n), 0.5, 0.55, { a: 0.25, rel: 0.7, to: form }));
    v.noise({ a: 0.2, d: 0.8, g: 0.05, hp: [6500] });
  } },
  magnet: { len: 1.1, n: 1, room: 0.15, vol: 0.29, gap: 300, pri: 1, wet: 0.2, fn: (v) => {
    v.tone({ type: 'sawtooth', det: [-8, 8], f: 70, f2: 140, gt: 0.6, a: 0.3, h: 0.25, d: 0.25, g: 0.25, lp: [200, 2400, 1.5, 0.6] });  // hum swelling
    v.tone({ f: 600, f2: 1800, gt: 0.6, det: [0, 7], a: 0.4, h: 0.1, d: 0.3, g: 0.06, trem: [18, 0.4] });  // rising ring
    v.noise({ c: 'pink', a: 0.4, h: 0.15, d: 0.25, g: 0.3, bp: [400, 3000, 2, 0.6] });
    v.click(0.72, 0.6, 1500);
    v.modes(0.72, [[620, 0.3, 1], [1550, 0.2, 0.5], [2700, 0.12, 0.3]], { g: 0.3 });                  // lodestone clank
  } },
  dash: { len: 0.36, n: 4, vol: 0.36, gap: 75, vary: 0.05, pri: 1, fn: (v) => {
    v.click(0, 0.45, 3200);
    v.thump(0, 150, 70, 0.045, 0.08, 0.42, { h2: 0 });
    v.noise({ c: 'pink', a: 0.025, d: 0.16, g: 0.95, bp: [520, 3200, 1.3, 0.09] });
    v.modes(0.01, [[1320, 0.12, 0.5], [1980, 0.09, 0.35]], { g: 0.16 });                               // spectral breeze chime
  } },
  ability: { len: 1.5, n: 2, st: true, drive: 2.2, room: 0.2, vol: 1.5, gap: 150, pri: 1, wet: 0.35, fn: (v) => {
    v.noise({ c: 'pink', a: 0.22, ax: true, d: 0.04, g: 0.6, bp: [300, 4000, 2, 0.22] });              // riser
    v.tone({ type: 'sawtooth', det: [-12, 12], spread: 0.5, f: 140, f2: 900, gt: 0.24, a: 0.22, d: 0.05, g: 0.12, lp: [400, 4500, 1, 0.24] });
    v.click(0.24, 1, 1500);
    v.thump(0.24, 125, 32, 0.3, 0.6, 1, { h2: 0.2 });
    v.noise({ t: 0.24, a: 0.002, d: 0.55, g: 0.8, lp: [3500, 180, 0.8, 0.5] });
    v.noise({ t: 0.24, c: 'brown', a: 0.01, d: 0.9, g: 0.6, lp: [700, 90, 0.8, 0.8] });
    ['D2', 'A2', 'D3'].forEach((n) => v.inst('brass', 0.24, N(n), 0.25, 0.95, { a: 0.012, rel: 0.5, g: 1.6, scoop: -20 }));   // power stab
  } },
  playerHurt: { len: 0.5, n: 4, drive: 2.3, room: 0.12, vol: 1.03, gap: 120, vary: 0.04, pri: 2, fn: (v) => {
    v.click(0, 0.9, 2000);
    v.thump(0, v.rr(140, 160), 54, 0.07, 0.17, 1.0);
    v.noise({ c: 'pink', a: 0.001, d: 0.1, g: 0.7, lp: [2900, 380, 2.5, 0.08] });                     // smack
    const f = v.rr(108, 128), form = v.formant(VOWELS.uh, 1.4, 0.2);
    v.tone({ t: 0.012, type: 'sawtooth', det: [-6, 6], f, f2: f * 0.78, gt: 0.16, a: 0.012, h: 0.04, d: 0.13, g: 0.45, trem: [v.rr(28, 36), 0.35], to: form });  // grunt
    v.noise({ t: 0.012, a: 0.01, d: 0.12, g: 0.1, bp: [1300, 900, 2, 0.1] });                         // breath
  } },
  playerDie: { len: 2.8, n: 1, st: true, drive: 1.8, room: 0.25, vol: 1.94, gap: 1000, pri: 2, wet: 0.5, fn: (v) => {
    v.click(0, 1, 1500);
    v.thump(0, 120, 34, 0.15, 0.4, 1);                                                                 // body hits the ground
    v.noise({ c: 'pink', a: 0.001, d: 0.2, g: 0.7, lp: [2000, 200, 1.5, 0.15] });
    [['A3', 'F3'], ['E3', 'C3'], ['C3', 'A2']].forEach(([a, b], i) =>                                 // dark falling strings
      v.tone({ t: 0.08, type: 'sawtooth', det: [-8, 0, 7], spread: 0.6, f: mtof(N(a)), f2: mtof(N(b)), gt: 1.8, a: 0.15, h: 0.6, d: 1.6, g: 0.07, lp: [1600, 300, 0.7, 2], vib: [5, 10, 0.2] }));
    v.noise({ c: 'brown', a: 0.05, d: 2.2, g: 0.8, lp: [420, 80, 0.7, 2] });
    v.tone({ t: 0.08, f: 62, f2: 34, gt: 1.4, a: 0.02, d: 1.6, g: 0.7 });
  } },
  levelUp: { len: 2.0, n: 1, st: true, drive: 1.3, room: 0.2, vol: 0.72, gap: 150, pri: 2, wet: 0.35, fn: (v) => {
    v.thump(0, 130, 38, 0.18, 0.42, 0.95, { h2: 0.2 });                                                // punchy celebratory boom
    v.inst('timpani', 0, N('D2'), 0, 0.85);
    ['D5', 'F#5', 'A5', 'D6', 'E6', 'F#6', 'A6', 'D7'].forEach((n, i) => v.inst('celesta', i * 0.045, N(n), 0.35, 0.95, { pan: -0.55 + i * 0.16, len: 1.4 }));
    ['D4', 'A4', 'D5', 'F#5'].forEach((n) => v.inst('brass', 0.08, N(n), 0.5, 0.85, { a: 0.03, rel: 0.55, g: 1.2 }));
    const form = v.formant(VOWELS.ah, 1.2);
    ['A4', 'D5'].forEach((n) => v.inst('choir', 0.1, N(n), 0.55, 0.55, { a: 0.16, rel: 0.7, to: form }));
    v.noise({ t: 0.2, a: 0.06, d: 0.7, g: 0.07, hp: [7000] });
  } },
  chestOpen: { len: 2.0, n: 1, st: true, room: 0.22, vol: 0.4, gap: 400, pri: 2, wet: 0.5, fn: (v) => {
    v.tone({ type: 'sawtooth', f: 72, f2: 118, gt: 0.32, a: 0.03, d: 0.34, g: 0.45, bp: [1100, 700, 5, 0.32], trem: [26, 0.85] });  // creaking hinge
    v.noise({ a: 0.02, d: 0.3, g: 0.15, bp: [500, 900, 6, 0.3] });
    v.click(0.34, 0.7, 800);
    v.modes(0.34, [[175, 0.12, 1], [410, 0.08, 0.6], [760, 0.05, 0.3]], { g: 0.4 });                  // lid thunk
    ['A4', 'C#5', 'E5', 'A5'].forEach((n, i) => v.inst('celesta', 0.42 + i * 0.05, N(n), 0.3, 0.7, { pan: -0.3 + i * 0.2 }));
    ['A3', 'E4', 'C#5'].forEach((n) => v.inst('glass', 0.38, N(n), 0.6, 0.9, { a: 0.3, rel: 0.8 }));
    for (let i = 0; i < 5; i++) v.coin(0.42 + v.rr(0, 0.25), v.rr(2000, 2800), 0.12, { pan: v.rr(-0.5, 0.5) });
    v.noise({ t: 0.4, a: 0.4, d: 0.6, g: 0.05, hp: [6000, 9000, 0.7, 0.8] });
  } },
  chestItem: { len: 1.4, n: 1, room: 0.15, vol: 0.41, gap: 80, pri: 2, wet: 0.4, fn: (v) => {
    v.inst('bell', 0, N('E6'), 0, 0.7, { len: 1.1 });
    v.inst('bell', 0.09, N('B6'), 0, 0.6, { len: 1.2 });
    v.noise({ a: 0.002, d: 0.3, g: 0.03, hp: [8000] });
  } },
  evolve: { len: 2.6, n: 1, st: true, drive: 1.4, room: 0.2, vol: 0.75, gap: 500, pri: 2, wet: 0.5, fn: (v) => {
    v.noise({ c: 'pink', a: 0.3, ax: true, d: 0.05, g: 0.5, bp: [300, 5000, 2, 0.3] });
    v.tone({ type: 'sawtooth', det: [-10, 10], spread: 0.5, f: 110, f2: 440, gt: 0.3, a: 0.3, d: 0.1, g: 0.08, lp: [400, 3000, 1, 0.3] });
    v.click(0.3, 0.9, 1500);
    v.thump(0.3, 110, 34, 0.25, 0.6, 0.9);
    v.inst('crash', 0.3, 0, 0, 0.6, { d: 1.8 });
    ['D3', 'A3', 'D4', 'F#4', 'A4'].forEach((n) => v.inst('brass', 0.3, N(n), 0.9, 0.85, { a: 0.04, rel: 0.6, g: 1.2 }));
    const form = v.formant(VOWELS.ah, 1.2);
    ['D4', 'A4', 'D5', 'F#5'].forEach((n) => v.inst('choir', 0.32, N(n), 1.0, 0.6, { a: 0.2, rel: 0.8, to: form }));
    ['A5', 'D6', 'F#6', 'A6', 'D7'].forEach((n, i) => v.inst('celesta', 0.36 + i * 0.07, N(n), 0.3, 0.6, { pan: -0.4 + i * 0.2 }));
    v.inst('timpani', 0.3, N('D2'), 0, 0.9);
  } },
  shrine: { len: 2.8, n: 1, st: true, room: 0.25, vol: 0.45, gap: 400, pri: 2, wet: 0.65, fn: (v) => {
    const form = v.formant(VOWELS.ah, 1.2);
    ['A3', 'E4', 'A4', 'C#5'].forEach((n) => v.inst('choir', 0, N(n), 1.2, 0.6, { a: 0.5, rel: 1.0, to: form }));
    ['E5', 'A5', 'C#6'].forEach((n) => v.inst('glass', 0.1, N(n), 1.0, 0.8, { a: 0.6, rel: 1.2 }));
    ['A5', 'E6'].forEach((n, i) => v.inst('bell', 0.05 + i * 0.12, N(n), 0, 0.4, { len: 2, pan: i ? 0.4 : -0.4 }));
    v.noise({ a: 0.5, d: 1.2, g: 0.04, hp: [5000, 9000, 0.7, 1] });
  } },
  dig: { len: 0.4, n: 4, drive: 1.5, vol: 0.57, gap: 80, vary: 0.06, pri: 1, fn: (v) => {
    for (let i = 0; i < 10; i++) v.grain(i * 0.006 + v.rr(0, 0.005), v.rr(1500, 3500), v.rr(0.006, 0.016), v.rr(0.2, 0.4) * (1 - i / 12), 2);   // sand crunch
    v.thump(0.01, 140, 70, 0.08, 0.12, 0.7);
    v.noise({ t: 0.02, c: 'pink', a: 0.002, d: 0.12, g: 0.5, bp: [2000, 800, 1.2, 0.1] });            // scrape
  } },
  combo: { len: 0.9, n: 1, st: true, drive: 1.4, room: 0.18, vol: 0.54, gap: 60, pri: 1, wet: 0.22, fn: (v) => {
    const f = mtof(N('A5'));
    v.click(0, 0.85, 3400);
    v.thump(0, 140, 52, 0.08, 0.18, 0.75);
    v.modes(0, [[f, 0.55, 1], [f * 1.5, 0.45, 0.7], [f * 2.0, 0.35, 0.5], [f * 3.0, 0.2, 0.3]], { g: 0.42, pan: -0.2 });
    v.modes(0.06, [[f * 1.5, 0.55, 0.9], [f * 2.0, 0.45, 0.65]], { g: 0.38, pan: 0.2 });
    v.inst('frame', 0, 0, 0, 0.85);
  } },
  heartbeat: { len: 0.6, n: 2, drive: 1.3, vol: 0.46, gap: 250, pri: 2, fn: (v) => {
    v.thump(0, 64, 42, 0.06, 0.15, 1, { h2: 0.2 });                                                    // lub
    v.noise({ c: 'pink', a: 0.002, d: 0.08, g: 0.35, lp: [320, null, 0.8] });
    v.thump(0.17, 56, 38, 0.06, 0.13, 0.7, { h2: 0.2 });                                               // dub
    v.noise({ t: 0.17, c: 'pink', a: 0.002, d: 0.07, g: 0.25, lp: [300, null, 0.8] });
  } },

  // ── Alerts ──────────────────────────────────────────────────────────────
  warning: { len: 1.6, n: 1, st: true, drive: 1.3, room: 0.2, vol: 0.48, gap: 700, pri: 2, wet: 0.28, fn: (v) => {
    for (const t of [0, 0.55]) {                                                                       // war horn, two blasts
      ['D3', 'A3', 'D4'].forEach((n) => v.inst('brass', t, N(n), 0.34, 1, { a: 0.05, rel: 0.25, g: 1.3, scoop: -60 }));
      v.inst('taiko', t, 0, 0, 0.9);
    }
  } },

  // ── UI ──────────────────────────────────────────────────────────────────
  uiHover: { len: 0.06, n: 3, vol: 0.06, gap: 30, vary: 0.02, pri: 2, fn: (v) => {
    v.modes(0, [[v.rr(1900, 2100), 0.012, 1], [v.rr(3300, 3500), 0.008, 0.5]], { g: 0.4 });
    v.click(0, 0.15, 4000);
  } },
  uiClick: { len: 0.12, n: 3, vol: 0.18, gap: 30, pri: 2, fn: (v) => {
    v.click(0, 0.4, 3000);
    v.modes(0, [[v.rr(780, 820), 0.03, 1], [v.rr(1450, 1550), 0.022, 0.7], [v.rr(2350, 2450), 0.016, 0.4]], { g: 0.5 });   // wood knock
    v.modes(0.002, [[v.rr(5000, 5400), 0.012, 1]], { g: 0.1 });                                                             // brass tick
  } },
  uiBack: { len: 0.14, n: 3, vol: 0.19, gap: 30, pri: 2, fn: (v) => {
    v.click(0, 0.3, 2000);
    v.modes(0, [[v.rr(500, 540), 0.035, 1], [v.rr(980, 1040), 0.024, 0.6], [v.rr(1650, 1750), 0.015, 0.3]], { g: 0.55 });
    v.thump(0, 180, 110, 0.03, 0.05, 0.3, { h2: 0 });
  } },
  uiDeny: { len: 0.35, n: 2, vol: 0.38, gap: 120, pri: 2, fn: (v) => {
    for (const t of [0, 0.11]) {
      v.modes(t, [[v.rr(290, 310), 0.05, 1], [610, 0.03, 0.4]], { g: 0.5 });                           // dull thunk
      v.tone({ t, type: 'sawtooth', f: 98, a: 0.003, d: 0.08, g: 0.12, lp: [600, null, 0.7] });
    }
  } },
  purchase: { len: 1.1, n: 2, st: true, room: 0.15, vol: 0.29, gap: 80, pri: 2, wet: 0.3, fn: (v) => {
    for (let i = 0; i < 7; i++) v.coin(i * 0.035 + v.rr(0, 0.02), v.rr(1900, 2800), 0.26 * (1 - i / 10), { pan: v.rr(-0.5, 0.5) });
    v.inst('bell', 0.18, N('D6'), 0, 0.45, { len: 1 });
    v.inst('bell', 0.27, N('A6'), 0, 0.4, { len: 1 });
  } },
  achievement: { len: 2.0, n: 1, st: true, room: 0.2, vol: 0.68, gap: 600, pri: 2, wet: 0.35, fn: (v) => {
    v.inst('bell', 0, N('D5'), 0, 0.6, { len: 1.8 });
    v.inst('bell', 0.12, N('A5'), 0, 0.5, { len: 1.6 });
    ['D3', 'A3', 'D4', 'F#4'].forEach((n) => v.inst('brass', 0.1, N(n), 0.9, 0.7, { a: 0.12, rel: 0.6 }));
    v.inst('timpani', 0.1, N('D2'), 0, 0.7);
  } },
  victory: { len: 3.4, n: 1, st: true, drive: 1.2, room: 0.2, vol: 0.94, gap: 2000, pri: 2, wet: 0.4, fn: (v) => {
    const lead = [['D4', 0, 0.16], ['F#4', 0.18, 0.16], ['A4', 0.36, 0.16], ['D5', 0.54, 0.34], ['B4', 0.9, 0.11], ['C#5', 1.02, 0.11], ['D5', 1.14, 1.0]];
    for (const [n, t, len] of lead) { v.inst('brass', t, N(n), len, 1, { a: 0.03, g: 1.3 }); v.inst('brass', t, N(n) - 12, len, 0.8, { a: 0.03 }); }
    const chords = [[['D3', 'A3', 'F#4'], 0, 0.85], [['G3', 'B3', 'D4'], 0.9, 0.22], [['D3', 'A3', 'D4', 'F#4'], 1.14, 1.2]];
    for (const [ns, t, len] of chords) for (const n of ns) v.inst('strings', t, N(n), len, 0.9, { a: 0.05, rel: 0.8 });
    for (const t of [0, 0.54, 1.14]) v.inst('timpani', t, N('D2'), 0, 0.9);
    v.inst('crash', 1.14, 0, 0, 0.7);
  } },
  gameOver: { len: 3.6, n: 1, st: true, room: 0.22, vol: 0.95, gap: 2000, pri: 2, wet: 0.5, fn: (v) => {
    const mel = [['A3', 0, 0.38], ['G3', 0.42, 0.38], ['F3', 0.84, 0.38], ['E3', 1.26, 0.3], ['D3', 1.6, 1.5]];
    for (const [n, t, len] of mel) v.inst('strings', t, N(n), len, 0.9, { a: 0.08, rel: 0.6, g: 1.4, pan: 0.2 });
    const pads = [[['D2', 'A2', 'F3'], 0, 0.8], [['Bb1', 'F2', 'D3'], 0.84, 0.4], [['A1', 'E2', 'C#3'], 1.26, 0.32], [['D2', 'A2', 'D3'], 1.6, 1.4]];
    for (const [ns, t, len] of pads) for (const n of ns) v.inst('strings', t, N(n), len, 0.7, { a: 0.15, rel: 0.9 });
    v.inst('bell', 0, N('D3'), 0, 0.5, { len: 3 });
    v.inst('bell', 1.6, N('D3'), 0, 0.45, { len: 2 });
  } },
};

export const SFX_ALIASES = { hit: 'hitFlesh', enemyDie: 'killFlesh', bomb: 'bigExplosion', click: 'uiClick', hover: 'uiHover' };

/** Render order: what the player hears first is ready first. */
export const SFX_PRIORITY = ['uiHover', 'uiClick', 'uiBack', 'uiDeny', 'hitFlesh', 'hitBone', 'hitMetal', 'hitEthereal', 'hitStone', 'hitCrit',
  'killFlesh', 'killBone', 'killEthereal', 'killStone', 'gem', 'gold', 'pistol', 'slash', 'slashSwing', 'throw', 'wade', 'playerHurt', 'dash'];

// ═══════════════════════════════════════════════════════════════════════════
// Offline renderer
// ═══════════════════════════════════════════════════════════════════════════

function loudness(d, rate) {
  const win = Math.max(64, Math.floor(rate * 0.025)), hop = win >> 1;
  let best = 0, peak = 0;
  for (let i = 0; i < d.length; i++) { const a = Math.abs(d[i]); if (a > peak) peak = a; }
  for (let s = 0; s + win <= d.length; s += hop) {
    let e = 0;
    for (let i = s; i < s + win; i++) e += d[i] * d[i];
    if (e > best) best = e;
  }
  if (d.length < win) { let e = 0; for (let i = 0; i < d.length; i++) e += d[i] * d[i]; best = e * win / Math.max(1, d.length); }
  return { loud: Math.sqrt(best / win), peak };
}

/** Render all variants of one sound in its own small offline context. */
async function renderOne(OAC, name, rate, seed, shared, errors) {
  const def = SFX[name], n = def.n || 1, chans = def.st ? 2 : 1;
  const slotLen = def.len + SLOT_TAIL, total = Math.ceil((n * slotLen + 0.02) * rate);
  const ctx = new OAC(2, total, rate);
  const R = new Rig(ctx, seed).shareNoise(shared.rig);
  if (!shared.rig) shared.rig = R;
  if (!shared.room || shared.room.sampleRate !== rate) shared.room = impulse(ctx, { seconds: 0.32, pre: 0.002, bright: 0.5, dark: 0.12, early: 6, gain: 0.5, rng: () => R.r() });
  let room = null;
  if (def.room) {
    room = ctx.createConvolver();
    room.normalize = false;
    room.buffer = shared.room;
    room.connect(ctx.destination);
  }
  // one chain for all variants (they are laid out one after another in time):
  // layers -> bus -> [saturation] -> out -> destination (+ send to the short body room)
  const bus = R.gain(1), out = R.gain(1, ctx.destination);
  if (def.drive) {
    const pre = R.gain(0.6), sh = R.shaper(def.drive), post = R.gain(1 / 0.6, out);
    bus.connect(pre); pre.connect(sh); sh.connect(post);
  } else bus.connect(out);
  if (room) out.connect(R.gain(def.room, room));
  for (let i = 0; i < n; i++) {
    try { def.fn(makeVoice(R, 0.01 + i * slotLen, bus), i); } catch (err) { errors.push(name + ': ' + (err && err.message || err)); }
  }
  const rendered = await ctx.startRendering();
  const L = rendered.getChannelData(0), Rr = rendered.getChannelData(1);
  const bufs = [], louds = [];
  for (let i = 0; i < n; i++) {
    const a = Math.floor((0.01 + i * slotLen) * rate), len = Math.min(total - a, Math.ceil((def.len + SLOT_TAIL * 0.8) * rate));
    const data = [];
    if (chans === 2) data.push(L.slice(a, a + len), Rr.slice(a, a + len));
    else { const m = new Float32Array(len); for (let j = 0; j < len; j++) m[j] = 0.5 * (L[a + j] + Rr[a + j]); data.push(m); }
    let peak = 0;
    for (const d of data) for (let j = 0; j < len; j++) { const x = Math.abs(d[j]); if (x > peak) peak = x; }
    // trim trailing silence, short fade out
    let end = len;
    const floor = Math.max(1e-6, peak * 1e-3);
    outer: while (end > 64) { for (const d of data) if (Math.abs(d[end - 1]) > floor) break outer; end--; }
    end = Math.min(len, end + 32);
    const fade = Math.min(end, Math.floor(rate * 0.004));
    for (const d of data) for (let j = 0; j < fade; j++) d[end - 1 - j] *= j / fade;
    const trimmed = data.map((d) => d.subarray(0, end));
    let mono = trimmed[0];
    if (chans === 2) { mono = new Float32Array(end); for (let j = 0; j < end; j++) mono[j] = 0.5 * (trimmed[0][j] + trimmed[1][j]); }
    louds.push(loudness(mono, rate));
    bufs.push(trimmed);
  }
  const mean = louds.reduce((acc, x) => acc + x.loud, 0) / Math.max(1, louds.length);
  const buffers = [];
  let peakAll = 0;
  bufs.forEach((trimmed, i) => {
    const k = (REF_LOUD / Math.max(1e-6, mean)) * Math.sqrt(mean / Math.max(1e-6, louds[i].loud));   // pull variants halfway together
    const b = ctx.createBuffer(chans, trimmed[0].length, rate);
    trimmed.forEach((d, c) => {
      for (let j = 0; j < d.length; j++) d[j] *= k;
      if (b.copyToChannel) b.copyToChannel(d, c); else b.getChannelData(c).set(d);
    });
    peakAll = Math.max(peakAll, louds[i].peak * k);
    buffers.push(b);
  });
  return { buffers, loud: mean, peak: peakAll };
}

/**
 * Render the named sounds (all variants). Each sound gets its own small OfflineAudioContext (so no
 * node outlives its sound); a few render concurrently. onSound(name, entry) is called as each finishes.
 * Returns Map name -> { buffers: AudioBuffer[], loud, peak }. Errors are pushed to opts.errors.
 */
export async function renderSfx(names, opts = {}) {
  const OAC = offlineCtor();
  const result = new Map();
  if (!OAC) return result;
  const rate = opts.sampleRate || SFX_RATE, errors = opts.errors || [];
  const queue = names.filter((n) => SFX[n]), shared = {};
  let seed = opts.seed || 7;
  const worker = async () => {
    while (queue.length) {
      const name = queue.shift();
      try {
        const entry = await renderOne(OAC, name, rate, seed++, shared, errors);
        result.set(name, entry);
        if (opts.onSound) opts.onSound(name, entry);
      } catch (err) { errors.push(name + ': ' + (err && err.message || err)); }
      await yieldMain();
    }
  };
  await Promise.all(Array.from({ length: opts.concurrency || 3 }, worker));
  return result;
}
