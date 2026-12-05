// The Tutorial's Lessons: short scripted practice matches, each teaching a few related
// rules. A Lesson is a hand-built position (any moment of a match: midgame is fine) and
// a run of Steps: the Coach asks for one thing, the player does it, the Coach explains.
// The enemy's turns are scripted, except in a Lesson's last Step, a goal played freely
// against an AI that moves but never attacks. Pure data and rules: no React, no store.

import {
  advanceForTest,
  createMatch,
  type Dir,
  type Hex,
  hexEq,
  type MapDef,
  type MapHex,
  type MatchState,
  maxHpOf,
  offsetToAxial,
  type SideId,
  type Step as RuleStep,
  type TurnAction,
} from '../rules';
import { chooseAction } from '../ai/ai';

/** A hex given as [column, row] of the Lesson's drawn map. */
export type At = [number, number];
export const at = ([c, r]: At): Hex => offsetToAxial(c, r);

/** What a Step waits for. */
export type Expect =
  /** The Coach is explaining: the Next button. */
  | { kind: 'next' }
  /** Move the acting Unit to this hex. */
  | { kind: 'move'; to: At }
  /** Take the move back. */
  | { kind: 'undo' }
  /** Act on this hex. */
  | { kind: 'act'; target: At }
  /** End Turn without a Command (a Wait). */
  | { kind: 'end' }
  /** Click this Familiar in the Summon Panel. */
  | { kind: 'pick'; summon: string }
  /** Summon it onto this hex. */
  | { kind: 'summon'; summon: string; to: At }
  /** The enemy plays (scripted) until one of the player's Units is to act. */
  | { kind: 'watch' }
  /** Free play until `done`; the enemy is the AI, moving but never attacking. */
  | { kind: 'goal'; done: (m: MatchState, ids: Record<string, number>) => boolean };

/** Parts of the screen a Step can point at. */
export type UiFocus = 'endTurn' | 'timeline' | 'summon' | 'mana';

export interface Step {
  /** The Coach's line (one or two short sentences). */
  say: string;
  expect: Expect;
  /** Hexes to point at, besides the one the Step expects. */
  focus?: At[];
  /** Units to point at, by name. */
  focusUnits?: string[];
  ui?: UiFocus;
}

export interface LessonUnit {
  name: string;
  kind: string;
  side: SideId;
  at: At;
  facing: Dir;
  /** Its Action Value: who acts first (0) and in what order. */
  av: number;
  hp?: number;
}

/** The enemy's scripted turns, per Unit name, in order (a Unit with none left Waits). */
export type EnemyScript = Record<string, { move?: At; facing: Dir }[]>;

export interface Lesson {
  id: string;
  title: string;
  /** What it teaches, for the Lesson list. */
  blurb: string;
  /** The map, drawn in rows (odd rows sit half a hex to the right). See `drawMap`. */
  map: string[];
  theme: string;
  /** Game Clock at the start (minutes). */
  clock: number;
  mana: [number, number];
  /** The player's Loadout (the Summon Panel). */
  roster?: string[];
  /** Magic Stones a Side holds at the start. */
  stoneOwners?: { at: At; owner: SideId }[];
  units: LessonUnit[];
  enemy: EnemyScript;
  steps: Step[];
}

/**
 * Map characters: `.` Plain, `,` Rough, `^` raised Plain (1 Height up), `S` Magic Stone,
 * `~` Shallow Water, `o` an Obstacle on Plain, `#` a Pit; a space is off the map.
 */
export function drawMap(name: string, theme: string, rows: string[], clock: number, spawns: [Hex, Hex]): MapDef {
  const hexes: MapHex[] = [];
  const obstacles: MapDef['obstacles'] = [];
  rows.forEach((line, row) => {
    // characters are separated by spaces; odd rows start with one extra space
    const cells = line.trimStart().split(' ');
    cells.forEach((ch, col) => {
      const hex = offsetToAxial(col, row);
      if (ch === '_' || ch === '') return;
      const height = ch === '^' ? 3 : ch === '~' ? 1 : 2;
      const terrain = ch === ',' ? 'rough' : ch === 'S' ? 'stone' : ch === '#' ? 'pit' : 'plain';
      hexes.push({ hex, height, terrain });
      if (ch === 'o') obstacles.push({ hex, def: 2 });
    });
  });
  return { name, theme, hexes, obstacles, waterLevel: 2, startClock: clock, spawns, spawnFacing: [0, 3] };
}

/** The Lesson's starting position, and its Units' ids by name. */
export function buildLesson(l: Lesson): { match: MatchState; ids: Record<string, number> } {
  const masters = l.units.filter((u) => u.name === 'master' || u.name === 'enemyMaster');
  const mine = masters.find((u) => u.side === 0)!;
  const theirs = masters.find((u) => u.side === 1)!;
  const map = drawMap(l.title, l.theme, l.map, l.clock, [at(mine.at), at(theirs.at)]);
  if (l.stoneOwners) map.stoneOwners = l.stoneOwners.map((s) => ({ hex: at(s.at), owner: s.owner }));
  const m = createMatch(map, {
    ai: [false, true],
    masters: [mine.kind, theirs.kind],
    rosters: [l.roster ?? [], []],
    seed: 7,
  });
  const ids: Record<string, number> = { master: 1, enemyMaster: 2 };
  m.units = [];
  m.nextUnitId = 3 + m.obstacles.length;
  for (const u of l.units) {
    const id = u.name === 'master' ? 1 : u.name === 'enemyMaster' ? 2 : m.nextUnitId++;
    ids[u.name] = id;
    m.units.push({ id, kind: u.kind, side: u.side, pos: at(u.at), facing: u.facing, hp: u.hp ?? maxHpOf({ kind: u.kind }), av: u.av, stranded: false });
  }
  m.units.sort((a, b) => a.id - b.id);
  m.clock = l.clock;
  m.timeLimit = l.clock + 72 * 60;
  m.sides[0].mana = l.mana[0];
  m.sides[1].mana = l.mana[1];
  m.activeUnitId = null;
  m.turn = null;
  m.turnNumber = 0;
  advanceForTest(m);
  return { match: m, ids };
}

/** The scripted enemy turn for the acting Unit (a Wait when its script has run out). */
export function scriptedTurn(m: MatchState, ids: Record<string, number>, used: Record<string, number>, script: EnemyScript) {
  const id = m.activeUnitId!;
  const name = Object.keys(ids).find((n) => ids[n] === id);
  const u = m.units.find((x) => x.id === id)!;
  const turns = (name && script[name]) || [];
  const i = (name && used[name]) || 0;
  const t = turns[i];
  if (name) used[name] = i + 1;
  const steps: RuleStep[] = t?.move && !hexEq(at(t.move), u.pos) ? [{ type: 'move', to: at(t.move) }] : [];
  return { unitId: id, steps, facing: (t?.facing ?? u.facing) as Dir };
}

const dead = (name: string) => (m: MatchState, ids: Record<string, number>) => !m.units.some((u) => u.id === ids[name]);

export const LESSONS: Lesson[] = [
  {
    id: 'basics',
    title: 'First Blood',
    blurb: 'Your Master, moving, attacking, ending a turn, and who acts when.',
    theme: 'meadow',
    clock: 10 * 60,
    mana: [40, 40],
    map: [
      '. . . . . . . . .',
      ' . . . . . , . . .',
      '. . . . . . . . .',
      ' . . . . . . . . .',
      '. . , . . . . . .',
      ' . . . . . . . . .',
      '. . . . . . . . .',
    ],
    units: [
      { name: 'master', kind: 'regent', side: 0, at: [1, 3], facing: 0, av: 6 },
      { name: 'cinder', kind: 'hound', side: 0, at: [2, 4], facing: 0, av: 0 },
      { name: 'clay', kind: 'clod', side: 1, at: [5, 3], facing: 3, av: 90, hp: 3 },
      { name: 'clay2', kind: 'clod', side: 1, at: [7, 5], facing: 3, av: 95, hp: 4 },
      { name: 'enemyMaster', kind: 'warlock', side: 1, at: [8, 1], facing: 3, av: 12 },
    ],
    enemy: { enemyMaster: [{ facing: 3 }] },
    steps: [
      { say: "Hi, I'm Scamp! We'll learn by doing: here's a little skirmish, already under way.", expect: { kind: 'next' } },
      {
        say: 'Each side is led by a Master. Yours is the Regent, on the left; theirs is the Warlock. If a Master falls, its side loses.',
        expect: { kind: 'next' },
        focusUnits: ['master', 'enemyMaster'],
      },
      { say: "Right now it's Cinder's turn: the gold marker shows who's acting, and the lit hexes are where it can go.", expect: { kind: 'next' }, focusUnits: ['cinder'] },
      { say: 'Click the glowing hex to move Cinder there.', expect: { kind: 'move', to: [3, 5] } },
      { say: "Oops, wrong spot! Until a Unit acts, its move can be taken back. Press Esc (or right-click) to undo it.", expect: { kind: 'undo' } },
      { say: 'Better: move Cinder right up to that Clay.', expect: { kind: 'move', to: [4, 3] } },
      {
        say: 'Point at the Clay to see the Damage Preview: how much your attack will do. It has 3 HP left. Click it to attack!',
        expect: { kind: 'act', target: [5, 3] },
      },
      { say: 'Down it goes! Attacking ends a Unit\'s turn.', expect: { kind: 'next' } },
      { say: 'The row of portraits along the bottom is the Action Timeline: who acts next, from left to right.', expect: { kind: 'next' }, ui: 'timeline' },
      {
        say: 'Speed sets how soon a Unit comes round again, and moving or attacking makes it wait longer.',
        expect: { kind: 'next' },
        ui: 'timeline',
      },
      {
        say: "Now it's your Master's turn. Let's keep it out of trouble: press END TURN (or Space) to Wait. Waiting brings its next turn sooner.",
        expect: { kind: 'end' },
        ui: 'endTurn',
      },
      { say: 'Now the other side plays. Watch…', expect: { kind: 'watch' } },
      {
        say: "Your move! One more Clay is over on the right. Take it down any way you like.",
        expect: { kind: 'goal', done: dead('clay2') },
        focusUnits: ['clay2'],
      },
    ],
  },
  {
    id: 'angles',
    title: 'Angles and Ground',
    blurb: 'Rough ground and Height, Zones of Control, Elements, and hitting from behind.',
    theme: 'meadow',
    clock: 13 * 60,
    mana: [40, 40],
    map: [
      '. . . . . . . . .',
      ' . . . . . . . . .',
      '. ^ ^ . . . . . .',
      ' . ^ . . , . . . .',
      '. . . . , , . . .',
      ' . . . . . . . . .',
      '. . . . . . . . .',
    ],
    units: [
      { name: 'master', kind: 'regent', side: 0, at: [0, 6], facing: 0, av: 75 },
      { name: 'cinder', kind: 'hound', side: 0, at: [1, 4], facing: 0, av: 0 },
      { name: 'clay', kind: 'clod', side: 1, at: [5, 4], facing: 3, av: 50, hp: 5 },
      { name: 'comet', kind: 'hawk', side: 1, at: [6, 2], facing: 3, av: 10, hp: 8 },
      { name: 'enemyMaster', kind: 'warlock', side: 1, at: [8, 0], facing: 3, av: 45 },
    ],
    enemy: { comet: [{ move: [2, 3], facing: 0 }, { facing: 0 }], clay: [{ facing: 3 }], enemyMaster: [{ facing: 3 }] },
    steps: [
      { say: 'Where you stand matters as much as what you hit. Ground first!', expect: { kind: 'next' } },
      {
        say: 'Rocky hexes are Rough: walkers pay double Move to cross them, and anyone standing on Rough takes 1 less damage.',
        expect: { kind: 'next' },
        focus: [[4, 3], [4, 4], [5, 4]],
      },
      {
        say: 'Raised ground: walkers climb only 1 Height per step, so a 2-high cliff means going round. Fliers ignore it all.',
        expect: { kind: 'next' },
        focus: [[1, 2], [2, 2], [2, 3]],
      },
      { say: 'Move Cinder next to the Clay.', expect: { kind: 'move', to: [4, 5] } },
      {
        say: "See how Cinder had to stop there? Every Unit holds the hexes around it, its Zone of Control: step into one and your move ends.",
        expect: { kind: 'next' },
      },
      { say: "Point at the Clay: its Rough hex takes 1 off your hit. Attack anyway!", expect: { kind: 'act', target: [5, 4] } },
      { say: 'Their turn…', expect: { kind: 'watch' } },
      { say: "Starting a turn next to an enemy is fine: you can walk out of its Zone of Control.", expect: { kind: 'next' } },
      {
        say: 'Comet is an Air Familiar. Elements counter each other: Fire beats Air, Air beats Earth, Earth beats Water and Water beats Fire. A counter adds 4 damage.',
        expect: { kind: 'next' },
        focusUnits: ['comet'],
      },
      {
        say: "Facing counts too: a hit on a Unit's side adds 1, from straight behind adds 2. Comet is looking down at you…",
        expect: { kind: 'next' },
        focusUnits: ['comet'],
      },
      { say: '…so sneak round to its back.', expect: { kind: 'move', to: [1, 3] } },
      { say: 'Fire on Air, from behind: check that preview! Attack.', expect: { kind: 'act', target: [2, 3] } },
      { say: 'Their turn…', expect: { kind: 'watch' } },
      { say: 'The Clay is hurt. Finish it off however you like.', expect: { kind: 'goal', done: dead('clay') }, focusUnits: ['clay'] },
    ],
  },
  {
    id: 'stones',
    title: 'Stones and Summons',
    blurb: 'Capturing Magic Stones, Mana, and summoning Familiars.',
    theme: 'meadow',
    clock: 7 * 60 + 35,
    mana: [8, 8],
    roster: ['imp', 'sprite', 'clod', 'bubble', 'hound'],
    map: [
      '. . . . . . . . .',
      ' . . . . . . . . .',
      '. . S . . , . . .',
      ' . . . . . . . . .',
      '. . . , . . S . .',
      ' . . . . . . . . .',
      '. . . . . . . . .',
    ],
    units: [
      { name: 'master', kind: 'regent', side: 0, at: [1, 3], facing: 0, av: 0, hp: 17 },
      { name: 'enemyMaster', kind: 'warlock', side: 1, at: [8, 0], facing: 3, av: 10 },
    ],
    enemy: { enemyMaster: [{ facing: 3 }, { facing: 3 }] },
    steps: [
      { say: 'No Familiars yet? Then you summon some! That costs Mana, and Mana comes from Magic Stones: the glowing runes.', expect: { kind: 'next' }, focus: [[2, 2], [6, 4]] },
      { say: 'Move your Master onto the nearest Stone.', expect: { kind: 'move', to: [2, 2] } },
      { say: 'Ending a turn on a Stone captures it for your side. End your turn.', expect: { kind: 'end' }, ui: 'endTurn' },
      { say: 'Their turn… and the clock ticks on.', expect: { kind: 'watch' } },
      {
        say: 'Every hour, on the hour, you gain Mana: 2 × your Stones × your Master\'s MANA. More Stones, more Mana!',
        expect: { kind: 'next' },
        ui: 'mana',
      },
      { say: 'A Unit that starts its turn on a Stone also heals 1 HP. Handy!', expect: { kind: 'next' }, focusUnits: ['master'] },
      {
        say: "Now spend it. Click Scamp in the Summon Panel (hey, that's me!). Its coloured tile is its Grade: higher Grades are stronger and cost more.",
        expect: { kind: 'pick', summon: 'imp' },
        ui: 'summon',
      },
      { say: 'Familiars appear next to their Master. Click the glowing hex.', expect: { kind: 'summon', summon: 'imp', to: [2, 1] } },
      { say: 'Summoning ends the Master\'s turn. Their turn…', expect: { kind: 'watch' } },
      {
        say: 'Last thing: capture the other Stone. Any of your Units can do it.',
        expect: { kind: 'goal', done: (m) => m.stones.some((s) => hexEq(s.hex, at([6, 4])) && s.owner === 0) },
        focus: [[6, 4]],
      },
    ],
  },
  {
    id: 'range',
    title: 'Range and the Win',
    blurb: 'Straight shots, lobbed shots, Obstacles, and how a match is won.',
    theme: 'meadow',
    clock: 15 * 60,
    mana: [40, 40],
    map: [
      '. . . . . . . . .',
      ' . . . . . . . . .',
      '. . . . . . . . .',
      ' . . . . o . . . .',
      '. . . . . . . . .',
      ' . . . . . . . . .',
      '. . . . . . . . .',
    ],
    units: [
      { name: 'master', kind: 'regent', side: 0, at: [0, 5], facing: 0, av: 60 },
      { name: 'ember', kind: 'salamander', side: 0, at: [1, 3], facing: 0, av: 0 },
      { name: 'squall', kind: 'monk', side: 0, at: [2, 4], facing: 0, av: 20 },
      { name: 'enemyMaster', kind: 'warlock', side: 1, at: [6, 3], facing: 3, av: 12, hp: 10 },
    ],
    enemy: { enemyMaster: [{ facing: 3 }, { facing: 3 }] },
    steps: [
      { say: 'Some Familiars fight from afar. Ember shoots in a straight line: a Direct shot. Squall lobs: a High shot.', expect: { kind: 'next' }, focusUnits: ['ember', 'squall'] },
      {
        say: "A Direct shot needs a clear line. With that Obstacle in the way, Ember can't hit the Warlock from here.",
        expect: { kind: 'next' },
        focus: [[4, 3]],
      },
      { say: 'Move Ember to the glowing hex, where the line is clear.', expect: { kind: 'move', to: [3, 1] } },
      { say: 'Now fire at the Warlock!', expect: { kind: 'act', target: [6, 3] } },
      { say: 'Their turn…', expect: { kind: 'watch' } },
      { say: 'High shots arc over Units, Obstacles and hills alike. Lob one at the Warlock from right where Squall stands.', expect: { kind: 'act', target: [6, 3] } },
      { say: 'Their turn…', expect: { kind: 'watch' } },
      {
        say: "The Warlock is nearly down: finish it to win! (If no Master falls within 72 hours, the side holding more Stones wins.)",
        expect: { kind: 'goal', done: (m) => m.winner === 0 },
        focusUnits: ['enemyMaster'],
      },
    ],
  },
];

/** The enemy in a Lesson's goal: the AI's turn with its Act left out (it moves, never attacks). */
export function passiveTurn(m: MatchState): TurnAction {
  const a = chooseAction(m);
  const steps = a.steps.filter((s) => s.type === 'move');
  return { unitId: a.unitId, steps, facing: a.facing };
}
