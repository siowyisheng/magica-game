import { describe, expect, it } from 'vitest';
import { TRACKS, pickNextTrack, trackScore, clashes, rulerTrack, type Track } from './tracks';
import { turnCues, battleTension } from './cues';
import { createMatch, activeUnit, applyStep } from '../rules';
import { planStepAnim } from '../anim';
import { generateRandomMap as makeTestMap } from '../rules';

/** A fixed random map (the same every run): Scaffold Ford is gone. */
const TEST_MAP = makeTestMap(20261127);

describe('Shuffle', () => {
  const seq = () => {
    let i = 0;
    return () => (i++ * 0.618034) % 1;
  };
  const lcg = () => {
    let x = 0;
    return () => (x = (x * 9301 + 49297) % 233280) / 233280;
  };
  const night = { timeOfDay: 'night' as const, tension: 0.3 };
  const count = (ctx: Parameters<typeof pickNextTrack>[2]) => {
    const rand = lcg();
    const counts: Record<string, number> = {};
    for (let i = 0; i < 3000; i++) {
      const t = pickNextTrack(TRACKS, [], ctx, rand);
      counts[t.id] = (counts[t.id] ?? 0) + 1;
    }
    return (pred: (t: Track) => boolean) => TRACKS.filter(pred).reduce((s, t) => s + (counts[t.id] ?? 0), 0) / TRACKS.filter(pred).length;
  };

  it('never repeats the last two tracks, and plays every track over a long session', () => {
    const rand = seq();
    const history: string[] = [];
    for (let i = 0; i < 400; i++) {
      const t = pickNextTrack(TRACKS, history, { timeOfDay: i % 20 < 10 ? 'day' : 'night', tension: (i % 7) / 7 }, rand);
      expect(t.id).not.toBe(history[history.length - 1]);
      expect(t.id).not.toBe(history[history.length - 2]);
      history.push(t.id);
    }
    expect(new Set(history).size).toBe(TRACKS.length);
  });

  it('favours tracks that fit the Time of Day and tension', () => {
    const avg = count(night);
    expect(avg((t) => t.mood === 'night')).toBeGreaterThan(avg((t) => t.mood === 'day'));
    const calm = TRACKS.find((t) => t.mood === 'night' && t.energy < 0.3)!;
    const day = TRACKS.find((t) => t.mood === 'day')!;
    expect(trackScore(calm, night)).toBeGreaterThan(trackScore(day, night));
  });

  it("favours a Campaign Battle's Region", () => {
    const avg = count({ timeOfDay: 'neutral', tension: 0.5, region: 2 });
    expect(avg((t) => t.region === 2)).toBeGreaterThan(2 * avg((t) => t.region !== 2));
  });

  it("opens a ruler's Battle on its Region's intense Track", () => {
    for (let r = 0; r < 5; r++) {
      const t = rulerTrack(r);
      expect(t.region).toBe(r);
      expect(t.energy).toBe(Math.max(...TRACKS.filter((x) => x.region === r).map((x) => x.energy)));
    }
  });

  it('flags a day track at night as clashing', () => {
    expect(clashes(TRACKS.find((t) => t.mood === 'day')!, night)).toBe(true);
    expect(clashes(TRACKS.find((t) => t.mood === 'night' && t.energy < 0.3)!, night)).toBe(false);
  });
});

describe('turn sound cues', () => {
  it('plays a step per hex moved and nothing before the move', () => {
    const m = createMatch(TEST_MAP, { ai: [false, true], seed: 1 });
    const u = activeUnit(m)!;
    const to = { q: u.pos.q, r: u.pos.r - 2 };
    const { events } = applyStep(m, { type: 'move', to });
    const anim = planStepAnim(m, { type: 'move', to }, 0);
    const cues = turnCues(m, { unitId: u.id, command: { type: 'wait' } }, anim, events, 0);
    const steps = cues.filter((c) => c.sfx.name === 'step');
    expect(steps.length).toBeGreaterThanOrEqual(2);
    expect(cues.every((c) => c.at >= 0 && c.at <= anim.duration + 1000)).toBe(true);
  });

  it('rates a fresh match as calm', () => {
    const m = createMatch(TEST_MAP, { ai: [false, true], seed: 1 });
    expect(battleTension(m)).toBeLessThan(0.4);
  });
});
