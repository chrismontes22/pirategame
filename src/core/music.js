// Orchestral-folk score for "Pirate Invasion: Cursed Tides", rendered offline.
//
// Each track is composed here as data (melodies, chord progressions, ostinati, drum patterns), then
// rendered ONCE with an OfflineAudioContext into a 4-channel AudioBuffer: channels 0-1 are the base mix,
// channels 2-3 an "intensity" stem (extra percussion, ostinati, brass) that the engine crossfades in.
// The render is one loop plus a reverb tail; the tail is folded back onto the start so the loop
// (loopStart 0 .. loopEnd = loopLen) is seamless. The graph is built in ~3 s chunks while rendering
// (OfflineAudioContext.suspend), so the main thread never blocks for long.
//
// Palette: bowed string sections (detuned saws, slow bow, delayed vibrato, ensemble chorus), marcato
// celli/basses, horns and trombones (filter-envelope brass with pitch scoop), a wordless choir through
// a formant bank, taiko / frame drums / timpani / toms, cymbal swells, fiddle and hurdy-gurdy drones,
// bells, celesta and bowed glass, a generated hall impulse and gentle bus compression.

import { Rig, impulse, offlineCtor, yieldMain, noteMidi, VOWELS, clamp, makeRng } from './audioKit.js';
import { INST } from './instruments.js';

export const MUSIC_RATE = 32000;

const BUS_OF = {
  strings: 'str', marcato: 'low', pizz: 'low', brass: 'brs', choir: 'cho',
  fiddle: 'folk', concertina: 'folk', lute: 'folk', drone: 'folk', buzz: 'folk',
  bell: 'bell', celesta: 'bell', glass: 'bell', harp: 'bell', wind: 'fx',
};
const DRUM_VEL = { '.': 0, g: 0.25, o: 0.45, x: 0.72, X: 1 };

// ═══════════════════════════════════════════════════════════════════════════
// Harmony helpers
// ═══════════════════════════════════════════════════════════════════════════

const PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const QUAL = { '': [0, 4, 7], m: [0, 3, 7], dim: [0, 3, 6], sus4: [0, 5, 7], sus2: [0, 2, 7], 5: [0, 7], 7: [0, 4, 7, 10], m7: [0, 3, 7, 10], maj7: [0, 4, 7, 11] };
const mod12 = (x) => ((x % 12) + 12) % 12;

function parseChord(sym) {
  const m = /^([A-G])([#b]?)(m7|maj7|m|dim|sus4|sus2|5|7)?$/.exec(sym);
  if (!m) throw new Error('bad chord ' + sym);
  const root = mod12(PC[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0));
  const iv = QUAL[m[3] || ''];
  return { sym, root, iv, pcs: iv.map((x) => mod12(root + x)) };
}

/** Lowest midi >= base with pitch class pc. */
const placeAbove = (pc, base) => base + mod12(pc - base);

/** Voice-led chord: pick the voicing in [lo, hi] closest to the previous one. */
function voiceLead(prev, chord, lo, hi, voices) {
  const cand = [];
  for (let m = lo; m <= hi; m++) if (chord.pcs.includes(mod12(m))) cand.push(m);
  const need = chord.pcs.length >= voices ? chord.pcs.slice(0, voices === 3 && chord.pcs.length > 3 ? 4 : voices) : chord.pcs;
  const essential = [chord.pcs[0], chord.pcs[1]].concat(chord.pcs.length > 3 ? [chord.pcs[3]] : []);
  let best = null, bestScore = 1e9;
  const pick = [];
  const rec = (start) => {
    if (pick.length === voices) {
      const pcs = pick.map(mod12);
      for (const e of essential) if (!pcs.includes(e)) return;
      if (voices >= chord.pcs.length) for (const p of chord.pcs) if (!pcs.includes(p) && chord.pcs.length <= voices) return;
      let sc = 0;
      for (let i = 1; i < voices; i++) { const gap = pick[i] - pick[i - 1]; if (gap < 2) sc += 6; if (gap > 12) sc += (gap - 12) * 2; }
      const third = mod12(chord.root + chord.iv[1]);
      if (pcs.filter((p) => p === third).length > 1) sc += 4;
      if (prev) for (let i = 0; i < voices; i++) sc += Math.abs(pick[i] - (prev[i] ?? prev[prev.length - 1]));
      else sc += Math.abs((pick[0] + pick[voices - 1]) / 2 - (lo + hi) / 2) * 0.5;
      if (sc < bestScore) { bestScore = sc; best = pick.slice(); }
      return;
    }
    for (let i = start; i < cand.length; i++) { pick.push(cand[i]); rec(i + 1); pick.pop(); }
  };
  rec(0);
  void need;
  return best || cand.slice(0, voices);
}

// ═══════════════════════════════════════════════════════════════════════════
// Score: the composition DSL. Times are in "units" (the track's grid step).
// ═══════════════════════════════════════════════════════════════════════════

class Score {
  constructor(def, seed = 3) {
    this.def = def;
    this.u = 60 / def.bpm / def.beatUnits;            // seconds per unit
    this.bu = def.barUnits;
    this.barSec = this.u * this.bu;
    this.bars = def.bars;
    this.ev = [];
    this.harm = [];                                   // { a, b (units), chord }
    this.errors = [];
    this.rnd = makeRng(seed);
  }
  T(bar, unit = 0) { return (bar * this.bu + unit) * this.u; }
  jit(ms) { return (this.rnd() * 2 - 1) * ms / 1000; }

  note(stem, inst, t, m, dur, vel, o = {}) {
    if (!(vel > 0)) return;
    this.ev.push({ t: Math.max(0, t), stem, inst, m, dur, vel: Math.min(1.2, vel * (1 + this.jit(50))), o });
  }

  chords(bar0, str) {
    let u = bar0 * this.bu;
    for (const tok of str.split(/\s+/).filter((x) => x && x !== '|')) {
      const [sym, d] = tok.split(':');
      const len = d ? +d : this.bu;
      this.harm.push({ a: u, b: u + len, chord: parseChord(sym) });
      u += len;
    }
  }
  chordAt(unit) {
    for (const h of this.harm) if (unit >= h.a && unit < h.b) return h.chord;
    return this.harm.length ? this.harm[this.harm.length - 1].chord : parseChord('C');
  }
  _cresc(o, frac) { return o.cresc ? o.cresc[0] + (o.cresc[1] - o.cresc[0]) * frac : 1; }

  /** Melody line: 'D4:2 D4:1 A4:3 | ...' (note:units, r:units rest; suffix ! accent, _ soft). */
  line(stem, inst, bar0, str, o = {}) {
    const bars = str.split('|');
    let u = bar0 * this.bu, prev = null, prevEnd = -1;
    const totalUnits = bars.length * this.bu;
    bars.forEach((barStr, bi) => {
      let sum = 0;
      for (const tok of barStr.trim().split(/\s+/).filter(Boolean)) {
        const m = /^([A-Gr][#b]?-?\d?):(\d+(?:\.\d+)?)([!_]?)$/.exec(tok);
        if (!m) { this.errors.push('bad token ' + tok); continue; }
        const len = +m[2];
        if (m[1] !== 'r') {
          const midi = noteMidi(m[1]) + (o.oct || 0);
          const acc = m[3] === '!' ? 1.15 : m[3] === '_' ? 0.75 : 1;
          const frac = (u - bar0 * this.bu) / totalUnits;
          const t = u * this.u + this.jit(o.jit ?? 7);
          const opts = Object.assign({}, o.io || {});
          if (o.slide && prev != null && prevEnd === u && Math.abs(prev - midi) <= 5) opts.from = prev;
          this.note(stem, inst, t, midi, len * this.u * (o.legato ?? 1), (o.vel ?? 0.8) * acc * this._cresc(o, frac), opts);
          prev = midi; prevEnd = u + len;
        } else prev = null;
        u += len; sum += len;
      }
      if (Math.abs(sum - this.bu) > 1e-6) this.errors.push(inst + ' bar ' + (bar0 + bi) + ' has ' + sum + ' units');
    });
  }

  /** Sustained voice-led chords following the harmony. */
  pad(stem, inst, bar0, nBars, o = {}) {
    const a = bar0 * this.bu, b = (bar0 + nBars) * this.bu;
    let prev = null;
    for (const h of this.harm) {
      if (h.b <= a || h.a >= b) continue;
      const s = Math.max(a, h.a), e = Math.min(b, h.b);
      const v = voiceLead(prev, h.chord, o.range[0], o.range[1], o.voices || 3);
      prev = v;
      const frac = (s - a) / (b - a);
      for (const m of v) this.note(stem, inst, s * this.u + this.jit(10), m, (e - s) * this.u + (o.overlap ?? 0.12), (o.vel ?? 0.6) * this._cresc(o, frac), o.io || {});
    }
  }

  /** Root-relative ostinato: tokens per step (R 3 5 8 b2 4 b6 6 b7 7 10 12 -5 .), accents from o.acc. */
  ost(stem, inst, bar0, nBars, pat, o = {}) {
    const toks = pat.split(/\s+/).filter(Boolean), step = o.step || 1, acc = o.acc || '';
    const steps = Math.round(nBars * this.bu / step);
    for (let i = 0; i < steps; i++) {
      const tok = toks[i % toks.length];
      if (tok === '.') continue;
      const u = bar0 * this.bu + i * step, ch = this.chordAt(u);
      const root = placeAbove(ch.root, o.base ?? 36);
      const third = ch.iv[1], fifth = ch.iv[2] ?? 7;
      const off = { R: 0, 3: third, 5: fifth, 8: 12, b2: 1, 2: 2, 4: 5, b6: 8, 6: 9, b7: 10, 7: ch.iv[3] ?? 10, 10: third + 12, 12: fifth + 12, '-5': fifth - 12 }[tok];
      if (off == null) continue;
      const ac = acc ? acc[i % acc.length] : 'x';
      const av = ac === 'X' ? 1 : ac === 'x' ? 0.8 : ac === 'o' ? 0.6 : 0.7;
      const len = (o.len ?? step) * this.u;
      this.note(stem, inst, u * this.u + this.jit(o.jit ?? 4), root + off, len, (o.vel ?? 0.7) * av * this._cresc(o, i / steps), o.io || {});
    }
  }

  /** Drum pattern: one char per step ('.', g, o, x, X), cycled. */
  drum(stem, inst, bar0, nBars, pat, o = {}) {
    const p = pat.replace(/\s|\|/g, ''), step = o.step || 1, steps = Math.round(nBars * this.bu / step);
    for (let i = 0; i < steps; i++) {
      const v = DRUM_VEL[p[i % p.length]];
      if (!v) continue;
      const u = bar0 * this.bu + i * step;
      this.note(stem, inst, u * this.u + this.jit(o.jit ?? 3), o.m || 0, 0, (o.vel ?? 0.8) * v * this._cresc(o, i / steps), o.io || {});
    }
  }

  /** One-off event at bar/unit. */
  at(stem, inst, bar, unit, m, durUnits, vel, io = {}) { this.note(stem, inst, this.T(bar, unit), m, durUnits * this.u, vel, io); }
  /** Roll (timpani / snare): strokes every rateS with a crescendo over durUnits. */
  roll(stem, inst, bar, unit, durUnits, m, v0, v1, rateS = 0.07, io = {}) {
    const t0 = this.T(bar, unit), len = durUnits * this.u;
    for (let t = 0; t < len; t += rateS) this.note(stem, inst, t0 + t + this.jit(4), m, 0, v0 + (v1 - v0) * (t / len), io);
  }
}

const N = noteMidi;

// ═══════════════════════════════════════════════════════════════════════════
// Tracks (all compositions original)
// ═══════════════════════════════════════════════════════════════════════════
// stem 0 = base mix, stem 1 = intensity layer.

const TITLE_A = 'D4:2 D4:1 A4:3 | G4:2 F4:1 E4:2 D4:1 | F4:2 G4:1 F4:2 D4:1 | E4:5 A3:1 | D4:2 D4:1 A4:3 | C5:2 A4:1 F4:2 A4:1 | G4:2 Bb4:1 A4:2 C#4:1 | D4:6';
const TITLE_B = 'F4:2 Bb4:1 D5:3 | C5:2 A4:1 F4:3 | E4:2 G4:1 C5:2 Bb4:1 | A4:6 | D5:2 C5:1 Bb4:2 D5:1 | C5:2 Bb4:1 A4:2 F4:1 | G4:2 A4:1 Bb4:2 G4:1 | A4:3 G4:1 F4:1 E4:1';

const SHORES_A = 'E4:1 A4:2 A4:1 B4:1 C5:1 | D5:2 C5:1 B4:2 A4:1 | B4:2 G4:1 D5:2 B4:1 | A4:1 G4:1 F#4:1 G4:3 | A4:2 F4:1 C5:2 A4:1 | G4:1 A4:1 G4:1 F4:2 E4:1 | G#4:2 E4:1 B4:2 G#4:1 | A4:1 G#4:1 F#4:1 E4:3 | '
  + 'E4:1 A4:2 A4:1 B4:1 C5:1 | E5:2 D5:1 C5:2 A4:1 | D5:2 B4:1 G4:2 B4:1 | D5:1 E5:1 D5:1 B4:3 | C5:2 A4:1 F4:2 A4:1 | B4:2 G4:1 D5:2 B4:1 | C5:2 B4:1 A4:3 | A4:4 r:2';
const SHORES_B = 'C4:4 A3:1 C4:1 | E4:4 D4:1 C4:1 | D4:3 B3:3 | C4:4 B3:1 A3:1 | A3:2 C4:1 F4:3 | E4:3 G4:3 | F4:3 E4:2 D4:1 | E4:6 | '
  + 'F4:4 E4:1 D4:1 | D4:3 G4:3 | E4:4 D4:1 C4:1 | B3:3 D4:3 | C4:4 A3:1 C4:1 | D4:3 F4:3 | E4:6 | E4:3 r:3';
const SHORES_TURN = 'A4:1 C5:1 E5:1 D5:1 C5:1 B4:1 | G4:1 B4:1 D5:1 C5:1 B4:1 A4:1 | F4:1 A4:1 C5:1 B4:1 A4:1 G4:1 | G#4:2 B4:1 E4:3 | '
  + 'A4:1 C5:1 E5:1 D5:1 C5:1 B4:1 | G4:1 B4:1 D5:1 C5:1 B4:1 A4:1 | F4:1 A4:1 C5:1 B4:1 A4:1 F4:1 | E4:3 G#4:2 B4:1';

const TRACKS = {
  // Swashbuckling, grand pirate anthem overture. D minor, 6/8 (dotted quarter = 68).
  title: {
    bpm: 68, beatUnits: 3, barUnits: 6, bars: 32, vowel: 'ah', verb: { seconds: 2.8, ret: 0.42, mix: 0.9 }, rms: 0.17,
    build(S) {
      S.chords(0, 'Dm Dm Bb A');
      S.chords(4, 'Dm Dm Bb A Dm F Gm:3 A:3 Dm');
      S.chords(12, 'Bb F C Dm Bb F Gm A');
      S.chords(20, 'Dm Dm Bb A Dm F Gm:3 A:3 Dm');
      S.chords(28, 'Dm Bb Gm A');
      const sus = { a: 0.4, rel: 0.9 };
      // Intro: bold horn call, concertina swell, timpani roll into the pirate anthem
      S.pad(0, 'strings', 0, 4, { range: [38, 57], voices: 3, vel: 0.55, cresc: [0.6, 1], io: { a: 1.0, rel: 1.0 } });
      S.pad(0, 'choir', 0, 4, { range: [57, 69], voices: 3, vel: 0.42, cresc: [0.5, 1], io: { a: 1.0 } });
      S.line(0, 'brass', 0, 'r:6 | A3:3 D4:3 | F4:6 | E4:6', { vel: 0.72, io: { a: 0.12, rel: 0.5 } });
      S.roll(0, 'timpani', 3, 0, 6, N('A1'), 0.15, 0.75, 0.065);
      S.at(0, 'swell', 3, 0, 0, 6, 0.9);
      // A: concertina + celli carry the pirate theme over driving lute & taiko
      S.line(0, 'concertina', 4, TITLE_A, { vel: 0.85, io: { a: 0.02, rel: 0.15 } });
      S.line(0, 'strings', 4, TITLE_A, { vel: 0.82, io: { a: 0.08, rel: 0.35, vib: 12, g: 1.4, pan: 0.3 } });
      S.line(0, 'brass', 4, TITLE_A, { oct: -12, vel: 0.52, io: { a: 0.06, rel: 0.28 } });
      S.ost(0, 'lute', 4, 24, '. 5 8 . 5 8', { base: 45, vel: 0.58, acc: '.x..x.' });
      S.pad(0, 'strings', 4, 8, { range: [50, 65], voices: 3, vel: 0.42, io: sus });
      S.ost(0, 'marcato', 4, 8, 'R . . R . .', { base: 26, vel: 0.8, len: 2.6, io: { sub: 0.85, s: 0.7 } });
      S.drum(0, 'taiko', 4, 8, 'X..x..', { vel: 0.82 });
      S.drum(0, 'snare', 4, 8, '...x..', { vel: 0.58 });
      S.at(0, 'timpani', 4, 0, N('D2'), 0, 0.85);
      // B: soaring fiddle & violins with choir, driving bass ostinato, snappy drums
      S.line(0, 'fiddle', 12, TITLE_B, { oct: 12, slide: true, vel: 0.88 });
      S.line(0, 'strings', 12, TITLE_B, { oct: 12, vel: 0.78, io: { a: 0.08, rel: 0.4, vib: 11, g: 1.35, pan: -0.35 } });
      S.line(0, 'choir', 12, TITLE_B, { vel: 0.48, io: { a: 0.12, rel: 0.45 } });
      S.ost(0, 'marcato', 12, 8, 'R 5 8 5 R 5', { base: 38, vel: 0.68, acc: 'X..x..' });
      S.ost(0, 'marcato', 12, 8, 'R . . R . .', { base: 26, vel: 0.78, len: 2.6, io: { sub: 0.85, s: 0.7 } });
      S.pad(0, 'strings', 12, 8, { range: [53, 69], voices: 4, vel: 0.45, io: sus });
      S.pad(0, 'brass', 16, 4, { range: [48, 62], voices: 3, vel: 0.5, cresc: [0.7, 1.15], io: { a: 0.3, rel: 0.4 } });
      S.drum(0, 'taiko', 12, 8, 'X..x.o', { vel: 0.88 });
      S.drum(0, 'snare', 12, 8, '...X..', { vel: 0.7 });
      S.drum(0, 'tom', 19, 1, 'x.xXxX', { vel: 0.78 });
      S.at(0, 'swell', 19, 0, 0, 6, 1);
      // C: full pirate climax: fiddle + concertina + brass + choir + war drums
      S.at(0, 'crash', 20, 0, 0, 0, 0.95);
      S.at(0, 'timpani', 20, 0, N('D2'), 0, 1);
      S.line(0, 'fiddle', 20, TITLE_A, { oct: 12, slide: true, vel: 0.95 });
      S.line(0, 'concertina', 20, TITLE_A, { vel: 0.85 });
      S.line(0, 'brass', 20, TITLE_A, { vel: 0.9, io: { a: 0.05, rel: 0.25 } });
      S.line(0, 'choir', 20, TITLE_A, { vel: 0.58, io: { a: 0.1, rel: 0.45 } });
      S.pad(0, 'strings', 20, 8, { range: [50, 69], voices: 4, vel: 0.6, io: sus });
      S.ost(0, 'marcato', 20, 8, 'R R 5 R 8 5', { base: 38, vel: 0.82, acc: 'X..x..' });
      S.ost(0, 'strings', 20, 8, 'R', { base: 26, step: 6, len: 6.2, vel: 0.78, io: { a: 0.18, rel: 0.35 } });
      S.drum(0, 'taiko', 20, 8, 'X..x.o', { vel: 0.92 });
      S.drum(0, 'snare', 20, 8, '..oX.x', { vel: 0.75 });
      S.drum(0, 'taiko', 20, 8, 'X.....', { vel: 0.95, io: { pitch: 0.7, size: 1.5 } });
      // Outro
      S.line(0, 'concertina', 28, 'A4:3 F4:3 | D4:6 | G4:3 Bb4:3 | A4:6', { vel: 0.7 });
      S.line(0, 'brass', 28, 'A3:3 F3:3 | D3:6 | G3:3 Bb3:3 | A3:6', { vel: 0.45, io: { a: 0.16, rel: 0.45 } });
      S.pad(0, 'strings', 28, 4, { range: [45, 62], voices: 3, vel: 0.5, cresc: [1, 0.75], io: { a: 0.7, rel: 1.0 } });
      S.drum(0, 'timpani', 31, 1, 'X..o..', { m: N('A1'), vel: 0.65 });
      // Intensity stem
      S.ost(1, 'marcato', 4, 24, 'R R 5 R 8 5', { base: 38, vel: 0.68, acc: 'X..x..' });
      S.drum(1, 'taiko', 0, 32, 'x.oX.o', { vel: 0.7, io: { pitch: 1.1 } });
      S.drum(1, 'snare', 4, 24, '.x.x.x', { vel: 0.58 });
      S.ost(1, 'brass', 12, 16, 'R', { base: 38, step: 6, len: 0.9, vel: 0.68, io: { a: 0.015, rel: 0.25 } });
    },
  },

  // High-energy swashbuckling pirate shanty jig! A minor / dorian, 6/8 at 122 BPM.
  shores: {
    bpm: 122, beatUnits: 3, barUnits: 6, bars: 64, vowel: 'oh', verb: { seconds: 2.1, ret: 0.34, mix: 0.72 }, rms: 0.185,
    build(S) {
      const A = 'Am Am G G F F E E Am Am G G F G Am Am';
      S.chords(0, A); S.chords(16, 'F C G Am F C Dm E F G Am G F Dm E E'); S.chords(32, 'Am Am F F Dm Dm E E');
      S.chords(40, A); S.chords(56, 'Am G F E Am G F E');
      const fid = { slide: true, vel: 0.92, io: { a: 0.018, rel: 0.08, g: 1.25 } };
      // punchy driving low strings, plucked lute off-beats, stomping pirate drum kit
      S.ost(0, 'marcato', 0, 64, 'R 5 8 R 5 8', { base: 45, vel: 0.72, acc: 'X..x..' });
      S.ost(0, 'marcato', 0, 32, 'R . . R . .', { base: 33, vel: 0.82, len: 2.5, io: { sub: 0.95, s: 0.65 } });
      S.ost(0, 'marcato', 40, 24, 'R . . R . .', { base: 33, vel: 0.85, len: 2.5, io: { sub: 0.95, s: 0.65 } });
      S.ost(0, 'lute', 0, 64, '. 5 8 . 5 8', { base: 52, vel: 0.68, acc: '.x..x.' });
      S.drum(0, 'frame', 0, 64, 'X.oX.o', { vel: 0.82 });
      S.drum(0, 'snare', 0, 64, '...X.o', { vel: 0.74 });
      S.drum(0, 'rim', 0, 64, '.o..xo', { vel: 0.56 });
      // A: blazing fiddle + pirate concertina duet!
      S.line(0, 'fiddle', 0, SHORES_A, fid);
      S.line(0, 'concertina', 0, SHORES_A, { vel: 0.68, io: { a: 0.015, rel: 0.09 } });
      S.pad(0, 'strings', 0, 16, { range: [52, 67], voices: 3, vel: 0.34, io: { a: 0.25, rel: 0.4 } });
      S.drum(0, 'taiko', 0, 16, 'X..x..', { vel: 0.8 });
      // B: heroic brass anthem, concertina & fiddle arpeggios, stomping crew drums
      S.line(0, 'brass', 16, SHORES_B, { vel: 0.88, io: { a: 0.05, rel: 0.25 } });
      S.line(0, 'concertina', 16, SHORES_B, { oct: 12, vel: 0.62 });
      S.pad(0, 'choir', 16, 16, { range: [55, 69], voices: 3, vel: 0.44 });
      S.ost(0, 'fiddle', 16, 16, 'R . 5 8 . 5', { base: 64, vel: 0.52, io: { a: 0.015, rel: 0.07 } });
      S.drum(0, 'taiko', 16, 16, 'X..x.o', { vel: 0.88 });
      S.at(0, 'crash', 16, 0, 0, 0, 0.72);
      S.drum(0, 'tom', 31, 1, 'x.xXxX', { vel: 0.78 });
      // C: sea-shanty breakdown with hurdy-gurdy drone, concertina & rising war drums
      S.at(0, 'drone', 32, 0, N('A2'), 48, 0.78);
      S.at(0, 'drone', 32, 0, N('E3'), 48, 0.58);
      S.drum(0, 'buzz', 32, 8, 'x..x..', { m: N('A3'), vel: 0.65 });
      S.pad(0, 'choir', 32, 8, { range: [50, 64], voices: 3, vel: 0.48 });
      S.ost(0, 'marcato', 32, 8, 'R . . R . .', { base: 33, vel: 0.7, len: 2.5, io: { sub: 0.9, s: 0.65 } });
      S.line(0, 'fiddle', 32, 'r:6 | r:6 | r:6 | r:6 | E5:3 D5:3 | C5:3 B4:3 | B4:2 C5:1 B4:2 A4:1 | G#4:6', fid);
      S.drum(0, 'taiko', 36, 4, 'X..x..', { vel: 0.8, cresc: [0.6, 1] });
      S.at(0, 'swell', 38, 0, 0, 12, 1);
      // A': full triumphant chorus!
      S.at(0, 'crash', 40, 0, 0, 0, 0.95);
      S.line(0, 'fiddle', 40, SHORES_A, fid);
      S.line(0, 'concertina', 40, SHORES_A, { vel: 0.8 });
      S.line(0, 'strings', 40, SHORES_A, { vel: 0.62, io: { a: 0.04, rel: 0.2, g: 1.1, pan: -0.4 } });
      S.pad(0, 'brass', 40, 16, { range: [48, 62], voices: 3, vel: 0.54, io: { a: 0.22, rel: 0.35 } });
      S.drum(0, 'taiko', 40, 16, 'X..x.o', { vel: 0.94 });
      // Turn: blistering fiddle runs back to the top
      S.line(0, 'fiddle', 56, SHORES_TURN, { slide: true, vel: 0.88, io: { a: 0.015, rel: 0.07, g: 1.2 } });
      S.ost(0, 'marcato', 56, 8, 'R . . R . .', { base: 33, vel: 0.72, len: 2.5, io: { sub: 0.9, s: 0.65 } });
      S.drum(0, 'taiko', 56, 8, 'X..x..', { vel: 0.75 });
      // Intensity: extra war drums, blazing snare & brass stabs!
      S.drum(1, 'taiko', 0, 64, 'X..x.o', { vel: 0.8, io: { pitch: 0.85, size: 1.2 } });
      S.drum(1, 'snare', 0, 64, '.xx.xx', { vel: 0.62 });
      S.drum(1, 'shaker', 0, 64, 'xoxxox', { vel: 0.72 });
      S.ost(1, 'marcato', 0, 64, 'R 5 8 R 5 8', { base: 57, vel: 0.55, acc: 'X..x..' });
      S.ost(1, 'brass', 0, 64, 'R . . R . .', { base: 45, len: 1.2, vel: 0.68, io: { a: 0.015, rel: 0.2 } });
    },
  },

  // Haunted Galleon Sea Shanty: eerie yet irresistibly grooving! E minor / harmonic minor, 4/4 at 92 BPM.
  cove: {
    bpm: 92, beatUnits: 2, barUnits: 8, bars: 16, vowel: 'oo', verb: { seconds: 3.0, ret: 0.45, mix: 0.95 }, rms: 0.175, tail: 5,
    build(S) {
      S.chords(0, 'Em Em F Em C Am F B7');
      S.chords(8, 'Am Em F Em Dm Am F B7');
      // driving haunted ship march + plucked lute ostinato
      S.ost(0, 'marcato', 0, 16, 'R . 5 . R . 5 8', { base: 28, vel: 0.78, acc: 'X.o.X.xo', io: { sub: 0.95 } });
      S.ost(0, 'lute', 0, 16, '. 3 . 5 . 3 . 8', { base: 52, vel: 0.62 });
      S.drum(0, 'taiko', 0, 16, 'X...x..o', { vel: 0.82, io: { pitch: 0.78, size: 1.25 } });
      S.drum(0, 'snare', 0, 16, '..x...x.', { vel: 0.66 });
      // A: eerie music-box celesta + ghostly concertina shanty + tolling ship bell
      const COVE_A = 'r:2 B4:2 E5:2 G5:2 | F#5:3 E5:1 D#5:2 B4:2 | C5:2 A4:2 F4:2 A4:2 | B4:6 r:2 | '
        + 'r:2 G5:2 E5:2 C5:2 | A5:3 G5:1 F5:2 E5:2 | F5:2 E5:2 D#5:2 C5:2 | B4:6 r:2';
      S.line(0, 'celesta', 0, COVE_A, { vel: 0.78, jit: 10, io: { len: 2.0 } });
      S.line(0, 'concertina', 0, COVE_A, { oct: -12, vel: 0.72, io: { a: 0.025, rel: 0.18 } });
      S.pad(0, 'glass', 0, 8, { range: [64, 79], voices: 3, vel: 0.52, io: { a: 1.0, rel: 1.4 } });
      for (const b of [0, 4]) S.at(0, 'bell', b, 0, N('E3'), 0, 0.55, { len: 5.5, pan: -0.3 });
      for (const b of [2, 6]) S.at(0, 'bell', b, 4, N('B3'), 0, 0.3, { len: 4, pan: 0.4 });
      // B: soaring ghostly fiddle + choir + low brass swells
      const COVE_B = 'A4:2 C5:2 E5:2 D5:2 | C5:2 B4:2 G4:2 E4:2 | F4:2 A4:2 C5:2 B4:2 | B4:6 r:2 | '
        + 'D5:2 C5:2 B4:2 A4:2 | C5:2 B4:2 A4:2 E4:2 | F4:2 G4:2 A4:2 C5:2 | B4:4 D#5:2 F#5:2';
      S.line(0, 'fiddle', 8, COVE_B, { slide: true, vel: 0.9 });
      S.line(0, 'concertina', 8, COVE_B, { vel: 0.62 });
      S.pad(0, 'choir', 8, 8, { range: [52, 67], voices: 4, vel: 0.48, io: { a: 1.0, rel: 1.2 } });
      S.at(0, 'bell', 8, 0, N('E3'), 0, 0.5, { len: 5.5, pan: -0.3 });
      S.at(0, 'bell', 12, 0, N('A2'), 0, 0.45, { len: 5.5, pan: 0.3 });
      // Intensity: pounding war drums, driving snare & grim brass stabs
      S.drum(1, 'taiko', 0, 16, 'X.o.X.oo', { vel: 0.78, io: { pitch: 0.85 } });
      S.drum(1, 'snare', 0, 16, '.x.x.xxx', { vel: 0.58 });
      S.ost(1, 'marcato', 0, 16, 'R R 5 R R R 8 5', { base: 40, vel: 0.58, acc: 'XoooXoxo' });
      S.ost(1, 'brass', 0, 16, 'R . . . R . . .', { base: 40, len: 1.8, vel: 0.68, io: { a: 0.02, rel: 0.25 } });
    },
  },

  // Blazing, volcanic pirate war-march: taiko, snare, anvil, ferocious brass & fiddle. C minor, 4/4 at 118 BPM.
  caldera: {
    bpm: 118, beatUnits: 4, barUnits: 16, bars: 32, vowel: 'ah', verb: { seconds: 2.1, ret: 0.34, mix: 0.72 }, rms: 0.19,
    build(S) {
      S.chords(0, 'Cm Cm Ab Bb Cm Cm Ab G');
      S.chords(8, 'Cm Ab Fm G Cm Eb Ab G');
      S.chords(16, 'Ab Bb Cm Cm Ab Bb G G');
      S.chords(24, 'Cm Cm Cm Cm Ab Ab G G');
      const ostAcc = 'X..X..X.';
      S.ost(0, 'marcato', 0, 32, 'R R 8 R R 5 R 8', { base: 36, step: 2, vel: 0.78, acc: ostAcc });
      S.ost(0, 'marcato', 0, 32, 'R . . R . . R .', { base: 31, step: 2, len: 2.5, vel: 0.82, acc: ostAcc, io: { sub: 1 } });
      S.ost(0, 'lute', 0, 32, 'R . 5 8 R . 5 8', { base: 48, step: 2, vel: 0.56 });
      S.drum(0, 'taiko', 0, 32, 'X.......X.....x.', { vel: 1.0, io: { pitch: 0.72, size: 1.5 } });
      S.drum(0, 'snare', 0, 32, '....X.......X..o', { vel: 0.85 });
      for (const b of [7, 15, 23, 31]) S.drum(0, 'tom', b, 1, '........x.x.XxXX', { vel: 0.85 });
      S.at(0, 'strings', 0, 0, N('C2'), 16 * 8, 0.5, { a: 1.5, rel: 1.2 });
      // A: driving fiery concertina & low brass
      S.pad(0, 'brass', 4, 4, { range: [36, 50], voices: 2, vel: 0.62, io: { a: 0.25, rel: 0.35 } });
      S.ost(0, 'concertina', 0, 8, 'R . 3 5 . 8 5 3', { base: 48, step: 2, vel: 0.65 });
      // B: bold trombone theme + choir + anvil
      S.line(0, 'brass', 8, 'C3:8 Eb3:4 G3:4 | Ab3:12 G3:4 | F3:8 Ab3:4 C4:4 | B2:8 D3:4 G3:4 | G3:8 C4:4 Bb3:4 | Eb3:12 G3:4 | Ab3:8 G3:4 F3:4 | G3:16',
        { vel: 0.95, io: { a: 0.04, rel: 0.25, g: 1.25 } });
      S.pad(0, 'choir', 8, 8, { range: [55, 70], voices: 3, vel: 0.52 });
      S.drum(0, 'anvil', 8, 8, '....x.......x...', { vel: 0.45 });
      S.at(0, 'crash', 8, 0, 0, 0, 0.75);
      // C: blazing climax: horns + fiddle + concertina + choir + anvils!
      const C = 'C4:8 Eb4:8 | D4:8 F4:4 Bb3:4 | G4:12 F4:2 Eb4:2 | D4:4 Eb4:4 C4:8 | C4:8 Eb4:4 Ab4:4 | F4:8 D4:4 Bb3:4 | B3:8 D4:4 F4:4 | G4:16';
      S.at(0, 'crash', 16, 0, 0, 0, 0.95);
      S.line(0, 'brass', 16, C, { vel: 0.98, io: { a: 0.04, rel: 0.25, g: 1.15 } });
      S.line(0, 'fiddle', 16, C, { oct: 12, slide: true, vel: 0.85 });
      S.line(0, 'concertina', 16, C, { vel: 0.72 });
      S.pad(0, 'choir', 16, 8, { range: [55, 72], voices: 4, vel: 0.62 });
      S.drum(0, 'anvil', 16, 8, '....x.......x...', { vel: 0.52 });
      // D: breakdown & build
      S.pad(0, 'choir', 24, 8, { range: [48, 64], voices: 3, vel: 0.45, cresc: [0.6, 1.15] });
      S.drum(0, 'taiko', 28, 4, '..x...x...x.x.x.', { vel: 0.8, cresc: [0.55, 1] });
      S.at(0, 'swell', 30, 0, 0, 32, 1);
      // Intensity: 16th rims, relentless taiko, brass stabs, ringing anvil
      S.drum(1, 'rim', 0, 32, 'xoxoxoxoxoxoxoxo', { vel: 0.55 });
      S.drum(1, 'taiko', 0, 32, '..x...x...x.x.x.', { vel: 0.75, io: { pitch: 1.15 } });
      S.ost(1, 'brass', 0, 32, 'R . . R . . R . . . R . . . . .', { base: 36, step: 1, len: 1.6, vel: 0.72, io: { a: 0.012, rel: 0.18 } });
      S.ost(1, 'brass', 0, 32, '5 . . 5 . . 5 . . . 5 . . . . .', { base: 36, step: 1, len: 1.6, vel: 0.62, io: { a: 0.012, rel: 0.18 } });
      S.drum(1, 'anvil', 0, 32, '....x.......x...', { vel: 0.42, io: { f: 980 } });
    },
  },

  // Relentless high-octane Pirate Boss Showdown! E phrygian, 4/4 at 148 BPM.
  boss: {
    bpm: 148, beatUnits: 4, barUnits: 16, bars: 44, vowel: 'ah', verb: { seconds: 2.0, ret: 0.32, mix: 0.68 }, rms: 0.195,
    build(S) {
      const A = 'Em F Em F Em F G F';
      S.chords(0, A); S.chords(8, 'Em C Dm F Em C F F'); S.chords(16, 'Am F Em Em Am F Dm E');
      S.chords(24, A); S.chords(32, 'Em Em Em Em Em Em F F'); S.chords(40, 'Em C Dm F');
      const ostP = 'R R 8 R R R 5 R R R 8 R 5 R 3 R', ostAcc = 'X...x...X...x.x.';
      for (const [a, n] of [[0, 16], [24, 20]]) S.ost(0, 'marcato', a, n, ostP, { base: 52, vel: 0.68, acc: ostAcc, io: { legato: 0.65 } });
      S.ost(0, 'marcato', 16, 8, 'R . 5 . 8 . 5 .', { base: 52, step: 2, vel: 0.68 });
      S.ost(0, 'marcato', 0, 44, 'R R R R R R R R', { base: 28, step: 2, vel: 0.82, acc: 'X..X..X.', io: { sub: 1 } });
      S.drum(0, 'taiko', 0, 44, 'X.......X.......', { vel: 1.0, io: { pitch: 0.75, size: 1.3 } });
      S.drum(0, 'snare', 0, 44, '....X.......X.x.', { vel: 0.88 });
      for (const b of [7, 15, 23, 31, 39, 43]) S.drum(0, 'tom', b, 1, '........xxxxXXXX', { vel: 0.8, cresc: [0.6, 1] });
      for (const b of [0, 8, 16, 24, 40]) S.at(0, 'crash', b, 0, 0, 0, 0.88);
      const stab = (b, n, pat, vel = 0.95) => {
        S.ost(0, 'brass', b, n, pat, { base: 40, len: 1.4, vel, io: { a: 0.01, rel: 0.16, g: 1.25 } });
        S.ost(0, 'brass', b, n, pat.replace(/R/g, '5'), { base: 40, len: 1.4, vel: vel * 0.88, io: { a: 0.01, rel: 0.16 } });
        S.ost(0, 'brass', b, n, pat.replace(/R/g, '8'), { base: 40, len: 1.4, vel: vel * 0.82, io: { a: 0.01, rel: 0.16 } });
      };
      // A: ostinato + ferocious stabs + concertina menace
      stab(0, 8, 'R . . . . . R . . . . . R . . .');
      S.ost(0, 'concertina', 0, 8, 'R . b2 . 5 . b2 .', { base: 52, step: 2, vel: 0.62 });
      // B: heroic battle horn & fiddle lead + choir
      const B = 'B3:4 E4:8 F4:4 | G4:8 F4:4 E4:4 | F4:8 E4:4 D4:4 | A4:8 G4:4 F4:4 | E4:12 G4:4 | G4:8 B4:4 C5:4 | A4:8 G4:4 F4:4 | E4:16';
      S.line(0, 'brass', 8, B, { vel: 0.98, io: { a: 0.03, rel: 0.22, g: 1.3 } });
      S.line(0, 'fiddle', 8, B, { oct: 12, slide: true, vel: 0.82 });
      S.pad(0, 'choir', 8, 8, { range: [55, 69], voices: 3, vel: 0.48 });
      // C: choir & violins take the dramatic climax
      const C = 'A4:8 C5:8 | C5:8 A4:4 F4:4 | B4:16 | G4:8 E4:8 | A4:8 E5:8 | F5:8 E5:4 C5:4 | D5:8 F5:4 A4:4 | G#4:16';
      S.line(0, 'choir', 16, C, { vel: 0.84, io: { a: 0.08, rel: 0.35 } });
      S.line(0, 'fiddle', 16, C, { oct: 12, slide: true, vel: 0.8 });
      S.pad(0, 'brass', 16, 8, { range: [45, 59], voices: 3, vel: 0.6, io: { a: 0.12, rel: 0.25 } });
      // D: A returns with blistering horn + concertina duel
      stab(24, 8, 'R . . . . . R . . . . . R . . .');
      const D = 'E4:6 F4:2 G4:8 | A4:8 G4:4 F4:4 | E4:6 F4:2 G4:4 B4:4 | C5:8 A4:8 | B4:6 A4:2 G4:8 | A4:4 G4:4 F4:4 E4:4 | D4:8 G4:8 | F4:16';
      S.line(0, 'brass', 24, D, { vel: 0.98, io: { a: 0.03, rel: 0.22, g: 1.3 } });
      S.line(0, 'concertina', 24, D, { vel: 0.72 });
      S.pad(0, 'choir', 24, 8, { range: [52, 67], voices: 3, vel: 0.45 });
      // E: breakdown & frantic snare build
      S.pad(0, 'choir', 32, 8, { range: [52, 64], voices: 2, vel: 0.58, cresc: [0.7, 1.15] });
      S.drum(0, 'snare', 36, 4, 'xxxxxxxxxxxxxxxx', { vel: 0.65, cresc: [0.35, 1] });
      S.at(0, 'swell', 38, 0, 0, 32, 1);
      // F: turnaround
      stab(40, 4, 'R . . R . . R . R . . R . . R .', 0.92);
      S.pad(0, 'strings', 40, 4, { range: [52, 67], voices: 3, vel: 0.6, io: { a: 0.08, rel: 0.25 } });
      // Intensity: blazing 16th rims, double taiko & high-octave fiddle ostinato
      S.drum(1, 'rim', 0, 44, 'xoxoXoxoxoxoXoxo', { vel: 0.56 });
      S.drum(1, 'taiko', 0, 44, '..x...x...x...xx', { vel: 0.76, io: { pitch: 1.15 } });
      S.ost(1, 'marcato', 0, 44, ostP, { base: 64, vel: 0.5, acc: ostAcc, io: { legato: 0.55 } });
    },
  },
};

export const TRACK_IDS = Object.keys(TRACKS);

/** Compile a track's score (cheap; no audio). Exposed for the debug page. */
export function compileScore(id) {
  const def = TRACKS[id];
  if (!def) return null;
  const S = new Score(def);
  def.build(S);
  S.ev.sort((a, b) => a.t - b.t);
  return S;
}

// ═══════════════════════════════════════════════════════════════════════════
// Studio: buses, ensemble chorus, formant choir, reverb and compression for both stems
// ═══════════════════════════════════════════════════════════════════════════

class Studio {
  constructor(ctx, def, seed, shared = {}) {
    this.ctx = ctx;
    const R = this.R = new Rig(ctx, seed).shareNoise(shared.rig);
    if (!shared.rig) shared.rig = R;
    R.lean = true;
    const v = def.verb || {};
    // impulse responses are generated once per track and shared by all segment contexts
    if (!shared.ir) shared.ir = impulse(ctx, { seconds: v.seconds ?? 3.2, pre: 0.025, bright: 0.42, dark: 0.05, early: 12, rng: makeRng(5) });
    // the intensity stem (drums, ostinati, stabs) gets a shorter room: cheaper to render and tighter
    if (!shared.irShort) shared.irShort = impulse(ctx, { seconds: Math.min(1.8, v.seconds ?? 3.2), pre: 0.015, bright: 0.45, dark: 0.08, early: 10, rng: makeRng(6) });
    const ir = shared.ir, irShort = shared.irShort;
    const merger = ctx.createChannelMerger(4);
    try { ctx.destination.channelInterpretation = 'discrete'; } catch (e) { /* ignore */ }
    merger.connect(ctx.destination);
    this.stems = [0, 1].map((i) => this._stem(i, merger, i ? irShort : ir, def));
  }

  _stem(i, merger, ir, def) {
    const R = this.R, ctx = this.ctx, v = def.verb || {}, mixAmt = v.mix ?? 1;
    // (no bus compressor: segments are rendered separately and summed, which needs a linear graph;
    // the post-pass soft limiter and the engine's master compressor handle peaks)
    const split = ctx.createChannelSplitter(2);
    split.connect(merger, 0, 2 * i); split.connect(merger, 1, 2 * i + 1);
    const mix = R.gain(1, split);
    const verb = ctx.createConvolver();
    verb.normalize = false; verb.buffer = ir;
    verb.connect(R.gain(v.ret ?? 0.5, mix));
    // Section vibrato at bus level: a delay line whose delay time wobbles at ~5 Hz bends the pitch of
    // everything passing through (cheaper than an LFO per note).
    const vibrato = (inp, rate, ms) => {
      const dl = ctx.createDelay(0.05); dl.delayTime.value = 0.006;
      const lfo = ctx.createOscillator(), amt = R.gain(ms / 1000); lfo.frequency.value = rate; lfo.connect(amt); amt.connect(dl.delayTime); lfo.start(0);
      inp.connect(dl);
      return dl;
    };
    const bus = (send, build) => {
      const input = R.gain(1), post = R.gain(1, mix);
      build(input, post);
      post.connect(R.gain(send * mixAmt, verb));
      return input;
    };
    // Buses are created on first use: every node in the graph costs CPU on every render quantum.
    const make = {
      str: () => bus(0.4, (inp0, post) => {                      // vibrato, ensemble chorus, gentle top cut
        const inp = vibrato(inp0, 5.3, 0.22);
        const out = R.eq('highshelf', 6500, -4, 0.7, post);
        inp.connect(R.gain(0.7, out));
        [[0.012, 0.23, -0.75], [0.0185, 0.31, 0.75]].forEach(([d, rate, pan]) => {
          const dl = ctx.createDelay(0.05); dl.delayTime.value = d;
          const lfo = ctx.createOscillator(), amt = R.gain(0.0022); lfo.frequency.value = rate; lfo.connect(amt); amt.connect(dl.delayTime); lfo.start(0);
          inp.connect(dl); dl.connect(R.pan(pan, R.gain(0.55, out)));
        });
      }),
      low: () => bus(0.2, (inp, post) => { inp.connect(R.eq('lowshelf', 140, 2.5, 0.7, R.eq('highshelf', 5000, -4, 0.7, post))); }),
      brs: () => bus(0.24, (inp, post) => {
        const sh = R.shaper(1.4, R.eq('peaking', 1400, 3, 1, R.eq('highshelf', 7500, -2, 0.7, post)));
        inp.connect(R.gain(0.88, sh));
      }),
      cho: () => bus(0.5, (inp, post) => {
        const out = R.eq('highshelf', 5500, -4, 0.7, post), f = R.formant((VOWELS[def.vowel] || VOWELS.ah).slice(0, 3), out, 1.6, 0.15);
        vibrato(inp, 5.0, 0.4).connect(f);
      }),
      folk: () => bus(0.2, (inp, post) => {
        const chain = R.filter('highpass', [150, null, 0.7], 0, R.eq('peaking', 520, 2.5, 1, R.eq('peaking', 3200, 4.5, 1.3, R.filter('lowpass', [9500, null, 0.6], 0, post))));
        vibrato(inp, 5.8, 0.32).connect(chain);
      }),
      perc: () => bus(0.2, (inp, post) => { inp.connect(R.eq('lowshelf', 110, 3, 0.7, R.eq('peaking', 3600, 2.5, 1.1, post))); }),
      bell: () => bus(0.65, (inp, post) => { inp.connect(post); }),
      fx: () => bus(0.5, (inp, post) => { inp.connect(post); }),
    };
    const made = {};
    return (name) => made[name] || (made[name] = make[name]());
  }

  play(e) {
    const stem = this.stems[e.stem] || this.stems[0];
    const to = stem(BUS_OF[e.inst] || 'perc');
    INST[e.inst](this.R, to, e.t, e.m, e.dur, e.vel, e.o);
  }
}

// ═══════════════════════════════════════════════════════════════════════════
// Renderer
// ═══════════════════════════════════════════════════════════════════════════

const nowMs = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

/** Render one time segment of a score (events starting in [seg.a, seg.b)) including its ringing tail. */
async function renderSegment(OAC, def, seg, rate, seed, shared, acc) {
  const verbSec = (def.verb && def.verb.seconds) || 3.2;
  let maxEnd = seg.b;
  for (const e of seg.ev) {
    const o = e.o || {};
    maxEnd = Math.max(maxEnd, e.t + e.dur + Math.max(o.rel ?? 1, o.len ?? 0, o.d ?? 0, e.inst === 'crash' ? 2.8 : 0) + 0.3);
  }
  const len = maxEnd - seg.a + verbSec + 0.3, total = Math.ceil(len * rate);
  const ctx = new OAC(4, total, rate);
  const studio = new Studio(ctx, def, seed, shared);
  studio.R.reapList = [];
  const ev = seg.ev.map((e) => Object.assign({}, e, { t: e.t - seg.a }));
  const CH = 1;
  let idx = 0;
  const buildUntil = (tEnd, tNow = 0) => {
    const t0 = nowMs();
    studio.R.reap(tNow - 0.05);
    while (idx < ev.length && ev[idx].t < tEnd) {
      try { studio.play(ev[idx]); } catch (err) { if (acc.errors.length < 20) acc.errors.push(ev[idx].inst + ': ' + (err && err.message || err)); }
      idx++;
    }
    const dt = nowMs() - t0;
    acc.buildMs += dt; if (dt > acc.maxChunkMs) acc.maxChunkMs = dt;
  };
  if (typeof ctx.suspend === 'function') {
    // Build the graph just ahead of the render position: nodes that exist cost CPU every render quantum,
    // even before they start, so lookahead is kept to ~1 s and finished voices are disconnected.
    buildUntil(CH * 2.2);
    const sched = (k) => {
      const t = k * CH;
      if (t >= len - 0.3) return;
      ctx.suspend(t).then(() => { buildUntil(t + CH * 2.2, t); if (idx < ev.length || studio.R.reapList.length) sched(k + 1); return ctx.resume(); })
        .catch((err) => { acc.errors.push('suspend: ' + err); });
    };
    sched(1);
  } else {
    while (idx < ev.length) { buildUntil(ev[idx].t + 2); await yieldMain(); }
  }
  return ctx.startRendering();
}

/**
 * Render one track. Resolves { buffer (4 ch: base L/R, intensity L/R; length = one loop), loopLen (s), rate, stats }
 * or null. The score is cut into segments that render concurrently in separate OfflineAudioContexts (each on
 * its own audio thread); segments are summed with wrap-around, which also folds every tail onto the loop start.
 * opts: { sampleRate, seed, parallel, segments, stats (true: section RMS, seam, ...) }
 */
export async function renderTrack(id, opts = {}) {
  const OAC = offlineCtor();
  if (!OAC || !TRACKS[id]) return null;
  const def = TRACKS[id], rate = opts.sampleRate || MUSIC_RATE;
  const t0 = nowMs();
  const S = compileScore(id);
  const loopLen = S.bars * S.barSec, L = Math.round(loopLen * rate);
  const nSeg = opts.segments || Math.max(2, Math.round(loopLen / 12));
  const segBars = Math.ceil(S.bars / nSeg), segs = [];
  for (let b = 0; b < S.bars; b += segBars) {
    const a = S.T(b), e = S.T(Math.min(S.bars, b + segBars));
    segs.push({ a, b: e, ev: S.ev.filter((x) => x.t >= a && x.t < e) });
  }
  const acc = { buildMs: nowMs() - t0, maxChunkMs: 0, errors: S.errors.slice() };
  // accumulate straight into the final buffer (no second copy of a ~40 MB track)
  let buffer;
  try { buffer = new AudioBuffer({ numberOfChannels: 4, length: L, sampleRate: rate }); } catch (err) { buffer = new OAC(4, L, rate).createBuffer(4, L, rate); }
  const out = [0, 1, 2, 3].map((c) => buffer.getChannelData(c));
  const hw = (typeof navigator !== 'undefined' && navigator.hardwareConcurrency) || 4;
  const par = opts.parallel || clamp(hw - 2, 1, 3);
  const shared = {};
  let next = 0, seed = opts.seed || 11;
  const worker = async () => {
    while (next < segs.length) {
      const seg = segs[next++];
      const buf = await renderSegment(OAC, def, seg, rate, seed++, shared, acc);
      const off = Math.round(seg.a * rate);
      for (let c = 0; c < 4; c++) {
        const d = buf.getChannelData(c), o = out[c];
        for (let s = 0; s < d.length; s += 131072) {
          const end = Math.min(d.length, s + 131072);
          for (let i = s, j = (off + s) % L; i < end; i++, j++) { if (j >= L) j -= L; o[j] += d[i]; }
          await yieldMain();
        }
      }
      await yieldMain();
    }
  };
  const tR = nowMs();
  await Promise.all(Array.from({ length: Math.min(par, segs.length) }, worker));
  const renderMs = nowMs() - tR;
  // ── post: normalise to the track's loudness, soft-limit peaks ──
  const tPost0 = nowMs();
  // every pass works in slices and yields between them, so a render never stalls a frame for long
  const SLICE = 131072;
  let e = 0, peakSum = 0;
  for (let s = 0; s < L; s += SLICE) {
    const end = Math.min(L, s + SLICE);
    for (let i = s; i < end; i++) e += out[0][i] * out[0][i] + out[1][i] * out[1][i];
    for (let c = 0; c < 2; c++) for (let i = s; i < end; i++) { const x = Math.abs(out[c][i] + out[c + 2][i]); if (x > peakSum) peakSum = x; }
    await yieldMain();
  }
  const rms = Math.sqrt(e / (2 * L)) || 1e-6;
  let g = (def.rms ?? 0.17) / rms;
  if (peakSum * g > 1.5) g = 1.5 / peakSum;          // the soft limiter below rounds off what is left
  const th = 0.8, knee = 1 - th;
  for (const d of out) {
    for (let s = 0; s < L; s += SLICE) {
      const end = Math.min(L, s + SLICE);
      for (let i = s; i < end; i++) {
        let x = d[i] * g;
        const a = x < 0 ? -x : x;
        if (a > th) x = (x < 0 ? -1 : 1) * (th + knee * Math.tanh((a - th) / knee));
        d[i] = x;
      }
      await yieldMain();
    }
  }
  const stats = { buildMs: Math.round(acc.buildMs), maxChunkMs: Math.round(acc.maxChunkMs), renderMs: Math.round(renderMs), postMs: Math.round(nowMs() - tPost0),
    events: S.ev.length, segments: segs.length, parallel: par, loopLen: Math.round(loopLen * 100) / 100, gainDb: Math.round(20 * Math.log10(g) * 10) / 10, errors: acc.errors };
  if (opts.stats) Object.assign(stats, analyse(out, L, rate, S.barSec * 8));
  return { buffer, loopLen, rate, stats };
}

/** Debug statistics: RMS per 8-bar section (base and base+intensity), peak, DC, loop-seam jump. */
function analyse(ch, L, rate, secLen) {
  const r3 = (x) => Math.round(x * 1000) / 1000, out = { sections: [], peak: 0, dc: 0 };
  const n = Math.max(1, Math.round(L / (secLen * rate)));
  for (let s = 0; s < n; s++) {
    const a = Math.floor(s * L / n), b = Math.floor((s + 1) * L / n);
    let e0 = 0, e1 = 0;
    for (let i = a; i < b; i++) { const x = ch[0][i], y = x + ch[2][i]; e0 += x * x; e1 += y * y; }
    out.sections.push([r3(Math.sqrt(e0 / (b - a))), r3(Math.sqrt(e1 / (b - a)))]);
  }
  let dc = 0, dsum = 0;
  for (let i = 0; i < L; i++) {
    const x = ch[0][i]; dc += x;
    const a = Math.abs(x + ch[2][i]); if (a > out.peak) out.peak = a;
    if (i) dsum += Math.abs(x - ch[0][i - 1]);
  }
  out.peak = r3(out.peak); out.dc = Math.round(dc / L * 1e6) / 1e6;
  void dsum;
  // seam step compared with the 99.9th percentile of all sample steps (<= ~1: the seam is unremarkable)
  const steps = new Float32Array(Math.floor(L / 7));
  for (let i = 1, k = 0; k < steps.length; i += 7, k++) steps[k] = Math.abs(ch[0][i] - ch[0][i - 1]);
  steps.sort();
  const p999 = steps[Math.floor(steps.length * 0.999)] || 1e-9;
  let seam = 0;
  for (let k = -3; k <= 3; k++) { const i = (L + k) % L, j = (L + k - 1) % L; seam = Math.max(seam, Math.abs(ch[0][i] - ch[0][j])); }
  out.seamJump = r3(seam / p999);
  let clicks = 0;
  for (let i = 1; i < L; i++) if (Math.abs(ch[0][i] - ch[0][i - 1]) > 0.35) clicks++;
  out.bigSteps = clicks;
  const w = Math.floor(rate * 0.05);
  let eA = 0, eB = 0;
  for (let i = 0; i < w; i++) { eA += ch[0][L - 1 - i] ** 2; eB += ch[0][i] ** 2; }
  out.seamRms = [r3(Math.sqrt(eA / w)), r3(Math.sqrt(eB / w))];
  return out;
}

export { clamp };
