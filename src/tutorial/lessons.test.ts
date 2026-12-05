import { describe, expect, it } from 'vitest';
import { activeUnit, applyStep, applyTurn, type Dir, dirOf, endTurn, hexSub, kindOf, type MatchState, summonableKinds, validateStep } from '../rules';
import { chooseAction } from '../ai/ai';
import { LESSONS, at, buildLesson, scriptedTurn, passiveTurn } from './lessons';

const hpOf = (m: MatchState, id: number) => m.units.find((u) => u.id === id)?.hp ?? 0;
/** What each Lesson's lines promise, checked after the Step at that index. */
const CHECKS: Record<string, Record<number, (m: MatchState, ids: Record<string, number>) => boolean>> = {
  basics: { 6: (m, ids) => hpOf(m, ids.clay) === 0 },
  angles: { 5: (m, ids) => hpOf(m, ids.clay) === 3, 11: (m, ids) => hpOf(m, ids.comet) === 0 },
  stones: {
    2: (m) => m.stones.some((s) => s.owner === 0),
    3: (m, ids) => m.sides[0].mana >= 16 && hpOf(m, ids.master) === 18,
  },
  range: { 3: (m, ids) => hpOf(m, ids.enemyMaster) < 10, 5: (m, ids) => hpOf(m, ids.enemyMaster) <= 4 },
};

/** Play a Lesson through the rules, as the Tutorial would, doing exactly what each Step asks. */
function playThrough(i: number, log: string[]) {
  const l = LESSONS[i];
  const { match, ids } = buildLesson(l);
  let m: MatchState = match;
  let base = m;
  const used: Record<string, number> = {};
  const who = () => {
    const u = activeUnit(m)!;
    return `${Object.keys(ids).find((n) => ids[n] === u.id)}(${u.side})`;
  };
  const mine = (what: string) => {
    const u = activeUnit(m);
    if (!u || u.side !== 0) throw new Error(`${l.id}: "${what}" asked while ${who()} acts`);
  };
  const step = (s: Parameters<typeof applyStep>[1]) => {
    const err = validateStep(m, s);
    if (err) throw new Error(`${l.id} @${who()}: ${JSON.stringify(s)}: ${err}`);
    m = applyStep(m, s).state;
  };
  const end = () => {
    m = endTurn(m, activeUnit(m)!.facing).state;
    base = m;
  };
  for (const [n, s] of l.steps.entries()) {
    const e = s.expect;
    log.push(`${n} ${e.kind} @${m.winner === null ? who() : 'over'} clock ${m.clock} mana ${m.sides[0].mana}`);
    if (e.kind === 'move') (mine('move'), step({ type: 'move', to: at(e.to) }));
    else if (e.kind === 'undo') (mine('undo'), (m = base));
    else if (e.kind === 'act') {
      mine('act');
      step({ type: 'act', target: at(e.target) });
      if (m.winner === null) end();
    } else if (e.kind === 'end') (mine('end'), end());
    else if (e.kind === 'pick') {
      mine('pick');
      const k = summonableKinds(m, 0).find((x) => x.id === e.summon);
      expect(k, `${l.id}: ${e.summon} summonable`).toBeTruthy();
      expect(m.sides[0].mana, `${l.id}: mana for ${e.summon}`).toBeGreaterThanOrEqual(k!.cost);
    } else if (e.kind === 'summon') {
      mine('summon');
      const dir = dirOf(hexSub(at(e.to), activeUnit(m)!.pos)) as Dir;
      step({ type: 'summon', kind: e.summon, dir });
      end();
    } else if (e.kind === 'watch') {
      expect(activeUnit(m)!.side, `${l.id} step ${n}: watch starts on an enemy turn`).toBe(1);
      while (m.winner === null && activeUnit(m)!.side === 1) {
        log.push(`  enemy ${who()}`);
        m = applyTurn(m, scriptedTurn(m, ids, used, l.enemy)).state;
      }
      base = m;
    } else if (e.kind === 'goal') {
      expect(e.done(m, ids), `${l.id}: goal not already done`).toBe(false);
      for (let t = 0; t < 60 && !e.done(m, ids) && m.winner === null; t++) {
        const u = activeUnit(m)!;
        m = applyTurn(m, u.side === 0 ? chooseAction(m) : passiveTurn(m)).state;
      }
      log.push(`  goal done: ${e.done(m, ids)}`);
      expect(e.done(m, ids), `${l.id}: goal reachable`).toBe(true);
    }
    const check = CHECKS[l.id]?.[n];
    if (check) expect(check(m, ids), `${l.id}: after step ${n}`).toBe(true);
  }
}

describe('Tutorial Lessons', () => {
  for (const [i, l] of LESSONS.entries())
    it(`${l.title} plays through as scripted`, () => {
      const log: string[] = [];
      try {
        playThrough(i, log);
      } finally {
        if (process.env.LOG) console.log(log.join('\n'));
      }
      void kindOf;
    });
});
