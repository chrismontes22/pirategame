// Orchestral and folk instrument voices shared by the music renderer and the sound effects.
//
// Every voice has the same signature: (rig, destination, time, midi, durationS, velocity 0..1, opts)
// and returns the time it falls silent. Percussion ignores midi (or uses it as a tuning) and duration.
// Levels are roughly matched so velocity 1 gives similar loudness across instruments.

import { mtof, clamp } from './audioKit.js';

const regPan = (m, w = 0.5) => clamp((62 - m) / 36, -w, w);   // orchestra seating: high voices left, low right

export const INST = {
  /** Bowed string section, sustained: detuned saws, slow bowed attack, delayed vibrato. */
  strings(R, to, t, m, dur, vel, o = {}) {
    const f = mtof(m), n = o.n ?? 3, w = o.width ?? 7, det = [];
    for (let i = 0; i < n; i++) det.push((i - (n - 1) / 2) * w + R.rr(-2.5, 2.5));
    const cut = Math.min(o.cut ?? 7000, f * (2.4 + 3.4 * vel) + 500 * vel);
    const a = o.a ?? 0.28;
    return R.tone({ t, f, type: 'sawtooth', det, g: 0.075 * vel * (o.g ?? 1), a, ac: true, dur, rel: o.rel ?? 0.55,
      lp: [cut * 0.45, cut, 0.5, a * 1.2], vib: o.vib === 0 ? null : [5.2, o.vib ?? 9, o.vibDelay ?? 0.25, 0.4],
      pan: o.pan ?? regPan(m), to });
  },

  /** Short, accented strings (celli / basses ostinato): fast attack, filter closes after the bite. */
  marcato(R, to, t, m, dur, vel, o = {}) {
    const f = mtof(m), len = Math.max(0.05, dur * (o.legato ?? 0.8));
    R.tone({ t, f, type: 'sawtooth', det: [-6 + R.rr(-2, 2), R.rr(-1, 1), 6 + R.rr(-2, 2)], g: 0.085 * vel * (o.g ?? 1),
      a: o.a ?? 0.01, dur: len, s: o.s ?? 0.5, dk: 0.1, rel: o.rel ?? 0.1,
      lp: [Math.min(8000, f * (5 + 7 * vel)), Math.min(4500, f * (2 + 2 * vel)), 0.9, 0.12], pan: o.pan ?? regPan(m, 0.45), to });
    if (o.sub) R.tone({ t, f, a: 0.008, dur: len, rel: 0.12, g: 0.06 * vel * o.sub, to });
    return t + len + 0.15;
  },

  /** Pizzicato. */
  pizz(R, to, t, m, dur, vel, o = {}) {
    const f = mtof(m), pan = o.pan ?? regPan(m, 0.4);
    R.tone({ t, f, type: 'triangle', g: 0.14 * vel, a: 0.002, d: o.d ?? 0.5, to, pan });
    return R.tone({ t, f, type: 'sawtooth', g: 0.05 * vel, a: 0.002, d: 0.2, lp: [f * 8, f * 1.4, 1.2, 0.09], to, pan });
  },

  /** Brass (horns / trombones): pitch scoop, filter that brightens with the attack and with velocity. */
  brass(R, to, t, m, dur, vel, o = {}) {
    const f = mtof(m), a = o.a ?? 0.06;
    const peak = Math.min(6500, f * (2 + 6 * vel)), sus = Math.min(4200, f * (1.6 + 3.4 * vel));
    return R.tone({ t, f, type: 'sawtooth', det: [-5 + R.rr(-2, 2), 1, 6 + R.rr(-2, 2)], g: 0.07 * vel * (o.g ?? 1), a, dur,
      s: o.s ?? 0.78, dk: 0.25, rel: o.rel ?? 0.22, lp: [f * 1.1, peak, 1.1, a + 0.03, sus, 0.35],
      scoop: o.scoop ?? -35, scoopT: 0.07, vib: o.vib === 0 ? null : [5, o.vib ?? 6, 0.35, 0.4], pan: o.pan ?? 0.1, to });
  },

  /** Wordless choir voice (route into a formant bank for the vowel). */
  choir(R, to, t, m, dur, vel, o = {}) {
    const f = mtof(m);
    return R.tone({ t, f, type: 'sawtooth', det: [-11 + R.rr(-3, 3), R.rr(-3, 3), 10 + R.rr(-3, 3)], spread: o.spread ?? 0.3,
      g: 0.11 * vel * (o.g ?? 1), a: o.a ?? 0.45, ac: true, dur, rel: o.rel ?? 0.9, lp: [Math.min(6000, f * 9), null, 0.5],
      vib: [5.4, o.vib ?? 14, 0.2, 0.6], pan: o.pan ?? 0, to });
  },

  /** Folk fiddle: two saws, crisp lively bow attack, rich vibrato, slides from previous note. */
  fiddle(R, to, t, m, dur, vel, o = {}) {
    const f = mtof(m), from = o.from ? mtof(o.from) : 0;
    return R.tone({ t, f: from || f, f2: from ? f : 0, gt: 0.032, type: 'sawtooth', det: [-5, 5], g: 0.095 * vel * (o.g ?? 1),
      a: o.a ?? 0.018, dur, s: 0.84, dk: 0.2, rel: o.rel ?? 0.1,
      lp: [Math.min(10000, f * 9), Math.min(7500, f * 6.5), 0.9, 0.06], vib: [6.2, o.vib ?? 14, o.vibDelay ?? 0.12, 0.18],
      pan: o.pan ?? -0.15, to });
  },

  /** Pirate concertina / squeezebox: lively detuned reeds with warm woody bite — unmistakable shanty energy! */
  concertina(R, to, t, m, dur, vel, o = {}) {
    const f = mtof(m);
    R.tone({ t, f, type: 'sawtooth', det: [-12, 0, 12], g: 0.062 * vel * (o.g ?? 1),
      a: o.a ?? 0.014, dur, s: 0.85, dk: 0.12, rel: o.rel ?? 0.09,
      lp: [Math.min(7200, f * 7.5), Math.min(4800, f * 5), 1.1, 0.07],
      bp: [1550, null, 0.85], pan: o.pan ?? 0.22, to });
    return R.tone({ t, f: f * 2, type: 'triangle', det: [-6, 6], g: 0.035 * vel * (o.g ?? 1),
      a: 0.012, dur, s: 0.75, rel: o.rel ?? 0.08, pan: o.pan ?? 0.22, to });
  },

  /** Plucked folk lute / bouzouki: snappy driving chords and swashbuckling off-beat strums. */
  lute(R, to, t, m, dur, vel, o = {}) {
    const f = mtof(m), pan = o.pan ?? regPan(m, 0.38);
    R.click(t, 0.06 * vel, 3800, { to, pan });
    R.tone({ t, f, type: 'sawtooth', det: [-3, 3], g: 0.085 * vel * (o.g ?? 1), a: 0.002, d: o.d ?? 0.36,
      lp: [Math.min(7800, f * 10), Math.min(1800, f * 2.2), 1.1, 0.14], to, pan });
    return R.tone({ t, f: f * 2, type: 'triangle', g: 0.045 * vel * (o.g ?? 1), a: 0.002, d: 0.2, to, pan });
  },

  /** Tight ship-deck marching snare & crew clap: crisp crack so pirate grooves slap! */
  snare(R, to, t, m, dur, vel, o = {}) {
    const pan = o.pan ?? 0.08;
    R.click(t, 0.42 * vel, 2600, { to, pan });
    R.thump(t, 210, 125, 0.03, 0.095, 0.58 * vel, { to, h2: 0.15, pan });
    return R.noise({ t, c: 'white', a: 0.0008, d: 0.15, g: 0.42 * vel, bp: [3200, 1800, 0.9, 0.12], to, pan });
  },

  /** Hurdy-gurdy drone string: nasal saw drone. */
  drone(R, to, t, m, dur, vel, o = {}) {
    const f = mtof(m);
    return R.tone({ t, f, type: 'sawtooth', det: [-3, 3], g: 0.05 * vel * (o.g ?? 1), a: o.a ?? 0.5, ac: true, dur, rel: o.rel ?? 0.8,
      lp: [Math.min(4000, f * 8), null, 0.7], bp: [o.nasal ?? 1400, null, 0.9], pan: o.pan ?? 0.2, to });
  },

  /** Hurdy-gurdy 'trompette' buzz: rhythmic rattling burst on the drone pitch. */
  buzz(R, to, t, m, dur, vel, o = {}) {
    const f = mtof(m);
    return R.tone({ t, f, type: 'sawtooth', g: 0.05 * vel, a: 0.006, d: Math.max(0.06, dur), bp: [1900, null, 1.6],
      trem: [R.rr(36, 44), 0.75], tremType: 'square', pan: o.pan ?? 0.2, to });
  },

  /** Big bronze bell (minor-third bell partials, long ring). */
  bell(R, to, t, m, dur, vel, o = {}) {
    const f = mtof(m), L = o.len ?? 4;
    R.noise({ t, c: 'white', d: 0.02, g: 0.05 * vel, bp: [f * 3, null, 2], to, pan: o.pan });
    return R.modes(t, [[f * 0.5, L * 1.1, 0.5], [f, L, 1], [f * 1.19, L * 0.7, 0.45], [f * 1.5, L * 0.55, 0.3], [f * 2.0, L * 0.45, 0.4],
      [f * 2.52, L * 0.3, 0.2], [f * 3.0, L * 0.22, 0.14], [f * 4.07, L * 0.15, 0.08]], { g: 0.1 * vel * (o.g ?? 1), a: 0.002, to, pan: o.pan });
  },

  /** Celesta / music box tine. */
  celesta(R, to, t, m, dur, vel, o = {}) {
    const f = mtof(m);
    return R.modes(t, [[f, o.len ?? 1.8, 1], [f * 2, 0.5, 0.22], [f * 3.98, 0.18, 0.1], [f * 6.1, 0.07, 0.05]], { g: 0.14 * vel * (o.g ?? 1), a: 0.003, to, pan: o.pan });
  },

  /** Bowed glass / glass harmonica: pure, slowly swelling, gently beating. */
  glass(R, to, t, m, dur, vel, o = {}) {
    const f = mtof(m), a = o.a ?? 0.9;
    R.tone({ t, f, type: 'sine', det: [0, R.rr(3, 5)], g: 0.05 * vel * (o.g ?? 1), a, ac: true, dur, rel: o.rel ?? 1.6, trem: [R.rr(3, 4.5), 0.12], pan: o.pan, to });
    return R.tone({ t, f: f * 2, type: 'sine', g: 0.01 * vel * (o.g ?? 1), a: a * 1.3, ac: true, dur, rel: 1.2, pan: o.pan, to });
  },

  /** Plucked lyre / harp. */
  harp(R, to, t, m, dur, vel, o = {}) {
    const f = mtof(m);
    R.tone({ t, f, type: 'triangle', g: 0.12 * vel * (o.g ?? 1), a: 0.002, d: o.d ?? 1.6, to, pan: o.pan });
    return R.tone({ t, f, type: 'sawtooth', g: 0.035 * vel * (o.g ?? 1), a: 0.002, d: 0.35, lp: [f * 6, f * 1.2, 0.9, 0.3], to, pan: o.pan });
  },

  // ── Percussion ────────────────────────────────────────────────────────────

  /** Taiko / war drum. o.pitch scales the tuning, o.size the ring. */
  taiko(R, to, t, m, dur, vel, o = {}) {
    const p = o.pitch ?? 1, size = o.size ?? 1, pan = o.pan;
    R.thump(t, 95 * p, 47 * p, 0.2, 0.85 * size, 0.95 * vel, { to, h2: 0.3, pan });
    R.tone({ t, f: 160 * p, f2: 110 * p, gt: 0.07, type: 'triangle', a: 0.001, d: 0.2, g: 0.22 * vel, to, pan });
    R.noise({ t, c: 'pink', a: 0.001, d: 0.06, g: 0.5 * vel, lp: [1600 * p, 500, 0.8, 0.05], to, pan });
    return R.noise({ t, c: 'brown', a: 0.002, d: 0.5 * size, g: 0.3 * vel, lp: [260, 110, 0.7, 0.3], to, pan });
  },

  /** Frame drum / bodhran. */
  frame(R, to, t, m, dur, vel, o = {}) {
    const p = o.pitch ?? 1, pan = o.pan;
    R.thump(t, 150 * p, 92 * p, 0.05, 0.26, 0.6 * vel, { to, h2: 0.35, pan });
    return R.noise({ t, c: 'pink', a: 0.001, d: 0.05, g: 0.4 * vel, bp: [1400 * p, 800, 0.9, 0.04], to, pan });
  },

  /** Rim / edge tap of a frame drum (the jig's off-beats). */
  rim(R, to, t, m, dur, vel, o = {}) {
    R.thump(t, 260, 200, 0.03, 0.06, 0.25 * vel, { to, h2: 0, pan: o.pan });
    return R.noise({ t, c: 'white', a: 0.001, d: 0.035, g: 0.3 * vel, bp: [2800, 2000, 1.2, 0.03], to, pan: o.pan });
  },

  /** Deep tom. */
  tom(R, to, t, m, dur, vel, o = {}) {
    const p = o.pitch ?? 1;
    R.thump(t, 125 * p, 72 * p, 0.12, 0.45, 0.7 * vel, { to, pan: o.pan });
    return R.noise({ t, c: 'pink', a: 0.001, d: 0.04, g: 0.3 * vel, lp: [1700, 600, 0.8, 0.03], to, pan: o.pan });
  },

  /** Timpani on a pitch (midi). */
  timpani(R, to, t, m, dur, vel, o = {}) {
    const f = mtof(m);
    R.modes(t, [[f, 1.8, 1], [f * 1.505, 1.2, 0.45], [f * 1.99, 0.85, 0.28], [f * 2.44, 0.55, 0.14], [f * 2.9, 0.35, 0.07]],
      { g: 0.42 * vel, a: 0.004, bend: 1.025, to, pan: o.pan });
    return R.noise({ t, c: 'pink', a: 0.001, d: 0.05, g: 0.2 * vel, lp: [900, 300, 0.7, 0.04], to, pan: o.pan });
  },

  /** Crash cymbal. */
  crash(R, to, t, m, dur, vel, o = {}) {
    const d = o.d ?? 2.6;
    R.noise({ t, c: 'white', a: 0.002, d, g: 0.2 * vel, hp: [3400, 2300, 0.7, 1.2], pan: -0.3, to });
    R.noise({ t, c: 'white', a: 0.002, d: d * 0.9, g: 0.2 * vel, hp: [3800, 2500, 0.7, 1.2], pan: 0.3, to });
    return R.noise({ t, c: 'white', a: 0.001, d: 0.3, g: 0.16 * vel, bp: [5500, 3500, 0.8, 0.25], to });
  },

  /** Cymbal swell (rises to its peak at t + dur, then cut). */
  swell(R, to, t, m, dur, vel, o = {}) {
    R.noise({ t, c: 'white', a: dur, ax: true, d: 0.12, g: 0.13 * vel, hp: [7000, 3000, 0.6, dur], pan: -0.25, to });
    return R.noise({ t, c: 'white', a: dur, ax: true, d: 0.12, g: 0.13 * vel, hp: [7500, 3200, 0.6, dur], pan: 0.25, to });
  },

  /** Shaker / jingle grain. */
  shaker(R, to, t, m, dur, vel, o = {}) {
    return R.noise({ t, c: 'white', a: 0.007, d: 0.06, g: 0.1 * vel, bp: [7000, null, 1.2], to, pan: o.pan });
  },

  /** Anvil / forge strike. */
  anvil(R, to, t, m, dur, vel, o = {}) {
    const f = o.f ?? 820;
    R.click(t, 0.4 * vel, 1500, { to, pan: o.pan });
    return R.modes(t, [[f, 0.9, 1], [f * 2.76, 0.6, 0.6], [f * 4.2, 0.4, 0.38], [f * 5.9, 0.3, 0.22], [f * 8.1, 0.2, 0.12]], { g: 0.1 * vel, to, pan: o.pan });
  },

  /** Cinematic low boom. */
  boom(R, to, t, m, dur, vel, o = {}) {
    R.thump(t, 72, 30, 0.35, 1.6, 0.9 * vel, { to, h2: 0.2 });
    R.noise({ t, c: 'brown', a: 0.003, d: 1.4, g: 0.45 * vel, lp: [420, 80, 0.7, 1], to });
    return R.noise({ t, c: 'pink', a: 0.001, d: 0.12, g: 0.3 * vel, lp: [2500, 400, 0.7, 0.1], to });
  },

  /** Foggy wind: band-passed noise whose centre drifts. */
  wind(R, to, t, m, dur, vel, o = {}) {
    const f = o.f ?? 520;
    return R.noise({ t, c: 'pink', a: dur * 0.4, ac: true, dur: dur * 0.6, rel: dur * 0.4, g: 0.12 * vel,
      bp: [f, f * 1.8, 2.5, dur * 0.5, f * 0.8, dur * 0.5], pan: o.pan, to });
  },
};
