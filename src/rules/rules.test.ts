import { withAbility } from '../testing/spells';
import { onTestFinished, describe, expect, it } from 'vitest';
import {
  applyTurn as applyTurnNew,
  simpleTurn,
  type TurnAction,
  computeDamage,
  previewEffects,
  abilityLabel,
  powerOf,
  createMatch,
  facingBonus,
  getUnit,
  hex,
  hexKey,
  kindOf,
  signatureStatOf,
  onMap,
  summonLimit,
  isSignature,
  manaIncome,
  projectTimeline,
  reachable,
  ringPosition,
  FAMILIARS,
  turnDelay,
  validateTurn as validateTurnNew,
  type MapDef,
  type MapHex,
  type MatchState,
  type Unit,
  type HexTerrain,
  isStranded,
  hexDistance,
  hexEq,
  abilityTargetHexes,
  classOf,
  isPhysical,
  powerStat,
  atkHidden,
  autoFacing,
  enemyZoc,
  facingToward,
  facingTowardTarget,
  type Hex,
} from './index';
import { ELEMENTS } from './data/familiars';
import * as matchModule from './match';
import { MANA_START } from './data/tuning';
import { generateRandomMap as makeTestMap } from './index';
import type { Command, MatchState as TState } from './types';
import type { Dir as TDir, Hex as THex } from './hex';

// these tests were written for one-move-one-Command turns: older-shaped turns are converted
type OldTurn = { unitId: number; to: THex; facing: TDir; command: Command };
const asTurn = (s: TState, a: TurnAction | OldTurn): TurnAction => ('steps' in a ? a : simpleTurn(s, a));
const applyTurn = (s: TState, a: TurnAction | OldTurn) => applyTurnNew(s, asTurn(s, a));
const validateTurn = (s: TState, a: TurnAction | OldTurn) => validateTurnNew(s, asTurn(s, a));

/** A fixed random map (the same every run): Scaffold Ford is gone. */
const TEST_MAP = makeTestMap(20261127);

// ---------- helpers ----------

/** Whether `u` could use its Ability on `t` from where it stands. */
const canHit = (s: MatchState, u: Unit, t: { pos: { q: number; r: number } }) => abilityTargetHexes(s, u, u.pos).some((h) => hexEq(h, t.pos));

/** Build a small rectangular axial map. `cells(q, r)` may override hexes. */
function testMap(w: number, h: number, cells: (q: number, r: number) => Partial<MapHex> = () => ({}), waterLevel = 0): MapDef {
  const hexes: MapHex[] = [];
  for (let r = 0; r < h; r++)
    for (let q = 0; q < w; q++) hexes.push({ hex: hex(q, r), height: 1, terrain: 'plain' as HexTerrain, ...cells(q, r) });
  return { name: 'test', hexes, waterLevel, startClock: 6 * 60, spawns: [hex(0, h - 1), hex(w - 1, 0)], spawnFacing: [0, 3] };
}

let nextId = 100;
function place(state: MatchState, kind: string, side: 0 | 1, q: number, r: number, facing: 0 | 1 | 2 | 3 | 4 | 5 = 0, av = 999): Unit {
  const u: Unit = { id: nextId++, kind, side, pos: hex(q, r), facing, hp: 10, av, stranded: false };
  state.units.push(u);
  return u;
}

/** Force a given unit to be the active one. */
function activate(state: MatchState, u: Unit) {
  for (const x of state.units) if (x.id !== u.id && x.av <= 0) x.av = 1;
  u.av = 0;
  state.activeUnitId = u.id;
}

// ---------- hex angle & facing ----------

describe('facing bonus', () => {
  it('is Front +0, Flank +1, Back +2 for adjacent hits', () => {
    const d = hex(0, 0);
    const bonus = (from: { q: number; r: number }) => facingBonus(d, 0, from);
    expect(bonus(hex(1, 0))).toBe(0); // in front (E)
    expect(bonus(hex(1, -1))).toBe(0); // 60°
    expect(bonus(hex(0, 1))).toBe(0); // 60° other side
    expect(bonus(hex(0, -1))).toBe(1); // 120°: a rear side is Flank
    expect(bonus(hex(-1, 0))).toBe(2); // directly behind
  });

  it('puts ranged hits between hex directions into bands: under 90° +0, 90°–150° +1, 150°+ +2', () => {
    const v = hex(2, -1); // ring 2, halfway between E and NE → 30°
    expect(ringPosition(v)).toEqual({ p: 1, d: 2 });
    expect(facingBonus(hex(0, 0), 0, v)).toBe(0);
    expect(facingBonus(hex(0, 0), 0, hex(3, -1))).toBe(0); // 20°
    expect(facingBonus(hex(0, 0), 0, hex(-1, 2))).toBe(1); // 90°
    expect(facingBonus(hex(0, 0), 0, hex(-1, -1))).toBe(2); // 150°
    expect(facingBonus(hex(0, 0), 0, hex(0, -2))).toBe(1); // 120°
  });
});

// ---------- turn delays ----------

describe('turn delay', () => {
  const k = (spd: number) => ({ ...kindOf('regent'), stats: { ...kindOf('regent').stats, spd } });
  it('matches the designer anchors', () => {
    expect(turnDelay(k(7), false, false)).toBe(25);
    expect(turnDelay(k(7), false, true)).toBe(37);
    expect(turnDelay(k(7), true, true)).toBe(50);
    expect(turnDelay(k(14), false, false)).toBe(16);
    expect(turnDelay(k(14), true, true)).toBe(32);
    expect(turnDelay(k(4), true, true)).toBe(60);
    expect(turnDelay(k(1), false, false)).toBe(36);
    expect(turnDelay(k(1), true, true)).toBe(72);
  });
});

// ---------- roster ----------

/** Walking Familiars the designer gave Move 3, below the Move 4 guideline. */
const WALK_BELOW_4 = ['treant'];

describe('roster', () => {
  it('gives every Master and Familiar its own id (ids also key the sprites)', async () => {
    const ids = [...(await import('./index')).MASTERS, ...FAMILIARS].map((k) => k.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('has 10 familiars per element, one at each Cost from 16 to 88 in steps of 8', () => {
    expect(FAMILIARS).toHaveLength(40);
    for (const e of ELEMENTS) {
      const s = FAMILIARS.filter((x) => x.element === e);
      expect(s.map((x) => x.cost).sort((a, b) => a - b)).toEqual([16, 24, 32, 40, 48, 56, 64, 72, 80, 88]);
      // aligned Familiars per Element (designer's current tuning): Fire and Air 1 Day + 1 Night, Earth 2 + 1, Water 1 + 2
      const [day, night] = e === 'fire' || e === 'air' ? [1, 1] : e === 'earth' ? [2, 1] : [1, 2];
      expect(s.filter((x) => x.alignment === 'day')).toHaveLength(day);
      expect(s.filter((x) => x.alignment === 'night')).toHaveLength(night);
    }
  });

  it('gives every Familiar one Ability and only the stat it uses (ATK or MP), and every Element several non-Fighters', () => {
    for (const k of FAMILIARS) {
      expect(k.ability, k.id).toBeDefined();
      const unused = powerStat(k) === 'atk' ? 'mp' : 'atk';
      expect(k.stats[unused], k.id).toBe(0);
    }
    for (const e of ELEMENTS) expect(FAMILIARS.filter((k) => k.element === e && classOf(k) !== 'fighter').length, e).toBeGreaterThanOrEqual(4);
  });

  it('works out each Familiar\'s Class and button from its Ability, and warns about an unused ATK or MP', async () => {
    const { abilityLabel, kindWarnings, FAMILIARS: roster } = await import('./index');
    const cls = (id: string) => classOf(kindOf(id));
    expect(cls('minotaur')).toBe('fighter'); // Strike
    expect(cls('kraken')).toBe('fighter'); // kept its Attack (ATK 13 > MP 12)
    expect(cls('pyromancer')).toBe('caster'); // Fireball
    expect(cls('angel')).toBe('healer');
    expect(cls('wisp')).toBe('support'); // Empower
    expect(abilityLabel(kindOf('angel').ability)).toBe('heal');
    expect(abilityLabel({ ...kindOf('wisp').ability, label: 'debuff' })).toBe('debuff');
    expect(classOf({ ...kindOf('pyromancer'), ability: { ...kindOf('pyromancer').ability, label: 'debuff' } })).toBe('support');
    const both = { ...kindOf('minotaur'), stats: { ...kindOf('minotaur').stats, mp: 4 } };
    expect(kindWarnings(both, roster).join()).toMatch(/MP 4 does nothing/);
  });

  it('uses short names, max-only ranges, and Abilities that cost no Mana', () => {
    for (const k of FAMILIARS) {
      expect(k.name.length).toBeLessThanOrEqual(6);
      const a = k.ability;
      expect(a).not.toHaveProperty('manaCost');
      expect(a).not.toHaveProperty('minRange');
      if (a.kind !== 'water' && a.range > 1) expect(['high', 'direct']).toContain(a.trajectory);
    }
  });

  it('gives Masters walk+wade, most Earth familiars wade, and no Fire Familiar wade but Magma', () => {
    expect(kindOf('regent').moveTypes).toEqual(['walk', 'wade']);
    const earth = FAMILIARS.filter((x) => x.element === 'earth');
    expect(earth.filter((x) => x.moveTypes.includes('wade')).length).toBeGreaterThan(earth.length / 2);
    // Magma (golem) wades by the designer's choice
    for (const f of FAMILIARS.filter((x) => x.element === 'fire' && x.id !== 'golem')) expect(f.moveTypes, f.id).not.toContain('wade');
  });
});

// ---------- damage ----------

describe('damage', () => {
  // Expectations are the formula applied to each kind's current stats, so they hold as stats are tuned.
  const st = (id: string) => kindOf(id).stats;
  const dmg = (atk: number, def: number, bonus = 0) => Math.max(0, atk - def + bonus);

  it('is ATK − DEF + Element Bonus + Facing Bonus, never below 0', () => {
    const state = createMatch(testMap(6, 6));
    state.clock = 18 * 60; // neutral time
    const hound = place(state, 'hound', 0, 1, 1); // fire
    const hawk = place(state, 'hawk', 1, 2, 1, 3); // air, faces W toward the hound
    // fire counters air: +4; from the front: +0
    expect(computeDamage(state, hound, hound.pos, hawk, 'physical').amount).toBe(dmg(st('hound').atk, st('hawk').def, 4));

    // a Counter from behind: +4 +2
    const hawk2 = place(state, 'hawk', 1, 4, 1, 0); // faces E, away from a hound at (3,1)
    const back = computeDamage(state, hound, hex(3, 1), hawk2, 'physical');
    expect(back.breakdown!.facing).toBe(2);
    expect(back.breakdown!.element).toBe(4);
    expect(back.amount).toBe(dmg(st('hound').atk, st('hawk').def, 6));

    // Countered, even from behind: −4 +2
    const crab = place(state, 'crab', 1, 3, 3, 0); // water, faces E
    const c = computeDamage(state, hound, hex(2, 3), crab, 'physical');
    expect(c.breakdown!.element).toBe(-4);
    expect(c.amount).toBe(dmg(st('hound').atk, st('crab').def, -2));

    // neutral (fire–earth)
    const clod = place(state, 'clod', 1, 2, 5, 3); // earth, faces W
    expect(computeDamage(state, hound, hex(1, 5), clod, 'physical').amount).toBe(dmg(st('hound').atk, st('clod').def));

    // the same Element counts as neutral
    const hound2 = place(state, 'hound', 1, 5, 3, 3); // fire, faces W
    const same = computeDamage(state, hound, hex(4, 3), hound2, 'physical');
    expect(same.breakdown!.element).toBe(0);
    expect(same.amount).toBe(dmg(st('hound').atk, st('hound').def));
  });

  it('every hit goes by the two Elements, Masters included (none: neutral)', () => {
    const state = createMatch(testMap(6, 6));
    state.clock = 18 * 60;
    const drake = place(state, 'drake', 0, 1, 1); // fire
    const regent = place(state, 'regent', 1, 2, 1, 3); // Master with no Element, faces W
    expect(computeDamage(state, drake, drake.pos, regent, 'physical').breakdown!.element).toBe(0);
    expect(computeDamage(state, drake, drake.pos, regent, 'physical').amount).toBe(dmg(st('drake').atk, st('regent').def));
    const oni = place(state, 'oni', 0, 1, 4); // Master with no Element
    const golem = place(state, 'golem', 1, 2, 4, 3); // fire, faces W
    expect(computeDamage(state, oni, oni.pos, golem, 'physical').amount).toBe(dmg(st('oni').atk, st('golem').def));
    const efreet = place(state, 'efreet', 0, 1, 2); // Fire Master
    const hawk = place(state, 'hawk', 1, 2, 2, 3); // air, faces W: Fire counters Air
    expect(computeDamage(state, efreet, efreet.pos, hawk, 'physical').breakdown!.element).toBe(4);
    // a Familiar hitting an Earth Master: Water is Countered by Earth
    const hydra = place(state, 'hydra', 0, 4, 1); // water
    const dwarf = place(state, 'dwarf', 1, 5, 1, 3); // Earth Master, faces W
    expect(computeDamage(state, hydra, hydra.pos, dwarf, 'physical').amount).toBe(dmg(st('hydra').atk, st('dwarf').def, -4));
    // Master against Master: by their Elements
    const oni2 = place(state, 'oni', 0, 4, 3); // no Element
    const dwarf2 = place(state, 'dwarf', 1, 5, 3, 3); // Earth
    expect(computeDamage(state, oni2, oni2.pos, dwarf2, 'physical').amount).toBe(dmg(st('oni').atk, st('dwarf').def));
    const sylph = place(state, 'sylph', 0, 4, 5); // Air Master (Air counters Earth)
    const dwarf3 = place(state, 'dwarf', 1, 5, 5, 3);
    expect(computeDamage(state, sylph, sylph.pos, dwarf3, 'physical').amount).toBe(dmg(st('sylph').atk, st('dwarf').def, 4));
  });

  it('shows the full damage, past the remaining HP; HP stops at 0', () => {
    const state = createMatch(testMap(6, 6));
    state.clock = 18 * 60;
    const drake = place(state, 'drake', 0, 1, 1); // fire
    const sylph = place(state, 'sylph', 1, 2, 1, 3); // Air Master, faces W (Fire counters Air)
    sylph.hp = 3;
    // Pyrex is a Caster: MP against MDF
    const e = computeDamage(state, drake, drake.pos, sylph, 'magic');
    const full = dmg(st('drake').mp, st('sylph').mdf, 4);
    expect(full).toBeGreaterThan(3);
    expect(e.amount).toBe(full); // not capped at the 3 HP left
    expect(e.lethal).toBe(true);
  });

  it('can deal 0 damage', () => {
    // air Sprite (ATK 2) into a fire Golem (DEF 7, counters air) on a Magic Stone
    const state = createMatch(testMap(6, 6, (q, r) => (q === 4 && r === 4 ? { terrain: 'stone' } : {})));
    state.clock = 22 * 60;
    const golem = place(state, 'golem', 1, 4, 4, 3);
    const sprite = place(state, 'sprite', 0, 3, 4);
    expect(computeDamage(state, sprite, sprite.pos, golem, 'physical').amount).toBe(0);
  });

  it('takes 1 off on rough and on magic stones', () => {
    const state = createMatch(testMap(6, 6, (q, r) => (q === 2 && r === 1 ? { terrain: 'rough' } : q === 2 && r === 2 ? { terrain: 'stone' } : {})));
    state.clock = 18 * 60;
    const a = place(state, 'oni', 0, 1, 1); // Master, no Element
    const b = place(state, 'regent', 1, 2, 1, 3); // Master, no Element: neutral
    const base = st('oni').atk - st('regent').def;
    expect(computeDamage(state, a, a.pos, b, 'physical').amount).toBe(Math.max(0, base - 1)); // rough
    expect(computeDamage(state, a, a.pos, b, 'physical').breakdown!.cover).toBe(1);
    b.pos = hex(2, 2);
    a.pos = hex(1, 2);
    expect(computeDamage(state, a, a.pos, b, 'physical').amount).toBe(Math.max(0, base - 1)); // stone
    expect(computeDamage(state, a, a.pos, b, 'physical').breakdown!.cover).toBe(1);
  });

  it('applies day/night alignment as +1 / −1 to the stats', () => {
    const state = createMatch(testMap(6, 6));
    const archer = place(state, 'archer', 0, 1, 1); // day, ATK 7
    const sum = place(state, 'oni', 1, 3, 1, 3); // Master DEF 6, no Alignment
    state.clock = 18 * 60; // neutral: 7 − 6 = 1
    expect(computeDamage(state, archer, archer.pos, sum, 'physical').amount).toBe(1);
    state.clock = 12 * 60; // day: ATK 8 → 2
    expect(computeDamage(state, archer, archer.pos, sum, 'physical').amount).toBe(2);
    state.clock = 22 * 60; // night: ATK 6 → 0
    expect(computeDamage(state, archer, archer.pos, sum, 'physical').amount).toBe(0);
  });
});

// ---------- movement ----------

describe('movement', () => {
  it('charges rough and climbing correctly for walk and slow', () => {
    const state = createMatch(
      testMap(8, 3, (q) => (q === 1 ? { terrain: 'rough' } : q === 2 ? { height: 2 } : q === 3 ? { height: 4 } : {})),
    );
    state.units = [];
    const walker = place(state, 'regent', 0, 0, 1); // MOV 4, walk
    const nodes = reachable(state, walker);
    expect(nodes.get(hexKey(hex(1, 1)))?.cost).toBe(2); // rough
    expect(nodes.get(hexKey(hex(2, 1)))?.cost).toBe(4); // +1 plain +1 climb
    expect(nodes.has(hexKey(hex(3, 1)))).toBe(false); // climb of 2 is blocked
  });

  it('lets fly cross water but not end on it; swim only in water', async () => {
    const state = createMatch(testMap(5, 1, (q) => (q === 1 || q === 2 ? { height: 0 } : { height: 2 }), 2)); // water level 2: h0 deep
    state.units = [];
    const hawk = place(state, 'hawk', 0, 0, 0);
    const n = reachable(state, hawk);
    expect(n.get(hexKey(hex(1, 0)))?.canEnd).toBe(false);
    expect(n.get(hexKey(hex(3, 0)))?.canEnd).toBe(true);
    // no Familiar swims only (swimmers also Walk or go Slow on land): give the Shark Swim alone
    const { getLocalBalance, setLocalBalance } = await import('./index');
    const before = getLocalBalance();
    setLocalBalance({ kinds: { shark: { moveTypes: ['swim'] } }, abilities: {} });
    try {
      const shark = place(state, 'shark', 0, 1, 0);
      const s = reachable(state, shark);
      expect(s.get(hexKey(hex(2, 0)))?.canEnd).toBe(true);
      expect(s.has(hexKey(hex(3, 0)))).toBe(false);
    } finally {
      setLocalBalance(before);
    }
  });

  it('puts no ZOC on hexes 2 or more Heights above or below the Unit (a flyer by a cliff)', () => {
    const state = createMatch(testMap(8, 3, (q) => ({ height: q <= 2 ? 3 : q === 4 ? 2 : 1 })));
    state.units = [];
    const flyer = place(state, 'wisp', 1, 3, 1); // Height 1, flies
    const zoc = enemyZoc(state, 0);
    expect(zoc.has(hexKey(hex(2, 1)))).toBe(false); // 2 above: no ZOC
    expect(zoc.has(hexKey(hex(4, 1)))).toBe(true); // 1 above: ZOC
    expect(zoc.has(hexKey(hex(3, 2)))).toBe(true); // level
    expect(kindOf(flyer).moveTypes).toContain('fly');
  });

  it('stops ground units entering an enemy Zone of Control; flyers ignore it', () => {
    const state = createMatch(testMap(8, 3));
    state.units = [];
    const walker = place(state, 'hound', 0, 0, 1); // MOV 6
    place(state, 'clod', 1, 3, 1);
    const n = reachable(state, walker);
    // hex (2,1) is in ZOC; (1,1) is not. Hound cannot pass (2,1) to reach (2,0)->... beyond
    expect(n.get(hexKey(hex(2, 1)))?.cost).toBe(2);
    expect(n.get(hexKey(hex(3, 0)))?.cost).toBe(3); // reachable, but it is a ZOC stop
    expect(n.has(hexKey(hex(4, 0)))).toBe(false);
    expect(n.has(hexKey(hex(4, 1)))).toBe(false);
    const hawk = place(state, 'hawk', 0, 0, 0);
    const h = reachable(state, hawk);
    expect(h.get(hexKey(hex(5, 0)))?.cost).toBe(5);
  });

  it('cannot pass through enemies but can pass through allies', () => {
    const state = createMatch(testMap(5, 1));
    state.units = [];
    const a = place(state, 'hound', 0, 0, 0);
    const ally = place(state, 'hound', 0, 1, 0);
    let n = reachable(state, a);
    expect(n.get(hexKey(hex(1, 0)))?.canEnd).toBe(false);
    expect(n.get(hexKey(hex(2, 0)))?.canEnd).toBe(true);
    ally.side = 1;
    n = reachable(state, a);
    expect(n.has(hexKey(hex(2, 0)))).toBe(false);
  });
});

// ---------- match flow ----------

describe('match flow', () => {
  it('starts both masters with Base Delay; human first on ties', () => {
    const s = createMatch(TEST_MAP);
    expect(s.clock).toBe(6 * 60 + 25); // Regent, SPD 13
    expect(getUnit(s, s.activeUnitId!).side).toBe(0);
  });

  it('summons next to the Master with facing and Move+Attack AV; costs mana', () => {
    const s = createMatch(testMap(6, 6));
    const me = getUnit(s, s.activeUnitId!);
    const { state, events } = applyTurn(s, { unitId: me.id, to: me.pos, facing: 0, command: { type: 'summon', kind: 'imp', dir: 1 } });
    const imp = state.units.find((u) => u.kind === 'imp')!;
    expect(imp.facing).toBe(1);
    expect(getUnit(state, me.id).facing).toBe(1);
    expect(state.sides[0].mana).toBeLessThan(MANA_START);
    expect(events.some((e) => e.type === 'summon')).toBe(true);
  });

  it('has no limit on how many Familiars a Side keeps on the map', () => {
    const s = createMatch(testMap(8, 8));
    const me = getUnit(s, s.activeUnitId!);
    for (let i = 0; i < 8; i++) place(s, 'imp', 0, 4 + (i % 4), 1 + Math.floor(i / 4));
    s.sides[0].mana = 120;
    const { state } = applyTurn(s, { unitId: me.id, to: me.pos, facing: 0, command: { type: 'summon', kind: 'imp', dir: 1 } });
    expect(state.units.filter((u) => u.side === 0 && u.kind === 'imp').length).toBe(9);
  });

  it('captures stones by ending a turn, not by being summoned', () => {
    const s = createMatch(testMap(6, 6, (q, r) => (q === 1 && r === 4 ? { terrain: 'stone' } : {})));
    const me = getUnit(s, s.activeUnitId!); // at (0,5)
    expect(me.pos).toEqual(hex(0, 5));
    // summon onto (1,4): dir NE (1,-1)
    const r1 = applyTurn(s, { unitId: me.id, to: me.pos, facing: 1, command: { type: 'summon', kind: 'imp', dir: 1 } });
    expect(r1.state.stones[0].owner).toBe(null);
    // let the imp wait on the stone
    const st = r1.state;
    const imp = st.units.find((u) => u.kind === 'imp')!;
    activate(st, imp);
    const r2 = applyTurn(st, { unitId: imp.id, to: imp.pos, facing: 1, command: { type: 'wait' } });
    expect(r2.state.stones[0].owner).toBe(0);
  });

  it('pays 2 × (2 + stones) × MANA − upkeep (when on) at each hour mark, clamped to [0,120]', () => {
    const off = createMatch(testMap(6, 6));
    place(off, 'drake', 0, 2, 2);
    expect(manaIncome(off, 0)).toBe(24); // Upkeep is off by default
    const s = createMatch(testMap(6, 6), { upkeep: true });
    expect(manaIncome(s, 0)).toBe(24); // Regent, MANA 6
    s.stones = [{ hex: hex(3, 3), owner: 0 }];
    expect(manaIncome(s, 0)).toBe(36);
    place(s, 'drake', 0, 2, 2); // upkeep 11
    expect(manaIncome(s, 0)).toBe(25);
    const me = getUnit(s, s.activeUnitId!);
    const before = s.sides[0].mana;
    // waiting crosses 07:00 at some point; play turns until an hour passes
    let st = s;
    let paid = false;
    for (let i = 0; i < 10 && !paid; i++) {
      const u = getUnit(st, st.activeUnitId!);
      const r = applyTurn(st, { unitId: u.id, to: u.pos, facing: u.facing, command: { type: 'wait' } });
      paid = r.events.some((e) => e.type === 'mana' && e.side === 0);
      st = r.state;
    }
    expect(paid).toBe(true);
    expect(st.sides[0].mana).toBe(Math.min(120, before + 25));
    void me;
  });

  it('strands units after Rise, dealing 1 damage and forcing Wait', () => {
    onTestFinished(withAbility(['regent'], 'rise'));
    // water level 2 over height-1 ground: everything is Shallow (Masters wade);
    // Rise makes it Deep, which strands them.
    const s = createMatch(testMap(6, 6, () => ({ height: 1 }), 2));
    const me = getUnit(s, s.activeUnitId!);
    const r = applyTurn(s, { unitId: me.id, to: me.pos, facing: 0, command: { type: 'act', target: me.pos } });
    expect(r.state.waterLevel).toBe(3);
    const st = r.state;
    const active = getUnit(st, st.activeUnitId!);
    expect(active.stranded).toBe(true);
    expect(active.hp).toBe(19);
    expect(validateTurn(st, { unitId: active.id, to: active.pos, facing: 0, command: { type: 'act', target: me.pos } })).toMatch(/stranded/i);
    // no further Rise beyond +1
    expect(st.maxWaterLevel).toBe(3);
  });

  it('heals 1 HP at the start of a turn on a magic stone', () => {
    const s = createMatch(testMap(6, 6, (q, r) => (q === 2 && r === 2 ? { terrain: 'stone' } : {})));
    s.units.find((u) => u.side === 1)!.av = 500;
    const imp = place(s, 'imp', 0, 2, 2, 0, 1);
    imp.hp = 5;
    const me = getUnit(s, s.activeUnitId!);
    const r = applyTurn(s, { unitId: me.id, to: me.pos, facing: 0, command: { type: 'wait' } });
    expect(r.state.activeUnitId).toBe(imp.id);
    expect(getUnit(r.state, imp.id).hp).toBe(6);
  });

  it('ends the match when a master dies', () => {
    const s = createMatch(testMap(4, 4));
    const me = getUnit(s, s.activeUnitId!);
    const foe = s.units.find((u) => u.side === 1)!;
    foe.pos = hex(1, 3);
    foe.hp = 1;
    const r = applyTurn(s, { unitId: me.id, to: me.pos, facing: 0, command: { type: 'act', target: foe.pos } });
    expect(r.state.winner).toBe(0);
  });

  it('projects a timeline with previewed delay for the active unit', () => {
    const s = createMatch(TEST_MAP);
    const tl = projectTimeline(s, 12, 28);
    expect(tl).toHaveLength(12);
    expect(tl[0].unitId).not.toBe(s.activeUnitId); // other master acts at 06:28 too, before our new 28
    expect(tl.find((e) => e.preview)?.clock).toBe(s.clock + 28);
  });

  it('is deterministic: replaying the same actions yields the same state', () => {
    const play = () => {
      let st = createMatch(TEST_MAP);
      for (let i = 0; i < 6; i++) {
        const u = getUnit(st, st.activeUnitId!);
        st = applyTurn(st, { unitId: u.id, to: u.pos, facing: u.facing, command: { type: 'wait' } }).state;
      }
      return JSON.stringify({ ...st, map: null });
    };
    expect(play()).toBe(play());
  });
});

describe('facing toward target and reach', () => {
  it('turns attackers toward their target; ties go to the preferred facing', async () => {
    const { facingTowardTarget, planAct, unitReach } = await import('./index');
    expect(facingTowardTarget(hex(0, 0), hex(3, 0), 4)).toBe(0);
    // (1,-2) is exactly between NE (1) and NW (2)
    expect(facingTowardTarget(hex(0, 0), hex(1, -2), 2)).toBe(2);
    expect(facingTowardTarget(hex(0, 0), hex(1, -2), 0)).toBe(1);

    const s = createMatch(testMap(8, 8));
    const me = getUnit(s, s.activeUnitId!); // (0,7)
    const foe = s.units.find((u) => u.side === 1)!;
    foe.pos = hex(2, 6);
    foe.facing = 0; // faces E: hitting from W (behind) is best
    const r = applyTurn(s, { unitId: me.id, to: hex(1, 6), facing: 3, command: { type: 'act', target: foe.pos } });
    expect(getUnit(r.state, me.id).facing).toBe(0);

    // the Regent's Strike: from behind the foe
    const plan = planAct(s, me, foe)!;
    expect(facingBonus(foe.pos, foe.facing, plan.dest)).toBe(2); // behind the foe (the Back band)
    expect(plan.sources.length).toBeGreaterThan(1);
    const strikeReach = unitReach(s, me).act.size;
    // with Bolt (range 3): best Facing, then the farthest
    const restore = withAbility(['regent'], 'bolt');
    try {
      const mplan = planAct(s, me, foe)!;
      const fm = (h: { q: number; r: number }) => facingBonus(foe.pos, foe.facing, h);
      const bestF = Math.max(...mplan.sources.map(fm));
      expect(fm(mplan.dest)).toBe(bestF);
      const farthest = Math.max(...mplan.sources.filter((h) => fm(h) === bestF).map((h) => hexDistance(h, foe.pos)));
      expect(hexDistance(mplan.dest, foe.pos)).toBe(farthest);
      const reach = unitReach(s, me);
      expect(reach.move.has(hexKey(hex(1, 6)))).toBe(true);
      expect(reach.act.size).toBeGreaterThan(strikeReach);
    } finally {
      restore();
    }
  });

  it('never uses Slow without Swim; walkers have Move ≥ 4', () => {
    for (const k of FAMILIARS) {
      if (k.moveTypes.includes('slow')) expect(k.moveTypes).toContain('swim');
      // Elder (treant) walks at Move 3 by the designer's choice
      if (k.moveTypes.includes('walk') && !WALK_BELOW_4.includes(k.id)) expect(k.stats.mov, k.id).toBeGreaterThanOrEqual(4);
    }
  });
});

describe('targeting without minimum range', () => {
  it('lets ranged attackers hit adjacent enemies; damage never aims at own hex; heals may include self', async () => {
    const s = createMatch(testMap(6, 6));
    const archer = place(s, 'archer', 0, 2, 2);
    const adjacent = place(s, 'imp', 1, 3, 2);
    expect(canHit(s, archer, adjacent)).toBe(true);
    // Dryad's Boulder is radius 1: even with an enemy adjacent, it may not be aimed at the caster's hex
    const dryad = place(s, 'dryad', 0, 2, 4);
    place(s, 'imp', 1, 3, 4);
    expect(abilityTargetHexes(s, dryad, dryad.pos).some((h) => h.q === 2 && h.r === 4)).toBe(false);
    // a Burst is aimed at the caster's own hex, and only there (Pyrex has a Burst)
    const drake = place(s, 'drake', 0, 4, 4);
    place(s, 'imp', 1, 5, 4);
    expect(abilityTargetHexes(s, drake, drake.pos)).toEqual([drake.pos]);
    const undine = place(s, 'undine', 0, 0, 2);
    undine.hp = 6;
    expect(abilityTargetHexes(s, undine, undine.pos).some((h) => h.q === 0 && h.r === 2)).toBe(true);
  });
});

describe('water level bounds and map water rules', () => {
  it('Ebb goes at most 1 below the start, Rise at most 1 above; a Random Map passes the water rules', async () => {
    const { validateMapWater } = await import('./index');
    const s = createMatch(TEST_MAP);
    expect(s.minWaterLevel).toBe(TEST_MAP.waterLevel - 1);
    expect(s.maxWaterLevel).toBe(TEST_MAP.waterLevel + 1);
    expect(validateMapWater(TEST_MAP)).toEqual([]);
  });

  it('a map with only Shallow Water is valid; one with Deep must keep some after an Ebb', async () => {
    const { validateMapWater } = await import('./index');
    const shallowOnly = testMap(6, 6, (q) => (q === 0 ? { height: 1 } : { height: 3 }), 2);
    expect(validateMapWater(shallowOnly)).toEqual([]);
    const deepThatDrains = testMap(6, 6, (q) => (q === 0 ? { height: 0 } : { height: 3 }), 2);
    expect(validateMapWater(deepThatDrains)).toEqual(['no Deep Water remains at Water Level 1']);
  });
});

describe('terrain blocks Direct shots', () => {
  it('a hex in the path 2+ Heights above the shooter blocks; 1 above, or Pits, never do', async () => {
    const { clearShot } = await import('./index');
    // a row q = 0..4; the shooter at q = 0, the target at q = 4, the middle hex varies
    const shot = (shooter: number, middle: Partial<MapHex>) => {
      const s = createMatch(testMap(5, 1, (q) => (q === 0 ? { height: shooter } : q === 2 ? { height: 3, ...middle } : { height: 3 }), 0));
      s.units = [];
      s.obstacles = [];
      return clearShot(s, -1, hex(0, 0), hex(4, 0));
    };
    expect(shot(3, { height: 4 })).toBe(true); // 1 above
    expect(shot(3, { height: 5 })).toBe(false); // 2 above
    expect(shot(4, { height: 5 })).toBe(true); // from higher ground, 1 above
    expect(shot(3, { height: 9, terrain: 'pit' })).toBe(true); // a Pit is empty
    // the target's own hex never blocks
    const s = createMatch(testMap(3, 1, (q) => ({ height: q === 2 ? 6 : 3 }), 0));
    s.units = [];
    expect(clearShot(s, -1, hex(0, 0), hex(2, 0))).toBe(true);
  });
});

describe('range-1 reach and Height', () => {
  it('a range-1 Attack reaches a neighbour at most 1 Height up or down; a ranged one ignores Height', async () => {
    // q = 0..3 at heights 3, 4, 6, 4
    const hs = [3, 4, 6, 4];
    const s = createMatch(testMap(4, 1, (q) => ({ height: hs[q] }), 0));
    s.units = [];
    s.obstacles = [];
    const imp = place(s, 'imp', 0, 1, 0); // range 1, height 4
    const low = place(s, 'imp', 1, 0, 0); // height 3: 1 below
    const high = place(s, 'imp', 1, 2, 0); // height 6: 2 above
    expect(canHit(s, imp, low)).toBe(true);
    expect(canHit(s, imp, high)).toBe(false);
    const archer = place(s, 'archer', 0, 3, 0); // Shot, range 4, height 4, next to the high imp
    expect(canHit(s, archer, high)).toBe(true);
  });
});

describe('summon height', () => {
  it('a Master summons only onto a neighbour at most 1 Height above or below it', async () => {
    const { canSummonAt, kindOf } = await import('./index');
    // q = 0..4 at heights 3, 4, 6, 2, 3
    const hs = [3, 4, 6, 2, 3];
    const s = createMatch(testMap(5, 1, (q) => ({ height: hs[q] }), 0));
    s.units = [];
    const imp = kindOf('imp');
    const from = hex(1, 0);
    expect(canSummonAt(s, imp, from, hex(0, 0))).toBe(true); // 1 below
    expect(canSummonAt(s, imp, from, hex(2, 0))).toBe(false); // 2 above
    const low = hex(3, 0);
    expect(canSummonAt(s, imp, hex(4, 0), low)).toBe(true); // 1 below
    expect(canSummonAt(s, imp, hex(2, 0), low)).toBe(false); // 4 below
  });
});

describe('wade entries', () => {
  it('a wading Unit steps into and out of Shallow Water only from land exactly 1 above the water hex', async () => {
    const { stepCost, kindOf } = await import('./index');
    const regent = kindOf('regent'); // walk + wade
    const shark = kindOf('shark'); // swim
    const water = { hex: hex(0, 0), height: 1, terrain: 'plain' as HexTerrain };
    const beach = { hex: hex(1, 0), height: 2, terrain: 'plain' as HexTerrain };
    const bank = { hex: hex(1, 0), height: 3, terrain: 'plain' as HexTerrain };
    expect(stepCost(regent, beach, water, 2)).not.toBeNull();
    expect(stepCost(regent, water, beach, 2)).not.toBeNull();
    expect(stepCost(regent, bank, water, 2)).toBeNull();
    expect(stepCost(regent, water, bank, 2)).toBeNull();
    // swimmers are free to leave anywhere they can climb
    expect(stepCost(shark, bank, water, 2)).not.toBeNull();
  });
});

describe('stranded movement', () => {
  it('a stranded unit may move into hexes it can enter and act; staying put allows only Wait', async () => {
    const { reachable } = await import('./index');
    // shark (swim only) stranded on land next to water
    const s = createMatch(testMap(6, 6, (q) => (q >= 3 ? { height: 0 } : { height: 2 }), 2));
    const shark = place(s, 'shark', 0, 2, 2, 0, 0);
    shark.stranded = true;
    activate(s, shark);
    const foe = place(s, 'imp', 1, 5, 2);
    void foe;
    const nodes = reachable(s, shark);
    expect(nodes.get(hexKey(hex(3, 2)))?.canEnd).toBe(true);
    expect(validateTurn(s, { unitId: shark.id, to: shark.pos, facing: 0, command: { type: 'act', target: hex(3, 2) } })).toMatch(/must move off/);
    expect(validateTurn(s, { unitId: shark.id, to: hex(4, 2), facing: 0, command: { type: 'act', target: hex(5, 2) } })).toBeNull();
    expect(validateTurn(s, { unitId: shark.id, to: shark.pos, facing: 0, command: { type: 'wait' } })).toBeNull();
  });

  it('slow+swim units are never stranded', () => {
    const land = createMatch(testMap(3, 3, () => ({ height: 3 }), 2));
    const crab = place(land, 'crab', 0, 1, 1);
    const water = createMatch(testMap(3, 3, () => ({ height: -1 }), 2));
    const crab2 = place(water, 'crab', 0, 1, 1);
    expect(isStranded(land, crab)).toBe(false);
    expect(isStranded(water, crab2)).toBe(false);
  });
});

describe('alignment never changes Speed or Move', () => {
  it('keeps Turn Delay and Move Range identical at day and night', async () => {
    const { delayForAction, reachable } = await import('./index');
    const at = (clock: number) => {
      const s = createMatch(testMap(8, 8));
      s.clock = clock;
      s.units = s.units.filter((u) => u.side === 0);
      const sprite = place(s, 'sprite', 0, 3, 3, 0, 0); // day-aligned
      activate(s, sprite);
      return {
        delay: delayForAction(s, { unitId: sprite.id, to: hex(4, 3), command: { type: 'wait' } }),
        range: [...reachable(s, sprite).keys()].sort().join(' '),
      };
    };
    expect(at(12 * 60)).toEqual(at(22 * 60)); // day vs night
  });
});

// ---------- Pits, Obstacles, Trajectory and Clear Angle ----------

describe('pits', () => {
  it('cannot be entered or stood on by ground units; Fly crosses but cannot stop', () => {
    const map = testMap(6, 3, (q) => (q === 2 ? { terrain: 'pit' } : {}));
    const s = createMatch(map);
    s.units = [];
    const imp = place(s, 'imp', 0, 1, 1);
    const sprite = place(s, 'sprite', 0, 1, 0);
    const walk = reachable(s, imp);
    expect([...walk.values()].some((n) => n.hex.q >= 2)).toBe(false);
    const fly = reachable(s, sprite);
    expect(fly.get(hexKey(hex(2, 0)))?.canEnd).toBe(false);
    expect(fly.get(hexKey(hex(3, 0)))?.canEnd).toBe(true);
  });

  it('never fill with water and are left out of the water rules', async () => {
    const { validateMapWater } = await import('./index');
    // pit at height -5 would otherwise be Deep Water
    const map = testMap(6, 6, (q, r) => (q === 0 && r === 0 ? { terrain: 'pit', height: -5 } : {}), 0);
    const s = createMatch(map);
    expect(s.hasWater).toBe(false);
    expect(validateMapWater(map)).toEqual([]);
  });
});

describe('obstacles', () => {
  const withObstacle = (def: 2 | 4 | 6 = 4) => {
    const map = { ...testMap(7, 3), obstacles: [{ hex: hex(3, 1), def }] };
    const s = createMatch(map);
    s.units = [];
    return s;
  };

  it('block movement for ground units, can be flown over, and take damage with DEF = MDF', async () => {
    const { computeDamage: dmg } = await import('./index');
    const s = withObstacle(4);
    const golem = place(s, 'golem', 0, 2, 1);
    expect(reachable(s, golem).has(hexKey(hex(3, 1)))).toBe(false);
    const hawk = place(s, 'hawk', 0, 2, 0);
    expect(reachable(s, hawk).get(hexKey(hex(3, 1)))?.canEnd).toBe(false);
    const o = s.obstacles[0];
    // no Facing, no Element: hit from any side for the same damage
    const a = dmg(s, golem, hex(2, 1), o, 'physical').amount;
    const b = dmg(s, golem, hex(4, 1), o, 'physical').amount;
    expect(a).toBe(b);
    // ATK − DEF, nothing else
    expect(a).toBe(Math.max(0, kindOf('golem').stats.atk - o.def));
  });

  it('are destroyed at 0 HP, freeing the hex', () => {
    const s = withObstacle(2);
    const golem = place(s, 'golem', 0, 2, 1, 0, 0);
    s.obstacles[0].hp = 2;
    activate(s, golem);
    const { state } = applyTurn(s, { unitId: golem.id, to: golem.pos, facing: 0, command: { type: 'act', target: hex(3, 1) } });
    expect(state.obstacles).toHaveLength(0);
    const g2 = getUnit(state, golem.id);
    expect(reachable(state, g2).has(hexKey(hex(3, 1)))).toBe(true);
  });
});

describe('trajectory and clear angle', () => {
  it('Direct shots are blocked by a unit or obstacle in between; High shots are not', async () => {
    const { clearShot } = await import('./index');
    onTestFinished(withAbility(['sling'], 'shot-4'));
    onTestFinished(withAbility(['archer'], 'lob-5'));
    const s = withLine();
    const sling = place(s, 'sling', 0, 0, 1); // Shot: Direct, range 4
    const archer = place(s, 'archer', 0, 0, 0); // Lob: High, range 5
    const foe = place(s, 'imp', 1, 3, 1);
    // nothing in between
    expect(clearShot(s, sling.id, sling.pos, foe.pos)).toBe(true);
    expect(canHit(s, sling, foe)).toBe(true);
    // an Obstacle straight in the line of fire
    s.obstacles.push({ id: 900, pos: hex(1, 1), def: 4, hp: 10 });
    expect(canHit(s, sling, foe)).toBe(false);
    // High arcs over it
    const foe2 = place(s, 'imp', 1, 2, 1);
    expect(canHit(s, archer, foe2)).toBe(true);
    // allies block Direct shots too
    s.obstacles = [];
    place(s, 'clod', 0, 1, 1);
    expect(canHit(s, sling, foe)).toBe(false);
  });

  it('a body beside the line does not block when there is room to shoot past it', async () => {
    const { clearShot } = await import('./index');
    const s = withLine();
    const sling = place(s, 'sling', 0, 0, 1);
    // target 2 hexes away diagonally; a unit next to the line, not on it
    place(s, 'imp', 1, 1, 2);
    expect(clearShot(s, sling.id, sling.pos, hex(2, 0))).toBe(true);
  });

  it('a Unit blocks a wide body: a shot grazing past it is blocked (an Obstacle there would not)', async () => {
    const { clearShot } = await import('./index');
    const s = withLine();
    const sling = place(s, 'sling', 0, 0, 1);
    place(s, 'imp', 1, 1, 1); // sling at (0,1), target (2,2)
    expect(clearShot(s, sling.id, sling.pos, hex(2, 2))).toBe(false);
    s.units = s.units.filter((u) => u.kind !== 'imp');
    s.obstacles.push({ id: 901, pos: hex(1, 1), def: 4, hp: 10 });
    expect(clearShot(s, sling.id, sling.pos, hex(2, 2))).toBe(true);
  });

  it('Direct Magic also needs a Clear Angle', async () => {
    const s = withLine();
    const siren = place(s, 'siren', 0, 0, 1); // Water Jet: Direct, range 4
    const foe = place(s, 'imp', 1, 3, 1);
    const ab = kindOf('siren').ability;
    expect(ab.kind !== 'water' && ab.trajectory).toBe('direct');
    expect(canHit(s, siren, foe)).toBe(true);
    place(s, 'clod', 1, 2, 1);
    expect(canHit(s, siren, foe)).toBe(false);
  });
});

function withLine(): MatchState {
  const s = createMatch(testMap(7, 3));
  s.units = [];
  return s;
}

// ---------- Masters and balance overrides ----------

describe('masters', () => {
  it('has thirty Masters with short names, all walk + wade with a physical Ability, each on the Stat Budget', async () => {
    const { MASTERS, kindWarnings, budgetError } = await import('./index');
    const range = (k: (typeof MASTERS)[number]) => (k.ability.kind === 'water' ? 0 : k.ability.range);
    expect(MASTERS).toHaveLength(30);
    expect(new Set(MASTERS.map((k) => k.id)).size).toBe(30);
    for (const k of MASTERS) {
      expect(k.name.length).toBeLessThanOrEqual(7);
      expect(k.moveTypes).toEqual(['walk', 'wade']);
      expect(isPhysical(k.ability), k.id).toBe(true);
      expect(kindWarnings(k, MASTERS)).toEqual([]);
      // within 0.6 MP of the Stat Budget (the designer's hand-tuned spreads reach 0.55: Savage)
      expect(Math.abs(budgetError(k.stats, range(k))), k.id).toBeLessThanOrEqual(0.6);
    }
    expect(new Set(MASTERS.map((k) => k.element).filter(Boolean)).size).toBe(4);
    expect(MASTERS.filter((k) => k.element).length).toBe(4);
    expect(MASTERS.filter((k) => k.alignment === 'day').length).toBe(2);
    expect(MASTERS.filter((k) => k.alignment === 'night').length).toBe(2);
    // MDF floor: none below 2, at most one below 3
    expect(Math.min(...MASTERS.map((k) => k.stats.mdf))).toBeGreaterThanOrEqual(2);
    expect(MASTERS.filter((k) => k.stats.mdf < 3).length).toBeLessThanOrEqual(1);
    const ranged = MASTERS.filter((k) => range(k) > 1);
    expect(ranged.map(range).sort()).toEqual([3, 4, 4, 5, 6]);
    // range 4 or less is always Direct; longer may be either (the Savage shoots Direct at 5)
    for (const k of ranged.filter((k) => range(k) <= 4)) expect(k.ability.kind !== 'water' && k.ability.trajectory, k.id).toBe('direct');
  });

  it('lets each Side start with its chosen Master', () => {
    const s = createMatch(TEST_MAP, { masters: ['efreet', 'lich'] });
    expect(s.units.map((u) => u.kind)).toEqual(['efreet', 'lich']);
  });

  it('applies local overrides to the live roster and can reset them', async () => {
    const { setLocalBalance, kindOf: k, FAMILIARS: roster, shippedKind } = await import('./index');
    const shipped = shippedKind('imp').stats.atk;
    setLocalBalance({ kinds: { imp: { stats: { ...k('imp').stats, atk: 20 } } }, abilities: {} });
    expect(k('imp').stats.atk).toBe(20);
    expect(roster.find((x) => x.id === 'imp')!.stats.atk).toBe(20);
    setLocalBalance({ kinds: {}, abilities: {} });
    expect(k('imp').stats.atk).toBe(shipped);
  });

  it('familiar kinds pass the design checks (but for the designer\'s known exceptions)', async () => {
    const { FAMILIARS: roster, kindWarnings } = await import('./index');
    for (const kind of roster) expect(kindWarnings(kind, roster).filter((w) => !(WALK_BELOW_4.includes(kind.id) && w.startsWith('walking Familiars'))), kind.id).toEqual([]);
  });
});

describe('loadouts', () => {
  it('needs exactly 20 distinct Familiars', async () => {
    const { LOADOUT_SIZE, loadoutProblems } = await import('./index');
    expect(LOADOUT_SIZE).toBe(20);
    const twenty = FAMILIARS.slice(0, 20).map((k) => k.id);
    expect(loadoutProblems(twenty, twenty[3])).toEqual([]);
    expect(loadoutProblems(twenty.slice(0, 18), twenty[3])).not.toEqual([]);
    expect(loadoutProblems(['imp'], 'imp')).not.toEqual([]);
    expect(loadoutProblems(twenty, null)).toEqual(['pick a Signature Familiar']);
    expect(loadoutProblems(twenty, FAMILIARS[30].id)).toEqual(['pick a Signature Familiar']);
  });

  it('only lets a Side Summon what is in its Loadout; no Loadout means all', async () => {
    const { activeUnit } = await import('./index');
    const swarm = FAMILIARS.filter((k) => k.cost <= 56).map((k) => k.id).slice(0, 20);
    const s = createMatch(TEST_MAP, { rosters: [swarm, null] });
    const me = activeUnit(s)!;
    s.sides[me.side].mana = 120;
    const dir = ([0, 1, 2, 3, 4, 5] as const).find((d) => validateTurn(s, { unitId: me.id, to: me.pos, facing: d, command: { type: 'summon', kind: 'imp', dir: d } }) === null)!;
    const kraken = { unitId: me.id, to: me.pos, facing: dir, command: { type: 'summon' as const, kind: 'kraken', dir } };
    const imp = { ...kraken, command: { ...kraken.command, kind: 'imp' } };
    if (me.side === 0) {
      expect(validateTurn(s, kraken)).toMatch(/Loadout/);
      expect(validateTurn(s, imp)).toBeNull();
    } else {
      expect(validateTurn(s, kraken)).toBeNull();
    }
  });
});

describe('summon limits and Signatures', () => {
  const setup = (signature: string | null) => {
    const roster = FAMILIARS.filter((k) => k.cost <= 56).map((k) => k.id).slice(0, 20);
    const s = createMatch(TEST_MAP, { rosters: [roster, roster], signatures: [signature, signature] });
    const me = getUnit(s, s.activeUnitId!);
    s.sides[me.side].mana = 120;
    return { s, me };
  };
  const summonImp = (s: MatchState, me: Unit) => {
    const dir = ([0, 1, 2, 3, 4, 5] as const).find((d) => validateTurn(s, { unitId: me.id, to: me.pos, facing: d, command: { type: 'summon', kind: 'imp', dir: d } }) === null);
    return dir === undefined ? null : { unitId: me.id, to: me.pos, facing: dir, command: { type: 'summon' as const, kind: 'imp', dir } };
  };

  it('allows only one of each Familiar on the map; a death frees the slot', () => {
    const { s, me } = setup('ember');
    place(s, 'imp', me.side, 0, 0);
    const blocked = { unitId: me.id, to: me.pos, facing: 0 as const, command: { type: 'summon' as const, kind: 'imp', dir: 0 as const } };
    expect(validateTurn(s, blocked)).toBe('already on the map');
    s.units = s.units.filter((u) => u.kind !== 'imp');
    expect(summonImp(s, me)).not.toBeNull();
  });

  it('allows up to 3 of the Signature, each with +1 to its Signature stat', () => {
    const { s, me } = setup('imp');
    const stat = signatureStatOf(kindOf('imp'));
    place(s, 'imp', me.side, 0, 0).signature = true;
    place(s, 'imp', me.side, 1, 0).signature = true;
    const a = summonImp(s, me)!;
    expect(a).not.toBeNull();
    const r = applyTurn(s, a);
    const imps = r.state.units.filter((u) => u.kind === 'imp' && u.side === me.side);
    expect(imps).toHaveLength(3);
    const fresh = imps.find((u) => u.id === r.state.nextUnitId - 1)!;
    expect(fresh.signature).toBe(true);
    expect(kindOf(fresh).stats[stat]).toBe(kindOf('imp').stats[stat] + 1);
    expect(kindOf(fresh).cost).toBe(kindOf('imp').cost);
    expect(validateTurn(r.state, { ...a, unitId: me.id })).not.toBeNull();
    expect(onMap(r.state, me.side, 'imp')).toBe(3);
  });

  it('has no limits and no Signature in a Test Match', () => {
    const s = createMatch(TEST_MAP, { signatures: ['imp', 'imp'] });
    expect(summonLimit(s, 0, 'imp')).toBe(Infinity);
    expect(isSignature(s, 0, 'imp')).toBe(false);
  });
});

describe('time limit', () => {
  it('ends the match 72 hours in: more Stones wins, then more HP, else a draw', async () => {
    const { advanceForTest } = await import('./match');
    const mk = () => {
      const s = createMatch(TEST_MAP);
      s.clock = s.timeLimit - 5;
      for (const u of s.units) u.av = 10;
      for (const st of s.stones) st.owner = null; // the map may start each Side with a Stone
      return s;
    };
    let s = mk();
    s.stones[0].owner = 1;
    advanceForTest(s);
    expect(s.winner).toBe(1);
    s = mk();
    s.units[0].hp = 4;
    advanceForTest(s);
    expect(s.winner).toBe(1);
    s = mk();
    advanceForTest(s);
    expect(s.winner).toBe('draw');
    expect(s.clock).toBe(s.timeLimit);
  });
});

// ---------- Burst and area Facing ----------

describe('Burst and area Magic', () => {
  it('a Burst hits every Unit within its radius, allies included, but not the caster', async () => {
    const { getLocalBalance, setLocalBalance } = await import('./index');
    const before = getLocalBalance();
    try {
      setLocalBalance({
        kinds: { golem: { abilityId: 'test-burst', stats: { ...kindOf('golem').stats, mp: 20 } } },
        abilities: { 'test-burst': { id: 'test-burst', name: 'Test Burst', kind: 'damage', power: 'mp', range: 0, radius: 2, burst: true } },
      });
      const state = createMatch(testMap(8, 8));
      state.units = state.units.filter((u) => kindOf(u).isMaster);
      for (const u of state.units) u.pos = u.side === 0 ? hex(0, 7) : hex(7, 0);
      const caster = place(state, 'golem', 0, 3, 3);
      const ally = place(state, 'clod', 0, 5, 3); // 2 away
      const foe = place(state, 'imp', 1, 3, 4); // 1 away
      const far = place(state, 'imp', 1, 6, 3); // 3 away
      state.sides[0].mana = 50;
      activate(state, caster);
      const action = { unitId: caster.id, to: caster.pos, facing: 0 as const, command: { type: 'act' as const, target: caster.pos } };
      expect(validateTurn(state, action)).toBeNull();
      const { state: after } = applyTurn(state, action);
      const hp = (id: number) => after.units.find((u) => u.id === id)?.hp ?? 0;
      expect(hp(caster.id)).toBe(10);
      expect(hp(ally.id)).toBeLessThan(10);
      expect(hp(foe.id)).toBeLessThan(10);
      expect(hp(far.id)).toBe(10);
    } finally {
      setLocalBalance(before);
    }
  });

  it('measures Facing from the attacker for every Unit an area hits, splash included', () => {
    const s = createMatch(testMap(9, 9));
    s.units = s.units.filter((u) => kindOf(u).isMaster);
    const caster = place(s, 'pyromancer', 0, 1, 4, 0, 0);
    // two foes: one on the aimed hex facing the caster; one splashed, between the caster and
    // the aimed hex, facing the aimed hex: its back is to the caster, though it faces the impact
    const front = place(s, 'imp', 1, 5, 4, 3);
    const back = place(s, 'imp', 1, 4, 4, 0);
    activate(s, caster);
    const ab = kindOf(caster).ability;
    const aim = hex(5, 4);
    if (ab.kind === 'water') throw new Error('needs an aimed area');
    expect(ab.radius).toBeGreaterThan(0);
    const effects = previewEffects(s, { unitId: caster.id, to: caster.pos, facing: 0, command: { type: 'act', target: aim } });
    const dmg = (id: number) => effects.find((e) => e.unitId === id)!.amount;
    const fromCaster = (t: Unit) => computeDamage(s, caster, caster.pos, t, powerOf(ab) === 'atk' ? 'physical' : 'magic').amount;
    expect(dmg(front.id)).toBe(fromCaster(front));
    expect(dmg(back.id)).toBe(fromCaster(back));
    expect(dmg(back.id)).toBeGreaterThan(dmg(front.id)); // hit from behind
  });
});

describe('random Loadouts', () => {
  it('draws 20 valid Familiars with at least 2 of the Elements’ cheapest, and varies', async () => {
    const { randomLoadout, cheapestPerElement, loadoutProblems, mulberry32, FAMILIARS: roster, kindOf: k } = await import('./index');
    const cheap = cheapestPerElement();
    expect(cheap).toHaveLength(4);
    for (const id of cheap) {
      const el = k(id).element;
      expect(Math.min(...roster.filter((x) => x.element === el).map((x) => x.cost))).toBe(k(id).cost);
    }
    const rng = mulberry32(7);
    const seen = new Set<string>();
    for (let i = 0; i < 200; i++) {
      const l = randomLoadout(rng);
      expect(loadoutProblems(l, l[0])).toEqual([]);
      expect(l.filter((id) => cheap.includes(id)).length).toBeGreaterThanOrEqual(2);
      seen.add([...l].sort().join());
    }
    expect(seen.size).toBeGreaterThan(150);
  });
});

describe('Empower', () => {
  it("adds +3 ATK to a friendly unit (or the caster) until its next physical hit, which uses it up; free", () => {
    const state = createMatch(testMap(8, 8));
    state.clock = 18 * 60;
    state.units = state.units.filter((u) => kindOf(u).isMaster);
    for (const u of state.units) u.pos = u.side === 0 ? hex(0, 7) : hex(7, 0);
    const kindle = place(state, 'wisp', 0, 3, 3);
    const ally = place(state, 'hound', 0, 4, 3);
    const foe = place(state, 'clod', 1, 5, 3, 3);
    expect(kindOf('wisp').ability.id).toBe('empower');
    state.sides[0].mana = 50;
    activate(state, kindle);
    // an enemy can't be Empowered
    expect(validateTurn(state, { unitId: kindle.id, to: kindle.pos, facing: 0, command: { type: 'act', target: hex(5, 3) } })).not.toBeNull();
    const before = computeDamage(state, ally, ally.pos, foe, 'physical').amount;
    const r = applyTurn(state, { unitId: kindle.id, to: kindle.pos, facing: 0, command: { type: 'act', target: ally.pos } });
    expect(r.events.some((e) => e.type === 'empower' && e.unitId === ally.id && e.amount === 3)).toBe(true);
    expect(r.state.sides[0].mana).toBe(50); // free
    const s2 = r.state;
    const a2 = getUnit(s2, ally.id);
    expect(a2.empowered).toBe(3);
    expect(computeDamage(s2, a2, a2.pos, getUnit(s2, foe.id), 'physical').amount).toBe(before + 3);
    // a physical hit uses it up
    activate(s2, a2);
    const r2 = applyTurn(s2, { unitId: a2.id, to: a2.pos, facing: 0, command: { type: 'act', target: hex(5, 3) } });
    expect(r2.events.find((e) => e.type === 'damage')).toMatchObject({ amount: before + 3 });
    expect(getUnit(r2.state, ally.id).empowered).toBeUndefined();
    // a second Empower doesn't stack
    const s3 = r2.state;
    activate(s3, getUnit(s3, kindle.id));
    const again = { unitId: kindle.id, to: getUnit(s3, kindle.id).pos, facing: 0 as const, command: { type: 'act' as const, target: getUnit(s3, ally.id).pos } };
    const r3 = applyTurn(s3, again);
    expect(getUnit(r3.state, ally.id).empowered).toBe(3);
    activate(r3.state, getUnit(r3.state, kindle.id));
    expect(getUnit(applyTurn(r3.state, { ...again, to: getUnit(r3.state, kindle.id).pos }).state, ally.id).empowered).toBe(3);
  });

  it('never goes to a Familiar whose ATK is hidden: not Kindle itself, nor an aligned Caster at its Time of Day', () => {
    const state = createMatch(testMap(8, 8));
    state.clock = 22 * 60; // Night
    state.units = state.units.filter((u) => kindOf(u).isMaster);
    for (const u of state.units) u.pos = u.side === 0 ? hex(3, 4) : hex(7, 0);
    const kindle = place(state, 'wisp', 0, 3, 3);
    const coral = place(state, 'crab', 0, 4, 3); // a Night Caster: ATK 0, lifted to 1 at Night
    expect(atkHidden(kindOf(coral))).toBe(true);
    activate(state, kindle);
    const at = (h: Hex) => validateTurn(state, { unitId: kindle.id, to: kindle.pos, facing: 0, command: { type: 'act', target: h } });
    expect(at(kindle.pos)).not.toBeNull();
    expect(at(coral.pos)).not.toBeNull();
    // a Master's ATK is never hidden
    const master = state.units.find((u) => kindOf(u).isMaster && u.side === 0)!;
    expect(at(master.pos)).toBeNull();
  });
});

describe('Auto-Facing', () => {
  const setup = () => {
    const state = createMatch(testMap(20, 8));
    state.units = state.units.filter((u) => kindOf(u).isMaster); // at (0,7) and (19,0): far from everything
    const mover = place(state, 'hound', 0, 5, 3, 3);
    activate(state, mover);
    return { state, mover };
  };

  it('faces the way the last step went when no enemy is within 6 hexes', () => {
    const { state, mover } = setup();
    place(state, 'imp', 1, 14, 3); // 7 hexes from (7,3): too far
    expect(autoFacing(state, mover, hex(7, 3))).toBe(facingToward(hex(6, 3), hex(7, 3)));
  });

  it('keeps its Facing when it doesn\'t move', () => {
    const { state, mover } = setup();
    place(state, 'imp', 1, 8, 3);
    expect(autoFacing(state, mover, mover.pos)).toBe(3);
  });

  it('faces the nearest enemy within 6; equally near, the one that would hit it hardest from the front', () => {
    const { state, mover } = setup();
    place(state, 'hound', 1, 12, 3); // 5 away
    const near = place(state, 'hound', 1, 10, 3); // 3 away
    expect(autoFacing(state, mover, hex(7, 3))).toBe(facingTowardTarget(hex(7, 3), near.pos, facingToward(hex(6, 3), hex(7, 3))));
    // equally near (3 away): the one that would hit harder from the front, else the lower id
    const tied = place(state, 'hound', 1, 7, 6);
    const first = near.id < tied.id ? near : tied;
    const hitOf = (e: Unit) => computeDamage(state, e, e.pos, { ...mover, pos: hex(7, 3), facing: facingToward(hex(7, 3), e.pos) }, 'physical').amount;
    if (hitOf(near) === hitOf(tied)) expect(autoFacing(state, mover, hex(7, 3))).toBe(facingTowardTarget(hex(7, 3), first.pos, facingToward(hex(6, 3), hex(7, 3))));
    const hard = tied;
    hard.empowered = 3; // now it hits harder
    expect(hitOf(hard)).toBeGreaterThan(hitOf(near));
    expect(autoFacing(state, mover, hex(7, 3))).toBe(facingTowardTarget(hex(7, 3), hard.pos, facingToward(hex(6, 3), hex(7, 3))));
  });

  it('ignores allies', () => {
    const { state, mover } = setup();
    place(state, 'imp', 0, 7, 5);
    expect(autoFacing(state, mover, hex(7, 3))).toBe(facingToward(hex(6, 3), hex(7, 3)));
  });
});

describe('manaAfter', () => {
  it('adds the Income paid at each hour mark passed', async () => {
    const { manaAfter, manaIncome } = await import('./index');
    const s = createMatch(testMap(7, 3));
    s.clock = 588;
    s.sides[0].mana = 0;
    const inc = manaIncome(s, 0);
    expect(manaAfter(s, 0, 11)).toBe(0); // 9:59
    expect(manaAfter(s, 0, 12)).toBe(Math.max(0, inc)); // 10:00
    expect(manaAfter(s, 0, 72)).toBe(Math.max(0, Math.max(0, inc) + inc)); // 11:00
  });
});

describe('Mana Income and the Master\'s Alignment', () => {
  it('pays at the aligned MP of the Time of Day at each hour mark', () => {
    const s = createMatch(testMap(7, 3));
    const m = s.units.find((u) => u.side === 0 && kindOf(u).isMaster)!;
    m.kind = 'seraph'; // Day, MP 6
    s.clock = 7 * 60 + 30; // 07:30: next payment at 08:00, Day
    expect(manaIncome(s, 0)).toBe(2 * 2 * 7);
    expect(manaIncome(s, 0, 7 * 60)).toBe(2 * 2 * 6); // 07:00 is Neutral
    expect(manaIncome(s, 0, 22 * 60)).toBe(2 * 2 * 5); // Night
    m.kind = 'banshee'; // Night, MP 7
    expect(manaIncome(s, 0, 22 * 60)).toBe(2 * 2 * 8);
    expect(manaIncome(s, 0, 12 * 60)).toBe(2 * 2 * 6);
  });
});

describe('Hex and Entangle', () => {
  /** A match where Green's Familiar `id` has `ability` (applied as a temporary local balance). */
  const withAbility = async (id: string, ability: Record<string, unknown>, fn: () => void) => {
    const { getLocalBalance, setLocalBalance } = await import('./index');
    const before = getLocalBalance();
    setLocalBalance({ kinds: { [id]: { abilityId: 'test-ability' } }, abilities: { 'test-ability': { id: 'test-ability', name: 'Test', ...ability } as never } });
    try {
      fn();
    } finally {
      setLocalBalance(before);
    }
  };
  const setup = () => {
    const state = createMatch(testMap(9, 9));
    state.units = state.units.filter((u) => kindOf(u).isMaster);
    for (const u of state.units) u.pos = u.side === 0 ? hex(0, 8) : hex(8, 0);
    const me = place(state, 'imp', 0, 3, 4);
    const foe = place(state, 'clod', 1, 5, 4, 3);
    activate(state, me);
    return { state, me, foe };
  };

  it('a Hex takes MDF away (below 0 too) for its minutes, refreshes rather than stacks, and wears off', async () => {
    await withAbility('imp', { kind: 'hex', range: 3, radius: 0, trajectory: 'high', amount: 3, minutes: 180 }, () => {
      const { state, me, foe } = setup();
      const mdf = kindOf(foe).stats.mdf;
      const r = applyTurn(state, { unitId: me.id, to: me.pos, facing: 0, command: { type: 'act', target: foe.pos } });
      const hexed = getUnit(r.state, foe.id);
      expect(hexed.hex).toEqual({ amount: 3, until: state.clock + 180 });
      expect(kindOf(hexed).stats.mdf).toBe(mdf - 3);
      expect(r.events.some((e) => e.type === 'hex' && e.unitId === foe.id)).toBe(true);
      // a big enough Hex goes below 0
      expect(kindOf({ ...hexed, hex: { amount: mdf + 2 } }).stats.mdf).toBe(-2);
      // it ends when the Game Clock reaches its end
      const { advanceForTest } = matchModule;
      const s = r.state;
      s.clock = hexed.hex!.until - 1;
      for (const u of s.units) u.av = Math.max(u.av, 5);
      advanceForTest(s);
      expect(getUnit(s, foe.id).hex).toBeUndefined();
    });
  });

  it('rides on a damage Ability: damage, then Hex and Entangle on enemy Units it hits (not Obstacles)', async () => {
    await withAbility('imp', { kind: 'damage', power: 'mp', range: 3, radius: 0, trajectory: 'high', riders: [{ kind: 'hex', amount: 2, minutes: 60 }, { kind: 'entangle' }] }, () => {
      const { state, me, foe } = setup();
      const preview = previewEffects(state, { unitId: me.id, to: me.pos, facing: 0, command: { type: 'act', target: foe.pos } });
      expect(preview[0]).toMatchObject({ kind: 'damage', hex: { amount: 2, minutes: 60 }, entangle: true });
      const r = applyTurn(state, { unitId: me.id, to: me.pos, facing: 0, command: { type: 'act', target: foe.pos } });
      const f = getUnit(r.state, foe.id);
      expect(f.hp).toBeLessThan(10);
      expect(f.hex).toEqual({ amount: 2, until: state.clock + 60 });
      expect(f.entangled).toBe(true);
    });
  });

  it('Entangle: MOV 0 on the Unit’s next turn (it can still act), cleared at the end of that turn', async () => {
    await withAbility('imp', { kind: 'entangle', range: 3, radius: 0, trajectory: 'high' }, () => {
      const { state, me, foe } = setup();
      const r = applyTurn(state, { unitId: me.id, to: me.pos, facing: 0, command: { type: 'act', target: foe.pos } });
      const s = r.state;
      const f = getUnit(s, foe.id);
      expect(f.entangled).toBe(true);
      activate(s, f);
      const nodes = [...reachable(s, getUnit(s, foe.id)).values()].filter((n) => n.canEnd);
      expect(nodes.map((n) => n.hex)).toEqual([f.pos]);
      expect(validateTurn(s, { unitId: f.id, to: hex(6, 4), facing: 0, command: { type: 'wait' } })).not.toBeNull();
      const r2 = applyTurn(s, { unitId: f.id, to: f.pos, facing: 3, command: { type: 'wait' } });
      expect(getUnit(r2.state, foe.id).entangled).toBeUndefined();
    });
  });

  it('Hex and Entangle are Debuffs aimed at enemies only', async () => {
    await withAbility('imp', { kind: 'hex', range: 3, radius: 0, trajectory: 'high' }, () => {
      const { state, me } = setup();
      const ally = place(state, 'hound', 0, 3, 5);
      expect(abilityLabel(kindOf(me).ability)).toBe('debuff');
      expect(validateTurn(state, { unitId: me.id, to: me.pos, facing: 0, command: { type: 'act', target: ally.pos } })).not.toBeNull();
    });
  });
});

// ---------- Turns of several steps ----------

describe('Turns: Moves, an Act and a Summon in any order, then End Turn', () => {
  it('gives Masters 20 HP and Familiars 10; a Stone heals a Master up to 20', async () => {
    const { MASTER_HP, MAX_HP, maxHpOf, advanceForTest } = await import('./index').then(async (m) => ({ ...m, ...(await import('./match')) }));
    const s = createMatch(testMap(6, 6, (q, r) => (q === 0 && r === 5 ? { terrain: 'stone' } : {})));
    const master = s.units.find((u) => u.side === 0)!;
    expect(master.hp).toBe(MASTER_HP);
    expect(maxHpOf({ kind: 'imp' })).toBe(MAX_HP);
    master.hp = 15;
    for (const u of s.units) u.av = u.id === master.id ? 1 : 50;
    advanceForTest(s);
    expect(s.activeUnitId).toBe(master.id);
    expect(getUnit(s, master.id).hp).toBe(16);
  });

  it('spends one pool of Move Points across moves, Acts once, and may move again after acting', async () => {
    const { applyStep, validateStep, reachable } = await import('./index');
    const s = createMatch(testMap(10, 3));
    const imp = place(s, 'imp', 0, 1, 1);
    place(s, 'clod', 1, 3, 1, 3);
    activate(s, imp);
    const mov = kindOf(imp).stats.mov;
    let st = applyStep(s, { type: 'move', to: hex(2, 1) }).state;
    expect(st.turn!.spent).toBe(1);
    // its Ability from here, then the rest of its Move Points
    const target = abilityTargetHexes(st, getUnit(st, imp.id), hex(2, 1))[0];
    expect(target).toBeDefined();
    st = applyStep(st, { type: 'act', target }).state;
    expect(validateStep(st, { type: 'act', target })).toMatch(/already acted/);
    const left = [...reachable(st, getUnit(st, imp.id)).values()].filter((n) => n.canEnd);
    expect(Math.max(...left.map((n) => n.cost))).toBeLessThanOrEqual(mov - 1);
    const back = hex(0, 1);
    st = applyStep(st, { type: 'move', to: back }).state;
    expect(getUnit(st, imp.id).pos).toEqual(back);
    expect(st.turn).toMatchObject({ moved: true, acted: true, spent: 3 });
  });

  it('lets a Unit enter enemy ZOC once a Turn: it may act and step back out, but not into ZOC again', async () => {
    const { applyStep, reachable, enemyZoc } = await import('./index');
    const s = createMatch(testMap(10, 5));
    const imp = place(s, 'imp', 0, 1, 2);
    place(s, 'clod', 1, 4, 2, 3);
    activate(s, imp);
    // into the Clod's ZOC: the move stops there
    const zoc = enemyZoc(s, 0);
    expect(zoc.has(hexKey(hex(3, 2)))).toBe(true);
    const first = reachable(s, imp);
    expect(first.get(hexKey(hex(3, 2)))?.canEnd).toBe(true);
    let st = applyStep(s, { type: 'move', to: hex(3, 2) }).state;
    expect(st.turn!.zocEntered).toBe(true);
    // now: out of the ZOC yes, along it (another ZOC hex) no
    const after = reachable(st, getUnit(st, imp.id));
    expect(after.get(hexKey(hex(2, 2)))?.canEnd).toBe(true);
    for (const k of zoc) if (k !== hexKey(hex(3, 2))) expect(after.has(k), k).toBe(false);
    st = applyStep(st, { type: 'move', to: hex(2, 2) }).state;
    expect(getUnit(st, imp.id).pos).toEqual(hex(2, 2));
  });

  it('a Master that moves, Acts and Summons in one Turn gets Base Delay × 2.5', async () => {
    const { applyStep, endTurn, baseDelay } = await import('./index');
    const s = createMatch(testMap(8, 8));
    const me = getUnit(s, s.activeUnitId!);
    const foe = s.units.find((u) => u.side !== me.side)!;
    foe.pos = hex(me.pos.q + 2, me.pos.r - 1);
    let st = applyStep(s, { type: 'move', to: hex(me.pos.q + 1, me.pos.r - 1) }).state;
    st = applyStep(st, { type: 'act', target: foe.pos }).state;
    st = applyStep(st, { type: 'summon', kind: 'imp', dir: 4 }).state;
    const at = st.clock;
    const r = endTurn(st, 0);
    const back = r.state.units.find((u) => u.id === me.id)!;
    expect(back.av + (r.state.clock - at)).toBe(Math.floor((baseDelay(kindOf(me).stats.spd) * 5) / 2));
  });

  it('starts at the Game Clock asked for, with the Time Limit 72 hours on; Mana Income follows MANA', () => {
    const s = createMatch(testMap(6, 6), { startClock: 14 * 60 });
    expect(s.timeLimit).toBe(14 * 60 + 72 * 60);
    expect(s.clock).toBeGreaterThanOrEqual(14 * 60);
    const regent = kindOf('regent');
    expect(regent.stats.mp).toBe(0);
    expect(regent.stats.mana).toBe(6);
  });
});
