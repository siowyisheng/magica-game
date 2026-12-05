// The music notation the Tracks are written in, and its parser.
//
// A line is a string of space-separated tokens, read left to right:
//   D5 F#4 Bb3     a note: letter, optional # or b, octave (C4 = middle C = MIDI 60)
//   D5:q           with a length: w h q e s (whole … 16th), t (8th triplet), a number
//                  of 16ths (D5:6), or any of those dotted (q.). Lengths are sticky.
//   r r:h          a rest
//   [D4 F4 A4]:h   a chord
//   -  -:e         holds the previous note or chord on (a tie), by the current length
//   !pp … !ff      dynamics, sticky; a leading > accents one note (>D5)
//   |              a bar line: checks that the bar is full
//   ( … )x3        repeats a group
//   kick snare …   on the drum kit, drum names stand for notes (see DRUM_KEYS)

export const PPQ = 480;
const S16 = PPQ / 4;

export const DRUM_KEYS: Record<string, number> = {
  kick: 36,
  snare: 38,
  ftom: 41,
  hat: 42,
  tom: 45,
  crash: 49,
  tamb: 54,
  crash2: 57,
  conga: 64,
};

const DYN: Record<string, number> = { ppp: 28, pp: 40, p: 55, mp: 70, mf: 84, f: 98, ff: 112, fff: 124 };
const LETTER: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

export interface NoteEvent {
  /** Start, in ticks from the line's start. */
  tick: number;
  /** Length in ticks. */
  len: number;
  midi: number;
  vel: number;
}

export function noteToMidi(name: string): number | null {
  const m = /^([A-G])(#|b)?(-?\d)$/.exec(name);
  if (!m) return DRUM_KEYS[name] ?? null;
  return (Number(m[3]) + 1) * 12 + LETTER[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
}

const SHARPS = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const FLATS = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
export function midiToNote(midi: number, flats = false): string {
  return (flats ? FLATS : SHARPS)[((midi % 12) + 12) % 12] + (Math.floor(midi / 12) - 1);
}

export function lengthTicks(len: string): number {
  const dotted = len.endsWith('.');
  const base = dotted ? len.slice(0, -1) : len;
  let t: number;
  if (/^\d+$/.test(base)) t = Number(base) * S16;
  else {
    const table: Record<string, number> = { w: 16 * S16, h: 8 * S16, q: 4 * S16, e: 2 * S16, s: S16, t: PPQ / 3 };
    if (!(base in table)) throw new Error(`unknown length "${len}"`);
    t = table[base];
  }
  return dotted ? (t * 3) / 2 : t;
}

/** Split a line into tokens, expanding ( … )xN groups. */
function tokens(line: string): string[] {
  const raw = line.replace(/\(/g, ' ( ').replace(/\)(x\d+)?/g, (m) => ` ${m} `);
  const toks = raw.split(/\s+/).filter(Boolean);
  // re-join chords split by spaces: "[D4" "F4" "A4]:h"
  const joined: string[] = [];
  let chord: string[] | null = null;
  for (const t of toks) {
    if (chord) chord.push(t);
    else if (/^>?\[/.test(t)) chord = [t];
    else joined.push(t);
    if (chord && t.includes(']')) {
      joined.push(chord.join(' '));
      chord = null;
    }
  }
  if (chord) throw new Error('unclosed chord');
  const out: string[] = [];
  const stack: string[][] = [out];
  for (const t of joined) {
    if (t === '(') stack.push([]);
    else if (/^\)(x\d+)?$/.test(t)) {
      const g = stack.pop()!;
      if (!stack.length) throw new Error('unmatched )');
      const n = t.length > 1 ? Number(t.slice(2)) : 2;
      for (let i = 0; i < n; i++) stack[stack.length - 1].push(...g);
    } else stack[stack.length - 1].push(t);
  }
  if (stack.length !== 1) throw new Error('unclosed (');
  return out;
}

export interface ParsedLine {
  notes: NoteEvent[];
  /** Total length in ticks. */
  length: number;
}

/** Parse a line; `barTicks` is used to check bar lines. */
export function parseLine(line: string, barTicks: number, startVel = DYN.mf): ParsedLine {
  const notes: NoteEvent[] = [];
  let tick = 0;
  let len = PPQ;
  let vel = startVel;
  let last: NoteEvent[] = [];
  for (const tok of tokens(line)) {
    if (tok === '|') {
      if (tick % barTicks !== 0) throw new Error(`bar line at ${tick / barTicks} bars: the bar is not full (${line.slice(0, 60)}…)`);
      continue;
    }
    if (tok.startsWith('!')) {
      const d = DYN[tok.slice(1)];
      if (!d) throw new Error(`unknown dynamic ${tok}`);
      vel = d;
      continue;
    }
    let body = tok;
    let accent = false;
    if (body.startsWith('>')) {
      accent = true;
      body = body.slice(1);
    }
    const colon = body.lastIndexOf(':');
    let head = body;
    if (colon > 0) {
      len = lengthTicks(body.slice(colon + 1));
      head = body.slice(0, colon);
    }
    if (head === '-') {
      if (!last.length) throw new Error('a tie with nothing to hold');
      for (const n of last) n.len += len;
      tick += len;
      continue;
    }
    if (head === 'r') {
      last = [];
      tick += len;
      continue;
    }
    const names = head.startsWith('[') ? head.slice(1, -1).trim().split(/\s+/) : [head];
    last = [];
    for (const name of names) {
      const midi = noteToMidi(name);
      if (midi === null) throw new Error(`unknown note "${name}" in "${tok}"`);
      const n = { tick, len, midi, vel: Math.min(127, vel + (accent ? 18 : 0)) };
      notes.push(n);
      last.push(n);
    }
    tick += len;
  }
  return { notes, length: tick };
}
