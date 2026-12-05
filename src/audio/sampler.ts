// Sampled instruments for the music: each instrument's zones are MP3s (see
// instruments/README.md), decoded on demand and pitched by playback rate.

import { MANIFEST as manifest, type InstrumentId } from './instruments';

export type { InstrumentId };

const binUrls = import.meta.glob('./instruments/*.bin', { query: '?url', import: 'default', eager: true }) as Record<string, string>;

interface ZoneData {
  lo: number;
  hi: number;
  pitch: number;
  loopStart: number;
  loopEnd: number;
  rate: number;
  at: number;
  len: number;
}

interface Zone extends ZoneData {
  buffer: AudioBuffer;
}

/** How each instrument speaks: attack and release in seconds, `ring` for one-shots (they sound at least this long), and a level trim. */
interface Voicing {
  attack: number;
  release: number;
  ring?: number;
  trim: number;
}

const VOICING: Record<InstrumentId, Voicing> = {
  strings: { attack: 0.09, release: 0.45, trim: 1 },
  cello: { attack: 0.05, release: 0.35, trim: 1 },
  contrabass: { attack: 0.04, release: 0.3, trim: 1.1 },
  choir: { attack: 0.18, release: 0.6, trim: 0.9 },
  horn: { attack: 0.04, release: 0.3, trim: 1 },
  brass: { attack: 0.02, release: 0.22, trim: 0.8 },
  trombone: { attack: 0.025, release: 0.22, trim: 1 },
  flute: { attack: 0.03, release: 0.2, trim: 0.9 },
  oboe: { attack: 0.02, release: 0.15, trim: 0.9 },
  clarinet: { attack: 0.02, release: 0.15, trim: 1 },
  pizzicato: { attack: 0.002, release: 0.25, ring: 0.6, trim: 1.1 },
  harp: { attack: 0.002, release: 0.6, ring: 1.6, trim: 1 },
  celesta: { attack: 0.002, release: 0.6, ring: 1.4, trim: 0.9 },
  sitar: { attack: 0.002, release: 0.4, ring: 1.2, trim: 0.9 },
  timpani: { attack: 0.002, release: 0.5, ring: 1.6, trim: 1.1 },
  taiko: { attack: 0.002, release: 0.4, ring: 1.4, trim: 1.2 },
  drums: { attack: 0.001, release: 0.2, ring: 1.2, trim: 1 },
};

export interface NoteSpec {
  midi: number;
  /** Start, in context time. */
  t: number;
  /** Held length in seconds. */
  dur: number;
  /** 1..127 */
  vel: number;
}

type FetchBin = (id: InstrumentId) => Promise<ArrayBuffer>;
const fetchBin: FetchBin = async (id) => {
  const url = binUrls[`./instruments/${id}.bin`];
  const res = await fetch(url);
  if (!res.ok) throw new Error(`instrument ${id}: ${res.status}`);
  return res.arrayBuffer();
};

export class Sampler {
  private loading = new Map<InstrumentId, Promise<Zone[]>>();
  private ready = new Map<InstrumentId, Zone[]>();

  constructor(
    private ctx: BaseAudioContext,
    private fetcher: FetchBin = fetchBin,
  ) {}

  isReady(id: InstrumentId) {
    return this.ready.has(id);
  }

  load(id: InstrumentId): Promise<Zone[]> {
    let p = this.loading.get(id);
    if (!p) {
      p = this.fetcher(id).then(async (bin) => {
        const zones: Zone[] = [];
        for (const z of manifest[id].zones as ZoneData[]) {
          const buffer = await this.ctx.decodeAudioData(bin.slice(z.at, z.at + z.len));
          zones.push({ ...z, buffer });
        }
        this.ready.set(id, zones);
        return zones;
      });
      // a failed load can be retried later
      p.catch(() => this.loading.delete(id));
      this.loading.set(id, p);
    }
    return p;
  }

  /** Play one note into `out`; returns when it falls silent. Silent (and returns `t`) if the instrument is not loaded. */
  play(id: InstrumentId, out: AudioNode, n: NoteSpec): number {
    const zones = this.ready.get(id);
    if (!zones) return n.t;
    const z = zones.find((z) => n.midi >= z.lo && n.midi <= z.hi) ?? nearest(zones, n.midi);
    const v = VOICING[id];
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = z.buffer;
    src.playbackRate.value = Math.pow(2, (n.midi * 100 - z.pitch) / 1200);
    const looped = z.loopStart > 0 && z.loopEnd > z.loopStart;
    if (looped) {
      src.loop = true;
      src.loopStart = z.loopStart / z.rate;
      src.loopEnd = z.loopEnd / z.rate;
    }
    const g = ctx.createGain();
    const level = v.trim * Math.pow(n.vel / 127, 1.6) * 0.5;
    // softer notes speak a little more slowly on bowed and blown instruments
    const attack = v.attack * (v.ring ? 1 : 1.6 - (n.vel / 127) * 0.6);
    const held = v.ring ? Math.max(n.dur, v.ring) : n.dur;
    const end = n.t + held;
    g.gain.setValueAtTime(0, n.t);
    g.gain.linearRampToValueAtTime(level, n.t + attack);
    g.gain.setValueAtTime(level, Math.max(n.t + attack, end));
    g.gain.setTargetAtTime(0, Math.max(n.t + attack, end), v.release / 3);
    src.connect(g).connect(out);
    const stop = end + v.release * 1.5;
    src.start(n.t);
    src.stop(looped ? stop : Math.min(stop, n.t + z.buffer.duration / src.playbackRate.value));
    src.onended = () => g.disconnect();
    return stop;
  }
}

function nearest(zones: Zone[], midi: number): Zone {
  let best = zones[0];
  for (const z of zones) if (Math.abs(midi - (z.lo + z.hi) / 2) < Math.abs(midi - (best.lo + best.hi) / 2)) best = z;
  return best;
}
