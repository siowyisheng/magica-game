// The Campaign while it is played: Battles won (and so the Collection), the army last
// taken into a Battle, and the Battle being fought. Kept in this browser.

import { create } from 'zustand';
import { kindOf, MASTERS } from '../rules';
import { onGameSignal, useGame } from '../store';
import { battleWon, type PlayerArmy, startBattle } from './battle';

export { battleWon };
import { BATTLES } from './battles';
import { campaignLoadoutProblems, campaignLoadoutSize, collectionOf, UNLOCKS } from './collection';

const KEY = 'magica.campaign';

export interface CampaignProgress {
  /** Battles won at least once, by index. */
  won: number[];
  /** The army last taken into a Battle: a Master id or 'random', and the Campaign Loadout. */
  master: string;
  picks: string[] | null;
  signature: string | null;
  /** The Battle being fought, and its Replay (to carry on after a reload). */
  active: { battle: number; replayId: string | null } | null;
}

const FRESH: CampaignProgress = { won: [], master: 'random', picks: null, signature: null, active: null };

function load(): CampaignProgress {
  try {
    const p = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (p && typeof p === 'object') {
      const won = Array.isArray(p.won) ? p.won.filter((x: unknown) => Number.isInteger(x) && (x as number) >= 0 && (x as number) < BATTLES.length) : [];
      return {
        won: [...new Set<number>(won)],
        master: typeof p.master === 'string' ? p.master : 'random',
        picks: Array.isArray(p.picks) ? p.picks.filter((x: unknown) => typeof x === 'string') : null,
        signature: typeof p.signature === 'string' ? p.signature : null,
        active: p.active && Number.isInteger(p.active.battle) ? { battle: p.active.battle, replayId: typeof p.active.replayId === 'string' ? p.active.replayId : null } : null,
      };
    }
  } catch {
    /* storage unavailable */
  }
  return { ...FRESH };
}

function save(p: CampaignProgress) {
  try {
    localStorage.setItem(KEY, JSON.stringify(p));
  } catch {
    /* storage unavailable */
  }
}

/** The next Battle to win: the first not yet won (all won: null). */
export function nextBattle(won: readonly number[]): number | null {
  for (let i = 0; i < BATTLES.length; i++) if (!won.includes(i)) return i;
  return null;
}

/** Whether a Battle can be played: it is won, or it is the next one. */
export const isOpen = (won: readonly number[], i: number) => won.includes(i) || nextBattle(won) === i;

/** The Campaign Loadout to offer: the last one, mended to fit the Collection as it is now. */
export function armyPicks(p: CampaignProgress): { picks: string[]; signature: string } {
  const collection = collectionOf(p.won);
  const size = campaignLoadoutSize(collection);
  let picks = (p.picks ?? []).filter((k) => collection.includes(k));
  if (collection.length <= size) picks = [...collection];
  else if (!p.picks) {
    // none chosen yet: the newest Familiars first
    for (const k of [...collection].reverse()) if (picks.length < size && !picks.includes(k)) picks.push(k);
  }
  picks = picks.slice(0, size);
  const signature = p.signature && picks.includes(p.signature) ? p.signature : picks[0];
  return { picks, signature };
}

interface CampaignState {
  progress: CampaignProgress;
  /** The Battle card open on the World Map. */
  selected: number | null;
  /** A Featured Familiar just unlocked: its card shows on the World Map. */
  unlocked: string | null;
  /** A Battle just won for the first time: the road on from it is drawn in. */
  justWon: number | null;
  collectionOpen: boolean;
  /** The Battle that just ended, while its result shows. */
  result: { battle: number; won: boolean } | null;
  open: () => void;
  select: (i: number | null) => void;
  setCollectionOpen: (open: boolean) => void;
  /** Keep the army chosen on a Battle card. */
  setArmy: (army: Partial<Pick<CampaignProgress, 'master' | 'picks' | 'signature'>>) => void;
  play: (i: number) => void;
  /** After a lost Battle: the same Battle with the same army. */
  retry: () => void;
  /** After a Battle: back to the World Map. */
  toMap: () => void;
  dismissUnlocked: () => void;
  reset: () => void;
}

/** A Battle is being started (its own new match). */
let starting = false;

export const useCampaign = create<CampaignState>((set, get) => {
  const update = (patch: Partial<CampaignProgress>) => {
    const progress = { ...get().progress, ...patch };
    save(progress);
    set({ progress });
  };
  return {
    progress: load(),
    selected: null,
    unlocked: null,
    justWon: null,
    collectionOpen: false,
    result: null,
    open: () => {
      set({ selected: null, collectionOpen: false, result: null });
      useGame.getState().setScreen('campaign');
    },
    select: (selected) => set({ selected }),
    setCollectionOpen: (collectionOpen) => set({ collectionOpen }),
    setArmy: (army) => update(army),
    play: (i) => {
      const p = get().progress;
      if (!isOpen(p.won, i)) return;
      const { picks, signature } = armyPicks(p);
      const collection = collectionOf(p.won);
      if (campaignLoadoutProblems(collection, picks, signature).length) return;
      const master = p.master === 'random' || !MASTERS.some((m) => m.id === p.master) ? MASTERS[Math.floor(Math.random() * MASTERS.length)].id : p.master;
      const army: PlayerArmy = { master, loadout: picks, signature };
      const match = startBattle(BATTLES[i], i, army);
      update({ picks, signature, active: { battle: i, replayId: null } });
      set({ selected: null, unlocked: null, justWon: null, result: null });
      starting = true;
      useGame.getState().playPosition(match, `Battle ${i + 1}: ${BATTLES[i].name}`);
      starting = false;
    },
    retry: () => {
      const r = get().result;
      if (r) get().play(r.battle);
    },
    toMap: () => {
      update({ active: null });
      get().open();
    },
    dismissUnlocked: () => set({ unlocked: null }),
    reset: () => {
      update({ ...FRESH });
      set({ selected: null, unlocked: null, justWon: null });
    },
  };
});

/** The Battle being fought, if the live match is one. */
export function activeBattle(): number | null {
  const a = useCampaign.getState().progress.active;
  return a ? a.battle : null;
}


// any other match started (New Random, a Rematch, the Tutorial...) leaves the Battle
onGameSignal((s) => {
  if (s.type !== 'newMatch' || starting) return;
  const c = useCampaign.getState();
  if (c.result) useCampaign.setState({ result: null });
  if (c.progress.active) {
    const progress = { ...c.progress, active: null };
    save(progress);
    useCampaign.setState({ progress });
  }
});

// the Battle's Replay (to carry on after a reload), and its end
useGame.subscribe((g, prev) => {
  const c = useCampaign.getState();
  const a = c.progress.active;
  if (!a) return;
  if (g.recording && g.recording.id !== a.replayId && g.recording.actions.length > 0) {
    const progress = { ...c.progress, active: { ...a, replayId: g.recording.id } };
    save(progress);
    useCampaign.setState({ progress });
  }
  if (g.match.winner !== null && prev.match.winner === null && !g.replay) {
    const p = useCampaign.getState().progress;
    const won = battleWon(g.match);
    const first = won && !p.won.includes(a.battle);
    const progress = { ...p, active: null, won: first ? [...p.won, a.battle] : p.won };
    save(progress);
    useCampaign.setState({ progress, result: { battle: a.battle, won }, ...(first ? { unlocked: UNLOCKS[a.battle], justWon: a.battle } : {}) });
  }
});

/** On a reload: carry on the Battle being fought, if its Replay can be rebuilt. */
export function resumeBattle(): boolean {
  const a = useCampaign.getState().progress.active;
  if (!a) return false;
  starting = true;
  const ok = !!a.replayId && useGame.getState().resumeReplay(a.replayId);
  starting = false;
  if (!ok) {
    const progress = { ...useCampaign.getState().progress, active: null };
    save(progress);
    useCampaign.setState({ progress });
  }
  return ok;
}

/** The Campaign's progress line: Battles won out of 30. */
export const campaignCount = (won: readonly number[]) => `${won.length}/${BATTLES.length}`;

/** A Familiar's name. */
export const familiarName = (k: string) => kindOf(k).name;
