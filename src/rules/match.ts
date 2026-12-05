import { type Dir, type Hex, facingToward, facingTowardTarget, hexDistance, hexEq, hexKey, neighbor } from './hex';
import {
  BASE_DELAY_BY_SPEED,
  INCOME_MULTIPLIER,
  MANA_MAX,
  MANA_START,
  STONE_BASE,
  TIME_LIMIT_HOURS,
  UPKEEP_DIVISOR,
} from './data/tuning';
import { DEFAULT_MASTER, FAMILIARS, kindOf, maxHpOf } from './kinds';
import { affectedUnits, computeDamage, computeEmpower, computeHeal, computeStatus, minAimDistance, shotAllowed, trajectoryOf, type Effect } from './combat';
import { alignmentBonus } from './time';
import { isPhysical, powerOf, statusesOf } from './ability';
import { canPlace, canSummonAt, isStranded, mapHexAt, pathTo, reachable, surfaceOf } from './terrain';
import { isObstacle, type Command, type Draft, type GameEvent, type MapDef, type MatchState, type SideId, type Step, type TurnAction, type TurnProgress, type Unit, type UnitKind } from './types';

// ---------- delays ----------

export function baseDelay(spd: number): number {
  const i = Math.max(0, Math.min(BASE_DELAY_BY_SPEED.length - 1, spd));
  return BASE_DELAY_BY_SPEED[i];
}

/** Turn Delay: Base Delay + half of it for a Move (however split) and for each of the Act and a Summon; floored at the end. */
export function turnDelay(kind: UnitKind, moved: boolean, commands: number | boolean): number {
  const b = baseDelay(kind.stats.spd);
  const halves = 2 + (moved ? 1 : 0) + Number(commands);
  return Math.floor((b * halves) / 2);
}

// ---------- queries ----------

export function getUnit(state: MatchState, id: number): Unit {
  const u = state.units.find((x) => x.id === id);
  if (!u) throw new Error(`no unit ${id}`);
  return u;
}

export function activeUnit(state: MatchState): Unit | null {
  return state.activeUnitId === null ? null : getUnit(state, state.activeUnitId);
}

export function masterOf(state: MatchState, side: SideId): Unit | undefined {
  return state.units.find((u) => u.side === side && kindOf(u).isMaster);
}

export function familiarCount(state: MatchState, side: SideId): number {
  return state.units.filter((u) => u.side === side && !kindOf(u).isMaster).length;
}

export function stonesControlled(state: MatchState, side: SideId): number {
  return state.stones.filter((s) => s.owner === side).length;
}

export function upkeep(state: MatchState, side: SideId): number {
  let total = 0;
  for (const u of state.units) {
    if (u.side !== side) continue;
    const k = kindOf(u);
    if (!k.isMaster) total += k.cost / UPKEEP_DIVISOR;
  }
  return total;
}

/** The hour mark the next Mana Income is paid at. */
export function nextIncomeAt(clock: number): number {
  return (Math.floor(clock / 60) + 1) * 60;
}

/**
 * Hourly Mana Income (may be negative) paid at the hour mark `at` (default:
 * the next one). The Master's MP counts its Alignment at that hour.
 */
export function manaIncome(state: MatchState, side: SideId, at = nextIncomeAt(state.clock)): number {
  const s = masterOf(state, side);
  if (!s) return 0;
  const k = kindOf(s);
  const mana = Math.max(0, (k.stats.mana ?? 0) + alignmentBonus(k.alignment, at));
  return INCOME_MULTIPLIER * (STONE_BASE + stonesControlled(state, side)) * mana - (state.upkeep ? upkeep(state, side) : 0);
}

/**
 * Mana `side` will have `minutes` from now: its Mana plus the Income paid at
 * each hour mark the clock passes on the way (as it stands now), within 0–cap.
 */
export function manaAfter(state: MatchState, side: SideId, minutes: number): number {
  let mana = state.sides[side].mana;
  for (let h = Math.floor(state.clock / 60) + 1; h * 60 <= state.clock + minutes; h++) mana = Math.max(0, Math.min(MANA_MAX, mana + manaIncome(state, side, h * 60)));
  return mana;
}

export function canCastWater(state: MatchState, delta: 1 | -1): boolean {
  if (!state.hasWater) return false;
  const next = state.waterLevel + delta;
  return next >= state.minWaterLevel && next <= state.maxWaterLevel;
}

// ---------- creation ----------

export interface MatchOptions {
  ai?: [boolean, boolean];
  seed?: number;
  /** Master kind for each Side (default Sigil). */
  masters?: [string, string];
  /** AI strength per Side. */
  aiLevels?: ['normal' | 'hard', 'normal' | 'hard'];
  /** Each Side's Loadout (Familiar kind ids); null = all Familiars (Test Match). */
  rosters?: [string[] | null, string[] | null];
  /** Each Side's Signature Familiar (one of its Loadout); ignored without a Loadout. */
  signatures?: [string | null, string | null];
  /** Game Clock the match starts at (default: the map's). */
  startClock?: number;
  /** Charge Upkeep (off by default). */
  upkeep?: boolean;
  /** Each Side's Featured Familiar (a Campaign Battle's), which its AI Summons first. */
  featured?: [string | null, string | null];
}

/** Number of Familiars in a Loadout. */
export const LOADOUT_SIZE = 20;

/** Whether `side` may Summon `kind` (it is in the Side's Loadout, or there is none). */
export function inRoster(state: MatchState, side: SideId, kind: string): boolean {
  const r = state.sides[side].roster;
  return !r || r.includes(kind);
}

/** How many of a Familiar a Signature may have on the map at once (others: 1). */
export const SIGNATURE_LIMIT = 3;

/** Whether `kind` is `side`'s Signature (never in a Test Match). */
export function isSignature(state: MatchState, side: SideId, kind: string): boolean {
  const s = state.sides[side];
  return !!s.roster && s.signature === kind;
}

/** How many of `kind` `side` may have on the map at once (no limit without a Loadout). */
export function summonLimit(state: MatchState, side: SideId, kind: string): number {
  if (!state.sides[side].roster) return Infinity;
  return isSignature(state, side, kind) ? SIGNATURE_LIMIT : 1;
}

/** How many of `kind` `side` has on the map. */
export function onMap(state: MatchState, side: SideId, kind: string): number {
  return state.units.filter((u) => u.side === side && u.kind === kind).length;
}

/**
 * The Familiars `side` may Summon now: in its Loadout and under their limit on
 * the map. A Signature comes with its Signature Bonus.
 */
export function summonableKinds(state: MatchState, side: SideId): UnitKind[] {
  return FAMILIARS.filter((k) => inRoster(state, side, k.id) && onMap(state, side, k.id) < summonLimit(state, side, k.id)).map((k) =>
    isSignature(state, side, k.id) ? kindOf({ kind: k.id, signature: true }) : k,
  );
}

export function createMatch(map: MapDef, opts: MatchOptions = {}): MatchState {
  const startClock = opts.startClock ?? map.startClock;
  // Pits never hold water: they don't count for the Water Level rules.
  const ground = map.hexes.filter((h) => h.terrain !== 'pit');
  const heights = ground.map((h) => h.height);
  const minHeight = Math.min(...heights);
  const hasWater = ground.some((h) => h.height < map.waterLevel);
  const state: MatchState = {
    map,
    waterLevel: map.waterLevel,
    // 1 below the start, but never below the level at which no water remains
    minWaterLevel: Math.max(map.waterLevel - 1, Math.min(minHeight, map.waterLevel)),
    maxWaterLevel: map.waterLevel + 1,
    hasWater,
    clock: startClock,
    units: [],
    obstacles: [],
    stones: map.hexes.filter((h) => h.terrain === 'stone').map((h) => ({ hex: h.hex, owner: map.stoneOwners?.find((o) => hexEq(o.hex, h.hex))?.owner ?? null })),
    sides: [
      { mana: MANA_START, ai: opts.ai?.[0] ?? false, aiLevel: opts.aiLevels?.[0] ?? 'normal', ...(opts.rosters?.[0] ? { roster: [...opts.rosters[0]], ...(opts.signatures?.[0] ? { signature: opts.signatures[0]! } : {}) } : {}) },
      { mana: MANA_START, ai: opts.ai?.[1] ?? true, aiLevel: opts.aiLevels?.[1] ?? 'normal', ...(opts.rosters?.[1] ? { roster: [...opts.rosters[1]], ...(opts.signatures?.[1] ? { signature: opts.signatures[1]! } : {}) } : {}) },
    ],
    nextUnitId: 1,
    activeUnitId: null,
    winner: null,
    timeLimit: startClock + TIME_LIMIT_HOURS * 60,
    turnNumber: 0,
    turn: null,
    ...(opts.upkeep ? { upkeep: true } : {}),
    rngState: (opts.seed ?? 12345) >>> 0,
  };
  for (const side of [0, 1] as const) {
    const f = opts.featured?.[side];
    if (f) state.sides[side].featured = f;
    const k = kindOf(opts.masters?.[side] ?? DEFAULT_MASTER);
    if (!k.isMaster) throw new Error(`${k.id} is not a Master`);
    state.units.push({
      id: state.nextUnitId++,
      kind: k.id,
      side,
      pos: map.spawns[side],
      facing: map.spawnFacing[side],
      hp: maxHpOf({ kind: k.id }),
      av: turnDelay(k, false, 0),
      stranded: false,
    });
  }
  for (const o of map.obstacles ?? []) {
    state.obstacles.push({ id: state.nextUnitId++, pos: o.hex, def: o.def, hp: maxHpOf(o) });
  }
  advance(state, []);
  return state;
}

/** A Draft, perhaps carrying more (a Facing). */
type DraftLike = Pick<Draft, 'unitId' | 'to' | 'command'> & { facing?: Dir };

// ---------- validation ----------

/** A Turn's progress before anything is done. */
export function freshTurn(): TurnProgress {
  return { spent: 0, moved: false, acted: false, summoned: false };
}

function progress(state: MatchState): TurnProgress {
  return state.turn ?? freshTurn();
}

/** Why `step` can't be taken now by the active Unit, or null. */
export function validateStep(state: MatchState, step: Step): string | null {
  if (state.winner !== null) return 'match is over';
  const unit = activeUnit(state);
  if (!unit) return 'no unit is acting';
  const kind = kindOf(unit);
  const turn = progress(state);
  switch (step.type) {
    case 'move': {
      // one Move, before any Command
      if (turn.moved) return 'it has already moved this turn';
      if (turn.acted || turn.summoned) return 'its turn is over';
      if (hexEq(unit.pos, step.to)) return 'already there';
      const node = reachable(state, unit).get(hexKey(step.to));
      if (!node || !node.canEnd) return 'destination not reachable';
      return null;
    }
    case 'act': {
      if (turn.acted || turn.summoned) return 'it has already acted this turn';
      if (unit.stranded && !turn.moved) return 'a Stranded unit must move off before it acts';
      const ab = kind.ability;
      if (ab.kind === 'water') return canCastWater(state, ab.delta) ? null : 'water level cannot change further';
      const d = hexDistance(unit.pos, step.target);
      if (d < minAimDistance(ab) || d > ab.range) return 'target out of range';
      if (!mapHexAt(state.map, step.target)) return 'target off map';
      if (!shotAllowed(state, unit.id, trajectoryOf(ab), unit.pos, step.target)) return trajectoryOf(ab) === null ? 'too high or low to reach' : 'no clear angle';
      if (affectedUnits(state, unit, ab, step.target).length === 0) return 'no valid target';
      return null;
    }
    case 'summon': {
      if (!kind.isMaster) return 'only Masters can Summon';
      if (turn.acted || turn.summoned) return 'it has already acted this turn';
      if (unit.stranded && !turn.moved) return 'a Stranded unit must move off before it summons';
      const sk = kindOf(step.kind);
      if (sk.isMaster) return 'cannot summon a Master';
      if (!inRoster(state, unit.side, sk.id)) return 'not in this Side’s Loadout';
      if (onMap(state, unit.side, sk.id) >= summonLimit(state, unit.side, sk.id)) return 'already on the map';
      if (state.sides[unit.side].mana < sk.cost) return 'not enough mana';
      const h = neighbor(unit.pos, step.dir);
      if (!mapHexAt(state.map, h)) return 'off map';
      if (!canPlace(state, sk, h, unit.id)) return 'the Familiar cannot be placed there';
      if (!canSummonAt(state, sk, unit.pos, h, unit.id)) return 'too high or low to summon onto';
      return null;
    }
  }
}

/** The steps of a Draft: its move (if any), then its Command (if any). */
export function draftSteps(state: MatchState, draft: DraftLike): Step[] {
  const u = getUnit(state, draft.unitId);
  const steps: Step[] = [];
  if (!hexEq(u.pos, draft.to)) steps.push({ type: 'move', to: draft.to });
  if (draft.command.type !== 'wait') steps.push(draft.command);
  return steps;
}

/** Why a whole Turn can't be played, or null. */
export function validateTurn(state: MatchState, action: TurnAction): string | null {
  if (state.winner !== null) return 'match is over';
  if (action.unitId !== state.activeUnitId) return 'not this unit’s turn';
  let st = state;
  for (const step of action.steps) {
    if (st.winner !== null) return 'match is over';
    const err = validateStep(st, step);
    if (err) return err;
    st = applyStep(st, step).state;
  }
  return null;
}

/** Why a Draft can't be done from the active Unit's position now, or null. */
export function validateDraft(state: MatchState, draft: DraftLike): string | null {
  if (draft.unitId !== state.activeUnitId) return 'not this unit’s turn';
  let st = state;
  for (const step of draftSteps(state, draft)) {
    const err = validateStep(st, step);
    if (err) return err;
    st = applyStep(st, step).state;
  }
  return null;
}

function withUnitAt(state: MatchState, id: number, pos: Hex): MatchState {
  return { ...state, units: state.units.map((u) => (u.id === id ? { ...u, pos } : u)) };
}

// ---------- delays ----------

/** The Turn Delay the active Unit gets if its Turn ends after `draft` (or now, without one). */
export function delayForAction(state: MatchState, draft?: DraftLike): number {
  const u = draft ? getUnit(state, draft.unitId) : activeUnit(state);
  if (!u) return 0;
  const t = u.id === state.activeUnitId ? progress(state) : freshTurn();
  const moved = t.moved || (!!draft && !hexEq(u.pos, draft.to));
  const acted = t.acted || draft?.command.type === 'act';
  const summoned = t.summoned || draft?.command.type === 'summon';
  return turnDelay(kindOf(u), moved, Number(acted) + Number(summoned));
}

// ---------- preview ----------

/** Exact effects of a Draft's Command (after its move), without applying it. */
export function previewEffects(state: MatchState, action: DraftLike): Effect[] {
  const unit = getUnit(state, action.unitId);
  const kind = kindOf(unit);
  const view = withUnitAt(state, unit.id, action.to);
  const caster = getUnit(view, unit.id);
  const cmd = action.command;
  if (cmd.type === 'act') {
    const ab = kind.ability;
    if (ab.kind === 'water') return [];
    const hit = powerOf(ab) === 'atk' ? 'physical' : 'magic';
    // riders: a damaging Ability's Hex / Entangle land on the enemy Units it hits
    const riders = ab.kind === 'damage' ? statusesOf(ab) : {};
    return affectedUnits(view, caster, ab, cmd.target).map((t) => {
      if (isObstacle(t)) return computeDamage(view, caster, action.to, t, hit);
      if (ab.kind === 'heal') return computeHeal(view, caster, t);
      if (ab.kind === 'empower') return computeEmpower(ab, t);
      if (ab.kind === 'hex' || ab.kind === 'entangle') return computeStatus(ab, t);
      const e = computeDamage(view, caster, action.to, t, hit);
      return t.side !== caster.side ? { ...e, ...riders } : e;
    });
  }
  return [];
}

// ---------- facing ----------

/** How near an enemy must be for a moving Unit to turn toward it (Auto-Facing). */
export const AUTO_FACING_RANGE = 6;

/**
 * The way a Unit's move to `to` last went: the direction of the final step of its
 * path (a flyer glides straight, so from where it started); null if it doesn't move.
 */
export function lastMoveDir(state: MatchState, unit: Unit, to: Hex): Dir | null {
  if (hexEq(unit.pos, to)) return null;
  if (kindOf(unit).moveTypes.includes('fly')) return facingToward(unit.pos, to);
  const path = pathTo(reachable(state, unit), to);
  if (path.length < 2) return facingToward(unit.pos, to);
  return facingToward(path[path.length - 2], path[path.length - 1]);
}

/**
 * Auto-Facing: the Facing a Unit takes as it ends a move on `to`. It faces the nearest
 * enemy Unit within AUTO_FACING_RANGE hexes; equally near ones are decided by the most
 * damage each could deal it from the front, then the lowest id, and a target exactly
 * between two directions by the one nearer its last step. With no enemy that near, the
 * way its last step went. Not moving: unchanged.
 */
export function autoFacing(state: MatchState, unit: Unit, to: Hex): Dir {
  const last = lastMoveDir(state, unit, to);
  if (last === null) return unit.facing;
  const frontHit = (e: Unit): number => {
    const ab = kindOf(e).ability;
    if (ab.kind !== 'damage') return 0;
    const me: Unit = { ...unit, pos: to, facing: facingToward(to, e.pos) };
    return computeDamage(state, e, e.pos, me, isPhysical(ab) ? 'physical' : 'magic').amount;
  };
  const near = state.units
    .filter((e) => e.hp > 0 && e.side !== unit.side && e.id !== unit.id && hexDistance(e.pos, to) <= AUTO_FACING_RANGE)
    .map((e) => ({ e, d: hexDistance(e.pos, to), hit: frontHit(e) }))
    .sort((a, b) => a.d - b.d || b.hit - a.hit || a.e.id - b.e.id);
  if (!near.length) return last;
  return facingTowardTarget(to, near[0].e.pos, last);
}

/** The Facing a Command leaves a Unit with on `at`: toward its target (not a Burst or Rise / Ebb), or the summoned hex. */
export function facingAfterCommand(state: MatchState, unitId: number, at: Hex, cmd: Command, facing: Dir): Dir {
  switch (cmd.type) {
    case 'wait':
      return facing;
    case 'summon':
      return cmd.dir;
    case 'act': {
      const ab = kindOf(getUnit(state, unitId)).ability;
      if (ab.kind === 'water' || hexEq(at, cmd.target)) return facing;
      return facingTowardTarget(at, cmd.target, facing);
    }
  }
}

/** A Draft as a whole Turn, ending with the Facing its last step leaves (Auto-Facing, or toward its target). */
export function draftTurn(state: MatchState, draft: DraftLike, facing?: Dir): TurnAction {
  const u = getUnit(state, draft.unitId);
  const moved = autoFacing(state, u, draft.to);
  return { unitId: u.id, steps: draftSteps(state, draft), facing: facing ?? facingAfterCommand(state, u.id, draft.to, draft.command, moved) };
}

// ---------- apply ----------

function clone(state: MatchState): MatchState {
  return {
    ...state,
    units: state.units.map((u) => ({ ...u, pos: { ...u.pos } })),
    obstacles: state.obstacles.map((o) => ({ ...o, pos: { ...o.pos } })),
    stones: state.stones.map((s) => ({ ...s })),
    sides: [{ ...state.sides[0] }, { ...state.sides[1] }],
    turn: state.turn && { ...state.turn },
  };
}

export interface TurnResult {
  state: MatchState;
  events: GameEvent[];
}

/** Take one step of the active Unit's Turn (a Move, its Act or a Summon). The Turn goes on. */
export function applyStep(prev: MatchState, step: Step): TurnResult {
  const err = validateStep(prev, step);
  if (err) throw new Error(`illegal step: ${err}`);
  const before = activeUnit(prev)!;
  const state = clone(prev);
  const turn = (state.turn ??= freshTurn());
  const events: GameEvent[] = [];
  const unit = getUnit(state, before.id);
  const kind = kindOf(unit);

  if (step.type === 'move') {
    const nodes = reachable(prev, before);
    const node = nodes.get(hexKey(step.to))!;
    events.push({ type: 'move', unitId: unit.id, from: unit.pos, to: step.to });
    unit.facing = autoFacing(prev, before, step.to);
    unit.pos = { ...step.to };
    turn.spent += node.cost;
    turn.moved = true;
    return { state, events };
  }

  if (step.type === 'act') {
    const cmd = { type: 'act' as const, target: step.target };
    const effects = previewEffects(prev, { unitId: unit.id, to: unit.pos, command: cmd });
    unit.facing = facingAfterCommand(prev, unit.id, unit.pos, cmd, unit.facing);
    // Abilities are free: no Mana
    const ab = kind.ability;
    if (ab.kind === 'water') {
      state.waterLevel += ab.delta;
      events.push({ type: 'water', level: state.waterLevel });
    }
    for (const e of effects) {
      if (e.obstacle) {
        const o = state.obstacles.find((x) => x.id === e.unitId)!;
        o.hp = Math.max(0, o.hp - e.amount);
        events.push({ type: 'damage', unitId: o.id, amount: e.amount, source: unit.id });
        continue;
      }
      const t = getUnit(state, e.unitId);
      if (e.kind === 'damage') {
        t.hp = Math.max(0, t.hp - e.amount);
        events.push({ type: 'damage', unitId: t.id, amount: e.amount, source: unit.id });
      } else if (e.kind === 'empower') {
        t.empowered = Math.max(t.empowered ?? 0, e.amount);
        events.push({ type: 'empower', unitId: t.id, amount: e.amount, source: unit.id });
      } else if (e.kind === 'heal') {
        t.hp = Math.min(maxHpOf(t), t.hp + e.amount);
        events.push({ type: 'heal', unitId: t.id, amount: e.amount, source: unit.id });
      }
      // Hex and Entangle, standalone or riding on damage (a Unit the hit kills gets neither)
      if (t.hp > 0 && e.hex) {
        // a second Hex doesn't stack: the stronger amount, and whichever lasts longer
        const until = state.clock + e.hex.minutes;
        t.hex = t.hex ? { amount: Math.max(t.hex.amount, e.hex.amount), until: Math.max(t.hex.until, until) } : { amount: e.hex.amount, until };
        events.push({ type: 'hex', unitId: t.id, amount: t.hex.amount, until: t.hex.until, source: unit.id });
      }
      if (t.hp > 0 && e.entangle) {
        t.entangled = true;
        events.push({ type: 'entangle', unitId: t.id, source: unit.id });
      }
    }
    // a physical hit uses up Empower (its damage above already counted it)
    // its next damaging hit or Heal uses up an Empower (its boost above already counted)
    if (ab.kind === 'damage' || ab.kind === 'heal') delete unit.empowered;
    turn.acted = true;
    resolveDeaths(state, events);
    return { state, events };
  }

  // Summon
  const signature = isSignature(state, unit.side, step.kind);
  const sk = kindOf({ kind: step.kind, signature });
  state.sides[unit.side].mana -= sk.cost;
  if (state.sides[unit.side].featured === sk.id) delete state.sides[unit.side].featured;
  const id = state.nextUnitId++;
  state.units.push({
    id,
    kind: sk.id,
    side: unit.side,
    pos: neighbor(unit.pos, step.dir),
    facing: step.dir,
    hp: maxHpOf({ kind: sk.id }),
    av: turnDelay(sk, true, 1),
    stranded: false,
    ...(signature ? { signature: true } : {}),
  });
  unit.facing = step.dir;
  turn.summoned = true;
  events.push({ type: 'summon', unitId: id, kind: sk.id, by: unit.id });
  return { state, events };
}

/** End the active Unit's Turn facing `facing`: Capture, its Turn Delay, then on to the next turn. */
export function endTurn(prev: MatchState, facing: Dir): TurnResult {
  if (prev.winner !== null) throw new Error('illegal end of turn: match is over');
  const before = activeUnit(prev);
  if (!before) throw new Error('illegal end of turn: no unit is acting');
  const state = clone(prev);
  const events: GameEvent[] = [];
  const unit = getUnit(state, before.id);
  const turn = progress(state);
  // a Wait ends facing the way the player chose; an Act or Summon already turned it
  if (!turn.acted && !turn.summoned) unit.facing = facing;
  // Capture: the acting Unit ends its turn on a Magic Stone.
  const stone = state.stones.find((s) => hexEq(s.hex, unit.pos));
  if (stone && stone.owner !== unit.side) {
    stone.owner = unit.side;
    events.push({ type: 'capture', side: unit.side, hex: stone.hex });
  }
  unit.av = turnDelay(kindOf(unit), turn.moved, Number(turn.acted) + Number(turn.summoned));
  // Entangle lasts until the end of the Unit's next turn: this one
  delete unit.entangled;
  state.turnNumber++;
  state.turn = null;
  resolveDeaths(state, events);
  advance(state, events);
  return { state, events };
}

/** Play a whole Turn: its steps, then End Turn (unless a step ended the match). */
export function applyTurn(prev: MatchState, action: TurnAction): TurnResult {
  if (prev.winner !== null) throw new Error('illegal turn: match is over');
  if (action.unitId !== prev.activeUnitId) throw new Error('illegal turn: not this unit’s turn');
  let state = prev;
  const events: GameEvent[] = [];
  for (const step of action.steps) {
    if (state.winner !== null) throw new Error('illegal turn: match is over');
    const err = validateStep(state, step);
    if (err) throw new Error(`illegal turn: ${err}`);
    const r = applyStep(state, step);
    state = r.state;
    events.push(...r.events);
  }
  if (state.winner !== null) return { state, events };
  const r = endTurn(state, action.facing);
  return { state: r.state, events: [...events, ...r.events] };
}

function resolveDeaths(state: MatchState, events: GameEvent[]): void {
  const broken = state.obstacles.filter((o) => o.hp <= 0);
  for (const o of broken) events.push({ type: 'death', unitId: o.id });
  if (broken.length) state.obstacles = state.obstacles.filter((o) => o.hp > 0);
  const dead = state.units.filter((u) => u.hp <= 0);
  for (const d of dead) {
    events.push({ type: 'death', unitId: d.id });
    if (kindOf(d).isMaster && state.winner === null) {
      state.winner = (1 - d.side) as SideId;
      events.push({ type: 'win', side: state.winner });
    }
  }
  if (dead.length) state.units = state.units.filter((u) => u.hp > 0);
}

/** Order key: lowest AV, then higher Speed, then Side 0 first, then creation order. */
export function compareTurnOrder(a: { av: number; spd: number; side: number; id: number }, b: typeof a): number {
  return a.av - b.av || b.spd - a.spd || a.side - b.side || a.id - b.id;
}

function nextUnit(state: MatchState): Unit {
  const sorted = [...state.units].sort((a, b) =>
    compareTurnOrder(
      { av: a.av, spd: kindOf(a).stats.spd, side: a.side, id: a.id },
      { av: b.av, spd: kindOf(b).stats.spd, side: b.side, id: b.id },
    ),
  );
  return sorted[0];
}

/** Advance the Game Clock to the next turn, paying Mana and applying start-of-turn effects. */
function advance(state: MatchState, events: GameEvent[]): void {
  while (state.winner === null) {
    const next = nextUnit(state);
    const delta = next.av;
    const from = state.clock;
    const to = from + delta;
    if (to >= state.timeLimit) {
      endOnTime(state, events);
      return;
    }
    // Hour marks crossed in (from, to]
    for (let h = Math.floor(from / 60) + 1; h * 60 <= to; h++) {
      for (const side of [0, 1] as const) {
        const income = manaIncome(state, side, h * 60);
        const before = state.sides[side].mana;
        state.sides[side].mana = Math.max(0, Math.min(MANA_MAX, before + income));
        events.push({ type: 'mana', side, amount: state.sides[side].mana - before, clock: h * 60 });
      }
    }
    state.clock = to;
    for (const u of state.units) u.av -= delta;
    // a Hex wears off once the Game Clock reaches its end
    for (const u of state.units)
      if (u.hex && u.hex.until <= state.clock) {
        delete u.hex;
        events.push({ type: 'hexEnd', unitId: u.id });
      }
    state.activeUnitId = next.id;
    state.turn = freshTurn();
    events.push({ type: 'turnStart', unitId: next.id, clock: state.clock });

    // Start-of-turn: Stranded damage, then Stone Heal.
    next.stranded = isStranded(state, next);
    if (next.stranded) {
      next.hp -= 1;
      events.push({ type: 'stranded', unitId: next.id });
      events.push({ type: 'damage', unitId: next.id, amount: 1, source: next.id });
    }
    const onStone = state.stones.some((s) => hexEq(s.hex, next.pos));
    if (onStone && next.hp > 0 && next.hp < maxHpOf(next)) {
      next.hp += 1;
      events.push({ type: 'heal', unitId: next.id, amount: 1, source: 'stone' });
    }
    if (next.hp > 0) return;
    // Died at the start of its turn: resolve and find the next unit.
    resolveDeaths(state, events);
    state.activeUnitId = null;
    state.turn = null;
  }
}

/**
 * Time Limit: the Side controlling more Magic Stones wins; if level, the Side
 * with more total HP; if still level, a draw.
 */
function endOnTime(state: MatchState, events: GameEvent[]): void {
  const stones: [number, number] = [stonesControlled(state, 0), stonesControlled(state, 1)];
  const hp: [number, number] = [0, 1].map((s) => state.units.filter((u) => u.side === s).reduce((a, u) => a + u.hp, 0)) as [number, number];
  const result: SideId | 'draw' = stones[0] !== stones[1] ? (stones[0] > stones[1] ? 0 : 1) : hp[0] !== hp[1] ? (hp[0] > hp[1] ? 0 : 1) : 'draw';
  state.clock = state.timeLimit;
  state.winner = result;
  state.activeUnitId = null;
  state.turn = null;
  events.push({ type: 'timeUp', result, stones, hp });
  if (result !== 'draw') events.push({ type: 'win', side: result });
}

// ---------- timeline ----------

export interface TimelineEntry {
  unitId: number;
  clock: number;
  /** True for the first (exact) entry of each Unit; later ones are projections. */
  exact: boolean;
  /** True for the acting Unit's previewed next turn. */
  preview: boolean;
}

/**
 * Project the next `count` turns. The active Unit's next turn uses
 * `activeDelay` (its previewed Turn Delay) when given; repeats assume a
 * Move + Attack turn.
 */
export function projectTimeline(state: MatchState, count: number, activeDelay?: number): TimelineEntry[] {
  type Sim = { id: number; av: number; spd: number; side: number; repeat: number; exact: boolean; preview: boolean };
  const sims: Sim[] = state.units.map((u) => {
    const k = kindOf(u);
    const isActive = u.id === state.activeUnitId;
    return {
      id: u.id,
      av: isActive ? (activeDelay ?? turnDelay(k, true, true)) : u.av,
      spd: k.stats.spd,
      side: u.side,
      repeat: turnDelay(k, true, true),
      exact: !isActive || activeDelay !== undefined,
      preview: isActive && activeDelay !== undefined,
    };
  });
  const out: TimelineEntry[] = [];
  let elapsed = 0;
  while (out.length < count && sims.length) {
    sims.sort(compareTurnOrder);
    const s = sims[0];
    elapsed += s.av;
    const d = s.av;
    for (const x of sims) x.av -= d;
    out.push({ unitId: s.id, clock: state.clock + elapsed, exact: s.exact, preview: s.preview });
    s.av = s.repeat;
    s.exact = false;
    s.preview = false;
  }
  return out;
}

export { reachable, surfaceOf };

/** Advance to the next turn (exposed for tests). */
export function advanceForTest(state: MatchState): GameEvent[] {
  const events: GameEvent[] = [];
  advance(state, events);
  return events;
}

/**
 * A Turn in the older one-move-one-Command shape: move to `to`, then the Command,
 * ending with `facing` for a Wait, else the Facing the Command leaves.
 */
export function simpleTurn(state: MatchState, t: { unitId: number; to: Hex; facing: Dir; command: Command }): TurnAction {
  return { unitId: t.unitId, steps: draftSteps(state, t), facing: facingAfterCommand(state, t.unitId, t.to, t.command, t.facing) };
}
