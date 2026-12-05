// How winnable each Battle is: the AI plays the player's Side, with a random Master and
// the Collection a player would have at that Battle, against the Battle's enemy (at the
// enemy's own level: Hard from Battle 16, as a player who has come that far should be).
// Slow, so it only runs when asked:
//   BALANCE=1 BATTLES=0-5 GAMES=4 npx vitest run src/campaign/balance.test.ts
// Each game prints one line: the Battle, the Master, the result and the length.

import { describe, expect, it } from 'vitest';
import { chooseAction } from '../ai/ai';
import { applyTurn, kindOf, MASTERS, type MatchState } from '../rules';
import { battleWon, isHard, startBattle } from './battle';
import { BATTLES } from './battles';
import { collectionBefore } from './collection';

const run = !!process.env.BALANCE;
const [lo, hi] = (process.env.BATTLES ?? '0-29').split('-').map(Number);
const games = Number(process.env.GAMES ?? 2);

/** A Campaign Loadout a sensible player would take: the 20 most expensive, keeping two Grade 1s, the costliest as Signature. */
export function playerArmy(battle: number, master: string) {
  const collection = collectionBefore(battle);
  const cost = (k: string) => kindOf(k).cost;
  let picks = collection;
  if (collection.length > 20) {
    const cheap = [...collection].sort((a, b) => cost(a) - cost(b)).slice(0, 2);
    const rest = [...collection].filter((k) => !cheap.includes(k)).sort((a, b) => cost(b) - cost(a)).slice(0, 18);
    picks = [...cheap, ...rest];
  }
  const signature = [...picks].sort((a, b) => cost(b) - cost(a))[Math.min(2, picks.length - 1)];
  return { master, loadout: picks, signature };
}

function play(m: MatchState): MatchState {
  let s = m;
  for (let i = 0; i < 2000 && s.winner === null; i++) s = applyTurn(s, chooseAction(s)).state;
  return s;
}

describe.runIf(run)('Campaign balance', () => {
  for (let b = lo; b <= hi; b++) {
    it(`Battle ${b + 1}`, () => {
      let wins = 0;
      for (let g = 0; g < games; g++) {
        const master = MASTERS[(b * 7 + g * 13) % MASTERS.length].id;
        const m = startBattle(BATTLES[b], b, playerArmy(b, master), 1000 + g * 77 + b, true);
        // against the Hard AI, a player who plays as well as it does
        if (isHard(b)) m.sides[0].aiLevel = 'hard';
        const t0 = Date.now();
        const end = play(m);
        const won = battleWon(end);
        if (won) wins++;
        const result = won ? 'WIN ' : end.winner === 1 ? 'LOSS' : end.winner === 0 ? 'TIME' : end.winner === 'draw' ? 'DRAW' : 'OPEN';
        process.stdout.write(`BAL ${b + 1} ${master.padEnd(8)} ${result} turns ${end.turnNumber} hours ${Math.round((end.clock - m.clock) / 60)} ${Math.round((Date.now() - t0) / 1000)}s\n`);
      }
      process.stdout.write(`BALSUM ${b + 1} ${wins}/${games}\n`);
      expect(games).toBeGreaterThan(0);
    }, 3_600_000);
  }
});
