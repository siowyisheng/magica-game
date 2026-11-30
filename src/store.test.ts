import { describe, expect, it, beforeEach, vi } from 'vitest';
import { actTargets, closestFacing, hoverPlan, moveHighlights, summonOptions, useGame, validSummonDirs } from './store';
import { activeUnit, generateRandomMap, getUnit, hex, hexEq, hexKey, neighbor } from './rules';

/** A fixed random map, so these tests see the same board every run. */
const TEST_MAP = generateRandomMap(20261127);
const newTestMatch = () => useGame.getState().startMatch(TEST_MAP);

describe('closestFacing', () => {
  it('picks the hex direction with the closest angle', () => {
    const o = hex(0, 0);
    expect(closestFacing(o, hex(3, 0))).toBe(0); // E
    expect(closestFacing(o, hex(2, -2))).toBe(1); // NE
    expect(closestFacing(o, hex(-3, 0))).toBe(3); // W
    expect(closestFacing(o, hex(0, 3))).toBe(5); // SE
    expect(closestFacing(o, hex(3, -1))).toBe(0); // ~19° above E → E
  });
});

const RESET = { animate: false, aiThink: 0 as const, setup: { mapId: 'random', masters: ['regent', 'regent'] as [string, string], loadouts: ['random', 'random'] as [string, string], ai: [false, true] as [boolean, boolean] } };

/** Put the first enemy at an offset from the active Unit (facing NE). */
const placeFoe = (dq: number, dr: number) => {
  const m = useGame.getState().match;
  const me = activeUnit(m)!;
  const foe = m.units.find((x) => x.side !== me.side)!;
  const units = m.units.map((x) => (x.id === foe.id ? { ...x, pos: hex(me.pos.q + dq, me.pos.r + dr), facing: 1 as const } : x));
  const match = { ...m, units };
  useGame.setState({ match, turnBase: match });
  return { me, foe: getUnit(useGame.getState().match, foe.id) };
};

describe('End Turn and Facing', () => {
  beforeEach(() => {
    useGame.setState(RESET);
    newTestMatch();
  });

  it('the Facing is chosen freely before End Turn, which ends the turn with it', () => {
    const u = activeUnit(useGame.getState().match)!;
    useGame.getState().setFacing(3);
    expect(getUnit(useGame.getState().match, u.id).facing).toBe(3);
    useGame.getState().rotateFacing(1);
    expect(getUnit(useGame.getState().match, u.id).facing).toBe(4);
    useGame.getState().endTurn();
    const after = useGame.getState();
    expect(getUnit(after.match, u.id).facing).toBe(4);
    expect(after.match.activeUnitId).not.toBe(u.id);
    expect(after.recording!.actions).toEqual([{ unitId: u.id, steps: [], facing: 4 }]);
  });

  it('a red hex Acts on the target from where the Unit stands, turning it to the target, and ends the turn', () => {
    const { me, foe } = placeFoe(1, -1);
    useGame.getState().setFacing(3); // face W, away from the foe
    expect(actTargets(useGame.getState().match).get(hexKey(foe.pos))?.kind).toBe('attack');
    useGame.getState().clickHex(foe.pos);
    const after = useGame.getState();
    expect(getUnit(after.match, me.id).facing).toBe(1); // NE, toward the foe
    expect(getUnit(after.match, foe.id).hp).toBeLessThan(foe.hp);
    expect(after.match.activeUnitId).not.toBe(me.id);
    expect(after.recording!.actions[0].steps.map((x) => x.type)).toEqual(['act']);
  });

  it('clicking a hex that is not a move, red or green hex turns the Unit that way', () => {
    const me = activeUnit(useGame.getState().match)!;
    const far = hex(me.pos.q - 9, me.pos.r); // far to the W, outside its Move Range
    useGame.getState().clickHex(far);
    expect(getUnit(useGame.getState().match, me.id).facing).toBe(3);
    expect(getUnit(useGame.getState().match, me.id).pos).toEqual(me.pos);
  });
});

describe('moving, then a Command', () => {
  beforeEach(() => {
    useGame.setState(RESET);
    newTestMatch();
  });

  it('moves once, then Summons, which ends the turn; no second move', () => {
    const me = activeUnit(useGame.getState().match)!;
    const to = moveHighlights(useGame.getState().match).move.find((h) => !useGame.getState().match.units.some((u) => hexEq(u.pos, h)))!;
    useGame.getState().clickHex(to);
    let s = useGame.getState();
    expect(getUnit(s.match, me.id).pos).toEqual(to);
    expect(moveHighlights(s.match).move).toEqual([]);
    const kind = summonOptions(s.match).find((o) => o.ok)?.kind.id;
    expect(kind).toBeDefined();
    useGame.getState().pickSummon(kind!);
    expect(useGame.getState().phase).toEqual({ kind: 'summon', summonKind: kind });
    const dir = validSummonDirs(useGame.getState().match, me.id, to, kind!)[0];
    useGame.getState().clickHex(neighbor(to, dir));
    s = useGame.getState();
    expect(s.match.units.some((u) => u.kind === kind && u.side === me.side)).toBe(true);
    expect(s.match.activeUnitId).not.toBe(me.id);
    expect(s.recording!.actions[0].steps.map((x) => x.type)).toEqual(['move', 'summon']);
    // a person's turn time is recorded with it
    expect(typeof s.recording!.times?.[0]).toBe('number');
  });

  it('undoes the move', () => {
    const me = activeUnit(useGame.getState().match)!;
    const start = me.pos;
    const first = moveHighlights(useGame.getState().match).move[0];
    useGame.getState().clickHex(first);
    expect(getUnit(useGame.getState().match, me.id).pos).toEqual(first);
    useGame.getState().undo();
    expect(getUnit(useGame.getState().match, me.id).pos).toEqual(start);
    expect(useGame.getState().turnSteps).toEqual([]);
  });

  it('hovering a target it could reach this turn lists where it could hit from, with the range of results', () => {
    const { foe } = placeFoe(2, -3);
    const plan = hoverPlan(useGame.getState().match, foe);
    expect(plan).not.toBeNull();
    expect(plan!.sources.length).toBeGreaterThan(1);
    expect(plan!.min).toBeLessThanOrEqual(plan!.max);
    for (const x of plan!.sources) expect([0, 1, 2]).toContain(x.bonus);
  });

  it('right-click toggles another unit’s ranges (one at a time: a second switches to it) and clears when the turn ends', () => {
    const m = useGame.getState().match;
    const me = activeUnit(m)!;
    const extra = [201, 202, 203].map((id, i) => ({ ...me, id, kind: 'imp', side: 1 as const, pos: hex(i, 0), av: 500 }));
    const match = { ...m, units: [...m.units, ...extra] };
    useGame.setState({ match, turnBase: match });
    const foe = m.units.find((x) => x.side !== me.side)!;
    for (const id of [foe.id, 201, 202, 203]) {
      useGame.getState().setHoverUnit(id);
      useGame.getState().rightClick();
    }
    expect(useGame.getState().inspected).toEqual([203]);
    useGame.getState().setHoverUnit(203);
    useGame.getState().rightClick();
    expect(useGame.getState().inspected).toEqual([]);
    useGame.getState().setHoverUnit(202);
    useGame.getState().rightClick();
    expect(useGame.getState().inspected).toEqual([202]);
    expect(useGame.getState().phase).toEqual({ kind: 'turn' });
    useGame.getState().setHoverUnit(null);
    useGame.getState().endTurn();
    expect(useGame.getState().inspected).toEqual([]);
  });
});

describe('choosing a summon hex', () => {
  it('selects the valid adjacent hex closest in angle to the cursor, even through crowded hexes', async () => {
    const { summonDirToward, validSummonDirs } = await import('./store');
    useGame.setState(RESET);
    newTestMatch();
    const m = useGame.getState().match;
    const me = activeUnit(m)!;
    // block the NE neighbour's lower neighbours (SW and SE of it) and the E neighbour
    const ne = hex(me.pos.q + 1, me.pos.r - 1);
    const blockers = [hex(me.pos.q + 1, me.pos.r), hex(me.pos.q + 2, me.pos.r - 1)].map((pos, i) => ({ ...me, id: 400 + i, kind: 'imp', pos }));
    const state = { ...m, units: [...m.units, ...blockers] };
    const valid = validSummonDirs(state, me.id, me.pos, 'imp');
    expect(valid).toContain(1);
    // cursor over a blocker two hexes away still lands on the NE hex
    expect(summonDirToward(state, me.id, me.pos, 'imp', hex(me.pos.q + 2, me.pos.r - 1))).toBe(1);
    expect(summonDirToward(state, me.id, me.pos, 'imp', ne)).toBe(1);
    expect(summonDirToward(state, me.id, me.pos, 'imp', me.pos)).toBeNull();
  });
});

describe('move animation', () => {
  it('slides the unit along its path from its own hex', () => {
    useGame.setState({ ...RESET, animate: true });
    newTestMatch();
    const me = activeUnit(useGame.getState().match)!;
    const to = moveHighlights(useGame.getState().match).move[0];
    useGame.getState().clickHex(to);
    const anim = useGame.getState().anim;
    expect(anim).not.toBeNull();
    const mv = anim!.steps.find((s) => s.kind === 'move');
    expect(mv && mv.kind === 'move' && mv.path[0]).toEqual(me.pos);
    useGame.setState({ animate: false, anim: null });
  });
});

describe('handing a Side to a person', () => {
  it('keeps an AI box unticked during a turn animation instead of re-ticking it', () => {
    vi.useFakeTimers();
    try {
      useGame.setState({ animate: true, anim: null, aiThinking: false, aiThink: 0 });
      useGame.getState().startFromSetup({ mapId: 'random', masters: ['regent', 'regent'], loadouts: ['random', 'random'], ai: [true, true] });
      for (let i = 0; i < 40 && !useGame.getState().anim; i++) {
        useGame.getState().tickAi();
        vi.advanceTimersByTime(500);
      }
      expect(useGame.getState().anim).not.toBeNull();
      useGame.getState().setAi(0, false);
      useGame.getState().setAi(1, false);
      vi.advanceTimersByTime(10000);
      const s = useGame.getState();
      expect(s.anim).toBeNull();
      expect(s.match.sides.map((x) => x.ai)).toEqual([false, false]);
      expect(s.phase.kind).toBe('turn');
    } finally {
      useGame.setState({ animate: false, anim: null });
      vi.useRealTimers();
    }
  });
});

describe('Rematch and New Random', () => {
  it('Rematch replays the same map, Masters, Loadouts, Signatures and AI Sides, even where the setup said random', () => {
    useGame.setState({ animate: false, aiThink: 0, setup: { mapId: 'random', masters: ['random', 'random'], loadouts: ['random', 'random'], ai: [false, true] } });
    useGame.getState().newRandom();
    const before = useGame.getState().match;
    const masters = (m: typeof before) => [0, 1].map((s) => m.units.find((u) => u.side === s && u.id <= 2)?.kind);
    useGame.getState().newMatch();
    const after = useGame.getState().match;
    expect(after.map).toEqual(before.map);
    expect(masters(after)).toEqual(masters(before));
    expect(after.sides.map((s) => [s.roster, s.signature, s.ai, s.aiLevel ?? 'normal'])).toEqual(before.sides.map((s) => [s.roster, s.signature, s.ai, s.aiLevel ?? 'normal']));
    expect(after.clock).toBe(before.clock);
  });

  it('New Random: you (Green) against a Normal AI with a random Master, on a Random Map, keeping your setup’s Master', () => {
    useGame.setState({ animate: false, setup: { mapId: 'random', masters: ['regent', 'regent'], loadouts: ['random', 'random'], ai: [true, false], aiLevels: ['hard', 'hard'] } });
    useGame.getState().newRandom();
    const m = useGame.getState().match;
    expect(m.sides.map((s) => s.ai)).toEqual([false, true]);
    expect(m.sides[1].aiLevel ?? 'normal').toBe('normal');
    expect(m.units.find((u) => u.side === 0 && u.kind === 'regent')).toBeTruthy();
    expect(m.map.name).toMatch(/^Random/);
    expect(m.sides[1].roster?.length).toBe(20);
    // the remembered Match Setup is left as it was
    expect(useGame.getState().setup.ai).toEqual([true, false]);
  });
});
