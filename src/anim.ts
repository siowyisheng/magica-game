// Turn animation plan: a pure description of what to play between the
// state before a turn and the state after it. The renderer samples it.

import {
  type Element,
  type Hex,
  type MatchState,
  type Command,
  type Step,
  type GameEvent,
  type Dir,
  type SideId,
  neighbor,
  affectedUnits,
  getUnit,
  hexDistance,
  hexEq,
  kindOf,
  pathTo,
  previewEffects,
  maxHpOf,
  gradeOf,
  reachable,
  autoFacing,
  facingAfterCommand,
  targetAt,
  trajectoryOf,
  isPhysical,
} from './rules';

export type AnimStep =
  /** `fly`: rise, glide straight to the destination, descend (Fly units). */
  | { kind: 'move'; unitId: number; path: Hex[]; fly: boolean; t0: number; t1: number }
  /** A friendly Unit the mover walks through: it slides aside (toward `side`, a world-space unit vector) and back. */
  | { kind: 'nudge'; unitId: number; side: [number, number]; t0: number; t1: number }
  | { kind: 'melee'; unitId: number; from: Hex; target: Hex; t0: number; t1: number }
  | {
      kind: 'projectile';
      from: Hex;
      to: Hex;
      style: 'arrow' | 'orb';
      element: Element | null;
      heal: boolean;
      /** High Trajectory: drawn on a tall arc; Direct: a straight line. */
      high: boolean;
      /** The shooter's kind: picks the missile's picture. */
      by?: string;
      t0: number;
      t1: number;
    }
  /** `by`: the attacker's kind, which picks the mark the blow leaves. */
  | { kind: 'hit'; unitIds: number[]; by?: string; t0: number; t1: number }
  /**
   * The windup before a shot, a spell or a Burst: `draw` pulls a bow back (a ranged physical
   * hit); `cast` gathers light in the caster's colour as it rises a little (a magical Ability:
   * damage, heal, Empower, Debuff); `gather` crouches while a ring of light closes in (a Burst).
   */
  | { kind: 'windup'; unitId: number; style: 'draw' | 'cast' | 'gather'; from: Hex; target: Hex; element: Element | null; heal: boolean; by?: string; t0: number; t1: number }
  /** A Burst: a shockwave ring expanding from the caster to `radius` hexes. */
  | { kind: 'burst'; at: Hex; radius: number; element: Element | null; by?: string; t0: number; t1: number }
  /** Master glows and approaches, a light blooms on the hex, the familiar fades in, the Master backs off. */
  /**
   * Capture: a column of light in the Side Colour rises from the Magic Stone, which takes
   * the colour with a ring shockwave. A flip (`from`: the Side that held it) first cracks
   * the old colour and shatters it off, then surges the new one in with a double shockwave.
   */
  | { kind: 'capture'; hex: Hex; side: SideId; from: SideId | null; t0: number; t1: number }
  /**
   * Empower: golden motes spiral from the caster to the target, then a column
   * of light rises round the target with sparks climbing it; the ATK bonus
   * lands at the column's peak (EMPOWER_PEAK).
   */
  | { kind: 'empower'; from: Hex; to: Hex; t0: number; t1: number }
  /** Stone Heal at the start of the next unit's turn: a soft green glow rises from its Stone. */
  | { kind: 'stoneHeal'; unitId: number; hex: Hex; t0: number; t1: number }
  /**
   * A Summon: the Master steps toward the hex and glows; a rune circle in the Familiar's
   * Element colour draws itself there, a column of light rises with motes spiralling up,
   * the Familiar forms in the light above and drops onto the hex, landing with a
   * shockwave and a burst of sparks (and, from Grade 7, a shake of the board). Bigger
   * and longer the higher its Grade.
   */
  | { kind: 'summon'; unitId: number; from: Hex; target: Hex; summonKind: string; side: SideId; facing: Dir; element: Element | null; grade: number; t0: number; t1: number };

export interface TurnAnim {
  /** performance.now() at which the animation started. */
  start: number;
  /** Length in animation time (ms at 1×). */
  duration: number;
  /** Playback speed: animation ms per real ms (Replays play at 1×, 2× or 4×). */
  rate?: number;
  steps: AnimStep[];
  actorId: number;
  /** Where the actor ends its move. */
  to: Hex;
  /** Facing the actor shows while animating. */
  facing: number;
  /** When each hit or heal lands: HP bars change and a Damage Number pops then. */
  impacts: Impact[];
}

/** One unit's (or Obstacle's) HP change, at animation time `t`. */
export interface Impact {
  unitId: number;
  t: number;
  kind: 'damage' | 'heal' | 'empower' | 'hex' | 'entangle';
  amount: number;
  /** A Hex and/or Entangle landing with it. */
  hex?: { amount: number };
  entangle?: boolean;
  /** HP shown from the impact on. */
  hpAfter: number;
  lethal: boolean;
  /** An Obstacle: its breaking shows no KO. */
  obstacle?: boolean;
  /** A hit's Facing Bonus, Element Bonus and cover, and the attacker's Element (for the Damage Number's chips). */
  mods?: { facing: number; element: number; cover: number };
  element?: Element | null;
}

/** A unit brought to 0 HP fades out over this long after the impact. */
export const KO_FADE_MS = 300;

/** Animation time elapsed at real time `now`. */
export function animElapsed(anim: TurnAnim, now: number = performance.now()): number {
  return (now - anim.start) * (anim.rate ?? 1);
}

/** Real milliseconds the animation takes. */
export function animWallMs(anim: TurnAnim): number {
  return anim.duration / (anim.rate ?? 1);
}

export const MS_PER_HEX = 130;
/** Fly moves: time to rise to cruising height, and to descend onto the hex. */
export const FLY_RISE_MS = 260;
export const FLY_LAND_MS = 260;

export function fliesKind(kindId: string): boolean {
  return kindOf(kindId).moveTypes.includes('fly');
}

/** How long a move along `path` takes to animate (walk: per hex; fly: rise, straight glide, descend). */
export function moveDurationMs(kindId: string, path: Hex[]): number {
  if (path.length < 2) return 0;
  if (!fliesKind(kindId)) return MS_PER_HEX * (path.length - 1);
  return FLY_RISE_MS + FLY_LAND_MS + MS_PER_HEX * Math.max(1, hexDistance(path[0], path[path.length - 1]));
}
const MELEE_MS = 520;
/** Windups before a shot, a spell and a Burst. */
export const WINDUP_MS = { draw: 320, cast: 400, gather: 440 } as const;
const MELEE_IMPACT = 0.55; // fraction of the melee step when the bonk lands
const HIT_MS = 220;
/** How long a Summon plays: from 1.3 s at Grade 1 to 2 s at Grade 10. */
export function summonMs(grade: number): number {
  return Math.round(1300 + (700 * (Math.max(1, Math.min(10, grade)) - 1)) / 9);
}
/** The Grade from which landing shakes the board. */
export const SUMMON_SHAKE_GRADE = 7;
export const CAPTURE_MS = 1100;
/** Flipping the other Side's Stone: longer, and doubly satisfying. */
export const FLIP_MS = 1500;
/** Fraction of a capture (or flip) step when the Stone shows its new colour. */
export const CAPTURE_PEAK = 0.45;
export const FLIP_PEAK = 0.5;
export const EMPOWER_MS = 950;
export const STONE_HEAL_MS = 650;
/** Fraction of the Stone Heal step when the HP goes up. */
export const STONE_HEAL_PEAK = 0.5;
/** Fraction of the Empower step when the bonus lands. */
export const EMPOWER_PEAK = 0.6;
/** Phases of the summon step as fractions of its duration. */
export const SUMMON_PHASES = { approachEnd: 0.2, circleStart: 0.05, circleFull: 0.3, columnStart: 0.24, formStart: 0.36, land: 0.7, backStart: 0.82 } as const;

/** A move's path as the rules take it (the same fixed shortest path its animation shows). */
function movePath(before: MatchState, unitId: number, to: Hex): Hex[] {
  return pathTo(reachable(before, getUnit(before, unitId)), to);
}

/** How long a walking Unit takes to pass a friendly one it walks through: it slides aside and back meanwhile. */
const NUDGE_LEAD = 0.9;

/**
 * The animation of one step of a Turn: a Move (sliding along its path), the Act or a Summon.
 * Capture and the next turn's Stone Heal come with End Turn (planEndAnim).
 */
export function planStepAnim(before: MatchState, step: Step, start: number): TurnAnim {
  const unit = getUnit(before, before.activeUnitId!);
  if (step.type === 'move') {
    const steps: AnimStep[] = [];
    const path = movePath(before, unit.id, step.to);
    const fly = fliesKind(unit.kind);
    const dur = Math.max(MS_PER_HEX, moveDurationMs(unit.kind, path));
    steps.push({ kind: 'move', unitId: unit.id, path, fly, t0: 0, t1: dur });
    // walking through a friendly Unit: it steps aside as the mover passes, then back
    if (!fly)
      for (let i = 1; i < path.length - 1; i++) {
        const friend = before.units.find((u) => u.id !== unit.id && hexEq(u.pos, path[i]));
        if (!friend) continue;
        const [ax, ay] = worldXY(path[i - 1]);
        const [bx, by] = worldXY(path[i + 1]);
        const len = Math.hypot(bx - ax, by - ay) || 1;
        // perpendicular to the way the mover goes
        const side: [number, number] = [-(by - ay) / len, (bx - ax) / len];
        const tPass = i * MS_PER_HEX;
        steps.push({ kind: 'nudge', unitId: friend.id, side, t0: Math.max(0, tPass - MS_PER_HEX * NUDGE_LEAD), t1: tPass + MS_PER_HEX * NUDGE_LEAD });
      }
    return { start, duration: dur, steps, actorId: unit.id, to: step.to, facing: autoFacing(before, unit, step.to), impacts: [] };
  }
  return planCommandAnim(before, { unitId: unit.id, to: unit.pos, command: step }, start);
}

/** Hex centre in the board's world plane (x right, y down the screen). */
function worldXY(h: Hex): [number, number] {
  return [Math.sqrt(3) * (h.q + h.r / 2), 1.5 * h.r];
}

/**
 * The animation of End Turn: the Capture (or flip) of the Stone the Unit ends on, then
 * the next unit's start-of-turn Stone Heal, when it actually heals.
 */
export function planEndAnim(before: MatchState, facing: Dir, start: number, turnEnd: { events: GameEvent[]; after: MatchState }): TurnAnim {
  const unit = getUnit(before, before.activeUnitId!);
  const steps: AnimStep[] = [];
  const impacts: Impact[] = [];
  let t = 0;
  const cap = turnEnd.events.find((e) => e.type === 'capture');
  if (cap && cap.type === 'capture') {
    const from = before.stones.find((st) => hexEq(st.hex, cap.hex))?.owner ?? null;
    const ms = from === null ? CAPTURE_MS : FLIP_MS;
    steps.push({ kind: 'capture', hex: cap.hex, side: cap.side, from, t0: t, t1: t + ms });
    t += ms;
  }
  t = stoneHealStep(turnEnd, steps, impacts, t);
  return { start, duration: t, steps, actorId: unit.id, to: unit.pos, facing, impacts };
}

function stoneHealStep(turnEnd: { events: GameEvent[]; after: MatchState }, steps: AnimStep[], impacts: Impact[], t: number): number {
  const sh = turnEnd.events.find((e) => e.type === 'heal' && e.source === 'stone');
  if (sh && sh.type === 'heal') {
    const healed = turnEnd.after.units.find((u) => u.id === sh.unitId);
    if (healed) {
      steps.push({ kind: 'stoneHeal', unitId: healed.id, hex: healed.pos, t0: t, t1: t + STONE_HEAL_MS });
      impacts.push({ unitId: healed.id, t: t + STONE_HEAL_MS * STONE_HEAL_PEAK, kind: 'heal', amount: sh.amount, hpAfter: healed.hp, lethal: false });
      t += STONE_HEAL_MS;
    }
  }
  return t;
}

/**
 * A move to `to` (unless `skipMove`) then a Command, as one animation (the AI's and
 * tests' one-move-one-Command shape; a Turn's steps are planned one at a time).
 */
export function planCommandAnim(before: MatchState, action: { unitId: number; to: Hex; command: Command }, start: number, skipMove = false): TurnAnim {
  const unit = getUnit(before, action.unitId);
  const kind = kindOf(unit);
  const steps: AnimStep[] = [];
  let t = 0;

  if (!skipMove && !hexEq(unit.pos, action.to)) {
    const path = movePath(before, unit.id, action.to);
    const dur = Math.max(MS_PER_HEX, moveDurationMs(unit.kind, path));
    steps.push({ kind: 'move', unitId: unit.id, path, fly: fliesKind(unit.kind), t0: t, t1: t + dur });
    t += dur;
  }

  const cmd = action.command;
  let impactT: number | null = null; // when the Command's hits or heals land
  const ab = kind.ability;
  // a single-target physical hit swings or shoots; everything else is drawn as Magic
  if (cmd.type === 'act' && isPhysical(ab) && ab.kind === 'damage' && ab.radius === 0) {
    const target = targetAt(before, cmd.target);
    const d = hexDistance(action.to, cmd.target);
    if (d <= 1) {
      steps.push({ kind: 'melee', unitId: unit.id, from: action.to, target: cmd.target, t0: t, t1: t + MELEE_MS });
      const impact = t + MELEE_MS * MELEE_IMPACT;
      impactT = impact;
      if (target) steps.push({ kind: 'hit', unitIds: [target.id], by: unit.kind, t0: impact, t1: impact + HIT_MS });
      t += MELEE_MS;
    } else {
      // draw the bow, then loose
      steps.push({ kind: 'windup', unitId: unit.id, style: 'draw', from: action.to, target: cmd.target, element: kind.element, heal: false, by: unit.kind, t0: t, t1: t + WINDUP_MS.draw });
      t += WINDUP_MS.draw;
      const fly = 180 + 90 * d;
      const high = trajectoryOf(ab) === 'high';
      const flyMs = high ? fly + 140 : fly;
      steps.push({ kind: 'projectile', from: action.to, to: cmd.target, style: 'arrow', element: kind.element, heal: false, high, by: unit.kind, t0: t, t1: t + flyMs });
      t += flyMs - fly;
      t += fly;
      impactT = t;
      if (target) steps.push({ kind: 'hit', unitIds: [target.id], by: unit.kind, t0: t, t1: t + HIT_MS });
      t += HIT_MS;
    }
  } else if (cmd.type === 'act') {
    if (ab.kind !== 'water') {
      const view = { ...before, units: before.units.map((u) => (u.id === unit.id ? { ...u, pos: action.to } : u)) };
      const hitIds = affectedUnits(view, getUnit(view, unit.id), ab, cmd.target).map((u) => u.id);
      const d = hexDistance(action.to, cmd.target);
      // gather the power first: light for a spell, a closing ring for a Burst
      const style = ab.kind === 'damage' && ab.burst ? 'gather' : 'cast';
      steps.push({ kind: 'windup', unitId: unit.id, style, from: action.to, target: cmd.target, element: kind.element, heal: ab.kind === 'heal' || ab.kind === 'empower', by: unit.kind, t0: t, t1: t + WINDUP_MS[style] });
      t += WINDUP_MS[style];
      if (ab.kind === 'empower') {
        steps.push({ kind: 'empower', from: action.to, to: cmd.target, t0: t, t1: t + EMPOWER_MS });
        impactT = t + EMPOWER_MS * EMPOWER_PEAK;
        t += EMPOWER_MS;
      } else if (ab.kind === 'damage' && ab.burst) {
        const ms = 320 + 120 * ab.radius;
        steps.push({ kind: 'burst', at: action.to, radius: ab.radius, element: kind.element, by: unit.kind, t0: t, t1: t + ms });
        t += Math.round(ms * 0.6); // units are hit as the wave passes
      } else if (d > 0) {
        const high = trajectoryOf(ab) === 'high';
        const fly = 200 + 80 * d + (high ? 140 : 0);
        steps.push({
          kind: 'projectile',
          from: action.to,
          to: cmd.target,
          style: 'orb',
          element: kind.element,
          heal: ab.kind === 'heal',
          high,
          by: unit.kind,
          t0: t,
          t1: t + fly,
        });
        t += fly;
      }
      if (ab.kind !== 'empower') {
        impactT = t;
        if (ab.kind === 'damage' && hitIds.length) steps.push({ kind: 'hit', unitIds: hitIds, by: unit.kind, t0: t, t1: t + HIT_MS });
        t += HIT_MS;
      }
    }
  }

  const impacts: Impact[] = [];
  if (impactT !== null) {
    for (const e of previewEffects(before, action)) {
      const hpAfter = e.kind === 'heal' ? Math.min(maxHpOf(targetHpOf(before, e.unitId)), e.hpBefore + e.amount) : e.kind === 'damage' ? Math.max(0, e.hpBefore - e.amount) : e.hpBefore;
      impacts.push({
        unitId: e.unitId,
        t: impactT,
        kind: e.kind,
        amount: e.amount,
        hpAfter,
        lethal: e.lethal,
        ...(e.obstacle ? { obstacle: true } : {}),
        ...(e.hex ? { hex: { amount: e.hex.amount } } : {}),
        ...(e.entangle ? { entangle: true } : {}),
        ...(e.kind === 'damage' && e.breakdown ? { mods: { facing: e.breakdown.facing, element: e.breakdown.element, cover: e.breakdown.cover }, element: kind.element } : {}),
      });
      if (e.lethal) t = Math.max(t, impactT + KO_FADE_MS); // let the fade finish
    }
  }

  if (cmd.type === 'summon') {
    steps.push({
      kind: 'summon',
      unitId: unit.id,
      from: action.to,
      target: neighbor(action.to, cmd.dir),
      summonKind: cmd.kind,
      side: unit.side,
      facing: cmd.dir,
      element: kindOf(cmd.kind).element,
      grade: gradeOf(kindOf(cmd.kind)) ?? 1,
      t0: t,
      t1: t + summonMs(gradeOf(kindOf(cmd.kind)) ?? 1),
    });
    t += summonMs(gradeOf(kindOf(cmd.kind)) ?? 1);
  }

  // it turns as it arrives (Auto-Facing), then to its target as it acts
  const facing = facingAfterCommand(before, unit.id, action.to, action.command, autoFacing(before, unit, action.to));
  return { start, duration: t, steps, actorId: unit.id, to: action.to, facing, impacts };
}


/** A Unit or Obstacle by id, for its full HP. */
function targetHpOf(state: MatchState, id: number): object {
  return state.units.find((u) => u.id === id) ?? {};
}
