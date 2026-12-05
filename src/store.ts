import { create } from 'zustand';
import {
  type Command,
  type Step,
  type Dir,
  type GameEvent,
  type Hex,
  type MapDef,
  type MatchState,
  type TurnAction,
  type SideId,
  type Unit,
  activeUnit,
  applyStep,
  endTurn,
  validateStep,
  abilityTargetHexes,
  createMatch,
  delayForAction,
  getUnit,
  hexEq,
  hexKey,
  kindOf,
  planAct,
  reachable,
  previewEffects,
  maxHpOf,
  isObstacle,
  formatClock,
  unitAt,
  neighbor,
  type Target,
  MASTERS,
  summonableKinds,
  TIME_LIMIT_HOURS,
  randomLoadout,
  randomSignature,
  hexDistance,
  targetAt,
  targetById,
  canSummonAt,
  activeBalance,
  applyTemporaryBalance,
  endTemporaryBalance,
  affectedUnits,
  clearShot,
  shotBlocker,
  targetedAbility,
  trajectoryOf,
  type ShotBlocker,
} from './rules';
import { chooseAction } from './ai/ai';
import { getLoadout, isPlayable } from './loadouts/library';
import { mapFor, randomMap, RANDOM_MAP_ID } from './maps/library';
import { animWallMs, planEndAnim, planStepAnim, type TurnAnim } from './anim';
import { ReplayCursor, loadReplay, newReplay, replayProblem, storeReplay, type Replay } from './replay/replay';

export type HpBarsMode = 'always' | 'damaged' | 'off';

/** Match Setup: map, and per Side a Master ('random' allowed) and who plays it. */
export interface MatchSetup {
  mapId: string;
  masters: [string, string];
  /** Loadout id per Side, or 'random' (LOADOUT_SIZE random Familiars). */
  loadouts: [string, string];
  ai: [boolean, boolean];
  /** AI strength per Side (used when that Side is AI). */
  aiLevels?: ['normal' | 'hard', 'normal' | 'hard'];
}

const SETUP_KEY = 'magica.setup';
function loadSetup(): MatchSetup {
  const d: MatchSetup = {
    mapId: RANDOM_MAP_ID,
    masters: ['regent', 'random'],
    loadouts: ['random', 'random'],
    ai: [false, true],
  };
  try {
    const saved = JSON.parse(localStorage.getItem(SETUP_KEY) ?? '{}');
    // setups saved before the rename keep their Masters under `summoners`
    if (!saved.masters && Array.isArray(saved.summoners)) saved.masters = saved.summoners;
    delete saved.summoners;
    // Test Matches and AI-built ('auto') Loadouts are gone
    delete saved.test;
    if (Array.isArray(saved.loadouts)) saved.loadouts = saved.loadouts.map((l: string) => (l === 'auto' ? 'random' : l));
    if (saved.mapId && saved.mapId !== RANDOM_MAP_ID && !mapFor(saved.mapId)) saved.mapId = RANDOM_MAP_ID;
    return { ...d, ...saved };
  } catch {
    return d;
  }
}

/** Resolve 'random' Master choices (uses the given random source). */
export function resolveMasters(choice: [string, string], rand: () => number = Math.random): [string, string] {
  // 'random', or a Master that no longer exists (an old saved setup): a random one
  const pick = (c: string) => (c !== 'random' && MASTERS.some((k) => k.id === c) ? c : MASTERS[Math.floor(rand() * MASTERS.length)].id);
  return [pick(choice[0]), pick(choice[1])];
}

/** Resolve a Loadout choice into its Familiars and Signature (a random Loadout gets a random one). */
export function resolveLoadout(choice: string, rand: () => number = Math.random): { familiars: string[]; signature: string } {
  const l = getLoadout(choice);
  if (l && isPlayable(l)) return { familiars: [...l.familiars], signature: l.signature! };
  // 'random', or a choice that can't be played: an old 'auto' or 'random18' or starter, a deleted or incomplete Loadout
  const familiars = randomLoadout(rand);
  return { familiars, signature: randomSignature(familiars, rand) };
}

/** Masters and Loadouts for a Match Setup ('random' resolved). */
export function resolveSetup(setup: Pick<MatchSetup, 'masters' | 'loadouts'>, rand: () => number = Math.random) {
  const masters = resolveMasters(setup.masters, rand);
  const l = [resolveLoadout(setup.loadouts[0], rand), resolveLoadout(setup.loadouts[1], rand)] as const;
  const rosters: [string[] | null, string[] | null] = [l[0].familiars, l[1].familiars];
  const signatures: [string | null, string | null] = [l[0].signature, l[1].signature];
  return { masters, rosters, signatures };
}

/**
 * UI phase for a person's turn. `turn`: clicking a hex moves there, or Acts on a red
 * (enemy) or green (ally) target; `summon`: choosing where the Familiar picked in the
 * Summon panel appears. The rules see each step, then End Turn.
 */
export type Phase =
  | { kind: 'idle' }
  | { kind: 'turn' }
  | { kind: 'summon'; summonKind: string };

/** The AI's thinking time before each of its turns. */
export type AiThink = 0 | 2000 | 4000;

/**
 * How a Replay plays on its own: Real time (each person's turn as long as it took, at
 * most REAL_TIME_CAP_MS; each AI turn `aiMs`), Fixed (`fixedMs` before every turn) or
 * No delay. Remembered in this browser.
 */
export interface ReplayPace {
  pace: 'real' | 'fixed' | 'none';
  fixedMs: number;
  aiMs: number;
}
export const PACE_DELAYS = [1000, 2000, 4000, 8000] as const;
/** The longest a person's turn is played in Real time. */
export const REAL_TIME_CAP_MS = 30000;
const PACE_KEY = 'magica.replayPace';
function loadPace(): ReplayPace {
  const d: ReplayPace = { pace: 'real', fixedMs: 2000, aiMs: 2000 };
  try {
    const p = JSON.parse(localStorage.getItem(PACE_KEY) ?? '{}');
    return { ...d, ...p };
  } catch {
    return d;
  }
}

/** How long before turn `index` of a Replay when it plays on its own at `pace` (before speed). */
export function paceDelay(r: Replay, index: number, pace: ReplayPace): number {
  if (pace.pace === 'none') return 0;
  const times = r.times && r.times.length === r.actions.length ? r.times : null;
  if (pace.pace === 'fixed' || !times) return pace.fixedMs;
  const t = times[index];
  return t === null || t === undefined ? pace.aiMs : Math.min(REAL_TIME_CAP_MS, t);
}
const AI_THINK_KEY = 'magica.aiThink';
const GRADES_KEY = 'magica.showGrades';
const UPKEEP_KEY = 'magica.dev.upkeep';
function loadAiThink(): AiThink {
  try {
    const v = Number(localStorage.getItem(AI_THINK_KEY));
    return v === 0 && localStorage.getItem(AI_THINK_KEY) !== null ? 0 : v === 4000 ? 4000 : 2000;
  } catch {
    return 2000;
  }
}
/** Upkeep on for new matches (a dev-tool testing setting; never online). */
export function upkeepSetting(): boolean {
  try {
    return localStorage.getItem(UPKEEP_KEY) === '1';
  } catch {
    return false;
  }
}
/** A random whole hour to start a match at. */
export function randomStartClock(rand: () => number = Math.random): number {
  return Math.floor(rand() * 24) * 60;
}

/** Watching a Replay. The live match is set aside until the Replay is left. */
export interface ReplayView {
  replay: Replay;
  cursor: ReplayCursor;
  /** Turns applied to the position shown. */
  index: number;
  playing: boolean;
  speed: 1 | 2 | 4;
  /** Why playback stopped early, if a turn could not be replayed. */
  error: string | null;
  /** The Play from here dialog is open. */
  takeover: boolean;
  live: { match: MatchState; recording: Recording | null; log: string[]; paused: boolean };
}

/** The live match's Replay while it is recorded, with the position it has reached. */
export type Recording = Replay & { head: MatchState };

export type Screen = 'game' | 'landing' | 'campaign' | 'editor' | 'dev' | 'loadouts' | 'replays' | 'online';

/** Things outside the store (sound) may want to react to. */
export type GameSignal =
  /** One step of a turn played (a move, an Act or a Summon; `command` wait for a move or End Turn). */
  | { type: 'turn'; before: MatchState; action: { unitId: number; command: Command }; anim: TurnAnim | null; events: GameEvent[] }
  | { type: 'deny' }
  | { type: 'newMatch' };

const signalListeners = new Set<(s: GameSignal) => void>();
export function onGameSignal(fn: (s: GameSignal) => void): () => void {
  signalListeners.add(fn);
  return () => signalListeners.delete(fn);
}
const signal = (s: GameSignal) => signalListeners.forEach((fn) => fn(s));

/** Other units whose ranges can be shown at once: one (right-clicking another switches to it). */
export const MAX_INSPECTED = 1;

interface Store {
  match: MatchState;
  /** Library id of the map new matches use. */
  mapId: string;
  /** Which screen is shown. */
  screen: Screen;
  /** The Match Setup dialog is open. */
  setupOpen: boolean;
  /** The in-match Loadouts view is open. */
  /** Last Match Setup (remembered between visits). */
  setup: MatchSetup;
  phase: Phase;
  hoverHex: Hex | null;
  hoverUnitId: number | null;
  /** Familiar kind hovered in the Summon panel. */
  hoverSummon: string | null;
  /** The position the active Unit's turn started from. */
  turnBase: MatchState;
  /** Steps of the active Unit's turn taken so far. */
  turnSteps: Step[];
  /** Bumped whenever the position jumps (a new match, a Replay seek): the clock shows the new time at once. */
  jumps: number;
  /** When a person's turn here began (and how long it has been Paused since), to record how long it took. */
  turnClock: { start: number; paused: number; pausedAt: number | null } | null;
  /** A turn is being played out step by step (the AI's, the other player's, a Replay's). */
  busy: boolean;
  /** The AI's thinking time before each step. */
  aiThink: AiThink;
  setAiThink: (ms: AiThink) => void;
  /** Other units whose ranges are toggled on (oldest first). Cleared when a turn ends. */
  inspected: number[];
  /** Floating HP bars: on every unit, only on damaged ones (default), or none. AV bars show unless off. */
  hpBars: HpBarsMode;
  /** Show each AI Side's Plan (Posture, Front, Needs, Reserve) under its name. */
  showPlans: boolean;
  /** Show each Familiar's Grade badge by its sprite (remembered in this browser). */
  showGrades: boolean;
  setShowGrades: (on: boolean) => void;
  log: string[];
  aiThinking: boolean;
  /** The turn animation currently playing; `match` updates when it ends. */
  anim: TurnAnim | null;
  /** Play turn animations (off in tests). */
  animate: boolean;
  /** Bumped on every applied turn; used to animate. */
  version: number;

  /** Rematch: the current match again from its start. */
  newMatch: () => void;
  /** New Random: you against a Normal AI on a Random Map, the AI's Master and Loadout random. */
  newRandom: () => void;
  /** Start a match on a map (e.g. from the editor). */
  startMatch: (map: MapDef, mapId?: string, setup?: Partial<MatchSetup>) => void;
  setMapId: (id: string) => void;
  setScreen: (s: Screen) => void;
  setSetupOpen: (open: boolean) => void;
  /** Start a match from a Match Setup (and remember it). */
  startFromSetup: (setup: MatchSetup) => void;
  setHoverHex: (h: Hex | null) => void;
  setHoverUnit: (id: number | null) => void;
  setHoverSummon: (k: string | null) => void;
  clickHex: (h: Hex) => void;
  rightClick: () => void;
  /** Take back the last move (or leave choosing a summon hex). */
  undo: () => void;
  /** End the person's turn (the END TURN button, Space). */
  endTurn: () => void;
  /** Pick a Familiar in the Summon panel (again: put it back). */
  pickSummon: (kind: string) => void;
  /** Turn the active Unit to `dir` before End Turn (free). */
  setFacing: (dir: Dir) => void;
  /** Turn the active Unit one step clockwise (1) or anticlockwise (-1). */
  rotateFacing: (by: 1 | -1) => void;
  setHpBars: (mode: HpBarsMode) => void;
  setShowPlans: (on: boolean) => void;
  setAi: (side: 0 | 1, ai: boolean) => void;
  tickAi: () => void;

  /** The match is Paused: no turn starts and no Command can be given. */
  paused: boolean;
  togglePause: () => void;
  /** The live match's Replay, recorded as it is played. */
  recording: Recording | null;
  replay: ReplayView | null;
  /** Watch a stored Replay (from the start). */
  openReplay: (id: string) => boolean;
  exitReplay: () => void;
  replaySeek: (index: number) => void;
  /** One turn on, animated (forward), or back (at once). */
  replayStep: (delta: 1 | -1) => void;
  /** Jump to the position one turn on or back, without animating. */
  replayJump: (delta: 1 | -1) => void;
  /** How a Replay plays on its own. */
  replayPace: ReplayPace;
  setReplayPace: (p: Partial<ReplayPace>) => void;
  replayTogglePlay: () => void;
  replaySetSpeed: (speed: 1 | 2 | 4) => void;
  setTakeoverOpen: (open: boolean) => void;
  /** Continue the Replay's current position as a live match. */
  playFromHere: (ai: [boolean, boolean]) => void;
  tickReplay: () => void;

  /** Play a ready-made position (a Lesson): no Replay is kept while the Tutorial runs. */
  loadLesson: (match: MatchState, label: string) => void;
  /** Play a ready-made starting position (a Campaign Battle), keeping its Replay. */
  playPosition: (match: MatchState, label: string) => void;
  /** Carry on an unfinished match from its Replay (a Battle after a reload); false when it can't be rebuilt. */
  resumeReplay: (id: string) => boolean;
  /** The Landing Screen, with an AI-against-AI match playing behind it. */
  openLanding: () => void;
  /** Online: start the match both players set up (no AI). */
  startOnlineMatch: (match: MatchState, label: string) => void;
  /** Online: the other player's turn, and how long it took them. */
  playRemote: (action: TurnAction, ms?: number) => void;
  /** Online: jump to a position rebuilt from the turns (a rejoin, or an overriding Timeout). */
  loadOnlinePosition: (state: MatchState, start: MatchState, actions: TurnAction[], times?: number[]) => void;
  /** Online: a Resign or Abandon ends the match with this winner. */
  endOnlineMatch: (winner: SideId | 'draw') => void;
}

/** An Online Match in progress (set by src/online/session.ts): this player's Side and the session's hooks. */
export interface OnlineHooks {
  side: SideId;
  /** This player ended a turn (called before it is applied). */
  onLocalTurn: (action: TurnAction) => void;
  /** Pause / resume pressed. */
  onPause: () => void;
  /** Whether this player may give Commands now (not during the Planning Phase or a Pause). */
  canAct: () => boolean;
}
let online: OnlineHooks | null = null;

/** Something a person tries on their turn, as the Tutorial sees it. */
export type Attempt =
  | { type: 'move'; to: Hex }
  | { type: 'act'; target: Hex }
  | { type: 'summon'; kind: string; dir: Dir }
  | { type: 'pick'; kind: string }
  | { type: 'end' }
  | { type: 'undo' };

/** A Lesson in progress (set by src/tutorial): what the person may do, and the enemy's turns. */
export interface TutorialHooks {
  /** Whether the person may do this now. */
  allow: (a: Attempt) => boolean;
  /** The person did it (once its animation has played). */
  did: (a: Attempt) => void;
  /** The enemy may take its turn now (it waits while the Coach is still talking). */
  enemyMayPlay: () => boolean;
  /** The enemy's turn: scripted, or the AI's choice. */
  enemyTurn: (m: MatchState) => TurnAction;
}
let tutorial: TutorialHooks | null = null;
export function setTutorialHooks(h: TutorialHooks | null) {
  tutorial = h;
}
export function setOnlineHooks(h: OnlineHooks | null) {
  online = h;
}
export const onlineSide = (): SideId | null => online?.side ?? null;
/** While an Online Match is being set up, the local match underneath stands still (no AI turns). */
let localSuspended = false;
export function setLocalSuspended(on: boolean) {
  localSuspended = on;
}

function phaseFor(match: MatchState): Phase {
  const u = activeUnit(match);
  if (!u || match.winner !== null || match.sides[u.side].ai) return { kind: 'idle' };
  // online: the other player's Units are moved by the other player
  if (online && u.side !== online.side) return { kind: 'idle' };
  return { kind: 'turn' };
}

/** Whether a person at this screen plays the active Unit now. */
function peoplesTurn(match: MatchState): boolean {
  return phaseFor(match).kind !== 'idle';
}

function describe(match: MatchState, e: GameEvent): string | null {
  const name = (id: number) => {
    const u = match.units.find((x) => x.id === id);
    if (u) return `${u.side === 0 ? 'Green' : 'Red'} ${kindOf(u).name}`;
    const o = match.obstacles.find((x) => x.id === id);
    return o ? `Obstacle (DEF ${o.def})` : `#${id}`;
  };
  switch (e.type) {
    case 'damage':
      return `${name(e.source)} → ${name(e.unitId)}: ${e.amount} dmg`;
    case 'heal':
      return `${name(e.unitId)} healed ${e.amount}${e.source === 'stone' ? ' (stone)' : ''}`;
    case 'empower':
      return `${name(e.source)} empowered ${name(e.unitId)}: +${e.amount} ATK and MAG until its next hit or Heal`;
    case 'summon':
      return `${name(e.by)} summoned ${kindOf(e).name}`;
    case 'capture':
      return `${e.side === 0 ? 'Green' : 'Red'} captured a Magic Stone`;
    case 'water':
      return `Water Level is now ${e.level}`;
    case 'hex':
      return `${name(e.source)} hexed ${name(e.unitId)}: −${e.amount} MDF until ${formatClock(e.until)}`;
    case 'entangle':
      return `${name(e.source)} entangled ${name(e.unitId)}: it can't move on its next turn`;
    case 'hexEnd':
      return `${name(e.unitId)}'s Hex wore off`;
    case 'stranded':
      return `${name(e.unitId)} is Stranded`;
    case 'death':
      return match.obstacles.some((o) => o.id === e.unitId) ? `${name(e.unitId)} broke` : `${name(e.unitId)} fell`;
    case 'win':
      return `${e.side === 0 ? 'Green' : 'Red'} wins!`;
    case 'timeUp':
      return `Time Limit: Stones ${e.stones[0]}–${e.stones[1]}, HP ${e.hp[0]}–${e.hp[1]}${e.result === 'draw' ? ' — a draw' : ''}`;
    case 'mana':
      return e.side === 0 ? `${formatClock(e.clock)} mana: Green ${e.amount >= 0 ? '+' : ''}${e.amount}` : null;
    default:
      return null;
  }
}

export const useGame = create<Store>((set, get) => {
  const nameView = (before: MatchState, after: MatchState): MatchState => ({ ...after, units: [...before.units, ...after.units], obstacles: [...before.obstacles, ...after.obstacles] });
  const describeAll = (before: MatchState, after: MatchState, events: GameEvent[]) =>
    events.map((e) => describe(nameView(before, after), e)).filter(Boolean) as string[];
  /** Who is AI may have changed while a step animated: keep the current choice. */
  const keepAi = (st: MatchState): MatchState => ({ ...st, sides: st.sides.map((sd, i) => ({ ...sd, ai: get().match.sides[i].ai })) as MatchState['sides'] });
  /** Play an animation (if any), then `finish`; a newer animation or position cancels it. */
  const animate = (anim: TurnAnim | null, finish: () => void) => {
    if (!anim || anim.duration <= 0) return finish();
    set({ anim, phase: { kind: 'idle' } });
    setTimeout(() => {
      if (get().anim === anim) finish();
    }, animWallMs(anim));
  };
  /** Reset the turn bookkeeping to a position (a new turn, a new match, a jump). */
  const turnReset = (m: MatchState, jump = true) => ({
    // a new position from nowhere (not a turn played to its end): the clock jumps rather than runs
    ...(jump ? { jumps: (get()?.jumps ?? 0) + 1 } : {}),
    turnBase: m,
    turnSteps: [] as Step[],
    // a person's turn here starts its clock (the AI's and the other player's don't)
    turnClock: phaseFor(m).kind !== 'idle' ? { start: performance.now(), paused: 0, pausedAt: null } : null,
  });
  /** How long the person's turn here has taken, Pauses left out (null when no person here plays it). */
  const turnMs = (): number | null => {
    const c = get().turnClock;
    if (!c) return null;
    const now = performance.now();
    return Math.round(now - c.start - c.paused - (c.pausedAt !== null ? now - c.pausedAt : 0));
  };

  /** Play one step of the active Unit's turn on the live match. Returns false if it isn't legal. */
  const playStep = (step: Step, rate = 1, done?: () => void): boolean => {
    const before = get().match;
    const err = validateStep(before, step);
    if (err) {
      const watching = get().replay;
      if (watching) {
        watching.cursor.breakAt(watching.index, err);
        set({ replay: { ...watching, playing: false, error: watching.cursor.errorText() }, busy: false });
      } else set((s) => ({ log: [`Illegal: ${err}`, ...s.log].slice(0, 40) }));
      return false;
    }
    const unitId = before.activeUnitId!;
    const { state, events } = applyStep(before, step);
    const lines = describeAll(before, state, events);
    const anim = get().animate ? { ...planStepAnim(before, step, performance.now()), rate } : null;
    signal({ type: 'turn', before, action: { unitId, command: step.type === 'move' ? { type: 'wait' } : step }, anim: anim && anim.duration > 0 ? anim : null, events });
    const base = get().turnBase;
    animate(anim, () => {
      if (get().turnBase !== base) return; // the match moved on meanwhile
      const next = keepAi(state);
      const turnSteps = [...get().turnSteps, step];
      set((s) => ({
        match: next,
        anim: null,
        // an Act or Summon ends the turn: nothing more to do on it
        phase: step.type === 'move' ? phaseFor(next) : { kind: 'idle' },
        turnSteps,
        log: [...lines.reverse(), ...s.log].slice(0, 40),
        version: s.version + 1,
      }));
      // a step that ends the match (a Master fell): the turn never reaches End Turn
      if (next.winner !== null && !get().replay) record(base, { unitId, steps: turnSteps, facing: getUnit(next, unitId)?.facing ?? 0 }, next, turnMs());
      if (next.winner !== null && get().replay) set((s) => ({ replay: s.replay && { ...s.replay, index: s.replay.index + 1 } }));
      done?.();
    });
    return true;
  };

  /** End the active Unit's turn facing `facing` (Capture, the next turn's start), animated. */
  const playEnd = (facing: Dir, rate = 1, done?: () => void, ms?: number) => {
    const before = get().match;
    const unitId = before.activeUnitId!;
    const action: TurnAction = { unitId, steps: get().turnSteps, facing };
    const { state, events } = endTurn(before, facing);
    const base = get().turnBase;
    if (!get().replay) record(base, action, state, ms ?? turnMs());
    const lines = describeAll(before, state, events);
    const anim = get().animate ? { ...planEndAnim(before, facing, performance.now(), { events, after: state }), rate } : null;
    signal({ type: 'turn', before, action: { unitId, command: { type: 'wait' } }, anim: anim && anim.duration > 0 ? anim : null, events });
    animate(anim, () => {
      if (get().turnBase !== base) return;
      const next = keepAi(state);
      set((s) => {
        const r = s.replay;
        return {
          ...(r ? { replay: { ...r, index: r.index + 1 } } : { recording: s.recording && s.recording.head === state ? ({ ...s.recording, head: next } as Recording) : s.recording }),
          match: next,
          anim: null,
          phase: phaseFor(next),
          hoverSummon: null,
          inspected: [],
          ...turnReset(next, false),
          log: [...lines.reverse(), ...s.log].slice(0, 40),
          version: s.version + 1,
        };
      });
      done?.();
    });
  };

  /**
   * Play a whole turn (the AI's, the other player's, a Replay's): the steps not yet
   * shown, then End Turn; `think` ms before the first of them only. `ms`: how long the
   * turn took its player (recorded). `done` runs when it is over.
   */
  const playTurn = (action: TurnAction, opts: { rate?: number; think?: number; ai?: boolean; ms?: number; done?: () => void } = {}) => {
    const base = get().turnBase;
    const rate = opts.rate ?? 1;
    const rest = action.steps.slice(get().turnSteps.length);
    set({ busy: true });
    const finish = () => {
      set({ busy: false });
      opts.done?.();
    };
    /** The AI's turn stops where it is once its Side is handed to a person: they play on from there. */
    const handedOver = () => opts.ai && !get().match.sides[getUnit(get().match, action.unitId).side].ai;
    const stop = () => {
      set({ busy: false, phase: phaseFor(get().match) });
      opts.done?.();
    };
    const next = (i: number) => {
      if (get().turnBase !== base || !!get().replay !== !!watching) return stop();
      if (get().paused && !watching) return setTimeout(() => next(i), 200);
      const m = get().match;
      if (m.winner !== null) return finish();
      if (handedOver()) return stop();
      const go = () => {
        if (get().turnBase !== base || !!get().replay !== !!watching || handedOver()) return stop();
        if (i >= rest.length) return playEnd(action.facing, rate, finish, opts.ms);
        if (!playStep(rest[i], rate, () => next(i + 1))) set({ busy: false });
      };
      // the AI thinks once, before the first thing it does
      if (opts.think && i === 0) setTimeout(go, opts.think);
      else go();
    };
    const watching = get().replay;
    next(0);
  };

  /** A person's step on their own turn. */
  const personStep = (step: Step) => {
    if (validateStep(get().match, step)) return signal({ type: 'deny' });
    if (tutorial && !tutorial.allow(step)) return signal({ type: 'deny' });
    const ms = turnMs();
    playStep(step, 1, () => {
      // an Act or Summon ends the turn there and then
      if (step.type === 'move' || get().match.winner !== null) return tutorial?.did(step);
      const u = activeUnit(get().match)!;
      const action: TurnAction = { unitId: u.id, steps: get().turnSteps, facing: u.facing };
      if (online) online.onLocalTurn(action);
      playEnd(u.facing, 1, () => tutorial?.did(step), ms ?? undefined);
    });
  };

  /** A person may act on the map now (their turn, nothing playing, not Paused or watching). */
  const canPlay = (): boolean => {
    const s = get();
    if (s.paused || s.replay || s.anim || s.busy || (online && !online.canAct())) return false;
    return peoplesTurn(s.match);
  };

  /** Add a turn to the live match's Replay (a fresh one if the match was replaced from outside). */
  const record = (before: MatchState, action: TurnAction, after: MatchState, ms: number | null) => {
    let rec = get().recording;
    if (!rec || rec.head !== before) rec = { ...newReplay(before, activeBalance()), head: before };
    // turn times line up with the turns (a Replay recorded without them gets none)
    const times = rec.times && rec.times.length === rec.actions.length ? [...rec.times, ms] : undefined;
    const next: Recording = { ...rec, actions: [...rec.actions, action], ...(times ? { times } : {}), winner: after.winner, updatedAt: Date.now(), head: after };
    persist(next);
    set({ recording: next });
  };
  const persist = (rec: Recording) => {
    // the Tutorial's Lessons, and the match behind the Landing Screen, keep no Replay
    if (tutorial || get().screen === 'landing') return;
    const { head: _head, ...replay } = rec;
    try {
      storeReplay(replay);
    } catch {
      /* storage unavailable */
    }
  };

  const toggleInspect = (id: number) =>
    set((s) => {
      if (s.inspected.includes(id)) return { inspected: s.inspected.filter((x) => x !== id) };
      const next = [...s.inspected, id];
      return { inspected: next.length > MAX_INSPECTED ? next.slice(next.length - MAX_INSPECTED) : next };
    });

  const initialSetup = loadSetup();
  // a map that no longer exists (Scaffold Ford, a deleted one): a random map instead
  const initial = createMatch(mapFor(initialSetup.mapId) ?? randomMap(), { ai: initialSetup.ai, seed: Date.now() & 0xffff, ...resolveSetup(initialSetup), startClock: randomStartClock(), upkeep: upkeepSetting() });

  return {
    match: initial,
    mapId: loadSetup().mapId,
    screen: 'game',
    setupOpen: false,
    setup: loadSetup(),
    phase: phaseFor(initial),
    hoverHex: null,
    hoverUnitId: null,
    hoverSummon: null,
    ...turnReset(initial),
    jumps: 0,
    busy: false,
    aiThink: loadAiThink(),
    setAiThink: (aiThink) => {
      try {
        localStorage.setItem(AI_THINK_KEY, String(aiThink));
      } catch {
        /* storage unavailable */
      }
      set({ aiThink });
    },
    inspected: [],
    hpBars: 'damaged',
    showPlans: false,
    showGrades: (() => {
      try {
        return localStorage.getItem(GRADES_KEY) !== '0';
      } catch {
        return true;
      }
    })(),
    setShowGrades: (showGrades) => {
      try {
        localStorage.setItem(GRADES_KEY, showGrades ? '1' : '0');
      } catch {
        /* storage unavailable */
      }
      set({ showGrades });
    },
    log: [`Match start — ${formatClock(initial.clock)}`],
    aiThinking: false,
    anim: null,
    animate: true,
    version: 0,
    paused: false,
    recording: null,
    replay: null,

    newMatch: () => {
      // Rematch: the live match's start again (the same map, Masters, Loadouts, Signatures and AI Sides)
      const s = get();
      const start: MatchState = s.replay ? (s.replay.live.recording?.initial ?? s.replay.replay.initial) : (s.recording?.initial ?? s.match);
      const live: MatchState = s.replay ? s.replay.live.match : s.match;
      const master = (side: SideId) => start.units.find((u: Unit) => u.side === side && kindOf(u).isMaster)!.kind;
      const m = createMatch(start.map, {
        ai: [live.sides[0].ai, live.sides[1].ai],
        aiLevels: [live.sides[0].aiLevel ?? 'normal', live.sides[1].aiLevel ?? 'normal'],
        seed: Date.now() & 0xffff,
        masters: [master(0), master(1)],
        rosters: [start.sides[0].roster ?? null, start.sides[1].roster ?? null],
        signatures: [start.sides[0].signature ?? null, start.sides[1].signature ?? null],
        // the same time of day, and the same Upkeep setting
        startClock: start.timeLimit - TIME_LIMIT_HOURS * 60,
        upkeep: !!start.upkeep,
      });
      if (s.replay) endTemporaryBalance();
      set({ match: m, ...turnReset(m), busy: false, recording: { ...newReplay(m, activeBalance()), head: m }, replay: null, paused: false, aiThinking: false, anim: null, inspected: [], phase: phaseFor(m), log: [`${m.map.name}: rematch — ${formatClock(m.clock)}`], version: get().version + 1 });
      signal({ type: 'newMatch' });
    },
    newRandom: () => {
      // you (Green, with your last Match Setup's Master and Loadout) against a Normal AI, all else random
      const last = get().setup;
      get().startMatch(randomMap(), RANDOM_MAP_ID, { masters: [last.masters[0], 'random'], loadouts: [last.loadouts[0], 'random'], ai: [false, true], aiLevels: ['normal', 'normal'] });
      set({ screen: 'game' });
    },
    startMatch: (map, mapId, setup) => {
      const last = get().setup;
      const ai = setup?.ai ?? (get().match.sides.map((s) => s.ai) as [boolean, boolean]);
      const { masters, rosters, signatures } = resolveSetup({ ...last, ...setup });
      const aiLevels = setup?.aiLevels ?? last.aiLevels ?? (['normal', 'normal'] as ['normal' | 'hard', 'normal' | 'hard']);
      const m = createMatch(map, { ai, seed: Date.now() & 0xffff, masters, rosters, signatures, aiLevels, startClock: randomStartClock(), upkeep: upkeepSetting() });
      if (mapId) set({ mapId });
      if (get().replay) endTemporaryBalance();
      set({ match: m, ...turnReset(m), busy: false, recording: { ...newReplay(m, activeBalance()), head: m }, replay: null, paused: false, aiThinking: false, anim: null, inspected: [], phase: phaseFor(m), log: [`${map.name}: match start — ${formatClock(m.clock)}`], version: get().version + 1 });
      signal({ type: 'newMatch' });
    },
    setHoverHex: (h) => {
      const cur = get().hoverHex;
      if ((cur === null && h === null) || (cur && h && hexEq(cur, h))) return;
      set({ hoverHex: h });
    },
    setHoverUnit: (id) => get().hoverUnitId !== id && set({ hoverUnitId: id }),
    setHoverSummon: (k) => get().hoverSummon !== k && set({ hoverSummon: k }),

    clickHex: (h) => {
      if (!canPlay()) return;
      const { match, phase } = get();
      const u = activeUnit(match)!;
      if (phase.kind === 'summon') {
        // pick by direction: the valid adjacent hex closest in angle to the click
        const dir = summonDirToward(match, u.id, u.pos, phase.summonKind, h);
        if (dir === null) return signal({ type: 'deny' });
        set({ phase: { kind: 'turn' } });
        return personStep({ type: 'summon', kind: phase.summonKind, dir });
      }
      // a red or green hex: Act on it
      const aim = actTargets(match).get(hexKey(h));
      if (aim) return personStep({ type: 'act', target: aim.aim });
      if (hexEq(h, u.pos)) return;
      if (moveHighlights(match).move.some((x) => hexEq(x, h))) return personStep({ type: 'move', to: h });
      // anywhere else: turn to face that way (free)
      get().setFacing(closestFacing(u.pos, h));
    },

    rightClick: () => {
      // showing another unit's ranges
      const { match, hoverUnitId, hoverHex } = get();
      const o = (hoverUnitId !== null ? match.units.find((x) => x.id === hoverUnitId) : undefined) ?? (hoverHex ? unitAt(match, hoverHex) : undefined);
      if (o && o.id !== match.activeUnitId) return toggleInspect(o.id);
      get().undo();
    },

    undo: () => {
      const s = get();
      if (s.phase.kind === 'summon') return set({ phase: { kind: 'turn' }, hoverSummon: null });
      if (!canPlay() || !s.turnSteps.length) return;
      if (tutorial && !tutorial.allow({ type: 'undo' })) return signal({ type: 'deny' });
      // back to where the turn started (its only step can be the move)
      set({ match: s.turnBase, turnSteps: [], phase: phaseFor(s.turnBase), version: s.version + 1 });
      tutorial?.did({ type: 'undo' });
    },

    endTurn: () => {
      if (!canPlay()) return;
      const s = get();
      const u = activeUnit(s.match)!;
      const action: TurnAction = { unitId: u.id, steps: s.turnSteps, facing: u.facing };
      if (tutorial && !tutorial.allow({ type: 'end' })) return signal({ type: 'deny' });
      if (online) online.onLocalTurn(action);
      set({ phase: { kind: 'idle' } });
      playEnd(u.facing, 1, () => tutorial?.did({ type: 'end' }));
    },

    pickSummon: (kind) => {
      if (!canPlay()) return;
      const { match, phase } = get();
      if (phase.kind === 'summon' && phase.summonKind === kind) return set({ phase: { kind: 'turn' } });
      if (!summonOptions(match).some((o) => o.kind.id === kind && o.ok)) return signal({ type: 'deny' });
      if (tutorial && !tutorial.allow({ type: 'pick', kind })) return signal({ type: 'deny' });
      set({ phase: { kind: 'summon', summonKind: kind } });
      tutorial?.did({ type: 'pick', kind });
    },

    setFacing: (dir) => {
      if (!canPlay()) return;
      const m = get().match;
      const u = activeUnit(m)!;
      if (u.facing === dir) return;
      set({ match: { ...m, units: m.units.map((x) => (x.id === u.id ? { ...x, facing: dir } : x)) }, version: get().version + 1 });
    },
    rotateFacing: (by) => {
      const u = activeUnit(get().match);
      if (u) get().setFacing((((u.facing + by) % 6) + 6) % 6 as Dir);
    },

    setMapId: (mapId) => set({ mapId }),
    setSetupOpen: (setupOpen) => set({ setupOpen }),
    startFromSetup: (setup) => {
      try {
        localStorage.setItem(SETUP_KEY, JSON.stringify(setup));
      } catch {
        /* storage unavailable */
      }
      const map = mapFor(setup.mapId) ?? get().match.map;
      set({ setup, setupOpen: false, screen: 'game' });
      get().startMatch(map, setup.mapId, setup);
    },
    setScreen: (screen) => {
      if (screen !== 'game' && get().replay) get().exitReplay();
      set({ screen, hoverHex: null, hoverUnitId: null });
    },
    setHpBars: (hpBars) => set({ hpBars }),
    setShowPlans: (showPlans) => set({ showPlans }),
    setAi: (side, ai) => {
      if (get().replay) return;
      const m = get().match;
      const sides = [...m.sides] as MatchState['sides'];
      sides[side] = { ...sides[side], ai };
      const match = { ...m, sides };
      const rec = get().recording;
      set({ match, phase: get().paused ? get().phase : phaseFor(match), recording: rec && rec.head === m ? { ...rec, head: match } : rec });
    },

    tickAi: () => {
      const { match, aiThinking, anim, paused, replay, busy } = get();
      const u = activeUnit(match);
      if (localSuspended || paused || replay || aiThinking || busy || anim || !u || match.winner !== null || !match.sides[u.side].ai) return;
      // in a Lesson the enemy waits for the Coach
      if (tutorial && !tutorial.enemyMayPlay()) return;
      set({ aiThinking: true });
      setTimeout(() => {
        const m = get().match;
        if (m !== match || get().anim || get().paused || get().replay) return set({ aiThinking: false });
        const action = tutorial ? tutorial.enemyTurn(m) : chooseAction(m);
        const think = get().aiThink;
        // the thinking time comes before every move and Command; with none, a short beat first
        playTurn(action, { think: think || undefined, ai: true, done: () => set({ aiThinking: false }) });
      }, get().aiThink ? 0 : 450);
    },

    loadLesson: (match, label) => {
      if (get().replay) get().exitReplay();
      set({ match, ...turnReset(match), busy: false, recording: null, paused: false, aiThinking: false, anim: null, inspected: [], phase: phaseFor(match), log: [label], screen: 'game', hoverSummon: null, version: get().version + 1 });
      signal({ type: 'newMatch' });
    },
    playPosition: (match, label) => {
      if (get().replay) get().exitReplay();
      set({ match, ...turnReset(match), busy: false, recording: { ...newReplay(match, activeBalance()), head: match }, paused: false, aiThinking: false, anim: null, inspected: [], phase: phaseFor(match), log: [`${label} — ${formatClock(match.clock)}`], screen: 'game', hoverSummon: null, version: get().version + 1 });
      signal({ type: 'newMatch' });
    },
    resumeReplay: (id) => {
      const r = loadReplay(id);
      if (!r || r.winner !== null || replayProblem(r)) return false;
      const pos = new ReplayCursor(r).at(r.actions.length);
      if (pos.error) return false;
      if (get().replay) get().exitReplay();
      const match = pos.state;
      set({ match, ...turnReset(match), busy: false, recording: { ...r, head: match }, paused: false, aiThinking: false, anim: null, inspected: [], phase: phaseFor(match), log: [`${match.map.name}: carrying on — ${formatClock(match.clock)}`], screen: 'game', hoverSummon: null, version: get().version + 1 });
      signal({ type: 'newMatch' });
      return true;
    },
    openLanding: () => {
      if (get().replay) get().exitReplay();
      set({ screen: 'landing', setupOpen: false });
      // a fresh AI-against-AI match plays behind it (it keeps no Replay)
      get().startMatch(randomMap(), undefined, { masters: ['random', 'random'], loadouts: ['random', 'random'], ai: [true, true], aiLevels: ['normal', 'normal'] });
    },
    startOnlineMatch: (match, label) => {
      if (get().replay) get().exitReplay();
      set({ match, ...turnReset(match), busy: false, recording: { ...newReplay(match, activeBalance()), head: match }, paused: false, aiThinking: false, anim: null, inspected: [], phase: phaseFor(match), log: [`${label}: ${match.map.name} — ${formatClock(match.clock)}`], screen: 'game', version: get().version + 1 });
      signal({ type: 'newMatch' });
    },
    playRemote: (action, ms) => playTurn(action, { ms }),
    loadOnlinePosition: (state, start, actions, times) => {
      const rec: Recording = { ...newReplay(start, activeBalance()), actions, times: times && times.length === actions.length ? times : undefined, winner: state.winner, head: state };
      persist(rec);
      set({ match: state, ...turnReset(state), busy: false, recording: rec, anim: null, inspected: [], phase: phaseFor(state), version: get().version + 1 });
    },
    endOnlineMatch: (winner) => {
      const match = { ...get().match, winner };
      const rec = get().recording;
      set({ match, anim: null, busy: false, phase: { kind: 'idle' }, recording: rec && { ...rec, winner, head: match }, version: get().version + 1 });
    },

    togglePause: () => {
      if (get().replay) return get().replayTogglePlay();
      if (online) return online.onPause();
      const paused = !get().paused;
      // a person's turn keeps its place; it just can't be confirmed while Paused (nor is its time counted)
      const c = get().turnClock;
      const now = performance.now();
      const turnClock = c && (paused ? { ...c, pausedAt: now } : { ...c, paused: c.paused + (c.pausedAt !== null ? now - c.pausedAt : 0), pausedAt: null });
      set({ paused, turnClock });
    },

    openReplay: (id) => {
      const replay = loadReplay(id);
      if (!replay || replayProblem(replay)) return false;
      const cur = get().replay;
      const live = cur ? cur.live : { match: get().match, recording: get().recording, log: get().log, paused: get().paused };
      applyTemporaryBalance(replay.balance);
      const cursor = new ReplayCursor(replay);
      const pos = cursor.at(0);
      set({
        screen: 'game',
        replay: { replay, cursor, index: 0, playing: false, speed: 1, error: pos.error, takeover: false, live },
        match: pos.state,
        ...turnReset(pos.state),
        busy: false,
        anim: null,
        aiThinking: false,
        phase: { kind: 'idle' },
        inspected: [],
        log: [`Replay: ${replay.initial.map.name} — ${replay.actions.length} turns`],
        version: get().version + 1,
      });
      return true;
    },

    exitReplay: () => {
      const r = get().replay;
      if (!r) return;
      endTemporaryBalance();
      const { match, recording, log, paused } = r.live;
      set({ replay: null, match, ...turnReset(match), busy: false, recording, log, paused, anim: null, aiThinking: false, inspected: [], phase: phaseFor(match), version: get().version + 1 });
    },

    replaySeek: (index) => {
      const r = get().replay;
      if (!r) return;
      const pos = r.cursor.at(index);
      set({
        replay: { ...r, index: pos.index, error: pos.error ?? r.error, playing: pos.error ? false : r.playing },
        match: pos.state,
        ...turnReset(pos.state),
        busy: false,
        anim: null,
        aiThinking: false,
        log: [`Turn ${pos.index} of ${r.replay.actions.length}`, ...get().log].slice(0, 40),
        version: get().version + 1,
      });
    },

    replayStep: (delta) => {
      const r = get().replay;
      if (!r) return;
      if (delta < 0) return set({ replay: { ...r, playing: false } }), get().replaySeek(r.index - 1);
      if (get().anim) get().replaySeek(r.index); // finish the current turn at once
      const cur = get().replay!;
      set({ replay: { ...cur, playing: false } });
      if (cur.index >= cur.cursor.playable) return;
      playTurn(cur.replay.actions[cur.index], { rate: cur.speed });
    },

    replayTogglePlay: () => {
      const r = get().replay;
      if (!r) return;
      const atEnd = r.index >= r.cursor.playable;
      if (!r.playing && atEnd && r.cursor.playable === r.replay.actions.length) get().replaySeek(0);
      const cur = get().replay!;
      set({ replay: { ...cur, playing: !r.playing && cur.index < cur.cursor.playable } });
    },

    replayJump: (delta) => {
      const r = get().replay;
      if (!r) return;
      set({ replay: { ...r, playing: false } });
      const to = Math.max(0, Math.min(r.cursor.playable, r.index + delta));
      if (to !== r.index || get().anim) get().replaySeek(to);
    },

    replayPace: loadPace(),
    setReplayPace: (p) => {
      const replayPace = { ...get().replayPace, ...p };
      try {
        localStorage.setItem(PACE_KEY, JSON.stringify(replayPace));
      } catch {
        /* storage unavailable */
      }
      set({ replayPace });
    },

    replaySetSpeed: (speed) => {
      const r = get().replay;
      if (r) set({ replay: { ...r, speed } });
    },

    setTakeoverOpen: (takeover) => {
      const r = get().replay;
      if (r) set({ replay: { ...r, takeover, playing: false } });
    },

    playFromHere: (ai) => {
      const r = get().replay;
      if (!r) return;
      if (get().anim) get().replaySeek(r.index);
      const pos = get().match;
      endTemporaryBalance();
      const match: MatchState = { ...pos, sides: pos.sides.map((sd, i) => ({ ...sd, ai: ai[i] })) as MatchState['sides'] };
      set({
        replay: null,
        match,
        ...turnReset(match),
        busy: false,
        recording: { ...newReplay(match, activeBalance()), head: match },
        paused: false,
        anim: null,
        aiThinking: false,
        inspected: [],
        phase: phaseFor(match),
        log: [`Playing from turn ${get().replay?.index ?? r.index} of the Replay`],
        version: get().version + 1,
      });
    },

    tickReplay: () => {
      const r = get().replay;
      if (!r || !r.playing || get().anim || get().aiThinking || get().busy) return;
      if (r.index >= r.cursor.playable) return set({ replay: { ...r, playing: false, error: r.cursor.errorText() ?? r.error } });
      set({ aiThinking: true });
      const match = get().match;
      setTimeout(() => {
        const cur = get().replay;
        set({ aiThinking: false });
        if (!cur || !cur.playing || get().match !== match || get().anim) return;
        playTurn(cur.replay.actions[cur.index], { rate: cur.speed });
      }, Math.max(60, paceDelay(r.replay, r.index, get().replayPace)) / r.speed);
    },
  };
});

// ---------- derived helpers used by the UI ----------

/** Per-position caches: the board recomputes these on every hover. */
function cached<T>(cache: WeakMap<MatchState, T>, match: MatchState, make: () => T): T {
  let v = cache.get(match);
  if (v === undefined) cache.set(match, (v = make()));
  return v;
}

/** A red or green hex the active Unit can Act on from where it stands: where it aims, and whether it hurts or helps. */
export interface ActTarget {
  aim: Hex;
  kind: 'attack' | 'support';
}

const actCache = new WeakMap<MatchState, Map<string, ActTarget>>();
/**
 * The hexes the active Unit can Act on now, from where it stands (none once it has acted):
 * red for an enemy Unit or Obstacle it would deal at least 1 damage to (or a Debuff that would
 * change something), green for an ally a Heal would restore HP to or an Empower would help.
 * Area Abilities aim only at a Unit or Obstacle; a Burst lights the Unit's own hex.
 */
export function actTargets(match: MatchState): Map<string, ActTarget> {
  return cached(actCache, match, () => {
    const out = new Map<string, ActTarget>();
    const u = activeUnit(match);
    if (!u || match.winner !== null || match.turn?.acted) return out;
    const ab = kindOf(u).ability;
    if (ab.kind === 'water') return out;
    if (u.stranded && !match.turn?.moved) return out;
    const aims: Hex[] = isBurstAbility(ab) ? [u.pos] : abilityTargetHexes(match, u, u.pos).filter((h) => !!targetAt(match, h));
    for (const aim of aims) {
      if (validateStep(match, { type: 'act', target: aim })) continue;
      const effects = previewEffects(match, { unitId: u.id, to: u.pos, command: { type: 'act', target: aim } });
      const useful = usefulEffect(match, u, effects);
      if (!useful) continue;
      out.set(hexKey(aim), { aim, kind: useful });
    }
    return out;
  });
}

function isBurstAbility(ab: ReturnType<typeof kindOf>['ability']): boolean {
  return ab.kind === 'damage' && !!ab.burst;
}

/** Whether an Act's effects do something: 'attack' when an enemy (or Obstacle) is hurt or Debuffed, 'support' when an ally is helped. */
function usefulEffect(match: MatchState, u: Unit, effects: ReturnType<typeof previewEffects>): 'attack' | 'support' | null {
  for (const e of effects) {
    const t = e.obstacle ? undefined : match.units.find((x) => x.id === e.unitId);
    const enemy = e.obstacle || (t && t.side !== u.side);
    if (e.kind === 'damage' && enemy && e.amount >= 1) return 'attack';
    if ((e.kind === 'hex' || e.kind === 'entangle') && t && enemy && statusHelps(match, t, e)) return 'attack';
    if (e.kind === 'damage' && enemy && t && (e.hex || e.entangle) && statusHelps(match, t, e)) return 'attack';
    if (e.kind === 'heal' && t && t.side === u.side && e.amount >= 1) return 'support';
    if (e.kind === 'empower' && t && t.side === u.side && (t.empowered ?? 0) < e.amount) return 'support';
  }
  return null;
}

/** A Hex that would be larger or last longer, or an Entangle on a Unit not already Entangled. */
function statusHelps(match: MatchState, t: Unit, e: { hex?: { amount: number; minutes: number }; entangle?: boolean }): boolean {
  if (e.entangle && !t.entangled) return true;
  if (e.hex && (!t.hex || e.hex.amount > t.hex.amount || match.clock + e.hex.minutes > t.hex.until)) return true;
  return false;
}

/** The active Unit's Move Range (without its own hex); empty once it has moved. */
export interface MoveHighlights {
  move: Hex[];
}
const moveCache = new WeakMap<MatchState, MoveHighlights>();
export function moveHighlights(match: MatchState): MoveHighlights {
  return cached(moveCache, match, () => {
    const u = activeUnit(match);
    if (!u || match.winner !== null) return { move: [] };
    const move: Hex[] = [];
    // one Move a turn: none left once it has moved
    if (!match.turn?.moved) for (const n of reachable(match, u).values()) if (n.canEnd && !hexEq(n.hex, u.pos)) move.push(n.hex);
    return { move };
  });
}

/** Hovering a target the active Unit could Act on this turn: where from, with what result. */
export interface HoverPlan {
  target: Target;
  kind: 'attack' | 'support';
  /** Every hex it could Act from (where it stands included), with the Facing Bonus there and the result. */
  sources: { hex: Hex; bonus: number; amount: number }[];
  min: number;
  max: number;
}
const hoverCache = new WeakMap<MatchState, Map<number, HoverPlan | null>>();
/** The range of results the active Unit could get on `target` this turn, and the hexes it could get them from. */
export function hoverPlan(match: MatchState, target: Target): HoverPlan | null {
  const per = cached(hoverCache, match, () => new Map<number, HoverPlan | null>());
  if (per.has(target.id)) return per.get(target.id)!;
  const out = ((): HoverPlan | null => {
    const u = activeUnit(match);
    if (!u || target.id === u.id || match.winner !== null || match.turn?.acted) return null;
    const ab = kindOf(u).ability;
    if (ab.kind === 'water') return null;
    const hostile = ab.kind === 'damage' || ab.kind === 'hex' || ab.kind === 'entangle';
    const enemy = isObstacle(target) || target.side !== u.side;
    if (hostile !== enemy) return null;
    const plan = planAct(match, u, target);
    if (!plan) return null;
    const sources: HoverPlan['sources'] = [];
    let kind: 'attack' | 'support' | null = null;
    for (const h of plan.sources) {
      const aim = isBurstAbility(ab) ? h : target.pos;
      const effects = previewEffects(match, { unitId: u.id, to: h, command: { type: 'act', target: aim } });
      const e = effects.find((x) => x.unitId === target.id);
      if (!e) continue;
      const k = usefulEffect(match, u, [e]);
      if (!k) continue;
      kind = k;
      const bonus = e.kind === 'damage' ? (e.breakdown?.facing ?? 0) : 0;
      sources.push({ hex: h, bonus, amount: e.amount });
    }
    if (!kind || !sources.length) return null;
    const amounts = sources.map((x) => x.amount);
    return { target, kind, sources, min: Math.min(...amounts), max: Math.max(...amounts) };
  })();
  per.set(target.id, out);
  return out;
}

/** A Familiar in the Summon panel: whether the Master could Summon it now. */
export interface SummonOption {
  kind: ReturnType<typeof kindOf>;
  ok: boolean;
  /** Why not, if not. */
  why?: 'mana' | 'place' | 'done' | 'turn';
}
/** The Familiars the active Master could Summon now (all of its Loadout on the map's limit, each with whether it can). */
export function summonOptions(match: MatchState): SummonOption[] {
  const u = activeUnit(match);
  if (!u || !kindOf(u).isMaster || match.winner !== null) return [];
  const done = !!match.turn?.summoned || (u.stranded && !match.turn?.moved);
  return summonableKinds(match, u.side).map((k) => {
    if (done) return { kind: k, ok: false, why: 'done' as const };
    if (match.sides[u.side].mana < k.cost) return { kind: k, ok: false, why: 'mana' as const };
    if (!validSummonDirs(match, u.id, u.pos, k.id).length) return { kind: k, ok: false, why: 'place' as const };
    return { kind: k, ok: true };
  });
}

/** Directions around `to` where `kind` could be summoned (hex on map, free, standable, at most 1 Height up or down). */
export function validSummonDirs(match: MatchState, masterId: number, to: Hex, kind: string): Dir[] {
  const sk = kindOf(kind);
  return ([0, 1, 2, 3, 4, 5] as Dir[]).filter((d) => canSummonAt(match, sk, to, neighbor(to, d), masterId));
}

/**
 * True when `actor` could reach `target` from its Move Range but for a Clear
 * Angle (a Direct shot blocked) or Height (a range-1 Ability).
 */
export function blockedShot(match: MatchState, actor: Unit, target: Target): boolean {
  if (planAct(match, actor, target)) return false;
  return !!planAct(match, actor, target, true);
}

/** A Direct shot the player is pointing at that has no Clear Angle: from where, at what, and what's in the way. */
export interface BlockedShotView {
  from: Hex;
  target: Target;
  blocker: ShotBlocker | null;
}

/**
 * The blocked Direct shot under the cursor, if any: a target in range from where the active
 * Unit stands but with no Clear Angle, or one that no hex in its Move Range has a Clear Angle
 * on (shown from the hex the shot would be tried from).
 */
export function blockedShotView(s: Pick<Store, 'match' | 'phase' | 'hoverHex' | 'hoverUnitId'>): BlockedShotView | null {
  const { match, phase, hoverHex, hoverUnitId } = s;
  const u = activeUnit(match);
  if (!u || phase.kind !== 'turn' || match.turn?.acted) return null;
  const ab = targetedAbility(u);
  if (!ab || trajectoryOf(ab) !== 'direct' || (ab.kind === 'damage' && ab.burst)) return null;
  const t = (hoverUnitId !== null ? targetById(match, hoverUnitId) : undefined) ?? (hoverHex ? targetAt(match, hoverHex) : undefined);
  if (!t || t.id === u.id || actTargets(match).has(hexKey(t.pos)) || hoverPlan(match, t)) return null;
  const d = hexDistance(u.pos, t.pos);
  if (d <= ab.range && d > 1 && !clearShot(match, u.id, u.pos, t.pos) && affectedUnits(match, u, ab, t.pos).some((x) => x.id === t.id))
    return { from: u.pos, target: t, blocker: shotBlocker(match, u.id, u.pos, t.pos) };
  if (!blockedShot(match, u, t)) return null;
  const plan = planAct(match, u, t, true);
  if (!plan) return null;
  const view = { ...match, units: match.units.map((x) => (x.id === u.id ? { ...x, pos: plan.dest } : x)) };
  return { from: plan.dest, target: t, blocker: shotBlocker(view, u.id, plan.dest, plan.aim) };
}

/** How a blocked shot's reason reads: "No Clear Angle: Cinder is in the way". */
export function blockedShotText(match: MatchState, b: BlockedShotView): string {
  const why = b.blocker;
  if (!why) return 'No Clear Angle';
  if (why.kind === 'terrain') return 'No Clear Angle: high ground in the way';
  if (why.kind === 'obstacle') return 'No Clear Angle: an Obstacle in the way';
  const u = match.units.find((x) => x.id === why.id);
  return `No Clear Angle: ${u ? kindOf(u).name : 'a Unit'} in the way`;
}

/**
 * The valid summon direction closest in angle to `toward` (the hex under the
 * cursor), so any point roughly in that direction selects the hex. Null when
 * the cursor is on the Master's own hex or no direction is valid.
 */
export function summonDirToward(match: MatchState, masterId: number, to: Hex, kind: string, toward: Hex | null): Dir | null {
  if (!toward || hexEq(toward, to)) return null;
  const valid = validSummonDirs(match, masterId, to, kind);
  if (!valid.length) return null;
  const toXY = (h: Hex) => [Math.sqrt(3) * (h.q + h.r / 2), 1.5 * h.r];
  const [fx, fy] = toXY(to);
  const [tx, ty] = toXY(toward);
  const a = Math.atan2(ty - fy, tx - fx);
  let best: Dir | null = null;
  let bestDiff = Infinity;
  for (const d of valid) {
    let diff = Math.abs(a - (-Math.PI / 3) * d) % (2 * Math.PI);
    if (diff > Math.PI) diff = 2 * Math.PI - diff;
    if (diff < bestDiff - 1e-9) {
      bestDiff = diff;
      best = d;
    }
  }
  return best;
}

/** The hex direction whose on-screen angle is closest to the direction from `from` to `to`. */
export function closestFacing(from: Hex, to: Hex): Dir {
  const toXY = (h: Hex) => [Math.sqrt(3) * (h.q + h.r / 2), 1.5 * h.r];
  const [fx, fy] = toXY(from);
  const [tx, ty] = toXY(to);
  const a = Math.atan2(ty - fy, tx - fx);
  let best: Dir = 0;
  let bestDiff = Infinity;
  for (const d of [0, 1, 2, 3, 4, 5] as Dir[]) {
    // direction d points at -60°·d in this (y-down) frame
    const da = (-Math.PI / 3) * d;
    let diff = Math.abs(a - da) % (2 * Math.PI);
    if (diff > Math.PI) diff = 2 * Math.PI - diff;
    if (diff < bestDiff - 1e-9) {
      bestDiff = diff;
      best = d;
    }
  }
  return best;
}

/** The active Unit's Turn Delay if its Turn ended now, or after what the player is pointing at (a move, an Act, a Summon). */
export function previewDelay(s: Pick<Store, 'match' | 'phase' | 'hoverHex'>): number | undefined {
  const u = activeUnit(s.match);
  if (!u || s.match.winner !== null) return undefined;
  if (s.phase.kind === 'summon') return delayForAction(s.match, { unitId: u.id, to: u.pos, command: { type: 'summon', kind: s.phase.summonKind, dir: 0 } });
  const h = s.hoverHex;
  if (s.phase.kind === 'turn' && h) {
    if (actTargets(s.match).has(hexKey(h))) return delayForAction(s.match, { unitId: u.id, to: u.pos, command: { type: 'act', target: h } });
    if (!hexEq(h, u.pos) && reachable(s.match, u).get(hexKey(h))?.canEnd) return delayForAction(s.match, { unitId: u.id, to: h, command: { type: 'wait' } });
  }
  return delayForAction(s.match);
}

/** Whether the Unit's Ability could be used on someone from `to`. */
export function canActFrom(match: MatchState, unitId: number, to: Hex): boolean {
  const u = getUnit(match, unitId);
  return abilityTargetHexes(match, u, to).length > 0;
}

/** Full HP of a Unit or Obstacle. */
export const fullHp = (t: Target): number => maxHpOf(t);
