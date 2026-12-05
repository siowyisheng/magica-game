// Music player: plays the Tracks' MIDI files on sampled instruments with a
// lookahead timer. A Track plays its intro once, loops its body, and after a
// while hands over (crossfading) to the next Track the Shuffle picks.

import { Sampler } from './sampler';
import { readMidi, type Compiled } from './score/song';
import { PPQ } from './score/notation';
import { reverbImpulse } from './synth';
import { TRACKS, type Track, type MusicContext, pickNextTrack, clashes, rulerTrack } from './tracks';

const midiUrls = import.meta.glob('./music/*.mid', { query: '?url', import: 'default', eager: true }) as Record<string, string>;

const LOOKAHEAD = 0.3;
/** Play a track for at least this long before moving on at a loop end. */
const MIN_PLAY_SEC = 150;
/** Earliest switch when the mood clashes (dawn / dusk, a sudden fight). */
const MIN_PLAY_BEFORE_CLASH = 40;

interface FlatNote {
  tick: number;
  len: number;
  midi: number;
  vel: number;
  part: number;
}

/** A Track loaded and ready: its notes in one time-ordered list. */
export interface Prepared {
  track: Track;
  song: Compiled;
  notes: FlatNote[];
  /** Index of the first note at or after the loop point. */
  loopIndex: number;
  secPerTick: number;
}

async function fetchMidi(id: string): Promise<Compiled> {
  const url = midiUrls[`./music/${id}.mid`];
  if (!url) throw new Error(`no MIDI file for ${id}`);
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${id}: ${res.status}`);
  return readMidi(new Uint8Array(await res.arrayBuffer()));
}

export function flatten(track: Track, song: Compiled): Prepared {
  const notes = song.parts.flatMap((p, part) => p.notes.map((n) => ({ ...n, part }))).sort((a, b) => a.tick - b.tick);
  return { track, song, notes, loopIndex: notes.findIndex((n) => n.tick >= song.loopTick), secPerTick: 60 / song.bpm / PPQ };
}

/** Per-part mixer strip: volume and pan into the bus, plus a reverb send. */
function strips(ctx: BaseAudioContext, song: Compiled, dry: AudioNode, wet: AudioNode): AudioNode[] {
  return song.parts.map((p) => {
    const g = ctx.createGain();
    g.gain.value = p.volume * p.volume * 1.6;
    const pan = ctx.createStereoPanner();
    pan.pan.value = p.pan;
    const send = ctx.createGain();
    send.gain.value = p.reverb;
    g.connect(pan);
    pan.connect(dry);
    pan.connect(send).connect(wet);
    return g;
  });
}

/** A small deterministic jitter, so repeated notes don't sound machine-stamped. */
function jitter(i: number): number {
  const x = Math.sin(i * 12.9898) * 43758.5453;
  return x - Math.floor(x) - 0.5;
}

function playFlat(sampler: Sampler, p: Prepared, outs: AudioNode[], n: FlatNote, t: number, i: number) {
  const part = p.song.parts[n.part];
  sampler.play(part.instrument, outs[n.part], {
    midi: n.midi,
    t: Math.max(t, t + (part.instrument === 'drums' ? 0 : jitter(i) * 0.008)),
    dur: n.len * p.secPerTick,
    vel: Math.max(1, Math.min(127, n.vel * (1 + jitter(i + 7) * 0.08))),
  });
}

/** Render a Track (intro then `loops` passes of its body) offline, for checks and previews. */
export async function renderTrack(track: Track, loops = 1, sampleRate = 44100): Promise<AudioBuffer> {
  const song = await fetchMidi(track.id);
  const p = flatten(track, song);
  const length = (song.loopTick + (song.endTick - song.loopTick) * loops) * p.secPerTick + 3;
  const ctx = new OfflineAudioContext(2, Math.ceil(length * sampleRate), sampleRate);
  const sampler = new Sampler(ctx);
  await Promise.all([...new Set(song.parts.map((x) => x.instrument))].map((id) => sampler.load(id)));
  const bus = ctx.createGain();
  bus.gain.value = 0.8;
  const reverb = ctx.createConvolver();
  reverb.buffer = reverbImpulse(ctx, 2.8, 2.5);
  const wet = ctx.createGain();
  wet.gain.value = 0.5;
  reverb.connect(wet).connect(bus);
  bus.connect(ctx.destination);
  const outs = strips(ctx, song, bus, reverb);
  let i = 0;
  for (const n of p.notes) if (n.tick < song.loopTick) playFlat(sampler, p, outs, n, n.tick * p.secPerTick, i++);
  for (let k = 0; k < loops; k++) {
    const base = (song.loopTick + k * (song.endTick - song.loopTick)) * p.secPerTick;
    for (let j = p.loopIndex; j >= 0 && j < p.notes.length; j++) {
      const n = p.notes[j];
      playFlat(sampler, p, outs, n, base + (n.tick - song.loopTick) * p.secPerTick, i++);
    }
  }
  return ctx.startRendering();
}

interface Playing {
  p: Prepared;
  gain: GainNode;
  outs: AudioNode[];
  /** Audio time at which tick 0 of the current pass falls (the intro's start, then each loop's virtual start). */
  origin: number;
  /** Index of the next note to schedule. */
  next: number;
  startedAt: number;
  /** Notes scheduled so far (for the jitter). */
  count: number;
}

export class MusicPlayer {
  private playing: Playing | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private history: string[] = [];
  private context: MusicContext = { timeOfDay: 'neutral', tension: 0.3 };
  private sampler: Sampler;
  private prepared = new Map<string, Promise<Prepared>>();
  private ready = new Map<string, Prepared>();
  /** The Track chosen to play next, being loaded. */
  private upcoming: Track | null = null;
  private pendingStart = false;
  private reverb: ConvolverNode;
  onTrackChange: (t: Track | null) => void = () => {};

  constructor(
    private ctx: AudioContext,
    private out: AudioNode,
    sampler?: Sampler,
    private rand: () => number = Math.random,
  ) {
    this.sampler = sampler ?? new Sampler(ctx);
    this.reverb = ctx.createConvolver();
    this.reverb.buffer = reverbImpulse(ctx, 2.8, 2.5);
    const wet = ctx.createGain();
    wet.gain.value = 0.5;
    this.reverb.connect(wet).connect(out);
  }

  get current(): Track | null {
    return this.playing?.p.track ?? null;
  }

  setContext(c: MusicContext) {
    const prev = this.context;
    this.context = c;
    // a ruler's Battle opens on its Region's intense Track
    if (c.ruler && c.region != null && !(prev.ruler && prev.region === c.region)) {
      const t = rulerTrack(c.region);
      if (this.current?.id !== t.id) this.switchTo(t, 2);
    }
  }

  /** Load a Track's MIDI file and instruments. */
  prepare(track: Track): Promise<Prepared> {
    let pr = this.prepared.get(track.id);
    if (!pr) {
      pr = fetchMidi(track.id).then(async (song) => {
        await Promise.all([...new Set(song.parts.map((x) => x.instrument))].map((id) => this.sampler.load(id)));
        const p = flatten(track, song);
        this.ready.set(track.id, p);
        return p;
      });
      pr.catch(() => this.prepared.delete(track.id));
      this.prepared.set(track.id, pr);
    }
    return pr;
  }

  start() {
    if (this.timer) return;
    this.timer = setInterval(() => this.tick(), 50);
    if (!this.playing) this.switchTo(this.upcoming ?? this.pick(), 0);
  }

  stop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    if (this.playing) this.fadeOut(this.playing, 1);
    this.playing = null;
    this.onTrackChange(null);
  }

  /** Move to another track now (crossfade). */
  skip() {
    this.switchTo(this.pick(), 2);
  }

  /** Briefly duck the music (under a victory sting, say). */
  duck(seconds: number, level = 0.25) {
    const p = this.playing;
    if (!p) return;
    const g = p.gain.gain;
    const now = this.ctx.currentTime;
    g.cancelScheduledValues(now);
    g.setValueAtTime(g.value, now);
    g.linearRampToValueAtTime(level, now + 0.3);
    g.setValueAtTime(level, now + seconds);
    g.linearRampToValueAtTime(1, now + seconds + 1.5);
  }

  private pick(): Track {
    return pickNextTrack(TRACKS, this.history, this.context, this.rand);
  }

  /** Switch to `track` as soon as it is loaded, fading the current one over `fade` seconds. */
  private switchTo(track: Track, fade: number) {
    this.upcoming = track;
    this.pendingStart = true;
    this.prepare(track).then(
      (p) => {
        if (this.upcoming !== track || !this.timer) return;
        this.upcoming = null;
        this.pendingStart = false;
        if (this.playing) this.fadeOut(this.playing, fade);
        this.begin(p, this.ctx.currentTime + (fade ? 0.6 : 0.1));
      },
      () => {
        // could not load (offline?): stay silent, or keep the current track
        if (this.upcoming === track) {
          this.upcoming = null;
          this.pendingStart = false;
        }
      },
    );
  }

  private begin(p: Prepared, at: number) {
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.linearRampToValueAtTime(1, at + 1.5);
    gain.connect(this.out);
    const outs = strips(this.ctx, p.song, gain, this.reverb);
    this.playing = { p, gain, outs, origin: at, next: 0, startedAt: at, count: 0 };
    this.history.push(p.track.id);
    if (this.history.length > 12) this.history.shift();
    this.onTrackChange(p.track);
  }

  private fadeOut(pl: Playing, seconds: number) {
    const now = this.ctx.currentTime;
    pl.gain.gain.cancelScheduledValues(now);
    pl.gain.gain.setValueAtTime(pl.gain.gain.value, now);
    pl.gain.gain.linearRampToValueAtTime(0.0001, now + seconds);
    setTimeout(() => pl.gain.disconnect(), (seconds + 4) * 1000);
  }

  private tick() {
    const pl = this.playing;
    if (!pl) return;
    const now = this.ctx.currentTime;
    const horizon = now + LOOKAHEAD;
    const { p } = pl;
    const spt = p.secPerTick;
    // switch early when the mood clearly clashes, at a bar line
    if (!this.pendingStart && now - pl.startedAt > MIN_PLAY_BEFORE_CLASH && clashes(p.track, this.context)) this.switchTo(this.pick(), 3);
    for (;;) {
      if (pl.next >= p.notes.length || pl.next < 0) {
        const loopEnd = pl.origin + p.song.endTick * spt;
        if (loopEnd > horizon) return;
        if (loopEnd - pl.startedAt >= MIN_PLAY_SEC && !this.pendingStart) {
          // choose the next track; it starts once loaded, this one loops meanwhile
          this.switchTo(this.pick(), 3);
        }
        // the next pass starts at the loop point
        pl.origin = loopEnd - p.song.loopTick * spt;
        pl.next = p.loopIndex;
        if (pl.next < 0) return;
      }
      const n = p.notes[pl.next];
      const t = pl.origin + n.tick * spt;
      if (t > horizon) return;
      if (t >= now - 0.02) playFlat(this.sampler, p, pl.outs, n, Math.max(t, now), pl.count++);
      pl.next++;
    }
  }
}
