import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { SONGS } from './tracks';
import { compileSong, readMidi, writeMidi, barTicksOf } from './song';
import { noteToMidi, PPQ } from './notation';
import type { InstrumentId } from '../instruments';

/** Where each instrument sounds good (MIDI notes). */
const RANGE: Record<InstrumentId, [number, number]> = {
  flute: [60, 96], oboe: [58, 91], clarinet: [50, 91], horn: [34, 77], brass: [40, 84], trombone: [34, 72],
  strings: [28, 100], cello: [36, 76], contrabass: [28, 55], pizzicato: [28, 96], harp: [24, 103],
  celesta: [60, 108], sitar: [45, 84], choir: [43, 81], timpani: [38, 57], taiko: [30, 90], drums: [35, 81],
};
const UNPITCHED: InstrumentId[] = ['drums', 'taiko'];

describe('Tracks', () => {
  it('has 15 Tracks: one calm, one middling and one intense per Region, with distinct ids', () => {
    expect(SONGS).toHaveLength(15);
    expect(new Set(SONGS.map((s) => s.id)).size).toBe(15);
    for (let r = 0; r < 5; r++) expect(SONGS.filter((s) => s.region === r).map((s) => s.energy).sort()).toEqual(['calm', 'intense', 'mid']);
  });

  for (const song of SONGS) {
    describe(song.name, () => {
      const c = compileSong(song);
      const bar = barTicksOf(song);
      const seconds = (ticks: number) => (ticks / PPQ) * (60 / song.bpm);

      it('has an intro of at most 4 bars and a loop of 75 to 120 seconds', () => {
        expect(c.loopTick / bar).toBeLessThanOrEqual(4);
        expect(seconds(c.endTick - c.loopTick)).toBeGreaterThanOrEqual(75);
        expect(seconds(c.endTick - c.loopTick)).toBeLessThanOrEqual(120);
      });

      it('keeps every note in key, in its instrument range, and inside the Track (so the loop is seamless)', () => {
        const allowed = new Set(song.pitches.split(/\s+/).map((n) => (noteToMidi(n + '4')! % 12)));
        for (const p of c.parts) {
          const [lo, hi] = RANGE[p.instrument];
          for (const n of p.notes) {
            const where = `${p.name} at bar ${Math.floor(n.tick / bar) + 1}`;
            expect(n.midi, `${where}: out of range`).toBeGreaterThanOrEqual(lo);
            expect(n.midi, `${where}: out of range`).toBeLessThanOrEqual(hi);
            if (!UNPITCHED.includes(p.instrument)) expect(allowed.has(n.midi % 12), `${where}: ${n.midi} is not in key`).toBe(true);
            expect(n.tick + n.len, `${where}: rings past the end`).toBeLessThanOrEqual(c.endTick);
            expect(n.len).toBeGreaterThan(0);
          }
        }
      });

      it('has a melody playing through most of the loop', () => {
        const body = c.parts.flatMap((p) => p.notes).filter((n) => n.tick >= c.loopTick);
        const bars = new Set(body.map((n) => Math.floor(n.tick / bar)));
        expect(bars.size).toBe((c.endTick - c.loopTick) / bar);
      });

      it('matches its MIDI file', () => {
        const file = new Uint8Array(readFileSync(new URL(`../music/${song.id}.mid`, import.meta.url)));
        expect(file).toEqual(writeMidi(c, song.name));
        const back = readMidi(file);
        expect(back.loopTick).toBe(c.loopTick);
        expect(back.endTick).toBe(c.endTick);
        expect(back.bpm).toBeCloseTo(song.bpm, 2);
        expect(back.parts.map((p) => [p.instrument, p.notes.length])).toEqual(c.parts.map((p) => [p.instrument, p.notes.length]));
      });
    });
  }
});
