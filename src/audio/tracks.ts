// The Tracks as the player sees them (name, Region, Time of Day, energy), and the
// Shuffle that picks the next one.

import { SONGS } from './score/tracks';
import type { Mood } from './score/song';

export type { Mood };

export interface Track {
  id: string;
  name: string;
  /** Campaign Region (0..4). */
  region: number;
  /** Time of Day it suits best. */
  mood: Mood;
  /** 0 = calm, 1 = intense; matched against the battle's tension. */
  energy: number;
}

const ENERGY = { calm: 0.2, mid: 0.55, intense: 0.9 } as const;

export const TRACKS: Track[] = SONGS.map((s) => ({ id: s.id, name: s.name, region: s.region, mood: s.mood, energy: ENERGY[s.energy] }));

export interface MusicContext {
  timeOfDay: 'day' | 'night' | 'neutral';
  /** 0..1 */
  tension: number;
  /** In a Campaign Battle: its Region. */
  region?: number | null;
  /** In a Campaign Battle against a Region's ruler. */
  ruler?: boolean;
}

/** How well a track suits the moment; higher is better. */
export function trackScore(track: Track, ctx: MusicContext): number {
  let s = 0;
  if (track.mood === 'any') s += 0.6;
  else if (ctx.timeOfDay === 'neutral') s += 0.4;
  else s += track.mood === ctx.timeOfDay ? 1.5 : -1.2;
  s -= 2 * Math.abs(track.energy - ctx.tension);
  if (ctx.region != null && track.region === ctx.region) s += 1.2;
  return s;
}

/** The Track a ruler's Battle opens on: its Region's intense one. */
export function rulerTrack(region: number): Track {
  return TRACKS.filter((t) => t.region === region).reduce((a, b) => (b.energy > a.energy ? b : a));
}

/**
 * Pick the next track: never the one just played, the one before it only if
 * nothing else is left, and otherwise a weighted random choice favouring
 * tracks that fit the Time of Day, the battle's tension and the Region.
 * `history` is most recent last.
 */
export function pickNextTrack(tracks: Track[], history: string[], ctx: MusicContext, rand: () => number): Track {
  const last = history[history.length - 1];
  const prev = history[history.length - 2];
  let pool = tracks.filter((t) => t.id !== last && t.id !== prev);
  if (!pool.length) pool = tracks.filter((t) => t.id !== last);
  if (!pool.length) pool = tracks;
  // tracks not heard for a while get a small boost
  const recency = (t: Track) => {
    const i = history.lastIndexOf(t.id);
    return i < 0 ? 0.6 : Math.min(0.6, (history.length - 1 - i) * 0.15);
  };
  const weights = pool.map((t) => Math.exp(2 * (trackScore(t, ctx) + recency(t))));
  const total = weights.reduce((a, b) => a + b, 0);
  let x = rand() * total;
  for (let i = 0; i < pool.length; i++) {
    x -= weights[i];
    if (x <= 0) return pool[i];
  }
  return pool[pool.length - 1];
}

/** True when the playing track clearly clashes with the moment (switch early). */
export function clashes(track: Track, ctx: MusicContext): boolean {
  return (track.mood !== 'any' && ctx.timeOfDay !== 'neutral' && track.mood !== ctx.timeOfDay) || Math.abs(track.energy - ctx.tension) > 0.55;
}
