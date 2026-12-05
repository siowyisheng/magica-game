import { describe, expect, it } from 'vitest';
import { FAMILIARS, MASTERS, createMatch, activeUnit, applyStep, kindOf } from '../rules';
import { generateRandomMap } from '../rules';
import { planStepAnim } from '../anim';
import { CREATURES, cry, type Cry } from './creatures';
import { turnCues } from './cues';

describe('creatures', () => {
  it('gives every Familiar and Master its own voice', () => {
    for (const k of [...FAMILIARS, ...MASTERS]) expect(CREATURES[k.id], k.id).toBeDefined();
  });

  it('every cry is a run of well-formed syllables', () => {
    const cries = new Set<Cry>(Object.values(CREATURES).flatMap((c) => [c.attack, c.magic, c.summon, c.death]));
    for (const c of cries) {
      const s = cry(c, 0.5);
      expect(s.length).toBeGreaterThan(0);
      const total = s.reduce((a, x) => a + x.dur + (x.gap ?? 0), 0);
      expect(total, c).toBeLessThan(1.3);
      for (const x of s) expect(x.p[0] > 0 && x.p[1] > 0).toBe(true);
    }
  });

  it('the Master cries out as it summons, and the Familiar answers', () => {
    const m = createMatch(generateRandomMap(20261127), { ai: [false, true], seed: 1 });
    const u = activeUnit(m)!;
    expect(kindOf(u).isMaster).toBe(true);
    const kind = 'imp';
    for (const dir of [0, 1, 2, 3, 4, 5] as const) {
      let res;
      try {
        res = applyStep(m, { type: 'summon', kind, dir });
      } catch {
        continue;
      }
      const anim = planStepAnim(m, { type: 'summon', kind, dir }, 0);
      const voices = turnCues(m, { unitId: u.id, command: { type: 'summon', kind, dir } }, anim, res.events, 0).filter((c) => c.sfx.name === 'voice');
      expect(voices.map((c) => (c.sfx as { kind: string }).kind)).toEqual([u.kind, kind]);
      return;
    }
    throw new Error('no hex to summon on');
  });
});
