// The Campaign's Collection: the Familiars a player starts with, and the one each Battle
// features (and gives on its first win). 10 to start plus 30 unlocks is all 40.

import { LOADOUT_SIZE } from '../rules';

/** Every Grade 1 and Grade 3 Familiar, and two of Grade 6: enough to spend Mana from the start. */
export const STARTING_COLLECTION: readonly string[] = ['imp', 'bubble', 'sprite', 'clod', 'salamander', 'kappa', 'hawk', 'sling', 'harpy', 'treant'];

/** Each Battle's Featured Familiar, in Battle order: roughly cheapest first, the Elements taking turns. */
export const UNLOCKS: readonly string[] = [
  // the meadows
  'hound', 'crab', 'bat', 'thorn', 'archer', 'beetle',
  // the sunken marsh
  'siren', 'monk', 'wisp', 'dryad', 'undine', 'muse',
  // the desert
  'newt', 'shark', 'golem', 'angel', 'turtle', 'priestess',
  // the frozen peaks
  'mammoth', 'wolf', 'giant', 'pyromancer', 'minotaur', 'griffin',
  // the burning fortress
  'hydra', 'wyrm', 'djinn', 'titan', 'kraken', 'drake',
];

/** The Collection of a player who has won every Battle before `battle` (the order they unlock in). */
export function collectionBefore(battle: number): string[] {
  return [...STARTING_COLLECTION, ...UNLOCKS.slice(0, battle)];
}

/** The Collection from the Battles won (each first win adds its Featured Familiar). */
export function collectionOf(won: readonly number[]): string[] {
  return [...STARTING_COLLECTION, ...UNLOCKS.filter((_, i) => won.includes(i))];
}

/** How many Familiars a Campaign Loadout holds with this Collection. */
export function campaignLoadoutSize(collection: readonly string[]): number {
  return Math.min(LOADOUT_SIZE, collection.length);
}

/** Problems with a Campaign Loadout (empty = it can be played). */
export function campaignLoadoutProblems(collection: readonly string[], picks: readonly string[], signature: string | null): string[] {
  const out: string[] = [];
  const size = campaignLoadoutSize(collection);
  if (picks.some((p) => !collection.includes(p))) out.push('it holds a Familiar not in your Collection');
  if (new Set(picks).size !== picks.length) out.push('it holds a Familiar twice');
  if (picks.length !== size) out.push(collection.length > LOADOUT_SIZE ? `choose exactly ${size} Familiars (${picks.length} chosen)` : `it must hold your whole Collection`);
  if (!signature || !picks.includes(signature)) out.push('choose a Signature');
  return out;
}
