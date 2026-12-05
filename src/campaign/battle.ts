// A Campaign Battle: its hand-drawn map, its enemy, and the match it starts.

import { createMatch, facingToward, kindOf, LOADOUT_SIZE, type MapDef, type MapHex, type MapObstacle, type MatchState, maxHpOf, offsetToAxial, type SideId, turnDelay } from '../rules';
import { collectionBefore, UNLOCKS } from './collection';

/** The five regions of the World Map, six Battles each. */
export const REGIONS = [
  { name: 'The Greenmeads', theme: 'meadow' },
  { name: 'The Sunken Marsh', theme: 'ruins' },
  { name: 'The Glass Desert', theme: 'desert' },
  { name: 'The Frostpeaks', theme: 'tundra' },
  { name: 'The Ember Citadel', theme: 'volcanic' },
] as const;

export interface Battle {
  name: string;
  /** What the Coach says before it starts. */
  brief: string;
  /** The enemy Master. */
  master: string;
  /** The enemy's Signature (one of its Loadout). */
  signature: string;
  /** The Game Clock it starts at (minutes; 360 = 6:00, Day). */
  clock: number;
  /** Extra starting Mana for the enemy. */
  enemyMana?: number;
  /** Extra starting Mana for the player (to make up for the enemy's head start). */
  playerMana?: number;
  /** Enemy Familiars on the map at the start, by their map letter. */
  garrison?: Record<string, string>;
  /**
   * The map, one row per line, cells separated by spaces (odd rows indented one more):
   * `.` Plain, `,` Rough, `-` low Plain, `:` low Rough, `^` a hill (Plain), `;` a hill (Rough),
   * `~` Shallow Water, `S` a Magic Stone, `G` / `R` one Green / Red controls at the start,
   * `w` a Stone in Shallow Water, `h` a Stone on a hill, `o` `O` `X` Obstacles (Defense 2, 4, 6),
   * `#` a Pit, `_` no hex, `1` / `2` the Green / Red Master, `a`–`e` Red garrison Familiars.
   */
  map: string[];
}

const GROUND: Record<string, { height: number; terrain: MapHex['terrain'] }> = {
  '.': { height: 3, terrain: 'plain' },
  ',': { height: 3, terrain: 'rough' },
  '-': { height: 2, terrain: 'plain' },
  ':': { height: 2, terrain: 'rough' },
  '^': { height: 4, terrain: 'plain' },
  ';': { height: 4, terrain: 'rough' },
  '~': { height: 1, terrain: 'plain' },
  S: { height: 3, terrain: 'stone' },
  G: { height: 3, terrain: 'stone' },
  R: { height: 3, terrain: 'stone' },
  w: { height: 1, terrain: 'stone' },
  h: { height: 4, terrain: 'stone' },
  o: { height: 3, terrain: 'plain' },
  O: { height: 3, terrain: 'plain' },
  X: { height: 3, terrain: 'plain' },
  '#': { height: 3, terrain: 'pit' },
  '1': { height: 3, terrain: 'plain' },
  '2': { height: 3, terrain: 'plain' },
};

/** A Battle's map, and where its garrison stands. */
export function battleMap(b: Battle, index: number): { map: MapDef; garrison: { kind: string; hex: MapHex['hex'] }[] } {
  const hexes: MapHex[] = [];
  const obstacles: MapObstacle[] = [];
  const stoneOwners: { hex: MapHex['hex']; owner: SideId }[] = [];
  const garrison: { kind: string; hex: MapHex['hex'] }[] = [];
  const spawns: MapHex['hex'][] = [];
  b.map.forEach((line, row) => {
    line
      .trim()
      .split(/\s+/)
      .forEach((ch, col) => {
        if (ch === '_') return;
        const hex = offsetToAxial(col, row);
        const g = GROUND[ch] ?? (/^[a-e]$/.test(ch) ? GROUND['.'] : undefined);
        if (!g) throw new Error(`${b.name}: unknown map character "${ch}" at ${col},${row}`);
        hexes.push({ hex, ...g });
        if (ch === 'o' || ch === 'O' || ch === 'X') obstacles.push({ hex, def: ch === 'o' ? 2 : ch === 'O' ? 4 : 6 });
        if (ch === 'G' || ch === 'R') stoneOwners.push({ hex, owner: ch === 'G' ? 0 : 1 });
        if (ch === '1') spawns[0] = hex;
        if (ch === '2') spawns[1] = hex;
        if (/^[a-e]$/.test(ch)) {
          const kind = b.garrison?.[ch];
          if (!kind) throw new Error(`${b.name}: no garrison Familiar for "${ch}"`);
          garrison.push({ kind, hex });
        }
      });
  });
  if (!spawns[0] || !spawns[1]) throw new Error(`${b.name}: both Masters need a spawn`);
  const map: MapDef = {
    name: b.name,
    theme: REGIONS[Math.floor(index / 6)].theme,
    hexes,
    obstacles,
    waterLevel: 2,
    startClock: b.clock,
    spawns: [spawns[0], spawns[1]],
    spawnFacing: [facingToward(spawns[0], spawns[1]), facingToward(spawns[1], spawns[0])],
    stoneOwners,
  };
  return { map, garrison };
}

/** Whether a Battle's enemy plays the Hard AI (the second half of the Campaign). */
export const isHard = (index: number) => index >= 15;

/**
 * The enemy's Loadout: the player's Collection at that point plus the Featured Familiar,
 * cut to 20 when it is larger by leaving out the cheapest (but keeping two Grade 1s, so
 * it can summon from the start).
 */
export function enemyLoadout(index: number, b: Battle): string[] {
  const featured = UNLOCKS[index];
  const signature = b.signature;
  const all = [...collectionBefore(index), featured];
  if (all.length <= LOADOUT_SIZE) return all;
  const cost = (k: string) => kindOf(k).cost;
  const keep = new Set([featured, signature, ...Object.values(b.garrison ?? {})]);
  const cheapest = [...all].sort((a, b) => cost(a) - cost(b) || a.localeCompare(b));
  for (const k of cheapest.slice(0, 2)) keep.add(k);
  for (const k of [...all].sort((a, b) => cost(b) - cost(a) || a.localeCompare(b))) {
    if (keep.size >= LOADOUT_SIZE) break;
    keep.add(k);
  }
  return all.filter((k) => keep.has(k));
}

export interface PlayerArmy {
  master: string;
  loadout: string[];
  signature: string;
}

/** The match a Battle starts with the player's army (Green, a person) against its enemy (Red, the AI). */
export function startBattle(b: Battle, index: number, army: PlayerArmy, seed = Date.now() & 0xffff, playerAi = false): MatchState {
  const { map, garrison } = battleMap(b, index);
  const m = createMatch(map, {
    ai: [playerAi, true],
    masters: [army.master, b.master],
    rosters: [army.loadout, enemyLoadout(index, b)],
    signatures: [army.signature, b.signature],
    aiLevels: ['normal', isHard(index) ? 'hard' : 'normal'],
    featured: [null, UNLOCKS[index]],
    seed,
  });
  m.sides[0].mana += b.playerMana ?? 0;
  m.sides[1].mana += b.enemyMana ?? 0;
  for (const g of garrison) {
    const k = kindOf(g.kind);
    m.units.push({ id: m.nextUnitId++, kind: g.kind, side: 1, pos: g.hex, facing: map.spawnFacing[1], hp: maxHpOf({ kind: g.kind }), av: turnDelay(k, false, 0), stranded: false });
  }
  return m;
}

/** Whether a finished Battle was won: the enemy Master fell (reaching the Time Limit loses). */
export function battleWon(m: { winner: 0 | 1 | 'draw' | null; clock: number; timeLimit: number }): boolean {
  return m.winner === 0 && m.clock < m.timeLimit;
}
