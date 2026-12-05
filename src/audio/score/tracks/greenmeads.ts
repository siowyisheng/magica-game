// The Greenmeads: pastoral, folk-orchestral. Flute, clarinet and harp; horns and a
// field drum for the march; full brass and galloping strings for the Regent.

import { arp, drums, pad, pattern, transpose } from '../harmony';
import type { SongDef } from '../song';

const rest = (bars: number) => Array(bars).fill('r:w').join(' | ');

// ---------- Meadow Watch: calm, day ----------

const meadowA = `
  D5:q G5:q. A5:e B5:q | C6:q. B5:e A5:q F5:q | G5:h E5:q C5:q | D5:h. r:q |
  E5:q G5:q B5:q. A5:e | A5:q C6:q F6:q. E6:e | E6:q C6:q D6:q E6:e D6:e | D6:q B5:q G5:h |`;
const meadowCounter = `
  B4:h D5:h | C5:h A4:h | G4:h C5:h | B4:w | B4:h G4:h | A4:h C5:h | C5:h E5:h | D5:w |`;
const meadowB = `
  E5:q. F5:e G5:q C6:q | B5:h. D5:q | C5:q E5:q A5:q. G5:e | G5:h E5:h |
  F5:q A5:q C6:h | E6:q. D6:e C6:q G5:q | A5:q F5:q D5:q F5:q | A5:h B5:h |`;
const meadowChordsA = 'G | F | C/E | G | Em | F | Am C | G';
const meadowHarp = (c: Parameters<typeof arp>[0]) => arp(c, [0, 1, 2, 3, 4, 3, 2, 1], { low: 'G3', high: 'G5' });
const meadowPad = (c: Parameters<typeof pad>[0]) => '!p ' + pad(c, { low: 'G3', high: 'D5' });

const meadowWatch: SongDef = {
  id: 'meadow-watch',
  name: 'Meadow Watch',
  region: 0,
  energy: 'calm',
  mood: 'day',
  bpm: 88,
  beats: 4,
  pitches: 'G A B C D E F',
  parts: {
    flute: { instrument: 'flute', volume: 0.75, pan: 0.15, reverb: 0.45 },
    clarinet: { instrument: 'clarinet', volume: 0.65, pan: -0.25, reverb: 0.4 },
    harp: { instrument: 'harp', volume: 0.6, pan: -0.4, reverb: 0.45 },
    strings: { instrument: 'strings', volume: 0.4, pan: 0.3, reverb: 0.5 },
    cello: { instrument: 'cello', volume: 0.55, pan: -0.1, reverb: 0.35 },
    pizz: { instrument: 'pizzicato', volume: 0.6, pan: 0.1, reverb: 0.3 },
  },
  sections: {
    I: {
      chords: 'G | F',
      lines: { harp: meadowHarp, strings: meadowPad, flute: 'r:w | r:h. B4:e C5:e |' },
    },
    A: {
      chords: meadowChordsA,
      lines: {
        flute: meadowA,
        clarinet: '!p ' + meadowCounter,
        harp: meadowHarp,
        strings: meadowPad,
        cello: (c) => '!p ' + pattern(c, 'B-------5-------', { low: 'C2' }),
      },
    },
    A2: {
      chords: meadowChordsA,
      lines: {
        clarinet: transpose(meadowA, -12),
        flute: '!p ' + transpose(meadowCounter, 12),
        harp: meadowHarp,
        strings: meadowPad,
        pizz: (c) => pattern(c, 'B...5...8...5...', { low: 'C2' }),
      },
    },
    B: {
      chords: 'C | G/B | Am | Em | F | C | Dm | F G',
      lines: {
        flute: meadowB,
        clarinet: '!p G4:w | G4:w | A4:w | B4:w | A4:w | G4:h. E4:q | F4:w | F4:h G4:h |',
        harp: (c) => arp(c, [0, 2, 1, 3, 2, 4, 3, 1], { low: 'C4', high: 'C6' }),
        strings: meadowPad,
        pizz: (c) => pattern(c, 'B...5...8...5...', { low: 'C2' }),
      },
    },
    A3: {
      chords: meadowChordsA,
      lines: {
        flute: meadowA,
        clarinet: '!mp ' + meadowCounter,
        harp: meadowHarp,
        strings: (c) => '!mp ' + pad(c, { low: 'G3', high: 'G5', voices: 4 }),
        cello: (c) => pattern(c, 'B-------5---8---', { low: 'C2' }),
      },
    },
  },
  intro: ['I'],
  body: ['A', 'A2', 'B', 'A3'],
};

// ---------- Banners on the Green: middling, any ----------

const bannersA = `
  A4:q. F#4:e A4:q D5:q | B4:q. A4:e G4:q B4:q | A4:q F#4:q D4:q F#4:q | E4:q. F#4:e E4:h |
  F#4:q. G4:e A4:q B4:q | D5:q. C#5:e B4:q G4:q | E4:q G4:q C#5:q E5:q | D5:h. r:q |`;
const bannersB = `
  F#5:q. E5:e D5:q B4:q | D5:q. C#5:e B4:q G4:q | A4:q. B4:e A4:q F#4:q | E4:h. A4:q |
  F#5:q. G5:e A5:q B5:q | B5:q. A5:e G5:q D5:q | E5:q. F#5:e G5:q B5:q | A5:h C#5:h |`;
const bannersChordsA = 'D | G | D/F# | A | Bm | G | Em A | D';
const bannersChordsB = 'Bm | G | D | A | Bm | G | Em | A A7';
const march = (bars: number, crash = true) =>
  drums(bars, 16, {
    snare: 'X..x.xx.X..x.x.x',
    kick: 'x.......x.......',
    ...(crash ? { crash: 'X' + '.'.repeat(bars * 16 - 1) } : {}),
  });
const bannersBass = (c: Parameters<typeof pattern>[0]) => pattern(c, 'B...B...5...B...', { low: 'E1' });
const bannersTimp = (c: Parameters<typeof pattern>[0]) => pattern(c, 'R...R...5...R...', { low: 'D2' });
const stabs = (c: Parameters<typeof pad>[0]) => pad(c, { low: 'A3', high: 'A4', rhythm: [3, 1, 4, 3, 1, 4] });

const bannersOnTheGreen: SongDef = {
  id: 'banners-green',
  name: 'Banners on the Green',
  region: 0,
  energy: 'mid',
  mood: 'any',
  bpm: 112,
  beats: 4,
  pitches: 'D E F# G A B C#',
  parts: {
    horn: { instrument: 'horn', volume: 0.85, pan: -0.15, reverb: 0.4 },
    strings: { instrument: 'strings', volume: 0.6, pan: 0.25, reverb: 0.35 },
    flute: { instrument: 'flute', volume: 0.6, pan: 0.35, reverb: 0.4 },
    trombone: { instrument: 'trombone', volume: 0.55, pan: -0.3, reverb: 0.35 },
    bass: { instrument: 'contrabass', volume: 0.7, reverb: 0.2 },
    pizz: { instrument: 'pizzicato', volume: 0.6, pan: 0.2, reverb: 0.25 },
    timpani: { instrument: 'timpani', volume: 0.6, reverb: 0.35 },
    drums: { instrument: 'drums', volume: 0.55, pan: 0.05, reverb: 0.25 },
  },
  sections: {
    I: {
      chords: 'D | A',
      lines: {
        drums: '!p (snare:s)x12 !mf (snare:s)x4 | !f snare:q !mf (snare:s)x8 !ff snare:q |',
        horn: '!f A3:q. D4:e F#4:q A4:q | A4:h. r:q |',
        timpani: 'D2:w | A2:h. r:q |',
      },
    },
    A: {
      chords: bannersChordsA,
      lines: {
        horn: '!f ' + bannersA,
        strings: (c) => '!mp ' + stabs(c),
        bass: bannersBass,
        timpani: bannersTimp,
        drums: march(8),
      },
    },
    B: {
      chords: bannersChordsB,
      lines: {
        strings: '!f ' + bannersB,
        horn: (c) => '!mf ' + pad(c, { low: 'A3', high: 'A4', rhythm: [8, 8] }),
        trombone: (c) => '!mf ' + pattern(c, 'R-------5-------', { low: 'E2' }),
        bass: bannersBass,
        drums: march(8, false),
      },
    },
    C: {
      chords: 'G | A | F#m | Bm | G | A | Bm | A',
      lines: {
        flute: `B5:q A5:q G5:q D5:q | E5:h C#6:h | C#6:q B5:q A5:q F#5:q | F#5:h. r:q |
          D6:q B5:q A5:q G5:q | E5:h A5:h | B5:q D6:q F#6:q D6:q | E6:w |`,
        strings: (c) => '!p ' + pad(c, { low: 'D4', high: 'D5' }),
        pizz: (c) => pattern(c, 'R...5...R...5...', { low: 'E2' }),
        drums: drums(8, 16, { snare: 'o...o...o...o.o.' }),
      },
    },
    A2: {
      chords: bannersChordsA,
      lines: {
        horn: '!ff ' + bannersA,
        flute: '!mf ' + transpose(bannersA, 12),
        strings: (c) => '!mf ' + stabs(c),
        trombone: (c) => pattern(c, 'R-------R---5---', { low: 'E2' }),
        bass: bannersBass,
        timpani: bannersTimp,
        drums: march(8),
      },
    },
    B2: {
      chords: bannersChordsB,
      lines: {
        strings: '!f ' + bannersB,
        flute: '!mp ' + bannersB,
        horn: (c) => '!f ' + pad(c, { low: 'A3', high: 'A4', rhythm: [3, 1, 4, 3, 1, 4] }),
        bass: bannersBass,
        timpani: bannersTimp,
        drums: march(8, false),
      },
    },
  },
  intro: ['I'],
  body: ['A', 'B', 'C', 'A2', 'B2'],
};

// ---------- The Regent's Charge: intense, the Greenmeads' ruler ----------

const regentA = `
  D4:q. A4:e A4:q D5:q | C5:q. G4:e G4:h | F4:q. E4:e D4:q A4:q | B4:h. D5:q |
  C5:q. A4:e F4:q C5:q | E5:q. D5:e C5:q G4:q | B4:q. C5:e D5:q G5:q | E5:h C#5:h |`;
const regentCounter = `
  F4:h A4:h | G4:h E4:h | F4:h D4:h | D4:h B3:h | A3:h C4:h | C4:h E4:h | D4:h B3:h | C#4:h E4:h |`;
const regentB = `
  A4:h C5:h | B4:h D5:h | E5:q. D5:e C5:q A4:q | D5:h. F5:q |
  F5:q. E5:e D5:q C5:q | D5:q. C5:e B4:q G4:q | A4:q. B4:e C#5:q E5:q | E5:h. r:q |`;
const regentChordsA = 'Dm | C | Dm | G | F | C | G | A';
const regentChordsB = 'F | G | Am | Dm | F | G | A | A';
const gallop = (c: Parameters<typeof pattern>[0]) => pattern(c, 'XR.RRR.RR5.558.88', { low: 'D4' });
const drive = (c: Parameters<typeof pattern>[0]) => pattern(c, 'R.R.R.R.R.R.R.R.', { low: 'C2' });
const regentKit = (bars: number) =>
  drums(bars, 16, {
    kick: 'x..x..x.x..x..x.',
    snare: '....X.......X...',
    tom: '.'.repeat(60) + 'xxxx',
    crash: 'X' + '.'.repeat(127),
  });
const regentTimp = (c: Parameters<typeof pattern>[0]) => pattern(c, 'R...R...R.R.R...', { low: 'D2' });

const regentsCharge: SongDef = {
  id: 'regents-charge',
  name: "The Regent's Charge",
  region: 0,
  energy: 'intense',
  mood: 'any',
  bpm: 140,
  beats: 4,
  pitches: 'D E F G A B C C#',
  parts: {
    brass: { instrument: 'brass', volume: 0.8, pan: 0.1, reverb: 0.35 },
    horn: { instrument: 'horn', volume: 0.75, pan: -0.25, reverb: 0.4 },
    strings: { instrument: 'strings', volume: 0.6, pan: 0.3, reverb: 0.3 },
    cello: { instrument: 'cello', volume: 0.7, pan: -0.2, reverb: 0.25 },
    bass: { instrument: 'contrabass', volume: 0.7, reverb: 0.2 },
    choir: { instrument: 'choir', volume: 0.5, reverb: 0.55 },
    timpani: { instrument: 'timpani', volume: 0.7, reverb: 0.35 },
    taiko: { instrument: 'taiko', volume: 0.6, reverb: 0.35 },
    drums: { instrument: 'drums', volume: 0.55, reverb: 0.25 },
  },
  sections: {
    I: {
      chords: 'Dm | Dm | Dm | A',
      lines: {
        timpani: '!p (D2:s)x16 | !mp (D2:s)x16 | !mf (D2:s)x16 | !f (A2:s)x8 !ff (A2:s)x8 |',
        cello: drive,
        strings: (c) => '!mp ' + gallop(c),
        brass: rest(3) + ' | !ff [A3 C#4 E4]:h. r:q |',
        drums: rest(3) + ' | !mf (snare:s)x12 !ff (snare:s)x4 |',
      },
    },
    A: {
      chords: regentChordsA,
      lines: {
        brass: '!f ' + regentA,
        horn: '!mf ' + regentCounter,
        strings: (c) => '!mf ' + gallop(c),
        cello: drive,
        bass: (c) => pattern(c, 'R.......R...R...', { low: 'E1' }),
        timpani: regentTimp,
        drums: regentKit(8),
      },
    },
    A2: {
      chords: regentChordsA,
      lines: {
        brass: '!ff ' + regentA,
        horn: '!f ' + regentCounter,
        choir: (c) => '!mf ' + pad(c, { low: 'D4', high: 'A5', voices: 4 }),
        strings: (c) => '!f ' + gallop(c),
        cello: drive,
        bass: (c) => pattern(c, 'R.......R...R...', { low: 'E1' }),
        timpani: regentTimp,
        drums: regentKit(8),
      },
    },
    B: {
      chords: regentChordsB,
      lines: {
        horn: '!ff ' + regentB,
        brass: (c) => '!f ' + pad(c, { low: 'F3', high: 'F4', rhythm: [3, 3, 2, 3, 3, 2] }),
        choir: (c) => '!mf ' + pad(c, { low: 'D4', high: 'A5', voices: 4 }),
        strings: (c) => '!mf ' + gallop(c),
        cello: drive,
        bass: (c) => pattern(c, 'R.......R...R...', { low: 'E1' }),
        timpani: regentTimp,
        drums: regentKit(8),
      },
    },
    C: {
      chords: 'Dm | Dm | G | G | F | F | A | A',
      lines: {
        horn: `!f D5:h. E5:q | F5:h E5:q D5:q | D5:h. B4:q | G4:w | A4:h. C5:q | F5:h E5:q C5:q | C#5:h E5:h | A4:h. r:q |`,
        choir: (c) => '!mp ' + pad(c, { low: 'D4', high: 'A5', voices: 4 }),
        cello: (c) => '!mp ' + transpose(gallop(c), -24),
        taiko: drums(8, 16, { C3: 'X.....x.x.......' }),
        drums: drums(8, 16, { tom: '.'.repeat(96) + 'x...x...x.x.xxxx' + 'x.x.xxxxXxXxXXXX' }),
      },
    },
  },
  intro: ['I'],
  body: ['A', 'A2', 'B', 'C', 'A2', 'B'],
};

export const GREENMEADS: SongDef[] = [meadowWatch, bannersOnTheGreen, regentsCharge];
