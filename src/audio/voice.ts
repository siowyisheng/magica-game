// A small formant voice: a buzzing source (a throat) shaped by three vowel
// resonances (a mouth), with growl, breath and vibrato. It says no words: it
// grunts, shouts, roars, chants and cries on vowels alone.

import { noiseBuffer, type Ctx } from './synth';

export type Vowel = 'a' | 'e' | 'i' | 'o' | 'u' | 'ə' | 'æ';

/** Formants (Hz) of an adult voice; a Voice's `size` scales them. */
const FORMANTS: Record<Vowel, [number, number, number]> = {
  a: [730, 1090, 2440],
  e: [530, 1840, 2480],
  i: [300, 2250, 3000],
  o: [570, 840, 2410],
  u: [320, 870, 2240],
  ə: [500, 1450, 2500],
  æ: [660, 1720, 2410],
};

export interface Voice {
  /** Pitch of the throat (Hz). */
  pitch: number;
  /** Mouth size: formants are divided by it (2 = huge beast, 0.7 = small creature). */
  size: number;
  /** 0..1: growl (a rough, rattling throat). */
  rough: number;
  /** 0..1: breath mixed into the voice. */
  breath: number;
  /** The throat's tone: saw (full), square (hollow, nasal), triangle (soft, pure). */
  source?: OscillatorType;
  /** Vibrato depth in cents. */
  vibrato?: number;
}

export interface Syllable {
  /** A vowel, or two to glide between. */
  v: Vowel | [Vowel, Vowel];
  /** Seconds. */
  dur: number;
  /** Pitch at the start and end, as multiples of the voice's pitch. */
  p: [number, number];
  /** Loudness 0..1 (default 1). */
  g?: number;
  /** Gap before this syllable, in seconds. */
  gap?: number;
  /** A breathy onset consonant: h (a puff), k (a click), r (a rolled rattle), s (a hiss), m (closed hum). */
  c?: 'h' | 'k' | 'r' | 's' | 'm';
}

function formantsOf(v: Vowel, size: number): [number, number, number] {
  return FORMANTS[v].map((f) => f / size) as [number, number, number];
}

/** Say a run of syllables into `out` from time `t`; returns when it ends. */
export function utter(ctx: Ctx, out: AudioNode, t: number, voice: Voice, syllables: Syllable[], gain = 0.25, pan = 0): number {
  let at = t;
  const bus = ctx.createGain();
  bus.gain.value = gain;
  if (pan && 'createStereoPanner' in ctx) {
    const p = ctx.createStereoPanner();
    p.pan.value = pan;
    bus.connect(p).connect(out);
  } else bus.connect(out);
  for (const s of syllables) {
    at += s.gap ?? 0;
    sayOne(ctx, bus, at, voice, s);
    at += s.dur;
  }
  return at;
}

function sayOne(ctx: Ctx, out: AudioNode, t: number, voice: Voice, s: Syllable) {
  const [v0, v1] = Array.isArray(s.v) ? s.v : [s.v, s.v];
  const f0 = formantsOf(v0, voice.size);
  const f1 = formantsOf(v1, voice.size);
  const end = t + s.dur;
  const release = Math.min(0.12, s.dur * 0.4);
  const g = s.g ?? 1;

  // the throat
  const osc = ctx.createOscillator();
  osc.type = voice.source ?? 'sawtooth';
  osc.frequency.setValueAtTime(voice.pitch * s.p[0], t);
  osc.frequency.exponentialRampToValueAtTime(Math.max(20, voice.pitch * s.p[1]), end);
  if (voice.vibrato) {
    const lfo = ctx.createOscillator();
    const depth = ctx.createGain();
    lfo.frequency.value = 5.5;
    depth.gain.setValueAtTime(0, t);
    depth.gain.linearRampToValueAtTime(voice.vibrato, t + s.dur * 0.6);
    lfo.connect(depth).connect(osc.detune);
    lfo.start(t);
    lfo.stop(end + release);
  }
  let src: AudioNode = osc;
  // growl: the throat's loudness rattles at 30-60 Hz, and a subharmonic joins in
  if (voice.rough > 0) {
    const am = ctx.createGain();
    am.gain.value = 1 - voice.rough * 0.5;
    const lfo = ctx.createOscillator();
    lfo.type = 'square';
    lfo.frequency.value = 34 + voice.pitch / 12;
    const depth = ctx.createGain();
    depth.gain.value = voice.rough * 0.5;
    lfo.connect(depth).connect(am.gain);
    lfo.start(t);
    lfo.stop(end + release);
    osc.connect(am);
    const sub = ctx.createOscillator();
    sub.type = 'sawtooth';
    sub.frequency.setValueAtTime((voice.pitch * s.p[0]) / 2, t);
    sub.frequency.exponentialRampToValueAtTime(Math.max(15, (voice.pitch * s.p[1]) / 2), end);
    const subG = ctx.createGain();
    subG.gain.value = voice.rough * 0.6;
    sub.connect(subG).connect(am);
    sub.start(t);
    sub.stop(end + release);
    src = am;
  }

  // breath
  const breath = ctx.createBufferSource();
  breath.buffer = noiseBuffer(ctx);
  breath.loop = true;
  const breathG = ctx.createGain();
  breathG.gain.value = voice.breath * 0.6;
  breath.connect(breathG);

  // the mouth: three resonances, gliding between the vowels
  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, t);
  env.gain.exponentialRampToValueAtTime(g, t + Math.min(0.03, s.dur * 0.3));
  env.gain.setValueAtTime(g, Math.max(t + 0.03, end - release));
  env.gain.exponentialRampToValueAtTime(0.0001, end + release * 0.5);
  env.connect(out);
  const levels = [1, 0.6, 0.3];
  for (let i = 0; i < 3; i++) {
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(f0[i], t);
    bp.frequency.linearRampToValueAtTime(f1[i], end);
    bp.Q.value = f0[i] / (60 + 30 * i);
    const lv = ctx.createGain();
    lv.gain.value = levels[i] * 3;
    src.connect(bp);
    breathG.connect(bp);
    bp.connect(lv).connect(env);
  }

  // a high, small voice (a squeak, a chirp) sits above the vowel resonances: let its tone through directly
  const high = Math.min(1, Math.max(0, (voice.pitch * Math.max(s.p[0], s.p[1]) - 350) / 700));
  if (high > 0) {
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 6000;
    const direct = ctx.createGain();
    direct.gain.value = high * (voice.source === 'triangle' || voice.source === 'sine' ? 0.12 : 0.08);
    src.connect(lp).connect(direct).connect(env);
  }

  // the consonant before the vowel
  if (s.c) consonant(ctx, out, t, s.c, voice, g);
  osc.start(t);
  osc.stop(end + release);
  breath.start(t, (t * 3.7) % 1.5);
  breath.stop(end + release);
}

function consonant(ctx: Ctx, out: AudioNode, t: number, c: NonNullable<Syllable['c']>, voice: Voice, g: number) {
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer(ctx);
  src.loop = true;
  const f = ctx.createBiquadFilter();
  const env = ctx.createGain();
  let dur = 0.05;
  let level = 0.4;
  switch (c) {
    case 'h':
      f.type = 'bandpass';
      f.frequency.value = 1400 / voice.size;
      f.Q.value = 0.7;
      dur = 0.06;
      level = 0.5;
      break;
    case 'k':
      f.type = 'highpass';
      f.frequency.value = 2500;
      dur = 0.015;
      level = 0.9;
      break;
    case 's':
      f.type = 'highpass';
      f.frequency.value = 4500;
      dur = 0.12;
      level = 0.35;
      break;
    case 'r':
      f.type = 'bandpass';
      f.frequency.value = 600 / voice.size;
      f.Q.value = 1.5;
      dur = 0.09;
      level = 0.6;
      break;
    case 'm':
      f.type = 'lowpass';
      f.frequency.value = 400 / voice.size;
      dur = 0.08;
      level = 0.5;
      break;
  }
  const t0 = Math.max(0, t - dur * 0.5);
  env.gain.setValueAtTime(0.0001, t0);
  env.gain.exponentialRampToValueAtTime(level * g, Math.max(t0 + 0.002, t - dur * 0.3));
  env.gain.exponentialRampToValueAtTime(0.0001, t + dur * 0.5);
  if (c === 'r') {
    // a rolled r: the hiss rattles
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 28;
    const d = ctx.createGain();
    d.gain.value = level * g * 0.8;
    lfo.connect(d).connect(env.gain);
    lfo.start(t0);
    lfo.stop(t + dur);
  }
  src.connect(f).connect(env).connect(out);
  src.start(t0);
  src.stop(t + dur);
}
