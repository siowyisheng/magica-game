// Chords, and helpers that write accompaniment lines (in the notation of
// notation.ts) from a section's chords: voice-led pads, arpeggios, bass lines,
// ostinatos and drum patterns. Melodies are written out by hand.

import { midiToNote, noteToMidi, PPQ } from './notation';

const S16 = PPQ / 4;

const QUALITY: Record<string, number[]> = {
  '': [0, 4, 7],
  m: [0, 3, 7],
  dim: [0, 3, 6],
  aug: [0, 4, 8],
  '5': [0, 7],
  sus2: [0, 2, 7],
  sus4: [0, 5, 7],
  '7': [0, 4, 7, 10],
  m7: [0, 3, 7, 10],
  maj7: [0, 4, 7, 11],
  dim7: [0, 3, 6, 9],
  m7b5: [0, 3, 6, 10],
  add9: [0, 4, 7, 14],
  madd9: [0, 3, 7, 14],
  m6: [0, 3, 7, 9],
  '7sus4': [0, 5, 7, 10],
};

export interface Chord {
  name: string;
  /** Pitch class of the root. */
  root: number;
  /** Pitch class of the bass (the root unless a slash chord). */
  bass: number;
  /** Intervals above the root. */
  intervals: number[];
}

export function parseChord(name: string): Chord {
  const m = /^([A-G][#b]?)([a-z0-9]*)(?:\/([A-G][#b]?))?$/.exec(name);
  if (!m || !(m[2] in QUALITY)) throw new Error(`unknown chord "${name}"`);
  const pc = (n: string) => ((noteToMidi(n + '4')! % 12) + 12) % 12;
  const root = pc(m[1]);
  return { name, root, bass: m[3] ? pc(m[3]) : root, intervals: QUALITY[m[2]] };
}

/** Every pitch class a chord holds. */
export function chordPcs(c: Chord): number[] {
  return [...new Set(c.intervals.map((i) => (c.root + i) % 12).concat(c.bass))];
}

export interface ChordSpan {
  chord: Chord;
  tick: number;
  len: number;
}

/**
 * A section's chords: bars split by `|`, chords within a bar by spaces, sharing the
 * bar equally unless given a length in beats (`Dm:3 C:1`). `%` repeats the bar before.
 */
export function parseChords(text: string, barTicks: number): ChordSpan[] {
  const spans: ChordSpan[] = [];
  let prev: string[] = [];
  const bars = text.split('|').map((b) => b.trim());
  bars.forEach((bar, i) => {
    const items = bar === '%' ? prev : bar.split(/\s+/).filter(Boolean);
    if (!items.length) throw new Error(`empty bar ${i + 1} in "${text}"`);
    prev = items;
    const parsed = items.map((it) => {
      const [n, beats] = it.split(':');
      return { chord: parseChord(n), beats: beats ? Number(beats) : null };
    });
    const fixed = parsed.reduce((s, p) => s + (p.beats ?? 0) * PPQ, 0);
    const free = parsed.filter((p) => p.beats === null).length;
    const each = free ? (barTicks - fixed) / free : 0;
    if (fixed > barTicks || (free === 0 && fixed !== barTicks)) throw new Error(`bar ${i + 1} of "${text}" does not add up`);
    let t = i * barTicks;
    for (const p of parsed) {
      const len = p.beats !== null ? p.beats * PPQ : each;
      spans.push({ chord: p.chord, tick: t, len });
      t += len;
    }
  });
  return spans;
}

/** A tick length as a notation length token (in 16ths, or a named length). */
export function lenToken(ticks: number): string {
  const named: Record<number, string> = { [16 * S16]: 'w', [12 * S16]: 'h.', [8 * S16]: 'h', [6 * S16]: 'q.', [4 * S16]: 'q', [3 * S16]: 'e.', [2 * S16]: 'e', [S16]: 's', [PPQ / 3]: 't' };
  if (named[ticks]) return named[ticks];
  if (ticks % S16 !== 0) throw new Error(`length ${ticks} ticks is not a whole number of 16ths`);
  return String(ticks / S16);
}

function tonesIn(pcs: number[], low: number, high: number): number[] {
  const out: number[] = [];
  for (let m = low; m <= high; m++) if (pcs.includes(((m % 12) + 12) % 12)) out.push(m);
  return out;
}

export interface PadOptions {
  low: string;
  high: string;
  /** Notes per chord (3 or 4). */
  voices?: number;
  /** Strike pattern per chord in 16ths, e.g. [4,4,4,4]; default holds the whole chord. */
  rhythm?: number[];
  flats?: boolean;
}

/** Block chords, each voiced close to the one before (smooth voice leading). */
export function pad(chords: ChordSpan[], o: PadOptions): string {
  const low = noteToMidi(o.low)!;
  const high = noteToMidi(o.high)!;
  const n = o.voices ?? 3;
  let prev: number[] | null = null;
  const out: string[] = [];
  for (const span of chords) {
    const pcs = span.chord.intervals.map((i) => (span.chord.root + i) % 12);
    const core = [...new Set(pcs)];
    const candidates: number[][] = [];
    // a narrow range may not fit a close voicing: let it reach a little higher
    for (let reach = 0; reach <= 7 && !candidates.length; reach++) {
      const top = high + reach;
      for (const start of tonesIn(core, low, low + 11)) {
        const v = [start];
        let m = start;
        while (v.length < n) {
          m++;
          if (m > top) break;
          if (core.includes(m % 12) && (v.length >= core.length || !v.some((x) => x % 12 === m % 12))) v.push(m);
        }
        // the voicing must hold the root and, if there is one, the third
        const has = (iv: number) => v.some((x) => x % 12 === (span.chord.root + iv) % 12);
        const third = span.chord.intervals.find((i) => i === 3 || i === 4);
        if (v.length === n && has(0) && (third === undefined || has(third))) candidates.push(v);
      }
    }
    if (!candidates.length) throw new Error(`no ${n}-note voicing of ${span.chord.name} between ${o.low} and ${o.high}`);
    const mid = (low + high) / 2;
    const cost = (v: number[]) => (prev ? v.reduce((s, x, i) => s + Math.abs(x - prev![i]), 0) : Math.abs(v[Math.floor(n / 2)] - mid));
    const best = candidates.reduce((a, b) => (cost(b) < cost(a) ? b : a));
    prev = best;
    const chord = `[${best.map((m) => midiToNote(m, o.flats)).join(' ')}]`;
    const rhythm = o.rhythm ?? [span.len / S16];
    let left = span.len;
    let i = 0;
    while (left > 0) {
      const l = Math.min(left, rhythm[i % rhythm.length] * S16);
      out.push(`${chord}:${lenToken(l)}`);
      left -= l;
      i++;
    }
  }
  return out.join(' ');
}

export interface PatternOptions {
  low: string;
  high?: string;
  flats?: boolean;
}

/**
 * A line from a per-bar step pattern over the chords, one character per 16th:
 * R root · 3 third · 5 fifth · 7 seventh · 8 root an octave up · 9 ninth · a to f the
 * chord's tones counted up from `low` (a = lowest) · L root an octave down · B the chord's bass
 * · - hold · . rest. Upper case X accents the next note (X5 = accented fifth).
 */
export function pattern(chords: ChordSpan[], steps: string, o: PatternOptions): string {
  const low = noteToMidi(o.low)!;
  const high = o.high ? noteToMidi(o.high)! : low + 24;
  const cells: string[] = [];
  for (let i = 0; i < steps.length; i++) {
    if (steps[i] === 'X') {
      cells.push('X' + steps[i + 1]);
      i++;
    } else cells.push(steps[i]);
  }
  const total = chords.reduce((s, c) => s + c.len, 0);
  const out: string[] = [];
  let held: string | null = null;
  let heldLen = 0;
  const flush = () => {
    if (held) out.push(`${held}:${lenToken(heldLen)}`);
    held = null;
    heldLen = 0;
  };
  for (let t = 0, k = 0; t < total; t += S16, k++) {
    const cell = cells[k % cells.length];
    const span = chords.find((c) => t >= c.tick - chords[0].tick && t < c.tick - chords[0].tick + c.len)!;
    const ch = span.chord;
    const accent = cell.length === 2;
    const sym = cell[cell.length - 1];
    const rootLow = tonesIn([ch.root], low, low + 11)[0];
    let midi: number | null = null;
    const iv = (n: number) => ch.intervals.find((i) => (n === 3 ? i === 3 || i === 4 : n === 5 ? i === 7 || i === 6 || i === 8 : n === 7 ? i === 10 || i === 11 || i === 9 : false));
    switch (sym) {
      case 'R':
        midi = rootLow;
        break;
      case '8':
        midi = rootLow + 12;
        break;
      case 'L':
        midi = rootLow - 12;
        break;
      case 'B':
        midi = tonesIn([ch.bass], low, low + 11)[0];
        break;
      case '9':
        midi = rootLow + 14;
        break;
      case '3':
      case '5':
      case '7': {
        const i = iv(Number(sym)) ?? (sym === '7' ? 12 : sym === '3' ? 7 : 7);
        midi = rootLow + i;
        break;
      }
      case 'a':
      case 'b':
      case 'c':
      case 'd':
      case 'e':
      case 'f': {
        const tones = tonesIn(chordPcs(ch), low, high);
        midi = tones[Math.min(tones.length - 1, sym.charCodeAt(0) - 97)];
        break;
      }
      case '-':
        if (held) heldLen += S16;
        else {
          out.push('r:s');
        }
        continue;
      case '.':
        flush();
        out.push('r:s');
        continue;
      default:
        throw new Error(`unknown pattern step "${sym}"`);
    }
    flush();
    held = `${accent ? '>' : ''}${midiToNote(midi!, o.flats)}`;
    heldLen = S16;
  }
  flush();
  return out.join(' ');
}

/** Arpeggio: the chord's tones from `low` to `high`, walked by `order` (indices, 0 = lowest), one per `step` 16ths. */
export function arp(chords: ChordSpan[], order: number[], o: PatternOptions & { step?: number }): string {
  const low = noteToMidi(o.low)!;
  const high = o.high ? noteToMidi(o.high)! : low + 19;
  const step = (o.step ?? 2) * S16;
  const out: string[] = [];
  let k = 0;
  for (const span of chords) {
    const tones = tonesIn(chordPcs(span.chord), low, high);
    for (let t = 0; t < span.len; t += step) {
      const idx = order[k++ % order.length];
      out.push(`${midiToNote(tones[Math.min(idx, tones.length - 1)], o.flats)}:${lenToken(Math.min(step, span.len - t))}`);
    }
  }
  return out.join(' ');
}

/**
 * Drums from step patterns, one character per 16th for every voice:
 * x hit · X accent · o soft · . nothing. Patterns repeat to fill `bars`.
 */
export function drums(bars: number, stepsPerBar: number, voices: Record<string, string>): string {
  const out: string[] = [];
  for (let s = 0; s < bars * stepsPerBar; s++) {
    const hits: { name: string; c: string }[] = [];
    for (const [name, p] of Object.entries(voices)) {
      const c = p[s % p.length];
      if (c !== '.' && c !== ' ') hits.push({ name, c });
    }
    if (!hits.length) {
      out.push('r:s');
      continue;
    }
    const level = hits.some((h) => h.c === 'X') ? '!ff' : hits.every((h) => h.c === 'o') ? '!p' : '!mf';
    const names = hits.map((h) => h.name);
    out.push(level, names.length === 1 ? `${names[0]}:s` : `[${names.join(' ')}]:s`);
  }
  return out.join(' ');
}

/** Move every note of a line by `semitones` (an octave is 12). */
export function transpose(line: string, semitones: number, flats = false): string {
  return line.replace(/(?<![a-z])([A-G](?:#|b)?-?\d)(?![a-z])/g, (m) => midiToNote(noteToMidi(m)! + semitones, flats));
}
