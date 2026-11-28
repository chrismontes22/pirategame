// Shared DSP toolkit for the offline audio renderers (sfx.js, music.js).
//
// Everything here builds Web Audio graphs on a BaseAudioContext, normally an OfflineAudioContext that
// renders a sound or a music track once into an AudioBuffer. Nothing here touches the live context, so
// it needs no user gesture. No work happens at import time.

export const clamp = (x, lo, hi) => (x < lo ? lo : x > hi ? hi : x);
export const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
export const smooth = (x, lo, hi) => { const t = clamp((x - lo) / (hi - lo), 0, 1); return t * t * (3 - 2 * t); };
export const dbToGain = (db) => Math.pow(10, db / 20);

/** Small fast seeded PRNG (mulberry32): deterministic variants make renders reproducible. */
export function makeRng(seed = 1) {
  let a = (seed >>> 0) || 1;
  return () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const NOTE_PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
/** 'C#4' / 'Bb2' -> MIDI number (C4 = 60). */
export function noteMidi(name) {
  const m = /^([A-G])([#b]?)(-?\d)$/.exec(name);
  if (!m) return NaN;
  return 12 * (+m[3] + 1) + NOTE_PC[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
}

/** Lazily resolved constructors (prefixed in old Safari); null when Web Audio is missing. */
export function offlineCtor() {
  if (typeof window === 'undefined') return null;
  return window.OfflineAudioContext || window.webkitOfflineAudioContext || null;
}

/** Yield to the event loop so long jobs never block the main thread for long. */
export const yieldMain = () => new Promise((res) => setTimeout(res, 0));

/** Mono noise buffer: 'white', 'pink' (-3 dB/oct) or 'brown' (-6 dB/oct), peak-normalised. */
export function noiseBuffer(ctx, kind, seconds, rng = Math.random) {
  const len = Math.max(1, Math.floor(ctx.sampleRate * seconds));
  const buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
  let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0, last = 0, peak = 1e-9;
  for (let i = 0; i < len; i++) {
    const w = rng() * 2 - 1;
    let v = w;
    if (kind === 'pink') {          // Paul Kellet's refined pink filter
      b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759; b2 = 0.969 * b2 + w * 0.153852;
      b3 = 0.8665 * b3 + w * 0.3104856; b4 = 0.55 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.016898;
      v = b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362; b6 = w * 0.115926;
    } else if (kind === 'brown') { last = (last + 0.02 * w) / 1.02; v = last; }
    d[i] = v;
    const a = v < 0 ? -v : v;
    if (a > peak) peak = a;
  }
  // remove DC and normalise
  let mean = 0;
  for (let i = 0; i < len; i++) mean += d[i];
  mean /= len;
  const k = 1 / Math.max(1e-9, peak + Math.abs(mean));
  for (let i = 0; i < len; i++) d[i] = (d[i] - mean) * k;
  return buf;
}

/**
 * Stereo reverb impulse response: a few early reflections, then decorrelated noise with an exponential
 * decay that also darkens over time (air and wall absorption). seconds = length (about the RT60).
 */
export function impulse(ctx, o = {}) {
  const rate = ctx.sampleRate, seconds = o.seconds ?? 3, rng = o.rng || Math.random;
  const len = Math.floor(rate * seconds), pre = Math.floor(rate * (o.pre ?? 0.018));
  const buf = ctx.createBuffer(2, len, rate);
  const bright = o.bright ?? 0.55, dark = o.dark ?? 0.08;     // one-pole LPF coefficient start / end
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    let lp = 0, lp2 = 0, e = 0;
    for (let i = pre; i < len; i++) {
      const t = (i - pre) / (len - pre);
      const c = bright + (dark - bright) * Math.sqrt(t);
      lp += c * ((rng() * 2 - 1) - lp);
      lp2 += c * (lp - lp2);
      const fade = Math.exp(-6.9 * t) * (i - pre < rate * 0.01 ? (i - pre) / (rate * 0.01) : 1);
      d[i] = lp2 * fade;
    }
    // early reflections: sparse taps 8-90 ms, different per channel
    const taps = o.early ?? 10;
    for (let k = 0; k < taps; k++) {
      const at = pre + Math.floor(rate * (0.006 + rng() * 0.08));
      if (at < len) d[at] += (rng() < 0.5 ? -1 : 1) * (0.35 + rng() * 0.5) * (1 - k / (taps + 2)) * 0.6;
    }
    for (let i = 0; i < len; i++) e += d[i] * d[i];
    const k = 1 / Math.sqrt(e / 2 + 1e-9) * (o.gain ?? 1);
    for (let i = 0; i < len; i++) d[i] *= k;
  }
  return buf;
}

/** tanh saturation curve, normalised so full scale stays full scale. */
export function tanhCurve(drive = 2, n = 2048) {
  const c = new Float32Array(n), k = Math.tanh(drive);
  for (let i = 0; i < n; i++) { const x = (i / (n - 1)) * 2 - 1; c[i] = Math.tanh(x * drive) / k; }
  return c;
}

/** Vowel formants for choirs and voices: [freqHz, Q, gain]. */
export const VOWELS = {
  ah: [[760, 6, 1], [1150, 7, 0.55], [2550, 9, 0.28], [3350, 11, 0.12]],
  oh: [[480, 6, 1], [820, 7, 0.5], [2600, 10, 0.16]],
  oo: [[330, 6, 1], [800, 8, 0.32], [2350, 11, 0.1]],
  eh: [[560, 6, 1], [1750, 8, 0.45], [2550, 10, 0.25]],
  uh: [[620, 5, 1], [1050, 6, 0.6], [2400, 8, 0.25]],
};

/**
 * Rig: helpers that create self-scheduling nodes on one context.
 * Filter specs are arrays [f, f2, q, ft, f3, ft2]: start frequency, optional glide target reached after ft
 * seconds (exponential), then optional second target f3 after a further ft2.
 */
export class Rig {
  constructor(ctx, seed = 1) {
    this.ctx = ctx;
    this.sr = ctx.sampleRate;
    this.rnd = makeRng(seed);
    this._noise = {};
    this._curves = new Map();
    this._col = null;          // collects the nodes of the voice being built (see _begin/_end)
    // Lean mode for long renders (music): every node costs CPU per render quantum, so voices skip their own
    // vibrato LFO (the bus adds vibrato), skip per-oscillator stereo spread, and share quantised panners.
    this.lean = false;
  }

  r() { return this.rnd(); }
  rr(lo, hi) { return lo + this.rnd() * (hi - lo); }
  pick(a) { return a[Math.floor(this.rnd() * a.length) % a.length]; }

  /** Reuse noise buffers made by another Rig at the same sample rate (AudioBuffers are context-free). */
  shareNoise(other) { if (other && other.sr === this.sr) this._noise = other._noise; return this; }

  noiseBuf(kind) {
    if (!this._noise[kind]) this._noise[kind] = noiseBuffer(this.ctx, kind, kind === 'white' ? 2.5 : 4, this.rnd);
    return this._noise[kind];
  }

  /** Start collecting nodes for one voice; _end() disconnects them all when the voice's last source ends. */
  _begin() { const prev = this._col; this._col = []; return prev; }
  _end(prev, src, end) {
    const col = this._col;
    this._col = prev;
    // Finished voices must be disconnected, or every node ever made keeps being processed. Offline renders
    // set reapList and call reap(t) while suspended (ended events are not delivered during the render).
    if (this.reapList) this.reapList.push({ end, col });
    else if (src) src.onended = () => { for (const n of col) { try { n.disconnect(); } catch (e) { /* already gone */ } } };
  }
  /** Disconnect every collected voice that ended before time t. */
  reap(t) {
    if (!this.reapList) return;
    const keep = [];
    for (const v of this.reapList) {
      if (v.end < t) { for (const n of v.col) { try { n.disconnect(); } catch (e) { /* ignore */ } } } else keep.push(v);
    }
    this.reapList = keep;
  }
  _k(node) { if (this._col) this._col.push(node); return node; }

  gain(v = 1, to) { const g = this._k(this.ctx.createGain()); g.gain.value = v; if (to) g.connect(to); return g; }

  /** Panner feeding 'to': shared per destination and quantised position in lean mode. */
  panTo(p, to) {
    if (!this.lean || !to) return this.pan(p, to);
    const k = Math.round(clamp(p, -1, 1) * 4);
    if (!to._pans) to._pans = {};
    if (!to._pans[k]) { const col = this._col; this._col = null; to._pans[k] = this.pan(k / 4, to); this._col = col; }
    return to._pans[k];
  }

  pan(p, to) {
    if (!this.ctx.createStereoPanner) return this.gain(1, to);
    const n = this._k(this.ctx.createStereoPanner()); n.pan.value = clamp(p, -1, 1); if (to) n.connect(to); return n;
  }

  shaper(drive, to) {
    let c = this._curves.get(drive);
    if (!c) { c = tanhCurve(drive); this._curves.set(drive, c); }
    const ws = this._k(this.ctx.createWaveShaper()); ws.curve = c; ws.oversample = '2x';
    if (to) ws.connect(to);
    return ws;
  }

  /** Biquad from a spec array; t = start time. */
  filter(type, spec, t, to) {
    const fl = this._k(this.ctx.createBiquadFilter()), top = this.sr / 2 - 60;
    const [f, f2, q, ft, f3, ft2] = spec;
    fl.type = type;
    if (q != null) fl.Q.value = q; else fl.Q.value = type === 'bandpass' ? 1 : 0.707;
    if (f2) {
      try { fl.frequency.automationRate = 'k-rate'; } catch (e) { /* a-rate is fine */ }
      fl.frequency.setValueAtTime(clamp(f, 20, top), t);
      fl.frequency.exponentialRampToValueAtTime(clamp(f2, 20, top), t + (ft ?? 0.1));
      if (f3) fl.frequency.exponentialRampToValueAtTime(clamp(f3, 20, top), t + (ft ?? 0.1) + (ft2 ?? 0.2));
    } else fl.frequency.value = clamp(f, 20, top);
    if (to) fl.connect(to);
    return fl;
  }

  /** Peaking / shelving EQ. */
  eq(type, f, gainDb, q = 1, to) {
    const fl = this._k(this.ctx.createBiquadFilter());
    fl.type = type; fl.frequency.value = clamp(f, 20, this.sr / 2 - 60); fl.gain.value = gainDb; fl.Q.value = q;
    if (to) fl.connect(to);
    return fl;
  }

  /**
   * Amplitude envelope on a GainNode's gain. Two shapes:
   *   percussive  { a, h, d }       attack, hold, exponential decay to silence
   *   sustained   { a, dur, s, dk, rel }  attack, decay towards sustain s (fraction) with time dk,
   *               hold until dur, exponential release rel
   * Returns the time the envelope is silent.
   */
  env(param, t, o, peak) {
    const g = Math.max(1e-5, peak), a = Math.max(0.0008, o.a ?? 0.003);
    if (o.ax) {                                   // ax: exponential swell (cymbal / reverse swells)
      param.setValueAtTime(g * 0.001, t);
      param.exponentialRampToValueAtTime(g, t + a);
    } else {
      param.setValueAtTime(0, t);
      if (o.ac) param.setTargetAtTime(g, t, a / 3); else param.linearRampToValueAtTime(g, t + a);   // ac: soft (curved) attack
    }
    if (o.dur != null) {
      const end = t + Math.max(o.dur, a), rel = Math.max(0.01, o.rel ?? 0.2);
      if (o.s != null && o.s !== 1) {
        param.setTargetAtTime(g * o.s, o.ac ? t + a * 0.6 : t + a, Math.max(0.005, (o.dk ?? 0.2) / 3));
        param.setTargetAtTime(0, end, rel / 4.6);
      } else param.setTargetAtTime(0, end, rel / 4.6);
      return end + rel * 1.1;
    }
    const h = o.h ?? 0, d = Math.max(0.004, o.d ?? 0.2);
    if (h > 0) param.setValueAtTime(g, t + a + h);
    param.exponentialRampToValueAtTime(g * 0.0006, t + a + h + d);
    param.linearRampToValueAtTime(0, t + a + h + d + 0.004);
    return t + a + h + d + 0.006;
  }

  /** Apply the optional lp/hp/bp/pk filter chain of an options object; returns {input, nodes}. */
  _chain(o, t, out) {
    let head = out;
    const add = (type, spec) => { const fl = this.filter(type, spec, t, head); head = fl; };
    if (o.pk) for (const p of o.pk) { const fl = this.eq('peaking', p[0], p[1], p[2] ?? 1, head); head = fl; }
    if (o.lp) add('lowpass', o.lp);
    if (o.hp) add('highpass', o.hp);
    if (o.bp) add('bandpass', o.bp);
    if (o.bp2) add('bandpass', o.bp2);
    if (o.drive) head = this.shaper(o.drive, head);
    return head;
  }

  _vibrato(t, end, o) {
    const [rate, cents, delay = 0, fade = 0.25] = o.vib;
    const vg = this._k(this.ctx.createGain());
    vg.gain.setValueAtTime(0, t);
    vg.gain.setValueAtTime(0, t + delay);
    vg.gain.linearRampToValueAtTime(cents, t + delay + fade);
    // One LFO per note: a long-running shared LFO would keep every gain it ever fed alive (and processed).
    const lfo = this._k(this.ctx.createOscillator());
    lfo.frequency.value = rate * (0.94 + this.r() * 0.12);
    lfo.connect(vg); lfo.start(t); lfo.stop(end + 0.05);
    return vg;
  }

  _tremolo(t, end, o, to) {
    const [rate, depth] = o.trem;
    const tg = this.gain(1 - depth, to);
    const lfo = this._k(this.ctx.createOscillator()), amt = this.gain(depth);
    lfo.type = o.tremType || 'sine';
    lfo.frequency.value = rate;
    lfo.connect(amt); amt.connect(tg.gain);
    lfo.start(t); lfo.stop(end + 0.05);
    return tg;
  }

  /**
   * Oscillator voice. o: { t, f, f2, gt, f3, gt2, type|wave, det: [cents], spread (stereo spread of det),
   * g, envelope fields (see env), lp/hp/bp/pk, drive, vib: [rate, cents, delay, fade], trem: [rate, depth],
   * scoop: start-detune in cents that settles over scoopT, pan, to }
   */
  tone(o) {
    const ctx = this.ctx, t = Math.max(0, o.t || 0), prev = this._begin();
    const env = this._k(ctx.createGain());
    const end = this.env(env.gain, t, o, o.g ?? 0.5);
    const spread = o.spread && !this.lean;
    let out = o.to;
    if (o.pan != null && !spread) out = this.panTo(o.pan, out);
    env.connect(out);
    let head = this._chain(o, t, env);
    if (o.trem) head = this._tremolo(t, end, o, head);
    const f = o.f;
    let det = o.det || [0];
    if (this.lean && det.length > 2) det = [det[0], det[det.length - 1]];   // two detuned oscillators; the bus chorus thickens
    const vib = o.vib && !this.lean ? this._vibrato(t, end, o) : null;
    let first = null;
    for (let i = 0; i < det.length; i++) {
      const osc = this._k(ctx.createOscillator());
      first = first || osc;
      if (o.wave) osc.setPeriodicWave(o.wave); else osc.type = o.type || 'sine';
      if (o.f2) {
        osc.frequency.setValueAtTime(f, t);
        if (o.lin) osc.frequency.linearRampToValueAtTime(o.f2, t + (o.gt ?? 0.1));
        else osc.frequency.exponentialRampToValueAtTime(o.f2, t + (o.gt ?? 0.1));
        if (o.f3) osc.frequency.exponentialRampToValueAtTime(o.f3, t + (o.gt ?? 0.1) + (o.gt2 ?? 0.2));
      } else osc.frequency.value = f;
      // Vibrato / scoop at control rate: per-sample detune means a pow() per sample per oscillator.
      if (o.scoop || vib) { try { osc.detune.automationRate = 'k-rate'; } catch (e) { /* older browsers */ } }
      if (o.scoop) {
        osc.detune.setValueAtTime(det[i] + o.scoop, t);
        osc.detune.setTargetAtTime(det[i], t, (o.scoopT ?? 0.05) / 3);
      } else osc.detune.value = det[i];
      if (vib) vib.connect(osc.detune);
      if (spread && det.length > 1) {
        const p = this.pan(((i / (det.length - 1)) * 2 - 1) * o.spread + (o.pan || 0), null);
        osc.connect(p); p.connect(head);
      } else osc.connect(head);
      osc.start(t); osc.stop(end + 0.02);
    }
    this._end(prev, first, end + 0.03);
    return end;
  }

  /** Noise voice. o: { t, c: 'white'|'pink'|'brown', rate, g, envelope fields, lp/hp/bp/pk, drive, trem, pan, to } */
  noise(o) {
    const ctx = this.ctx, t = Math.max(0, o.t || 0), prev = this._begin();
    const env = this._k(ctx.createGain());
    const end = this.env(env.gain, t, o, o.g ?? 0.5);
    let out = o.to;
    if (o.pan != null) out = this.panTo(o.pan, out);
    env.connect(out);
    let head = this._chain(o, t, env);
    if (o.trem) head = this._tremolo(t, end, o, head);
    const src = this._k(ctx.createBufferSource());
    src.buffer = this.noiseBuf(o.c || 'white');
    src.loop = true;
    if (o.rate) src.playbackRate.value = o.rate;
    src.connect(head);
    src.start(t, this.r() * (src.buffer.duration - 0.05));
    src.stop(end + 0.02);
    this._end(prev, src, end + 0.03);
    return end;
  }

  /** Bank of exponentially decaying sine modes: list of [freq, decayS, amp]. Wood, bone, metal, bells. */
  modes(t, list, o = {}) {
    const ctx = this.ctx, g = o.g ?? 0.5, prev = this._begin();
    let out = o.to;
    if (o.pan != null) out = this.panTo(o.pan, out);
    let end = t, last = null;
    for (const [f, d, a] of list) {
      if (!(f > 20 && f < this.sr / 2 - 100)) continue;
      const osc = this._k(ctx.createOscillator()), env = this._k(ctx.createGain()), pk = Math.max(1e-5, g * a);
      osc.frequency.value = f;
      if (o.bend) { osc.frequency.setValueAtTime(f * o.bend, t); osc.frequency.exponentialRampToValueAtTime(f, t + 0.03); }
      env.gain.setValueAtTime(0, t);
      env.gain.linearRampToValueAtTime(pk, t + (o.a ?? 0.0006));
      env.gain.exponentialRampToValueAtTime(pk * 0.001, t + d);
      env.gain.linearRampToValueAtTime(0, t + d + 0.004);
      osc.connect(env); env.connect(out);
      osc.start(t); osc.stop(t + d + 0.01);
      if (t + d >= end) { end = t + d; last = osc; }
    }
    this._end(prev, last, end + 0.02);
    return end;
  }

  /** 1-3 ms transient click (the "contact" of an impact). */
  click(t, g = 0.6, hp = 2000, o = {}) {
    if (!this._click) {
      const n = Math.floor(this.sr * 0.004), b = this.ctx.createBuffer(1, n, this.sr), d = b.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = (this.r() * 2 - 1) * Math.exp(-i / (this.sr * 0.0006));
      d[0] = 1; d[1] = -0.7;
      this._click = b;
    }
    const prev = this._begin();
    const src = this._k(this.ctx.createBufferSource());
    src.buffer = this._click;
    if (o.rate) src.playbackRate.value = o.rate;
    let out = o.to;
    if (o.pan != null) out = this.panTo(o.pan, out);
    const fl = this.filter('highpass', [hp, null, 0.7], t, this.gain(g, out));
    src.connect(fl);
    src.start(t);
    this._end(prev, src, t + 0.01);
    return t + 0.005;
  }

  /** Body thump: a sine whose pitch falls f0 -> f1 over gt, with an optional 2nd harmonic for small speakers. */
  thump(t, f0, f1, gt, d, g, o = {}) {
    this.tone({ t, f: f0, f2: f1, gt, a: o.a ?? 0.0015, h: o.h ?? 0, d, g, to: o.to, pan: o.pan });
    if (o.h2 !== 0) this.tone({ t, f: f0 * 2, f2: f1 * 2, gt: gt * 0.8, a: 0.0015, d: d * 0.45, g: g * (o.h2 ?? 0.25), to: o.to, pan: o.pan });
  }

  /** Parallel formant bank (vowel) feeding 'to'; returns the input node. */
  formant(vowel, to, gain = 1, dry = 0.12) {
    const input = this.gain(1), out = this.gain(gain, to);
    for (const [f, q, g] of vowel) { const bp = this.filter('bandpass', [f, null, q], 0, this.gain(g * Math.sqrt(q) * 0.9, out)); input.connect(bp); }
    if (dry) input.connect(this.filter('lowpass', [vowel[0][0] * 1.4, null, 0.6], 0, this.gain(dry, out)));
    return input;
  }
}
