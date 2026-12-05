// A Track as written (SongDef: sections of chords and lines in the notation),
// compiled to timed notes per part, and written to / read from a Standard MIDI File.

import { programOf, instrumentForProgram, type InstrumentId } from '../instruments';
import { parseLine, PPQ, type NoteEvent } from './notation';
import { parseChords, type ChordSpan } from './harmony';

export type Energy = 'calm' | 'mid' | 'intense';
export type Mood = 'day' | 'night' | 'any';

export interface PartDef {
  instrument: InstrumentId;
  /** Channel volume 0..1. */
  volume: number;
  /** -1 (left) .. 1 (right). */
  pan?: number;
  /** Reverb send 0..1. */
  reverb?: number;
}

export type LineDef = string | ((chords: ChordSpan[]) => string);

export interface SectionDef {
  /** Chords, bar by bar (see parseChords); also sets the section's length. */
  chords: string;
  lines: Record<string, LineDef>;
}

export interface SongDef {
  id: string;
  name: string;
  /** Index of the Campaign Region (0 = the Greenmeads … 4 = the Ember Citadel). */
  region: number;
  energy: Energy;
  mood: Mood;
  bpm: number;
  /** Quarter-note beats per bar. */
  beats: 3 | 4;
  /** Every pitch class the Track may use, e.g. "D E F G A Bb C C#". */
  pitches: string;
  parts: Record<string, PartDef>;
  sections: Record<string, SectionDef>;
  /** Sections played once at the start. */
  intro: string[];
  /** Sections that then loop. */
  body: string[];
}

export interface CompiledPart {
  name: string;
  instrument: InstrumentId;
  volume: number;
  pan: number;
  reverb: number;
  notes: NoteEvent[];
}

/** A Track ready to play: notes in ticks (PPQ per quarter), the body looping from loopTick to endTick. */
export interface Compiled {
  bpm: number;
  beats: number;
  loopTick: number;
  endTick: number;
  parts: CompiledPart[];
}

export function barTicksOf(song: { beats: number }) {
  return song.beats * PPQ;
}

/** Compile a song; throws, naming the section and part, on any notation error or a line of the wrong length. */
export function compileSong(song: SongDef): Compiled {
  const bar = barTicksOf(song);
  const parts: CompiledPart[] = Object.entries(song.parts).map(([name, p]) => ({
    name,
    instrument: p.instrument,
    volume: p.volume,
    pan: p.pan ?? 0,
    reverb: p.reverb ?? 0.3,
    notes: [],
  }));
  let tick = 0;
  let loopTick = 0;
  const order = [...song.intro.map((s) => ({ s, intro: true })), ...song.body.map((s) => ({ s, intro: false }))];
  let first = true;
  for (const { s, intro } of order) {
    if (!intro && first) {
      loopTick = tick;
      first = false;
    }
    const sec = song.sections[s];
    if (!sec) throw new Error(`${song.id}: no section "${s}"`);
    const chords = parseChords(sec.chords, bar);
    const length = chords.reduce((a, c) => a + c.len, 0);
    for (const [name, def] of Object.entries(sec.lines)) {
      const part = parts.find((p) => p.name === name);
      if (!part) throw new Error(`${song.id} ${s}: no part "${name}"`);
      let parsed;
      try {
        parsed = parseLine(typeof def === 'function' ? def(chords) : def, bar);
      } catch (e) {
        throw new Error(`${song.id} ${s} ${name}: ${(e as Error).message}`);
      }
      if (parsed.length !== length) throw new Error(`${song.id} ${s} ${name}: ${parsed.length / bar} bars, the section has ${length / bar}`);
      for (const n of parsed.notes) part.notes.push({ ...n, tick: n.tick + tick });
    }
    tick += length;
  }
  for (const p of parts) p.notes.sort((a, b) => a.tick - b.tick || a.midi - b.midi);
  return { bpm: song.bpm, beats: song.beats, loopTick, endTick: tick, parts: parts.filter((p) => p.notes.length) };
}

// ---------- Standard MIDI File ----------

const DRUM_CHANNEL = 9;

function varLen(n: number): number[] {
  const bytes = [n & 0x7f];
  while ((n >>= 7)) bytes.unshift((n & 0x7f) | 0x80);
  return bytes;
}

function chunk(type: string, data: number[]): number[] {
  const len = data.length;
  return [...type].map((c) => c.charCodeAt(0)).concat([(len >>> 24) & 255, (len >>> 16) & 255, (len >>> 8) & 255, len & 255], data);
}

function text(s: string): number[] {
  return [...new TextEncoder().encode(s)];
}

type Ev = { tick: number; order: number; bytes: number[] };

function track(events: Ev[], endTick: number): number[] {
  events.sort((a, b) => a.tick - b.tick || a.order - b.order);
  const out: number[] = [];
  let t = 0;
  for (const e of events) {
    out.push(...varLen(e.tick - t), ...e.bytes);
    t = e.tick;
  }
  out.push(...varLen(endTick - t), 0xff, 0x2f, 0x00);
  return chunk('MTrk', out);
}

/** Write a compiled Track as a format-1 MIDI file: a conductor track (tempo, metre, a "loop" marker) and one track per part. */
export function writeMidi(c: Compiled, title: string): Uint8Array {
  const tempo = Math.round(60_000_000 / c.bpm);
  const conductor: Ev[] = [
    { tick: 0, order: 0, bytes: [0xff, 0x03, ...varLen(text(title).length), ...text(title)] },
    { tick: 0, order: 1, bytes: [0xff, 0x51, 0x03, (tempo >> 16) & 255, (tempo >> 8) & 255, tempo & 255] },
    { tick: 0, order: 2, bytes: [0xff, 0x58, 0x04, c.beats, 2, 24, 8] },
    { tick: c.loopTick, order: 3, bytes: [0xff, 0x06, 0x04, ...text('loop')] },
  ];
  const tracks = [track(conductor, c.endTick)];
  let channel = 0;
  for (const p of c.parts) {
    const drums = p.instrument === 'drums';
    const ch = drums ? DRUM_CHANNEL : channel++;
    if (channel === DRUM_CHANNEL) channel++;
    const evs: Ev[] = [
      { tick: 0, order: 0, bytes: [0xff, 0x03, ...varLen(text(p.name).length), ...text(p.name)] },
      { tick: 0, order: 1, bytes: [0xb0 | ch, 7, Math.round(p.volume * 127)] },
      { tick: 0, order: 2, bytes: [0xb0 | ch, 10, Math.round((p.pan + 1) * 63.5)] },
      { tick: 0, order: 3, bytes: [0xb0 | ch, 91, Math.round(p.reverb * 127)] },
    ];
    if (!drums) evs.push({ tick: 0, order: 4, bytes: [0xc0 | ch, programOf(p.instrument)] });
    for (const n of p.notes) {
      evs.push({ tick: n.tick, order: 6, bytes: [0x90 | ch, n.midi, n.vel] });
      evs.push({ tick: n.tick + n.len, order: 5, bytes: [0x80 | ch, n.midi, 0] });
    }
    tracks.push(track(evs, c.endTick));
  }
  const header = chunk('MThd', [0, 1, 0, tracks.length, (PPQ >> 8) & 255, PPQ & 255]);
  return new Uint8Array([...header, ...tracks.flat()]);
}

/** Read a MIDI file written by writeMidi (or edited since in a sequencer) back into a playable Track. */
export function readMidi(bytes: Uint8Array): Compiled {
  let i = 0;
  const u32 = () => ((bytes[i++] << 24) | (bytes[i++] << 16) | (bytes[i++] << 8) | bytes[i++]) >>> 0;
  const u16 = () => (bytes[i++] << 8) | bytes[i++];
  const vlq = () => {
    let n = 0;
    let b;
    do {
      b = bytes[i++];
      n = (n << 7) | (b & 0x7f);
    } while (b & 0x80);
    return n;
  };
  const tag = () => String.fromCharCode(bytes[i++], bytes[i++], bytes[i++], bytes[i++]);
  if (tag() !== 'MThd') throw new Error('not a MIDI file');
  u32();
  u16();
  const ntracks = u16();
  const division = u16();
  const scale = PPQ / division;
  let bpm = 120;
  let beats = 4;
  let loopTick = 0;
  let endTick = 0;
  const parts: CompiledPart[] = [];
  for (let k = 0; k < ntracks; k++) {
    if (tag() !== 'MTrk') throw new Error('bad track');
    const end = u32() + i;
    let tick = 0;
    let status = 0;
    let name = `part${k}`;
    const chans = new Map<number, { program: number; volume: number; pan: number; reverb: number; notes: NoteEvent[]; open: Map<number, NoteEvent> }>();
    const chan = (c: number) => {
      let s = chans.get(c);
      if (!s) chans.set(c, (s = { program: 0, volume: 100 / 127, pan: 0, reverb: 0.3, notes: [], open: new Map() }));
      return s;
    };
    while (i < end) {
      tick += vlq();
      const t = Math.round(tick * scale);
      let b = bytes[i];
      if (b & 0x80) {
        status = b;
        i++;
      } else b = status;
      if (status === 0xff) {
        const type = bytes[i++];
        const len = vlq();
        const data = bytes.subarray(i, i + len);
        i += len;
        if (type === 0x51) bpm = 60_000_000 / ((data[0] << 16) | (data[1] << 8) | data[2]);
        else if (type === 0x58) beats = data[0];
        else if (type === 0x06 && new TextDecoder().decode(data) === 'loop') loopTick = t;
        else if (type === 0x03) name = new TextDecoder().decode(data);
        else if (type === 0x2f) endTick = Math.max(endTick, t);
        continue;
      }
      if (status === 0xf0 || status === 0xf7) {
        i += vlq();
        continue;
      }
      const kind = status & 0xf0;
      const c = status & 0x0f;
      const d1 = bytes[i++];
      const d2 = kind === 0xc0 || kind === 0xd0 ? 0 : bytes[i++];
      const s = chan(c);
      if (kind === 0x90 && d2 > 0) {
        const n = { tick: t, len: 0, midi: d1, vel: d2 };
        s.notes.push(n);
        s.open.set(d1, n);
      } else if (kind === 0x80 || (kind === 0x90 && d2 === 0)) {
        const n = s.open.get(d1);
        if (n) {
          n.len = t - n.tick;
          s.open.delete(d1);
        }
      } else if (kind === 0xc0) s.program = d1;
      else if (kind === 0xb0 && d1 === 7) s.volume = d2 / 127;
      else if (kind === 0xb0 && d1 === 10) s.pan = d2 / 63.5 - 1;
      else if (kind === 0xb0 && d1 === 91) s.reverb = d2 / 127;
    }
    i = end;
    for (const [c, s] of chans) {
      if (!s.notes.length) continue;
      const instrument = c === DRUM_CHANNEL ? 'drums' : instrumentForProgram(s.program);
      if (!instrument) throw new Error(`no instrument for program ${s.program}`);
      parts.push({ name, instrument, volume: s.volume, pan: Math.max(-1, Math.min(1, s.pan)), reverb: s.reverb, notes: s.notes });
    }
  }
  return { bpm, beats, loopTick, endTick, parts };
}
