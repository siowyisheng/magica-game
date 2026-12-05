// The Sunken Marsh: murky and low. Clarinet, choir and celesta lanterns; pizzicato
// and hand drums creeping through the reeds; a phrygian dirge for the Lich.

import { arp, drums, pad, pattern, transpose } from '../harmony';
import type { SongDef } from '../song';
import { everyBars, fillEvery, louder, rest, type C } from './common';

// ---------- Fen Lanterns: calm, night ----------

const fenA = `
  B4:h. G4:q | E5:h D5:q B4:q | C5:q. B4:e A4:h | G4:h. r:q |
  E4:q G4:q C5:q E5:q | F#5:h. D5:q | E5:q. D5:e C5:q A4:q | B4:h D#5:h |`;
const fenChordsA = 'Em | Cmaj7 | Am | Em | C | D | Am | B7';
const lanterns = 'r:h B5:q r:q | r:h G6:q r:q | r:h E6:q r:q | r:w | r:h G6:q r:q | r:h A6:q r:q | r:h C7:q r:q | r:h B6:q r:q |';
const fenHarp = (c: C) => arp(c, [0, 2, 4, 2], { low: 'E3', high: 'E5', step: 4 });
const fenChoir = (c: C) => '!pp ' + pad(c, { low: 'B3', high: 'D5' });
const fenCello = (c: C) => '!p ' + pattern(c, 'B---------------', { low: 'C2' });

const fenLanterns: SongDef = {
  id: 'fen-lanterns',
  name: 'Fen Lanterns',
  region: 1,
  energy: 'calm',
  mood: 'night',
  bpm: 72,
  beats: 4,
  pitches: 'E F# G A B C D D#',
  parts: louder({
    clarinet: { instrument: 'clarinet', volume: 0.75, pan: -0.15, reverb: 0.5 },
    choir: { instrument: 'choir', volume: 0.55, pan: 0.1, reverb: 0.6 },
    celesta: { instrument: 'celesta', volume: 0.5, pan: 0.45, reverb: 0.65 },
    harp: { instrument: 'harp', volume: 0.6, pan: -0.4, reverb: 0.5 },
    strings: { instrument: 'strings', volume: 0.5, pan: 0.25, reverb: 0.55 },
    cello: { instrument: 'cello', volume: 0.55, pan: -0.1, reverb: 0.4 },
  }, 1.3),
  sections: {
    I: { chords: 'Em | Em', lines: { harp: fenHarp, celesta: '!p r:h B5:q r:q | r:h E6:q r:q |' } },
    A: {
      chords: fenChordsA,
      lines: { clarinet: '!mp ' + fenA, celesta: '!p ' + lanterns, harp: fenHarp, choir: fenChoir, cello: fenCello },
    },
    B: {
      chords: 'C | G/B | Am | Em/G | Am | Em | F#m7b5 | B7',
      lines: {
        strings: '!mp G5:h E5:h | D5:h. B4:q | C5:q E5:q A5:h | G5:w | A5:h. C6:q | B5:h G5:h | A5:q C6:q E6:q. D#6:e | D#6:w |',
        clarinet: '!p E4:w | D4:w | E4:w | B3:w | C4:w | B3:w | A3:w | B3:w |',
        harp: fenHarp,
        choir: fenChoir,
        cello: fenCello,
      },
    },
    A2: {
      chords: fenChordsA,
      lines: {
        choir: '!mp ' + fenA,
        clarinet: '!pp ' + transpose(fenA, -12),
        celesta: '!p ' + lanterns,
        harp: fenHarp,
        strings: (c) => '!pp ' + pad(c, { low: 'E4', high: 'B5', voices: 4 }),
        cello: fenCello,
      },
    },
  },
  intro: ['I'],
  body: ['A', 'B', 'A2'],
};

// ---------- Reed and Ripple: middling, night ----------

const reedA = `
  F#4:q. D4:e B3:q D4:q | G4:q. F#4:e E4:q D4:q | E4:q G4:q B4:q. A4:e | A#4:h F#4:h |
  B4:q. C#5:e D5:q B4:q | A4:q. F#4:e D4:q F#4:q | G4:q. F#4:e E4:q G4:q | F#4:h. r:q |`;
const reedB = `
  B5:q. A5:e G5:q D5:q | C#5:q. D5:e E5:q A5:q | A5:h F#5:q C#5:q | D5:h. r:q |
  D5:q. E5:e G5:q B5:q | A5:q. G5:e E5:q C#5:q | C#5:h A#4:h | F#4:w |`;
const reedChordsA = 'Bm | G | Em | F# | Bm | D | Em | F#';
const reedChordsB = 'G | A | F#m | Bm | G | A | F# | F#';
const creep = (c: C) => pattern(c, 'R.R.5.R.8.R.5.R.', { low: 'B2' });
const reedBass = (c: C) => pattern(c, 'R-------R-------', { low: 'E1' });
const hands = (bars: number) => drums(bars, 16, { conga: 'x..x..x.x.x.....', tamb: '....o.......o...', ftom: fillEvery(4, '........x..x.x..') });

const reedAndRipple: SongDef = {
  id: 'reed-ripple',
  name: 'Reed and Ripple',
  region: 1,
  energy: 'mid',
  mood: 'night',
  bpm: 104,
  beats: 4,
  pitches: 'B C# D E F# G A A#',
  parts: {
    clarinet: { instrument: 'clarinet', volume: 0.8, pan: -0.1, reverb: 0.4 },
    flute: { instrument: 'flute', volume: 0.55, pan: 0.3, reverb: 0.45 },
    strings: { instrument: 'strings', volume: 0.6, pan: 0.25, reverb: 0.45 },
    pizz: { instrument: 'pizzicato', volume: 0.7, pan: -0.3, reverb: 0.3 },
    harp: { instrument: 'harp', volume: 0.5, pan: 0.4, reverb: 0.45 },
    choir: { instrument: 'choir', volume: 0.45, reverb: 0.6 },
    bass: { instrument: 'contrabass', volume: 0.6, reverb: 0.25 },
    drums: { instrument: 'drums', volume: 0.6, pan: 0.1, reverb: 0.3 },
  },
  sections: {
    I: { chords: 'Bm | F#', lines: { pizz: creep, drums: hands(2) } },
    A: {
      chords: reedChordsA,
      lines: { clarinet: '!mf ' + reedA, pizz: creep, bass: reedBass, strings: (c) => '!p ' + pad(c, { low: 'D4', high: 'D5' }), drums: hands(8) },
    },
    B: {
      chords: reedChordsB,
      lines: {
        strings: '!mf ' + reedB,
        clarinet: '!mp r:w | r:h E4:q F#4:q | A4:w | F#4:w | r:w | r:h C#4:q E4:q | F#4:w | A#3:h C#4:h |',
        pizz: creep,
        bass: reedBass,
        harp: (c) => arp(c, [0, 1, 2, 3, 4, 5, 4, 3], { low: 'B3', step: 1 }),
        drums: hands(8),
      },
    },
    C: {
      chords: 'Em | Em | Bm | Bm | G | G | F# | F#',
      lines: {
        clarinet: '!mf E5:h. D5:q | B4:h G4:h | F#4:w | r:h. D4:q | G4:h. B4:q | D5:h E5:h | C#5:h A#4:h | F#4:w |',
        choir: (c) => '!p ' + pad(c, { low: 'B3', high: 'B4' }),
        harp: (c) => arp(c, [0, 2, 1, 3, 2, 4, 3, 1], { low: 'E3', step: 2 }),
        bass: reedBass,
        drums: drums(8, 16, { conga: 'x.......x.x.....', ftom: fillEvery(8, 'x..x..x.x.x.xxxx') }),
      },
    },
    A2: {
      chords: reedChordsA,
      lines: {
        clarinet: '!f ' + reedA,
        flute: '!mp ' + transpose(reedA, 12),
        pizz: creep,
        bass: reedBass,
        strings: (c) => '!mp ' + pad(c, { low: 'D4', high: 'D5' }),
        drums: hands(8),
      },
    },
  },
  intro: ['I'],
  body: ['A', 'B', 'C', 'A2', 'B'],
};

// ---------- The Lich's Mire: intense, the Marsh's ruler ----------

const lichA = `
  F#3:h. C#3:q | D3:h. B2:q | E3:q. G3:e B3:q E3:q | F#3:w |
  A3:h. F#3:q | G3:q. A3:e B3:q D4:q | E4:h. D4:q | C#4:h F#3:h |`;
const lichB = `
  F#4:h. A4:q | G4:h E4:h | F#4:q. E4:e D4:q B3:q | C#4:w |
  D4:h. G4:q | B4:h G4:q E4:q | D4:h B3:h | C#4:w |`;
const lichChordsA = 'F#m | G | Em | F#m | D | G | Em | F#m';
const lichChordsB = 'D | Em | Bm | F#m | G | Em | G | F#m';
const churn = (c: C) => pattern(c, 'XRRRR5RRRXRRRR8RRR', { low: 'C2' });
const lichKit = (bars: number) =>
  drums(bars, 16, { kick: 'x.x...x.x.x...x.', snare: '....X.......X...', crash: everyBars(8), tom: fillEvery(4, '........x.x.xxxx') });
const lichTaiko = (bars: number) => drums(bars, 16, { C3: 'X.......x.....x.' });
const lichTimp = (c: C) => pattern(c, 'R...R...R.R.R...', { low: 'D2' });

const lichsMire: SongDef = {
  id: 'lichs-mire',
  name: "The Lich's Mire",
  region: 1,
  energy: 'intense',
  mood: 'any',
  bpm: 132,
  beats: 4,
  pitches: 'F# G A B C# D E',
  parts: {
    trombone: { instrument: 'trombone', volume: 0.85, pan: -0.1, reverb: 0.4 },
    choir: { instrument: 'choir', volume: 0.65, reverb: 0.6 },
    strings: { instrument: 'strings', volume: 0.6, pan: 0.3, reverb: 0.45 },
    brass: { instrument: 'brass', volume: 0.6, pan: 0.15, reverb: 0.35 },
    cello: { instrument: 'cello', volume: 0.7, pan: -0.25, reverb: 0.25 },
    bass: { instrument: 'contrabass', volume: 0.7, reverb: 0.2 },
    timpani: { instrument: 'timpani', volume: 0.7, reverb: 0.4 },
    taiko: { instrument: 'taiko', volume: 0.65, reverb: 0.4 },
    drums: { instrument: 'drums', volume: 0.5, reverb: 0.3 },
  },
  sections: {
    I: {
      chords: 'F#m | F#m | G | F#m',
      lines: {
        cello: (c) => '!mf ' + churn(c),
        taiko: lichTaiko(4),
        timpani: '!p (F#2:s)x16 | !mp (F#2:s)x16 | !mf (G2:s)x16 | !f (F#2:s)x12 !ff (F#2:s)x4 |',
        choir: rest(3) + ' | !f [F#4 A4 C#5]:w |',
      },
    },
    A: {
      chords: lichChordsA,
      lines: {
        trombone: '!f ' + lichA,
        choir: (c) => '!mp ' + pad(c, { low: 'C#4', high: 'A5', voices: 4 }),
        cello: churn,
        bass: (c) => pattern(c, 'R.......R.....R.', { low: 'E1' }),
        timpani: lichTimp,
        taiko: lichTaiko(8),
        drums: lichKit(8),
      },
    },
    A2: {
      chords: lichChordsA,
      lines: {
        trombone: '!ff ' + lichA,
        strings: '!f ' + transpose(lichA, 24),
        brass: (c) => '!f ' + pad(c, { low: 'F#3', high: 'F#4', rhythm: [3, 3, 2, 3, 3, 2] }),
        choir: (c) => '!mf ' + pad(c, { low: 'C#4', high: 'A5', voices: 4 }),
        cello: churn,
        bass: (c) => pattern(c, 'R.......R.....R.', { low: 'E1' }),
        timpani: lichTimp,
        taiko: lichTaiko(8),
        drums: lichKit(8),
      },
    },
    B: {
      chords: lichChordsB,
      lines: {
        choir: '!ff ' + lichB,
        strings: '!f ' + transpose(lichB, 12),
        trombone: (c) => '!f ' + pattern(c, 'R-------5---R---', { low: 'E2' }),
        brass: (c) => '!f ' + pad(c, { low: 'F#3', high: 'F#4', rhythm: [3, 3, 2, 3, 3, 2] }),
        cello: churn,
        bass: (c) => pattern(c, 'R.......R.....R.', { low: 'E1' }),
        timpani: lichTimp,
        taiko: lichTaiko(8),
        drums: lichKit(8),
      },
    },
    C: {
      chords: 'F#m | F#m | G | G | Em | Em | G | G',
      lines: {
        cello: (c) => '!mp ' + churn(c),
        choir: (c) => '!pp ' + pad(c, { low: 'C#4', high: 'A4' }),
        trombone: '!mp F#2:w | - | G2:w | - | E2:w | - | G2:w | - |',
        taiko: drums(8, 16, { C3: 'X.......X.......' }),
        drums: drums(8, 16, { tom: fillEvery(8, 'x.x.x.x.xxxxXXXX') }),
      },
    },
  },
  intro: ['I'],
  body: ['A', 'A2', 'B', 'C', 'A2', 'B'],
};

export const SUNKEN_MARSH: SongDef[] = [fenLanterns, reedAndRipple, lichsMire];
