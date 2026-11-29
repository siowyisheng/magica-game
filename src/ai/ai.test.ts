import { describe, expect, it } from 'vitest';
import { applyTurn, createMatch, facingToward, hex, validateTurn, type MapDef, type MapHex, type MatchState } from '../rules';
import { autoLoadout, chooseAction } from './ai';
import { loadoutProblems, kindOf, randomLoadout, mulberry32, FAMILIARS } from '../rules';
import { generateRandomMap as makeTestMap } from '../rules';
import type { Command, Hex, TurnAction } from '../rules';

/** A Turn's Command (its first Act or Summon), or Wait. */
const cmdOf = (a: TurnAction): Command => a.steps.find((s) => s.type !== 'move') ?? { type: 'wait' };
/** A Turn's Summon, if it has one. */
const summonOf = (a: TurnAction): Command => a.steps.find((s) => s.type === 'summon') ?? cmdOf(a);
/** Where a Turn's Unit ends: its last move, or where it stood. */
const endOf = (a: TurnAction, st: MatchState): Hex => {
  const moves = a.steps.filter((s) => s.type === 'move');
  return moves.length ? (moves[moves.length - 1] as { to: Hex }).to : st.units.find((u) => u.id === a.unitId)!.pos;
};
/** Where a Turn's Unit Acts or Summons from (its move before the Command), else where it ends. */
export const fromOf = (a: TurnAction, st: MatchState): Hex => {
  const i = a.steps.findIndex((s) => s.type !== 'move');
  if (i < 0) return endOf(a, st);
  const before = a.steps.slice(0, i).filter((s) => s.type === 'move');
  return before.length ? (before[before.length - 1] as { to: Hex }).to : st.units.find((u) => u.id === a.unitId)!.pos;
};

/** A fixed random map (the same every run): Scaffold Ford is gone. */
const TEST_MAP = makeTestMap(20261127);

describe('AI', () => {
  it('plays legal turns in a headless AI-vs-AI match', () => {
    let st = createMatch(TEST_MAP, { ai: [true, true], seed: 7 });
    let turns = 0;
    const t0 = Date.now();
    while (st.winner === null && turns < 300) {
      const a = chooseAction(st);
      expect(validateTurn(st, a)).toBeNull();
      st = applyTurn(st, a).state;
      turns++;
    }
    const familiars = st.units.filter((u) => u.kind !== 'regent').length;
    console.log(`turns=${turns} winner=${st.winner} familiars=${familiars} clock=${st.clock} ms/turn=${((Date.now() - t0) / turns).toFixed(1)} stones=${st.stones.map((s) => s.owner).join(',')}`);
    expect(turns).toBeGreaterThan(10);
  }, 120000);

  it('plays legal turns on a map with Pits and Obstacles', () => {
    const hexes: MapHex[] = TEST_MAP.hexes.map((h, i) => (i % 23 === 5 && h.terrain === 'plain' && h.height >= 3 ? { ...h, terrain: 'pit' } : h));
    const free = hexes.filter((h) => h.terrain === 'plain' && h.height >= 3 && !TEST_MAP.spawns.some((s) => s.q === h.hex.q && s.r === h.hex.r));
    const map: MapDef = { ...TEST_MAP, hexes, obstacles: free.filter((_, i) => i % 9 === 4).map((h, i) => ({ hex: h.hex, def: ([2, 4, 6] as const)[i % 3] })) };
    let st = createMatch(map, { ai: [true, true], seed: 3 });
    expect(st.obstacles.length).toBeGreaterThan(3);
    for (let turns = 0; st.winner === null && turns < 120; turns++) {
      const a = chooseAction(st);
      expect(validateTurn(st, a)).toBeNull();
      st = applyTurn(st, a).state;
    }
  }, 120000);

  it('breaks an Obstacle that blocks its only shot', () => {
    // a corridor: Sling (Direct) behind an Obstacle, the enemy Master beyond
    const hexes: MapHex[] = [];
    for (let r = 0; r < 3; r++) for (let q = 0; q < 9; q++) hexes.push({ hex: hex(q, r), height: 1, terrain: r === 1 ? 'plain' : 'pit' });
    const map: MapDef = { name: 't', hexes, waterLevel: 0, startClock: 360, spawns: [hex(0, 1), hex(8, 1)], spawnFacing: [0, 3], obstacles: [{ hex: hex(4, 1), def: 2 }] };
    const st = createMatch(map, { ai: [true, true] });
    st.units = st.units.filter((u) => u.side === 1);
    st.units.push({ id: 50, kind: 'sling', side: 0, pos: hex(3, 1), facing: 0, hp: 10, av: 0, stranded: false });
    st.units.forEach((u) => { if (u.id !== 50) u.av = 50; });
    st.obstacles[0].hp = 3;
    st.activeUnitId = 50;
    const a = chooseAction(st);
    expect(cmdOf(a)).toEqual({ type: 'act', target: hex(4, 1) });
  });

  it('builds valid Auto Loadouts and only summons from its Loadout', () => {
    for (const id of ['regent', 'efreet', 'selkie']) {
      const l = autoLoadout(id, () => 0.3);
      expect(loadoutProblems(l, l[0])).toEqual([]);
      const own = kindOf(id).element;
      if (own) expect(l.filter((k) => kindOf(k).element === own).length).toBe(5);
    }
    const heavy = randomLoadout(mulberry32(3));
    // a cheap Signature, so the AI wants several (applyTurn would throw on an illegal summon)
    const sig = [...heavy].sort((x, y) => kindOf(x).cost - kindOf(y).cost)[0];
    let st = createMatch(TEST_MAP, { ai: [true, true], seed: 5, rosters: [heavy, heavy], signatures: [sig, sig] });
    for (let i = 0; i < 80 && st.winner === null; i++) {
      const a = chooseAction(st);
      const c = cmdOf(a);
      if (c.type === 'summon') expect(heavy).toContain(c.kind);
      st = applyTurn(st, a).state;
      for (const side of [0, 1] as const)
        for (const id of heavy) expect(st.units.filter((u) => u.side === side && u.kind === id).length).toBeLessThanOrEqual(id === sig ? 3 : 1);
    }
  }, 60000);
});

describe('never playing for time', () => {
  it('values a position the same whatever the hour: Stones count for their Mana, not the Time Limit', async () => {
    const { evaluate } = await import('./ai');
    const { createMatch } = await import('../rules');
    const s = createMatch(TEST_MAP);
    s.stones = s.stones.map((st, i) => ({ ...st, owner: i % 3 === 0 ? 1 : 0 }));
    const early = evaluate(s, 0);
    const late = evaluate({ ...s, clock: s.timeLimit - 30 }, 0);
    expect(late).toBe(early);
  });
});

describe('healers', () => {
  it('kills the healer that keeps an unkillable enemy Master up, instead of poking the Master', () => {
    const hexes: MapHex[] = [];
    for (let r = 0; r < 8; r++) for (let q = 0; q < 8; q++) hexes.push({ hex: hex(q, r), height: 1, terrain: 'plain' });
    const map: MapDef = { name: 't', hexes, waterLevel: 0, startClock: 18 * 60, spawns: [hex(0, 7), hex(7, 0)], spawnFacing: [0, 3] };
    // a tough enemy Master (Templar, DEF 14): the Wolf can't kill it this turn, and the Mender heals more than the Wolf deals
    const s = createMatch(map, { masters: ['regent', 'templar'] });
    const mine = s.units.find((u) => u.side === 0)!;
    const theirs = s.units.find((u) => u.side === 1)!;
    mine.pos = hex(0, 7);
    theirs.pos = hex(4, 3);
    theirs.hp = 10;
    const mender = { id: 900, kind: 'undine', side: 1 as const, pos: hex(5, 3), facing: 3 as const, hp: 9, av: 5, stranded: false };
    const wolf = { id: 901, kind: 'wolf', side: 0 as const, pos: hex(4, 5), facing: 1 as const, hp: 10, av: 0, stranded: false };
    s.units.push(mender, wolf);
    for (const u of s.units) if (u.id !== wolf.id) u.av = Math.max(u.av, 5);
    s.activeUnitId = wolf.id;
    s.sides[1].mana = 60;
    const a = chooseAction(s);
    expect(validateTurn(s, a)).toBeNull();
    expect(cmdOf(a).type).toBe('act');
    const c = cmdOf(a);
    expect(c.type === 'act' && c.target).toEqual(mender.pos);
  });
});

describe('Stones and pointless hits', () => {
  it('never deals damage that deals 0', () => {
    let st = createMatch(TEST_MAP, { ai: [true, true], seed: 11 });
    for (let turns = 0; st.winner === null && turns < 200; turns++) {
      const me = st.units.find((u) => u.id === st.activeUnitId)!;
      const a = chooseAction(st);
      const r = applyTurn(st, a);
      const c = cmdOf(a);
      const damaging = c.type === 'act' && kindOf(me).ability.kind === 'damage';
      if (damaging) {
        const hurt = r.events.some((e) => e.type === 'damage' && e.amount > 0 && (st.units.find((u) => u.id === e.unitId)?.side ?? -1) !== me.side);
        expect(hurt, `${me.kind} ${JSON.stringify(c)}`).toBe(true);
      }
      st = r.state;
    }
  }, 60000);

  it('steps onto its own empty Stone when an enemy could take it next turn', () => {
    const hexes: MapHex[] = [];
    for (let r = 0; r < 5; r++) for (let q = 0; q < 14; q++) hexes.push({ hex: hex(q, r), height: 1, terrain: q === 4 && r === 2 ? 'stone' : 'plain' });
    const map: MapDef = { name: 't', hexes, waterLevel: 0, startClock: 600, spawns: [hex(0, 4), hex(13, 0)], spawnFacing: [0, 3] };
    const st = createMatch(map, { ai: [true, true] });
    st.stones[0].owner = 0;
    st.units.push({ id: 50, kind: 'imp', side: 0, pos: hex(2, 2), facing: 0, hp: 10, av: 0, stranded: false });
    st.units.push({ id: 51, kind: 'clod', side: 1, pos: hex(8, 2), facing: 3, hp: 10, av: 30, stranded: false });
    st.units.forEach((u) => { if (u.id !== 50) u.av = Math.max(u.av, 30); });
    st.activeUnitId = 50;
    expect(endOf(chooseAction(st), st)).toEqual(hex(4, 2));
  });
});

describe('pathfinding over cliffs', () => {
  // a plateau 2 above the plain (a cliff along its west side) with a ramp at its north end,
  // and a free Stone on top, just 3 hexes from a walking Treant at the cliff's foot
  const setup = () => {
    const hexes: MapHex[] = [];
    for (let r = 0; r < 6; r++)
      for (let q = 0; q < 14; q++) {
        const top = q >= 7 && r >= 1;
        const ramp = r === 0 && q >= 7;
        hexes.push({ hex: hex(q, r), height: top ? 4 : ramp ? (q === 7 ? 3 : 4) : 2, terrain: q === 10 && r === 5 ? 'stone' : 'plain' });
      }
    const map: MapDef = { name: 't', hexes, waterLevel: 0, startClock: 600, spawns: [hex(0, 5), hex(0, 0)], spawnFacing: [0, 0] };
    const st = createMatch(map, { ai: [true, true], masters: ['regent', 'hermit'] });
    st.units.push({ id: 60, kind: 'treant', side: 0, pos: hex(6, 5), facing: 0, hp: 10, av: 0, stranded: false });
    st.units.forEach((u) => { if (u.id !== 60) u.av = 500; }); // the Masters stay out of it
    st.activeUnitId = 60;
    return st;
  };

  it('counts steps over the terrain: up the ramp, not straight up the cliff', async () => {
    const { pathDistance } = await import('./pathdist');
    const st = setup();
    const treant = kindOf('treant');
    expect(pathDistance(st, treant, hex(6, 5), hex(10, 5), 4)).toBeGreaterThan(8);
    expect(pathDistance(st, treant, hex(6, 0), hex(10, 5), 6)).toBeLessThan(pathDistance(st, treant, hex(6, 5), hex(10, 5), 4));
  });

  it('heads for the ramp instead of waiting at the foot of the cliff', async () => {
    const { pathDistance } = await import('./pathdist');
    let st = setup();
    const treant = kindOf('treant');
    const left = () => pathDistance(st, treant, st.units.find((u) => u.id === 60)!.pos, hex(10, 5), 99);
    const start = left();
    for (let i = 0; i < 12 && st.winner === null; i++) {
      const a = chooseAction(st);
      st = applyTurn(st, a).state;
      if (st.stones[0].owner === 0) break;
    }
    expect(st.stones[0].owner === 0 || left() < start - 2).toBe(true);
  });
});

describe('Plan: Defend (docs/ai-plan.md)', () => {
  const setup = (mana: number) => {
    const hexes: MapHex[] = [];
    for (let r = 0; r < 10; r++) for (let q = 0; q < 12; q++) hexes.push({ hex: hex(q, r), height: 1, terrain: 'plain' });
    const map: MapDef = { name: 't', hexes, waterLevel: 0, startClock: 600, spawns: [hex(1, 8), hex(10, 1)], spawnFacing: [0, 3] };
    const roster = FAMILIARS.map((k) => k.id).filter((id) => kindOf(id).element !== 'air').slice(0, 20);
    // a harmless enemy Master (Hermit), so the Vortex is the danger
    const st = createMatch(map, { ai: [true, true], masters: ['regent', 'hermit'], rosters: [roster, roster] });
    const me = st.units.find((u) => u.side === 0)!;
    me.hp = 10; // already hurt
    // a Vortex two turns from killing the Regent, on an otherwise empty board
    st.units.push({ id: 77, kind: 'djinn', side: 1, pos: hex(7, 4), facing: 3, hp: 10, av: 20, stranded: false });
    st.units.forEach((u) => { if (u.id !== me.id) u.av = Math.max(u.av, 20); });
    me.av = 0;
    st.activeUnitId = me.id;
    st.sides[0].mana = mana;
    return st;
  };

  it('sees the Vortex as a threat and summons a Fire answer at once', async () => {
    const { makePlan } = await import('./plan');
    const st = setup(100);
    const p = makePlan(st, 0);
    expect(p.dominant).toBe('defend');
    expect(kindOf(p.threats[0].unit.kind).id).toBe('djinn');
    const a = chooseAction(st);
    expect(summonOf(a).type).toBe('summon');
    { const c = summonOf(a); if (c.type === 'summon') expect(kindOf(c.kind).element).toBe('fire'); }
  });

  it('with only 40 Mana, still summons a Fire answer (not a cheaper non-answer)', () => {
    const a = chooseAction(setup(40));
    expect(summonOf(a).type).toBe('summon');
    { const c = summonOf(a); if (c.type === 'summon') expect(kindOf(c.kind).element).toBe('fire'); }
  });
});

describe('Plan: Defend on a Magic Stone', () => {
  it('holds a Stone (cover and heal) under a moderate threat instead of running', () => {
    const hexes: MapHex[] = [];
    for (let r = 0; r < 12; r++) for (let q = 0; q < 14; q++) hexes.push({ hex: hex(q, r), height: 1, terrain: q === 4 && r === 7 ? 'stone' : 'plain' });
    const map: MapDef = { name: 't', hexes, waterLevel: 0, startClock: 600, spawns: [hex(4, 7), hex(13, 0)], spawnFacing: [0, 3] };
    // the enemy Master is slow and weak (Lich: ATK 5, Move 3), so the Salamander is the danger
    const st = createMatch(map, { ai: [true, true], masters: ['oracle', 'lich'], rosters: [[], []] });
    st.stones[0].owner = 0;
    const me = st.units.find((u) => u.side === 0)!;
    me.hp = 7;
    st.units.push({ id: 77, kind: 'salamander', side: 1, pos: hex(9, 5), facing: 3, hp: 10, av: 20, stranded: false });
    st.units.forEach((u) => { if (u.id !== me.id) u.av = Math.max(u.av, 20); });
    me.av = 0;
    st.activeUnitId = me.id;
    expect(endOf(chooseAction(st), st)).toEqual(hex(4, 7));
  });
});

describe('a hurt Master in a replayed match (Duelist vs Warlock)', () => {
  it('hits the Comet its Cinder can finish before it acts, instead of running', async () => {
    const { readFileSync } = await import('node:fs');
    const { applyTemporaryBalance, endTemporaryBalance } = await import('../rules');
    const r = JSON.parse(readFileSync(new URL('./fixtures/comet-vs-warlock.positions.json', import.meta.url), 'utf8'));
    applyTemporaryBalance(r.balance);
    try {
            // to Red's 4th turn: its Warlock at 6 HP, the Comet next to it, its Cinder acting before the Comet
      const st = r.states[4];
      const a = chooseAction(st);
      expect(a.unitId).toBe(2);
      expect(cmdOf(a)).toEqual({ type: 'act', target: { q: 6, r: 2 } });
    } finally {
      endTemporaryBalance();
    }
  });
});

describe('Hard takes a free kill (Vampire vs Gorgon)', () => {
  // turn 384: Green's Rook can Shockwave the 7-HP Clay next to it; Hard used to Wait instead,
  // because the Wait line happened to fit a summon into the look-ahead and a summon counted
  // for far more than its Mana
  const load = async () => {
    const { readFileSync } = await import('node:fs');
    return JSON.parse(readFileSync(new URL('./fixtures/vampire-vs-gorgon.positions.json', import.meta.url), 'utf8'));
  };

  it('Shockwaves the Clay', async () => {
    const { applyTemporaryBalance, endTemporaryBalance } = await import('../rules');
    const r = await load();
    applyTemporaryBalance(r.balance);
    try {
      const a = chooseAction(r.states[384], undefined, 'hard');
      expect(a.unitId).toBe(50);
      expect(cmdOf(a).type).toBe('act');
    } finally {
      endTemporaryBalance();
    }
  }, 60000);

  it('waiting, faces the harmless Clay next to it, not a far enemy that cannot reach it', async () => {
    const { rankCandidates, AI_WEIGHTS } = await import('./ai');
    const r = await load();
    const w = rankCandidates(r.states[384], AI_WEIGHTS).candidates.find((c) => c.command?.type === 'wait' && c.end.q === 2 && c.end.r === 16)!;
    expect(w.action.facing).toBe(facingToward(hex(2, 16), hex(1, 17)));
  });
});

describe('a Master judging hits by when they land (Gorgon vs Herald)', () => {
  it("doesn't step next to a Wyrm whose Meteor the next hour's Income pays for", async () => {
    const { readFileSync } = await import('node:fs');
    const { applyTemporaryBalance, endTemporaryBalance } = await import('../rules');
    const r = JSON.parse(readFileSync(new URL('./fixtures/gorgon-vs-herald.positions.json', import.meta.url), 'utf8'));
    applyTemporaryBalance(r.balance);
    try {
            // 9:48: the Herald's side has 0 Mana, but its Income lands at 10:00, before its Wyrm and Sling act
      const st = r.states[28];
      expect(st.sides[1].mana).toBe(0);
      const a = chooseAction(st);
      expect(a.unitId).toBe(1);
      expect(endOf(a, st)).not.toEqual({ q: 5, r: 6 }); // there, Sling 3 + Meteor 7 kill it
    } finally {
      endTemporaryBalance();
    }
  });
});

describe('a safe Master stages forward (Lamia vs Oracle)', () => {
  it('moves toward its objective from a back corner when no enemy is near', async () => {
    const { readFileSync } = await import('node:fs');
    const { applyTemporaryBalance, endTemporaryBalance, hexDistance } = await import('../rules');
    const { makePlan } = await import('./plan');
    const r = JSON.parse(readFileSync(new URL('./fixtures/lamia-vs-oracle.positions.json', import.meta.url), 'utf8'));
    applyTemporaryBalance(r.balance);
    try {
      // 19:51: the Lamia at full HP in its back corner, well ahead, every enemy far off
      const st = r.states[150];
      const me = st.units.find((u: { id: number }) => u.id === st.activeUnitId)!;
      expect(me.id).toBe(1);
      const plan = makePlan(st, 0);
      expect(plan.posture.defend).toBe(0);
      const a = chooseAction(st);
      expect(hexDistance(endOf(a, st), plan.objective!)).toBeLessThanOrEqual(hexDistance(me.pos, plan.objective!) - 3);
    } finally {
      endTemporaryBalance();
    }
  });
});

describe('a Familiar counting enemy turns that tie with its own (Lancer vs Oracle)', () => {
  it("doesn't end where a Hydra acting twice first kills it", async () => {
    const { readFileSync } = await import('node:fs');
    const { applyTemporaryBalance, endTemporaryBalance } = await import('../rules');
    const r = JSON.parse(readFileSync(new URL('./fixtures/lancer-vs-oracle.positions.json', import.meta.url), 'utf8'));
    applyTemporaryBalance(r.balance);
    try {
            // 10:25: the Taurus's next turn (11:07) ties with the Hydra's second, which the Hydra wins on Speed
      const st = r.states[32];
      const a = chooseAction(st);
      expect(a.unitId).toBe(18);
      expect(endOf(a, st)).not.toEqual({ q: 12, r: 6 }); // there, the Hydra's hit (10) kills it
    } finally {
      endTemporaryBalance();
    }
  });
});

describe("a Master counting a hit it can't outrun twice (Savage vs Ronin)", () => {
  it("doesn't step into the reach of a Savage that would hit it again before it can escape", async () => {
    const { readFileSync } = await import('node:fs');
    const { applyTemporaryBalance, endTemporaryBalance } = await import('../rules');
    const r = JSON.parse(readFileSync(new URL('./fixtures/savage-vs-ronin.positions.json', import.meta.url), 'utf8'));
    applyTemporaryBalance(r.balance);
    try {
      // 6:21, the first turn: the Savage (Move 5, Direct range 5) hits for 6 at (6,3), then again
      // before the Ronin (Move 3) can get out of its reach
      const a = chooseAction(r.states[0]);
      expect(a.unitId).toBe(2);
      expect(endOf(a, r.states[0])).not.toEqual({ q: 6, r: 3 });
    } finally {
      endTemporaryBalance();
    }
  });

  it('summons a Familiar into the line of a Direct shot that would kill it', async () => {
    const { readFileSync } = await import('node:fs');
    const { applyTemporaryBalance, endTemporaryBalance } = await import('../rules');
    const r = JSON.parse(readFileSync(new URL('./fixtures/savage-vs-ronin.positions.json', import.meta.url), 'utf8'));
    applyTemporaryBalance(r.balance);
    try {
      // 7:03, the replay's own line: the Ronin at 5 HP, every hex it can reach in the Savage's reach
      const st = r.states[2];
      const a = chooseAction(st);
      expect(cmdOf(a).type).toBe('summon');
      // the Savage's next turn: it can no longer shoot the Ronin
      const after = applyTurn(st, a).state;
      const savage = after.units.find((u: { kind: string }) => u.kind === 'savage')!;
      const ronin = after.units.find((u: { kind: string }) => u.kind === 'ronin')!;
      expect(ronin).toBeDefined();
      const shot = chooseAction(after);
      expect(shot.unitId).toBe(savage.id);
      const c = cmdOf(shot);
      if (c.type === 'act') expect(c.target).not.toEqual(ronin.pos);
    } finally {
      endTemporaryBalance();
    }
  });
});

describe('vacated hexes, turn-order ties and Stone holders (Hermit vs Lich)', () => {
  const at = async (n: number) => {
    const { readFileSync } = await import('node:fs');
    const { applyTemporaryBalance } = await import('../rules');
    const r = JSON.parse(readFileSync(new URL('./fixtures/hermit-vs-lich.positions.json', import.meta.url), 'utf8'));
    applyTemporaryBalance(r.balance);
    const st = r.states[n];
    return st;
  };
  /** Without the Djinn: since Wade Entries, the wading enemies' Zone of Control no longer covers
   * the water, so the Hydra can swim round and kill the Djinn instead; that hides the Comet choice. */
  const noDjinn = (st: MatchState): MatchState => ({ ...st, units: st.units.filter((u) => u.kind !== 'djinn') });
  const done = async () => (await import('../rules')).endTemporaryBalance();

  it('counts the hex a Unit leaves as open to the enemy (the Halo leaving its Stone)', async () => {
    try {
      const st = await at(64);
      const a = chooseAction(st);
      // at (10,1) the Hydra steps onto the Stone it leaves and hits it: that's no refuge
      expect(a.unitId).toBe(20);
      expect(endOf(a, st)).not.toEqual({ q: 10, r: 1 });
    } finally {
      await done();
    }
  });

  it('settles a tie with an enemy turn by the turn order: a faster Hydra kills the Comet first', async () => {
    try {
      const st = noDjinn(await at(55));
      const a = chooseAction(st);
      expect(a.unitId).toBe(27);
      expect(cmdOf(a)).toEqual({ type: 'act', target: { q: 4, r: 6 } });
    } finally {
      await done();
    }
  });

  it('kills the Comet holding an enemy Stone', async () => {
    try {
      const st = noDjinn(await at(48));
      const a = chooseAction(st);
      expect(a.unitId).toBe(27);
      expect(cmdOf(a)).toEqual({ type: 'act', target: { q: 4, r: 6 } });
    } finally {
      await done();
    }
  });
});

describe('the light scorer (for Hard\'s playouts)', () => {
  it('scores the same moves, cheaper, and Hard plays a legal move with it', async () => {
    const { rankCandidates, AI_WEIGHTS, LOOKAHEAD } = await import('./ai');
    const st = createMatch(TEST_MAP, { ai: [true, true], seed: 3, masters: ['regent', 'lich'], rosters: [randomLoadout(mulberry32(1)), randomLoadout(mulberry32(2))] });
    let s = st;
    for (let i = 0; i < 12 && s.winner === null; i++) s = applyTurn(s, chooseAction(s, undefined, 'normal')).state;
    const full = rankCandidates(s, AI_WEIGHTS).candidates.filter((c) => !c.followUp);
    const light = rankCandidates(s, AI_WEIGHTS, { light: true }).candidates.filter((c) => !c.followUp);
    // the same moves are on the list (only their scores are rougher)
    expect(new Set(light.map((c) => `${c.end.q},${c.end.r}:${JSON.stringify(c.command)}`)).size).toBe(new Set(full.map((c) => `${c.end.q},${c.end.r}:${JSON.stringify(c.command)}`)).size);
    expect(LOOKAHEAD.light).toBe(true);
    const a = chooseAction(s, undefined, 'hard');
    expect(validateTurn(s, a)).toBeNull();
  });
});

describe('Hex and Entangle', () => {
  const withAbility = async (ability: Record<string, unknown>, fn: () => void) => {
    const { getLocalBalance, setLocalBalance } = await import('../rules');
    const before = getLocalBalance();
    setLocalBalance({ kinds: { imp: { abilityId: 'test-status' } }, abilities: { 'test-status': { id: 'test-status', name: 'Test', range: 3, radius: 0, trajectory: 'high', ...ability } as never } });
    try {
      fn();
    } finally {
      setLocalBalance(before);
    }
  };
  const setup = () => {
    const hexes: MapHex[] = [];
    for (let r = 0; r < 9; r++) for (let q = 0; q < 9; q++) hexes.push({ hex: hex(q, r), height: 2, terrain: 'plain' });
    const map: MapDef = { name: 't', hexes, waterLevel: 0, startClock: 600, spawns: [hex(0, 8), hex(8, 0)], spawnFacing: [0, 3] };
    const st = createMatch(map, { ai: [true, true], masters: ['regent', 'hermit'] });
    st.units.push({ id: 60, kind: 'imp', side: 0, pos: hex(3, 5), facing: 0, hp: 10, av: 0, stranded: false });
    // a caster of mine that can use a Hex, and an enemy fighter coming
    st.units.push({ id: 61, kind: 'pyromancer', side: 0, pos: hex(2, 5), facing: 0, hp: 10, av: 30, stranded: false });
    st.units.push({ id: 62, kind: 'minotaur', side: 1, pos: hex(5, 3), facing: 3, hp: 10, av: 20, stranded: false });
    st.units.forEach((u) => { if (u.id !== 60) u.av = Math.max(u.av, 20); });
    st.activeUnitId = 60;
    return st;
  };

  const enemyAt = (st: ReturnType<typeof setup>, h: { q: number; r: number }) => st.units.find((u) => u.side === 1 && u.pos.q === h.q && u.pos.r === h.r);

  it('Entangles an enemy, and not once every enemy already is', async () => {
    await withAbility({ kind: 'entangle' }, () => {
      const st = setup();
      const a = chooseAction(st, undefined, 'normal');
      expect(cmdOf(a).type).toBe('act');
      { const c = cmdOf(a); if (c.type === 'act') expect(enemyAt(st, c.target)).toBeDefined(); }
      for (const u of st.units) if (u.side === 1) u.entangled = true;
      expect(cmdOf(chooseAction(st, undefined, 'normal')).type).not.toBe('act');
    });
  });

  it('Hexes an enemy its casters can reach, and not once every enemy is Hexed as hard', async () => {
    await withAbility({ kind: 'hex', amount: 3, minutes: 180 }, () => {
      const st = setup();
      const a = chooseAction(st, undefined, 'normal');
      expect(cmdOf(a).type).toBe('act');
      { const c = cmdOf(a); if (c.type === 'act') expect(enemyAt(st, c.target)).toBeDefined(); }
      for (const u of st.units) if (u.side === 1) u.hex = { amount: 3, until: st.clock + 300 };
      expect(cmdOf(chooseAction(st, undefined, 'normal')).type).not.toBe('act');
    });
  });
});
