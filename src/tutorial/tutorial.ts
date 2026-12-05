// The Tutorial while it runs: which Lesson and Step the player is on, what they may do,
// the enemy's scripted turns, and the player's progress (kept in this browser).

import { create } from 'zustand';
import { type Dir, type Hex, hexEq, neighbor } from '../rules';
import { type Attempt, onGameSignal, setTutorialHooks, useGame } from '../store';
import { at, buildLesson, type Expect, LESSONS, passiveTurn, scriptedTurn } from './lessons';

const KEY = 'magica.tutorial';

interface Progress {
  /** The first visit is over: the Tutorial was finished or skipped. */
  seen: boolean;
  /** Lessons finished, by id. */
  done: string[];
}

function loadProgress(): Progress {
  try {
    const p = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (p && typeof p === 'object') return { seen: !!p.seen, done: Array.isArray(p.done) ? p.done.filter((x: unknown) => typeof x === 'string') : [] };
  } catch {
    /* storage unavailable */
  }
  return { seen: false, done: [] };
}

function saveProgress(p: Progress) {
  try {
    localStorage.setItem(KEY, JSON.stringify(p));
  } catch {
    /* storage unavailable */
  }
}

interface TutorialState {
  progress: Progress;
  /** The Lesson being played (index into LESSONS), or null. */
  lesson: number | null;
  step: number;
  /** Lessons run one after another (a first visit). */
  sequence: boolean;
  /** Units' ids by name in the current Lesson. */
  ids: Record<string, number>;
  /** The Lesson's goal is reached: the Lesson complete card shows. */
  complete: boolean;
  /** The Landing Screen's Lesson list is open. */
  listOpen: boolean;
  setListOpen: (open: boolean) => void;
  start: (lesson: number, sequence?: boolean) => void;
  restart: () => void;
  /** The Coach's Next button. */
  next: () => void;
  /** After the Lesson complete card: the next Lesson, or the Landing Screen. */
  proceed: () => void;
  /** Leave the Tutorial (Skip): the first visit is over. */
  skip: () => void;
  /** Back to the Landing Screen with the Lesson list open. */
  leave: () => void;
}

/** Turns of the enemy's script used so far, per Unit name. */
let used: Record<string, number> = {};
/** A Lesson's position is being loaded (its own new match). */
let loading = false;

// any other match started (New Random, a Rematch, Play Online...) leaves the Tutorial
onGameSignal((s) => {
  if (s.type !== 'newMatch' || loading || useTutorial.getState().lesson === null) return;
  setTutorialHooks(null);
  useTutorial.setState({ lesson: null, step: 0, complete: false, sequence: false });
});

export const useTutorial = create<TutorialState>((set, get) => ({
  progress: loadProgress(),
  lesson: null,
  step: 0,
  sequence: false,
  ids: {},
  complete: false,
  listOpen: false,
  setListOpen: (listOpen) => set({ listOpen }),
  start: (lesson, sequence = get().sequence) => {
    const l = LESSONS[lesson];
    const { match, ids } = buildLesson(l);
    used = {};
    set({ lesson, step: 0, ids, sequence, complete: false, listOpen: false });
    setTutorialHooks(hooks);
    loading = true;
    useGame.getState().loadLesson(match, `Tutorial: ${l.title}`);
    loading = false;
  },
  restart: () => {
    const { lesson } = get();
    if (lesson !== null) get().start(lesson);
  },
  next: () => {
    if (currentExpect()?.kind === 'next') advance();
  },
  proceed: () => {
    const { lesson, sequence } = get();
    if (lesson !== null && sequence && lesson + 1 < LESSONS.length) return get().start(lesson + 1, true);
    finishFirstVisit();
    end(false);
  },
  skip: () => {
    finishFirstVisit();
    end(false);
  },
  leave: () => end(true),
}));

function finishFirstVisit() {
  const p = useTutorial.getState().progress;
  if (p.seen) return;
  const progress = { ...p, seen: true };
  saveProgress(progress);
  useTutorial.setState({ progress });
}

/** Out of the Tutorial, to the Landing Screen. */
function end(listOpen: boolean) {
  setTutorialHooks(null);
  useTutorial.setState({ lesson: null, step: 0, complete: false, sequence: false, listOpen });
  useGame.getState().openLanding();
}

export function currentExpect(): Expect | null {
  const { lesson, step, complete } = useTutorial.getState();
  if (lesson === null || complete) return null;
  return LESSONS[lesson].steps[step]?.expect ?? null;
}

function advance() {
  const { lesson, step } = useTutorial.getState();
  if (lesson === null) return;
  const l = LESSONS[lesson];
  if (step + 1 < l.steps.length) {
    useTutorial.setState({ step: step + 1 });
    // a Step that lets the enemy play: wake the AI up
    setTimeout(() => useGame.getState().tickAi(), 0);
    return;
  }
  // the last Step done: the Lesson is complete
  const p = useTutorial.getState().progress;
  const progress = { ...p, done: p.done.includes(l.id) ? p.done : [...p.done, l.id] };
  saveProgress(progress);
  useTutorial.setState({ complete: true, progress });
}

/** Whether `a` is what the current Step asks for. */
function matches(e: Expect, a: Attempt): boolean {
  switch (e.kind) {
    case 'move':
      return a.type === 'move' && hexEq(a.to, at(e.to));
    case 'act':
      return a.type === 'act' && hexEq(a.target, at(e.target));
    case 'undo':
      return a.type === 'undo';
    case 'end':
      return a.type === 'end';
    case 'pick':
      return a.type === 'pick' && a.kind === e.summon;
    case 'summon': {
      if (a.type !== 'summon' || a.kind !== e.summon) return false;
      const m = useGame.getState().match;
      const u = m.units.find((x) => x.id === m.activeUnitId);
      return !!u && hexEq(neighbor(u.pos, a.dir as Dir), at(e.to));
    }
    default:
      return false;
  }
}

const hooks = {
  allow: (a: Attempt) => {
    const e = currentExpect();
    if (!e) return false;
    if (e.kind === 'goal') return true;
    // a picked Familiar can be put back while the summon Step waits for its hex
    if (e.kind === 'summon' && a.type === 'pick' && a.kind === e.summon) return true;
    if (e.kind === 'summon' && a.type === 'undo') return true;
    return matches(e, a);
  },
  did: (a: Attempt) => {
    const e = currentExpect();
    // a summon was checked against its hex when allowed; by now the turn has passed on
    const ok = e?.kind === 'summon' ? a.type === 'summon' && a.kind === e.summon : !!e && matches(e, a);
    if (e && e.kind !== 'goal' && ok) advance();
  },
  enemyMayPlay: () => {
    const e = currentExpect();
    return e?.kind === 'watch' || e?.kind === 'goal';
  },
  enemyTurn: (m: Parameters<typeof passiveTurn>[0]) => {
    const { lesson, ids } = useTutorial.getState();
    if (currentExpect()?.kind === 'goal' || lesson === null) return passiveTurn(m);
    return scriptedTurn(m, ids, used, LESSONS[lesson].enemy);
  },
};

// Steps that finish on their own: a watch once the player's Unit is up, a goal once reached
useGame.subscribe((g) => {
  const e = currentExpect();
  if (!e || g.anim || g.busy) return;
  if (e.kind === 'watch' && g.phase.kind === 'turn') advance();
  else if (e.kind === 'goal' && e.done(g.match, useTutorial.getState().ids)) advance();
});

/** Hexes the current Step points at. */
export function focusHexes(): Hex[] {
  const { lesson, step, ids } = useTutorial.getState();
  if (lesson === null) return [];
  const s = LESSONS[lesson].steps[step];
  if (!s) return [];
  const out: Hex[] = (s.focus ?? []).map(at);
  const e = s.expect;
  if (e.kind === 'move' || e.kind === 'summon') out.push(at(e.to));
  if (e.kind === 'act') out.push(at(e.target));
  const m = useGame.getState().match;
  for (const name of s.focusUnits ?? []) {
    const u = m.units.find((x) => x.id === ids[name]);
    if (u) out.push(u.pos);
  }
  return out;
}

/** Whether the Tutorial is running (a Lesson is loaded). */
export const tutorialActive = () => useTutorial.getState().lesson !== null;

/** Whether the current Step points at this part of the screen. */
export function useUiFocus(ui: import('./lessons').UiFocus): boolean {
  return useTutorial((s) => s.lesson !== null && !s.complete && LESSONS[s.lesson].steps[s.step]?.ui === ui);
}
