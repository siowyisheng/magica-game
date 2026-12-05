// Small shared pieces for writing Tracks.

import type { ChordSpan } from '../harmony';

export type C = ChordSpan[];

/** `bars` bars of rest in 4/4 (or 3/4 with `beats` 3). */
export const rest = (bars: number, beats = 4) => Array(bars).fill(beats === 4 ? 'r:w' : 'r:h.').join(' | ');

/** A step pattern that hits once at the start of every `every` bars (16 steps a bar). */
export const everyBars = (every: number, mark = 'X', steps = 16) => mark + '.'.repeat(every * steps - 1);

/** A fill on the last bar of every `every` bars. */
export const fillEvery = (every: number, fill: string, steps = 16) => '.'.repeat((every - 1) * steps) + fill;

/** Every part's volume times `by` (at most 1): to even out a quiet Track's loudness. */
export function louder<T extends Record<string, { volume: number }>>(parts: T, by: number): T {
  return Object.fromEntries(Object.entries(parts).map(([k, p]) => [k, { ...p, volume: Math.min(1, Math.round(p.volume * by * 100) / 100) }])) as T;
}
