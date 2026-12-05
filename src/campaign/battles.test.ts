import { describe, expect, it } from 'vitest';
import { hexKey, kindOf, LOADOUT_SIZE, type MapDef, neighbors, validateMap } from '../rules';
import { battleMap, enemyLoadout, REGIONS, startBattle } from './battle';
import { BATTLES } from './battles';
import { collectionBefore, STARTING_COLLECTION, UNLOCKS } from './collection';
import { FAMILIARS, MASTERS } from '../rules/kinds';

/** Stones on the map, by region: few early, so a high-MANA Master can still spend it all. */
const STONES: [number, number][] = [
  [3, 4],
  [4, 6],
  [5, 7],
  [6, 9],
  [6, 9],
];

/** Hexes reachable from `from` by a walker (no water, no Pits or Obstacles, climbing at most 1), or by a wader too. */
function reach(map: MapDef, from: MapDef['spawns'][0], wade: boolean): Set<string> {
  const at = new Map(map.hexes.map((h) => [hexKey(h.hex), h]));
  const blocked = new Set((map.obstacles ?? []).map((o) => hexKey(o.hex)));
  const level = (h: { height: number }) => Math.max(h.height, map.waterLevel);
  const ok = (h: { height: number; terrain: string }) => h.terrain !== 'pit' && (wade || h.height >= map.waterLevel);
  const seen = new Set([hexKey(from)]);
  const queue = [from];
  while (queue.length) {
    const c = queue.pop()!;
    const ch = at.get(hexKey(c))!;
    for (const n of neighbors(c)) {
      const k = hexKey(n);
      const nh = at.get(k);
      if (!nh || seen.has(k) || blocked.has(k) || !ok(nh) || Math.abs(level(nh) - level(ch)) > 1) continue;
      seen.add(k);
      queue.push(n);
    }
  }
  return seen;
}

describe('Campaign', () => {
  it('has 30 Battles, and its unlocks make up every Familiar exactly once', () => {
    expect(BATTLES).toHaveLength(30);
    const all = [...STARTING_COLLECTION, ...UNLOCKS];
    expect(new Set(all).size).toBe(40);
    expect([...all].sort()).toEqual(FAMILIARS.map((f) => f.id).sort());
    // every Grade 1 and Grade 3 to start, and two of Grade 6
    const grades = STARTING_COLLECTION.map((k) => kindOf(k).cost).sort((a, b) => a - b);
    expect(grades).toEqual([16, 16, 16, 16, 32, 32, 32, 32, 56, 56]);
  });

  it('uses a different enemy Master in every Battle', () => {
    const masters = BATTLES.map((b) => b.master);
    expect(new Set(masters).size).toBe(30);
    for (const m of masters) expect(MASTERS.some((k) => k.id === m)).toBe(true);
  });

  BATTLES.forEach((b, i) => {
    it(`Battle ${i + 1}, ${b.name}: a fair-to-play map on the curve`, () => {
      const { map, garrison } = battleMap(b, i);
      expect(validateMap(map)).toEqual([]);
      const region = Math.floor(i / 6);
      const stones = map.hexes.filter((h) => h.terrain === 'stone');
      const [lo, hi] = STONES[region];
      expect(stones.length, 'Stones on the map').toBeGreaterThanOrEqual(lo);
      expect(stones.length, 'Stones on the map').toBeLessThanOrEqual(hi);
      const g = map.stoneOwners!.filter((s) => s.owner === 0).length;
      const r = map.stoneOwners!.filter((s) => s.owner === 1).length;
      expect(r).toBeLessThanOrEqual(2);
      if (region === 0) expect([g, r]).toEqual([1, 0]);
      else if (region === 1) expect(g).toBe(r);
      else if (region === 2) expect(r).toBe(g + 1);
      else {
        expect(r).toBe(2);
        expect(g).toBeLessThanOrEqual(1);
      }
      // a walker can reach the enemy Master and every dry Stone; a wader every Stone
      const walk = reach(map, map.spawns[0], false);
      expect(walk.has(hexKey(map.spawns[1])), 'walk to the enemy Master').toBe(true);
      for (const s of stones) if (s.height >= map.waterLevel) expect(walk.has(hexKey(s.hex)), `walk to the Stone at ${hexKey(s.hex)}`).toBe(true);
      const wade = reach(map, map.spawns[0], true);
      for (const s of stones) expect(wade.has(hexKey(s.hex)), `wade to the Stone at ${hexKey(s.hex)}`).toBe(true);
      // the enemy has only the player's Collection and its Featured Familiar
      const loadout = enemyLoadout(i, b);
      expect(loadout.length).toBeLessThanOrEqual(LOADOUT_SIZE);
      expect(loadout).toContain(UNLOCKS[i]);
      expect(loadout).toContain(b.signature);
      const allowed = new Set([...collectionBefore(i), UNLOCKS[i]]);
      for (const k of loadout) expect(allowed.has(k)).toBe(true);
      for (const gk of garrison) {
        expect(loadout).toContain(gk.kind);
        expect(gk.kind).not.toBe(UNLOCKS[i]);
      }
      // it starts
      const m = startBattle(b, i, { master: 'regent', loadout: collectionBefore(i).slice(0, 20), signature: 'imp' }, 1);
      expect(m.sides[1].featured).toBe(UNLOCKS[i]);
      expect(m.map.theme).toBe(REGIONS[region].theme);
    });
  });
});
