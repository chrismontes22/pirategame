// Audio engine for "Pirate Invasion: Cursed Tides": public API used by the game.
//
// Nothing is synthesised in real time any more. Sound effects (src/core/sfx.js) and music tracks
// (src/core/music.js) are rendered once with OfflineAudioContexts into AudioBuffers; at runtime the
// engine only plays buffers. Rendering needs no user gesture, but to keep bot / headless runs idle it
// starts with the first unlock() (or the first playMusic() outside ?autotest).
//
//   const audio = new AudioEngine();
//   addEventListener('pointerdown', () => audio.unlock());
//   audio.playMusic('shores');
//   audio.play('hitFlesh', { pan: 0.4, pitch: 1.1, volume: 0.8 });
//
// Signal graph
//   sfx buffer ─► voice gain ─► panner ─┬───────────────────────────────────────► sfxBus ──┐
//                                       └─(per-sound wet)─► sfxSend ─► reverb ─► return ──┤
//   music buffer (4 ch) ─► splitter ─┬─ base L/R ───────────────┐                          │
//                                    └─ stem L/R ─► intensity ──┴► deck fade ─► musicIn    │
//   musicIn ─► muffle LPF ─► muffle gain ─► duck ─► musicVol ─────────────────────────────┤
//                                                    master gain ◄─────────────────────────┘
//                                                    └─► compressor ─► destination

import { SFX, SFX_ALIASES, SFX_PRIORITY, renderSfx } from './sfx.js';
import { renderTrack, TRACK_IDS } from './music.js';
import { impulse, clamp, smooth } from './audioKit.js';

const DEFAULT_VOLUMES = { master: 0.85, music: 0.68, sfx: 0.88 };
const VOICE_CAP = [28, 36, 44];   // max live sfx voices allowed for priority 0 (spammy) / 1 (normal) / 2 (important)
const DEFAULT_GAP_MS = 26;        // minimum retrigger interval when a sound doesn't specify one
const CROSSFADE_S = 1.2;
const GEM_WINDOW_MS = 480;        // 'gem' plays closer than this continue the rising streak
const GEM_SCALE = [0, 2, 4, 7, 9];  // the streak climbs a sparkling major pentatonic scale...
const GEM_MAX_STEPS = 15;         // ...soaring 3 full octaves for vacuuming dopamine!
const HIT_WINDOW_MS = 420;        // rapid hits escalate slightly in pitch for tactile combo momentum
const KILL_WINDOW_MS = 560;       // rapid kills climb gently for juicy multi-kill streaks
const HIT_KEYS = new Set(['hitFlesh', 'hitBone', 'hitMetal', 'hitEthereal', 'hitStone', 'hitCrit']);
const KILL_KEYS = new Set(['killFlesh', 'killBone', 'killEthereal', 'killStone']);
const MAX_TRACKS = 2;             // rendered tracks kept in memory (~40 MB each)
// Gain staging (slider values are squared for a perceptual curve, then trimmed).
const MASTER_TRIM = 1.32;
const MUSIC_TRIM = 0.94;
const SFX_TRIM = 1.14;
const REVERB_RETURN = 0.44;

const nowMs = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
const isBotRun = () => { try { return typeof location !== 'undefined' && /[?&]autotest\b/.test(location.search); } catch (e) { return false; } };
const stemGain = (x) => smooth(x, 0.15, 0.75);

/** Freeze an AudioParam at its current value so new automation starts from there. */
function hold(param, now) {
  if (param.cancelAndHoldAtTime) param.cancelAndHoldAtTime(now);
  else { param.cancelScheduledValues(now); param.setValueAtTime(param.value, now); }
}
/** Smoothly move an AudioParam towards a value (exponential approach, time constant tc). */
function glide(param, value, now, tc = 0.05) {
  hold(param, now);
  param.setTargetAtTime(value, now, tc);
}

/** One looping music track: a 4-channel buffer split into base mix and intensity stem. */
class Deck {
  constructor(engine, id, entry, when, fade) {
    const ctx = engine._ctx;
    this.id = id;
    const src = this.src = ctx.createBufferSource();
    src.buffer = entry.buffer;
    src.loop = true;
    const split = ctx.createChannelSplitter(4), base = ctx.createChannelMerger(2), stem = ctx.createChannelMerger(2);
    this.stem = ctx.createGain();
    this.out = ctx.createGain();
    src.connect(split);
    split.connect(base, 0, 0); split.connect(base, 1, 1);
    split.connect(stem, 2, 0); split.connect(stem, 3, 1);
    base.connect(this.out);
    stem.connect(this.stem); this.stem.connect(this.out);
    this.out.connect(engine._musicIn);
    this.nodes = [src, split, base, stem, this.stem, this.out];
    this.stem.gain.value = stemGain(engine._intensity);
    this.out.gain.setValueAtTime(0, when);
    this.out.gain.linearRampToValueAtTime(1, when + fade);
    src.onended = () => { for (const n of this.nodes) { try { n.disconnect(); } catch (e) { /* ignore */ } } };
    src.start(when);
    this.stopping = false;
  }
  setIntensity(x, now) { glide(this.stem.gain, stemGain(x), now, 0.6); }
  stop(now, fade) {
    if (this.stopping) return;
    this.stopping = true;
    hold(this.out.gain, now);
    this.out.gain.linearRampToValueAtTime(0, now + fade);
    try { this.src.stop(now + fade + 0.05); } catch (e) { /* ignore */ }
  }
}

export class AudioEngine {
  constructor() {
    this._ctx = null;           // created lazily by unlock()
    this._dead = false;         // true when Web Audio is unavailable: everything becomes a no-op
    this._vol = { ...DEFAULT_VOLUMES };
    this._musicId = null;       // requested track (remembered before unlock)
    this._intensity = 0.3;
    this._muffled = false;
    this._lastPlay = new Map();
    this._lastVariant = new Map();
    this._active = new Map();   // live voices per sound
    this._voices = 0;
    this._gemStreak = 0;
    this._gemLast = -1e9;
    this._hitStreak = 0;
    this._hitLast = -1e9;
    this._killStreak = 0;
    this._killLast = -1e9;
    this._resuming = false;
    this._sfx = new Map();      // name -> { buffers, ... } once rendered
    this._sfxStarted = false;
    this._sfxFirst = null;      // resolves when the priority sounds are rendered (music rendering waits for it)
    this._tracks = new Map();   // id -> { buffer, loopLen, used }
    this._renderQ = [];
    this._rendering = null;
    this._decks = [];
    this._deckId = null;
    this._lastStage = null;
  }

  /** All playable sound names (aliases included) / music track ids. */
  static get soundNames() { return [...Object.keys(SFX), ...Object.keys(SFX_ALIASES)]; }
  static get trackIds() { return TRACK_IDS.slice(); }

  get unlocked() { return !!this._ctx && this._ctx.state === 'running'; }

  /** Create / resume the AudioContext. Safe and cheap to call from every input event. */
  unlock() {
    const ctx = this._ctx;
    if (ctx) {
      if (ctx.state !== 'running' && ctx.state !== 'closed' && !this._resuming) {
        this._resuming = true;
        Promise.resolve(ctx.resume()).catch(() => {}).then(() => { this._resuming = false; this._syncMusic(); });
      }
      return;
    }
    if (this._dead) return;
    const AC = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
    if (!AC) { this._dead = true; return; }
    try {
      this._ctx = new AC({ latencyHint: 'interactive' });
      this._build();
    } catch (err) {
      this._ctx = null; this._dead = true;
      return;
    }
    if (this._ctx.state !== 'running') Promise.resolve(this._ctx.resume()).catch(() => {}).then(() => this._syncMusic());
    this._startSfx();
    if (this._musicId) this._requestRender(this._musicId, true);
    this._syncMusic();
  }

  _build() {
    const ctx = this._ctx, gain = (v = 1) => { const g = ctx.createGain(); g.gain.value = v; return g; };
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.knee.value = 12; comp.ratio.value = 5;
    comp.attack.value = 0.003; comp.release.value = 0.25;
    comp.connect(ctx.destination);
    this._master = gain(); this._master.connect(comp);

    const reverb = ctx.createConvolver();
    reverb.buffer = impulse(ctx, { seconds: 2.2, pre: 0.015, bright: 0.45, dark: 0.07 });
    const verbReturn = gain(REVERB_RETURN);
    reverb.connect(verbReturn); verbReturn.connect(this._master);

    this._sfxBus = gain(); this._sfxBus.connect(this._master);
    this._sfxSend = gain(); this._sfxSend.connect(reverb);

    this._musicIn = gain();
    this._musicFilter = ctx.createBiquadFilter();
    this._musicFilter.type = 'lowpass'; this._musicFilter.frequency.value = 20000; this._musicFilter.Q.value = 0.5;
    this._musicMuffle = gain();
    this._musicDuck = gain();
    this._musicVol = gain();
    this._musicIn.connect(this._musicFilter);
    this._musicFilter.connect(this._musicMuffle);
    this._musicMuffle.connect(this._musicDuck);
    this._musicDuck.connect(this._musicVol);
    this._musicVol.connect(this._master);

    this._applyVolumes(true);
    this._applyMuffle(true);
  }

  /** Render the sound bank: what is heard first (UI, hits, kills, pickups) is ready first. */
  _startSfx() {
    if (this._sfxStarted) return;
    this._sfxStarted = true;
    const store = (name, entry) => { if (entry && entry.buffers.length) this._sfx.set(name, entry); };
    const first = SFX_PRIORITY.filter((n) => SFX[n]), rest = Object.keys(SFX).filter((n) => !first.includes(n));
    // Music rendering waits for the priority batch (~1 s); the rest trickles in beside it on one thread.
    // A failed render just leaves those sounds silent.
    this._sfxFirst = Promise.resolve().then(() => renderSfx(first, { onSound: store, concurrency: 4 })).catch(() => {});
    this._sfxFirst.then(() => renderSfx(rest, { onSound: store, concurrency: 1 })).catch(() => {});
  }

  /** Set any subset of { master, music, sfx } (each 0..1); changes ramp smoothly. */
  setVolumes(v = {}) {
    for (const k of ['master', 'music', 'sfx']) {
      if (v && typeof v[k] === 'number' && Number.isFinite(v[k])) this._vol[k] = clamp(v[k], 0, 1);
    }
    this._applyVolumes(false);
  }

  _applyVolumes(instant) {
    if (!this._ctx) return;
    const now = this._ctx.currentTime, sq = (x) => x * x;
    const set = (param, value) => { if (instant) param.value = value; else glide(param, value, now, 0.06); };
    set(this._master.gain, sq(this._vol.master) * MASTER_TRIM);
    set(this._musicVol.gain, sq(this._vol.music) * MUSIC_TRIM);
    set(this._sfxBus.gain, sq(this._vol.sfx) * SFX_TRIM);
    set(this._sfxSend.gain, sq(this._vol.sfx) * SFX_TRIM);
  }

  /**
   * Play a sound effect. opts: { volume = 1, pitch = 1, pan = 0 }.
   * Unknown names, sounds still rendering, rate-limited repeats and plays beyond the voice caps are silently dropped.
   */
  play(name, opts) {
    const ctx = this._ctx;
    if (!ctx || ctx.state !== 'running') return;
    let key = name, def = SFX[name];
    if (!def && typeof name === 'string' && SFX_ALIASES[name]) { key = SFX_ALIASES[name]; def = SFX[key]; }
    if (!def) return;
    if (this._vol.sfx <= 0 || this._vol.master <= 0) return;
    const entry = this._sfx.get(key);
    if (!entry) return;
    const o = opts || {}, ms = nowMs();
    if (ms - (this._lastPlay.get(key) ?? -1e9) < (def.gap ?? DEFAULT_GAP_MS)) return;
    if (this._voices >= VOICE_CAP[def.pri ?? 1]) return;
    const live = this._active.get(key) || 0;
    if (def.poly && live >= def.poly) return;

    let k = clamp(Number(o.pitch) || 1, 0.25, 4);
    if (def.vary) k *= 1 + (Math.random() * 2 - 1) * def.vary;
    let vol = clamp(Number(o.volume ?? 1) || 0, 0, 2) * (def.vol ?? 0.5);
    if (key === 'gem') {
      const step = this._gemStep(ms);
      k *= Math.pow(2, (12 * Math.floor(step / GEM_SCALE.length) + GEM_SCALE[step % GEM_SCALE.length]) / 12);
      vol *= 1 - step * 0.022;      // keep the soaring top crystal-clear, never harsh
    } else if (HIT_KEYS.has(key)) {
      // dopamine combo momentum: rapid hits gently escalate pitch & crispness
      if (ms - this._hitLast <= HIT_WINDOW_MS) this._hitStreak = Math.min(10, this._hitStreak + 1);
      else this._hitStreak = 0;
      this._hitLast = ms;
      k *= 1 + this._hitStreak * (key === 'hitCrit' ? 0.018 : 0.024);
    } else if (KILL_KEYS.has(key)) {
      if (ms - this._killLast <= KILL_WINDOW_MS) this._killStreak = Math.min(8, this._killStreak + 1);
      else this._killStreak = 0;
      this._killLast = ms;
      k *= Math.pow(2, (this._killStreak * 0.65) / 12);
    }
    if (!(vol > 0.0005)) return;
    this._lastPlay.set(key, ms);

    // pick a variant, never the same one twice in a row
    const bufs = entry.buffers;
    let vi = Math.floor(Math.random() * bufs.length);
    if (bufs.length > 1 && vi === this._lastVariant.get(key)) vi = (vi + 1 + Math.floor(Math.random() * (bufs.length - 1))) % bufs.length;
    this._lastVariant.set(key, vi);

    try {
      const src = ctx.createBufferSource();
      src.buffer = bufs[vi];
      src.playbackRate.value = k;
      const out = ctx.createGain(), chain = [src, out];
      out.gain.value = vol;
      src.connect(out);
      let tail = out;
      const pan = clamp(Number(o.pan) || 0, -1, 1);
      if (pan && ctx.createStereoPanner) {
        const p = ctx.createStereoPanner();
        p.pan.value = pan;
        out.connect(p); tail = p; chain.push(p);
      }
      tail.connect(this._sfxBus);
      if (def.wet) {
        const w = ctx.createGain();
        w.gain.value = def.wet;
        tail.connect(w); w.connect(this._sfxSend); chain.push(w);
      }
      this._voices++;
      this._active.set(key, live + 1);
      src.onended = () => {
        for (const n of chain) { try { n.disconnect(); } catch (e) { /* ignore */ } }
        this._voices = Math.max(0, this._voices - 1);
        this._active.set(key, Math.max(0, (this._active.get(key) || 1) - 1));
      };
      src.start();
    } catch (err) { /* never let a sound break the game */ }
  }

  /** Advance the rising 'gem' streak: one scale step per quick pickup, wrapping after GEM_MAX_STEPS. */
  _gemStep(ms) {
    if (ms - this._gemLast <= GEM_WINDOW_MS) {
      this._gemStreak = this._gemStreak >= GEM_MAX_STEPS ? 0 : this._gemStreak + 1;
    } else this._gemStreak = 0;
    this._gemLast = ms;
    return this._gemStreak;
  }

  // ── Music ────────────────────────────────────────────────────────────────

  /** Crossfade to a track ('title' | 'shores' | 'cove' | 'caldera' | 'boss'); null fades out. */
  playMusic(trackId) {
    const id = trackId == null ? null : String(trackId);
    if (id !== null && !TRACK_IDS.includes(id)) return;
    if (id === this._musicId) return;
    this._musicId = id;
    if (id && id !== 'title' && id !== 'boss') this._lastStage = id;
    if (id && (this._ctx || !isBotRun())) {          // offline rendering needs no gesture: start early
      this._startSfx();
      this._requestRender(id, true);
    }
    this._syncMusic();
  }

  stopMusic() { this.playMusic(null); }

  /** 0..1: above ~0.15 the intensity stem (extra drums, ostinati, brass) fades in, fully at ~0.75. */
  setMusicIntensity(x) {
    const v = clamp(Number(x) || 0, 0, 1);
    if (Math.abs(v - this._intensity) < 0.01) return;
    this._intensity = v;
    if (!this._ctx) return;
    const now = this._ctx.currentTime;
    for (const d of this._decks) if (!d.stopping) d.setIntensity(v, now);
  }

  /** Muffle the music (pause menus): lowpass ~700 Hz and a slight dip. */
  setMuffled(on) {
    this._muffled = !!on;
    this._applyMuffle(false);
  }

  _applyMuffle(instant) {
    if (!this._ctx) return;
    const f = this._muffled ? 700 : 20000, g = this._muffled ? 0.7 : 1;
    if (instant) { this._musicFilter.frequency.value = f; this._musicMuffle.gain.value = g; return; }
    const now = this._ctx.currentTime;
    glide(this._musicFilter.frequency, f, now, this._muffled ? 0.12 : 0.2);
    glide(this._musicMuffle.gain, g, now, 0.15);
  }

  /** Briefly lower the music by amount (0..1) for the given seconds, then recover. */
  duck(amount = 0.5, seconds = 0.6) {
    if (!this._ctx) return;
    const now = this._ctx.currentTime, p = this._musicDuck.gain;
    const target = Math.min(clamp(1 - (Number(amount) || 0), 0, 1), p.value);
    hold(p, now);
    p.setTargetAtTime(target, now, 0.04);
    p.setTargetAtTime(1, now + Math.max(0.05, Number(seconds) || 0), 0.3);
  }

  /** Make the playing deck match the requested track (crossfading once it is rendered). */
  _syncMusic() {
    const ctx = this._ctx;
    if (!ctx || this._dead) return;
    const want = this._musicId;
    this._decks = this._decks.filter((d) => !d.stopping || ctx.currentTime < d.stopAt);
    if (want === this._deckId) return;
    const now = ctx.currentTime;
    if (want === null) {
      for (const d of this._decks) { d.stop(now, CROSSFADE_S); d.stopAt = now + CROSSFADE_S + 0.1; }
      this._deckId = null;
      return;
    }
    const entry = this._tracks.get(want);
    if (!entry || ctx.state !== 'running') return;      // keep the current track until the new one is ready
    for (const d of this._decks) { d.stop(now, CROSSFADE_S); d.stopAt = now + CROSSFADE_S + 0.1; }
    try {
      this._decks.push(new Deck(this, want, entry, now + 0.05, CROSSFADE_S));
      this._deckId = want;
      entry.used = nowMs();
    } catch (err) { return; }
    // prefetch what usually comes next: a stage leads to its boss, the boss back to the stage, the title to the first stage
    const next = want === 'boss' ? this._lastStage : want === 'title' ? (this._lastStage || 'shores') : 'boss';
    if (next) this._requestRender(next, false);
  }

  _requestRender(id, urgent) {
    if (!id || this._tracks.has(id) || this._rendering === id) return;
    this._renderQ = this._renderQ.filter((x) => x !== id);
    if (urgent) this._renderQ.unshift(id); else this._renderQ.push(id);
    this._pump();
  }

  _pump() {
    if (this._rendering || this._dead) return;
    while (this._renderQ.length && this._tracks.has(this._renderQ[0])) this._renderQ.shift();
    const id = this._renderQ.shift();
    if (!id) return;
    // a prefetch must not evict the track that is wanted or playing
    if (id !== this._musicId && this._tracks.size >= MAX_TRACKS && [...this._tracks.keys()].every((k) => k === this._musicId || k === this._deckId)) return;
    this._rendering = id;
    // in menus use most cores; during a run (stage or boss wanted) keep few render threads so the game keeps its frame rate
    const inGame = this._musicId && this._musicId !== 'title';
    const hw = (typeof navigator !== 'undefined' && navigator.hardwareConcurrency) || 4;
    Promise.resolve(this._sfxFirst)
      .then(() => renderTrack(id, { parallel: inGame ? (id === this._musicId ? 3 : 2) : clamp(hw - 2, 1, 6) }))
      .then((res) => {
        if (res && res.buffer) {
          this._tracks.set(id, { buffer: res.buffer, loopLen: res.loopLen, used: nowMs() });
          this._evict();
        }
      })
      .catch(() => { /* leave the track silent */ })
      .then(() => { this._rendering = null; this._syncMusic(); this._pump(); });
  }

  _evict() {
    while (this._tracks.size > MAX_TRACKS) {
      let victim = null, oldest = Infinity;
      for (const [k, v] of this._tracks) {
        if (k === this._musicId || k === this._deckId) continue;
        if (v.used < oldest) { oldest = v.used; victim = k; }
      }
      if (!victim) break;
      this._tracks.delete(victim);
    }
  }
}
