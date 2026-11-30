import { withAbility } from './testing/spells';
import { onTestFinished, describe, expect, it } from 'vitest';
import { CAPTURE_MS, FLIP_MS, planCommandAnim, planEndAnim, planStepAnim } from './anim';
import { applyStep, createMatch, endTurn, getUnit, hex, hexEq, neighbor, simpleTurn, applyTurn, type MapDef, type MapHex } from './rules';

function flatMap(w: number, h: number): MapDef {
  const hexes: MapHex[] = [];
  for (let r = 0; r < h; r++) for (let q = 0; q < w; q++) hexes.push({ hex: hex(q, r), height: 1, terrain: 'plain' });
  return { name: 't', hexes, waterLevel: 0, startClock: 360, spawns: [hex(0, h - 1), hex(w - 1, 0)], spawnFacing: [0, 3] };
}

describe('turn animation plan', () => {
  it('slides along the path, then bonks for melee attacks', () => {
    const s = createMatch(flatMap(6, 6));
    const me = getUnit(s, s.activeUnitId!); // (0,5)
    const foe = s.units.find((u) => u.side === 1)!;
    foe.pos = hex(3, 5);
    const a = planCommandAnim(s, { unitId: me.id, to: hex(2, 5), command: { type: 'act', target: hex(3, 5) } }, 0);
    expect(a.steps.map((x) => x.kind)).toEqual(['move', 'melee', 'hit']);
    const mv = a.steps[0];
    expect(mv.kind === 'move' && mv.path).toEqual([hex(0, 5), hex(1, 5), hex(2, 5)]);
  });

  it('fires a projectile for ranged magic from where the Unit stands', () => {
    onTestFinished(withAbility(['regent'], 'bolt'));
    const s = createMatch(flatMap(8, 8));
    const me = getUnit(s, s.activeUnitId!); // (0,7)
    const foe = s.units.find((u) => u.side === 1)!;
    foe.pos = hex(3, 6);
    const a = planStepAnim(s, { type: 'act', target: hex(3, 6) }, 0);
    // it gathers its power (in its colour) before the bolt flies
    expect(a.steps.map((x) => x.kind)).toEqual(['windup', 'projectile', 'hit']);
    const w = a.steps[0];
    expect(w.kind === 'windup' && w.style).toBe('cast');
    expect(a.steps[1].t0).toBe(w.t1);
    const p = a.steps[1];
    expect(p.kind === 'projectile' && p.style).toBe('orb');
    expect(p.kind === 'projectile' && p.from).toEqual(me.pos);
  });

  it('a friendly Unit walked through slides aside and back as the mover passes', () => {
    const s = createMatch(flatMap(6, 6));
    const me = getUnit(s, s.activeUnitId!); // (0,5)
    s.units.push({ id: 90, kind: 'imp', side: me.side, pos: hex(1, 5), facing: 0, hp: 10, av: 50, stranded: false });
    const a = planStepAnim(s, { type: 'move', to: hex(2, 5) }, 0);
    const nudge = a.steps.find((x) => x.kind === 'nudge');
    expect(nudge && nudge.kind === 'nudge' && nudge.unitId).toBe(90);
    if (nudge?.kind !== 'nudge') return;
    // across the way it goes (east): the slide is north or south
    expect(Math.abs(nudge.side[0])).toBeLessThan(1e-9);
    expect(nudge.t0).toBeLessThan(nudge.t1);
  });
});

describe('windups', () => {
  it('a ranged physical hit draws its bow before the arrow flies', async () => {
    const { WINDUP_MS } = await import('./anim');
    const s = createMatch(flatMap(8, 8));
    const me = getUnit(s, s.activeUnitId!); // (0,7)
    const foe = s.units.find((u) => u.side === 1)!;
    foe.pos = hex(3, 6);
    onTestFinished(withAbility(['regent'], 'shot-4'));
    const a = planStepAnim(s, { type: 'act', target: foe.pos }, 0);
    expect(a.steps.map((x) => x.kind)).toEqual(['windup', 'projectile', 'hit']);
    expect(a.steps[0].kind === 'windup' && a.steps[0].style).toBe('draw');
    expect(a.steps[0].t1).toBe(WINDUP_MS.draw);
    void me;
  });
});

describe('summon animation', () => {
  it('plays a summon step at the target hex', () => {
    const s = createMatch(flatMap(6, 6));
    const me = getUnit(s, s.activeUnitId!);
    const a = planStepAnim(s, { type: 'summon', kind: 'imp', dir: 1 }, 0);
    expect(a.steps.map((x) => x.kind)).toEqual(['summon']);
    const st = a.steps[0];
    expect(st.kind === 'summon' && st.target).toEqual(hex(me.pos.q + 1, me.pos.r - 1));
    expect(a.duration).toBeGreaterThan(1000);
  });
});

describe('capture animation', () => {
  it('plays at End Turn on a Stone the Side does not control; flipping the other Side’s plays longer, from its colour', () => {
    const map = flatMap(6, 6);
    map.hexes = map.hexes.map((h) => (h.hex.q === 1 && h.hex.r === 4 ? { ...h, terrain: 'stone' as const } : h));
    const s = createMatch(map);
    const moved = applyStep(s, { type: 'move', to: hex(1, 4) }).state;
    const end = (st: typeof moved) => {
      const r = endTurn(st, 1);
      return planEndAnim(st, 1, 0, { events: r.events, after: r.state });
    };
    const a = end(moved);
    expect(a.steps.map((x) => x.kind)).toEqual(['capture']);
    expect(a.steps[0].kind === 'capture' && a.steps[0].from).toBeNull();
    expect(a.duration).toBe(CAPTURE_MS);
    const theirs = { ...moved, stones: moved.stones.map((st) => ({ ...st, owner: 1 as const })) };
    const b = end(theirs);
    expect(b.steps[0].kind === 'capture' && b.steps[0].from).toBe(1);
    expect(b.duration).toBe(FLIP_MS);
    const mine = { ...moved, stones: moved.stones.map((st) => ({ ...st, owner: 0 as const })) };
    expect(end(mine).steps).toEqual([]);
  });
});

describe('flying moves', () => {
  it('marks Fly units’ moves as flights, timed as rise + straight glide + descent, with wing sounds', async () => {
    const { FLY_RISE_MS, FLY_LAND_MS, MS_PER_HEX, moveDurationMs } = await import('./anim');
    const { turnCues } = await import('./audio/cues');
    const s = createMatch(flatMap(8, 8));
    const me = getUnit(s, s.activeUnitId!);
    s.units = s.units.map((u) => (u.id === me.id ? { ...u, kind: 'hawk' } : u));
    const a = planStepAnim(s, { type: 'move', to: hex(3, 5) }, 0);
    const mv = a.steps[0];
    expect(mv.kind === 'move' && mv.fly).toBe(true);
    if (mv.kind !== 'move') return;
    // straight-line distance, not route length
    expect(mv.t1 - mv.t0).toBe(FLY_RISE_MS + FLY_LAND_MS + MS_PER_HEX * 3);
    expect(moveDurationMs('golem', mv.path)).toBe(MS_PER_HEX * (mv.path.length - 1));
    const cues = turnCues(s, { unitId: me.id, command: { type: 'wait' } }, a, [], 0).map((c) => c.sfx.name);
    expect(cues[0]).toBe('step');
    expect(cues).toContain('land');
    expect(cues).not.toContain('impact');
  });
});

describe('impacts', () => {
  it('lands the hit at its moment with the HP the rules leave, and lets a KO fade before the step ends', async () => {
    const { KO_FADE_MS } = await import('./anim');
    const s = createMatch(flatMap(6, 6));
    const me = getUnit(s, s.activeUnitId!);
    const foe = s.units.find((u) => u.side === 1)!;
    foe.pos = hex(2, 4);
    const draft = { unitId: me.id, to: hex(1, 4), command: { type: 'act' as const, target: hex(2, 4) } };
    const a = planCommandAnim(s, draft, 0);
    expect(a.impacts).toHaveLength(1);
    const imp = a.impacts[0];
    expect(imp.unitId).toBe(foe.id);
    const after = applyTurn(s, simpleTurn(s, { ...draft, facing: 0 })).state.units.find((u) => u.id === foe.id);
    expect(imp.hpAfter).toBe(after?.hp ?? 0);

    foe.hp = 1;
    const k = planCommandAnim(s, draft, 0);
    expect(k.impacts[0].lethal).toBe(true);
    expect(k.duration).toBeGreaterThanOrEqual(k.impacts[0].t + KO_FADE_MS);
  });

  it('has no impacts for a move', () => {
    const s = createMatch(flatMap(6, 6));
    expect(planStepAnim(s, { type: 'move', to: hex(1, 4) }, 0).impacts).toEqual([]);
  });
});

describe('Empower animation', () => {
  it('plays an Empower step and lands +3 at its peak, with no HP change', async () => {
    const { EMPOWER_MS, EMPOWER_PEAK } = await import('./anim');
    const s = createMatch(flatMap(6, 6));
    const me = getUnit(s, s.activeUnitId!);
    s.units = s.units.map((u) => (u.id === me.id ? { ...u, kind: 'wisp' } : u));
    s.sides[me.side].mana = 50;
    // Kindle can't Empower itself (its ATK is hidden): an ally next to it
    const ally = { id: 900, kind: 'hound', side: me.side, pos: neighbor(me.pos, ([0, 1, 2, 3, 4, 5] as const).find((d) => !s.units.some((u) => hexEq(u.pos, neighbor(me.pos, d))) && !!s.map.hexes.find((h) => hexEq(h.hex, neighbor(me.pos, d))))!), facing: 0 as const, hp: 10, av: 50, stranded: false };
    s.units.push(ally);
    const a = planStepAnim(s, { type: 'act', target: ally.pos }, 0);
    expect(a.steps.map((x) => x.kind)).toEqual(['windup', 'empower']);
    const w = a.steps[0].t1;
    expect(a.impacts).toEqual([{ unitId: ally.id, t: w + EMPOWER_MS * EMPOWER_PEAK, kind: 'empower', amount: 3, hpAfter: ally.hp, lethal: false }]);
  });
});

describe('Stone Heal animation', () => {
  it('plays at End Turn when the next unit starts on a Stone and heals, and not at full HP', () => {
    const map = flatMap(6, 6);
    map.hexes = map.hexes.map((h) => (h.hex.q === 5 && h.hex.r === 0 ? { ...h, terrain: 'stone' as const } : h));
    const s = createMatch(map);
    const me = getUnit(s, s.activeUnitId!);
    const other = s.units.find((u) => u.id !== me.id)!;
    other.pos = hex(5, 0);
    other.hp = 7;
    other.av = 1;
    const r = endTurn(s, 0);
    expect(r.state.activeUnitId).toBe(other.id);
    const a = planEndAnim(s, 0, 0, { events: r.events, after: r.state });
    expect(a.steps.map((x) => x.kind)).toEqual(['stoneHeal']);
    expect(a.impacts).toMatchObject([{ unitId: other.id, kind: 'heal', amount: 1, hpAfter: 8 }]);
    // at full HP nothing heals, so nothing plays
    other.hp = 20;
    const r2 = endTurn(s, 0);
    expect(planEndAnim(s, 0, 0, { events: r2.events, after: r2.state }).steps).toEqual([]);
  });
});
