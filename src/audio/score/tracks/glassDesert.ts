// The Glass Desert: Middle-Eastern scales (phrygian dominant, double harmonic).
// Oboe over a sitar drone; a sitar caravan over pizzicato and hand drums; brass and
// taiko for the duel at the Sun-Throne.

import { arp, drums, pad, pattern, transpose } from '../harmony';
import type { SongDef } from '../song';
import { everyBars, fillEvery, louder, rest, type C } from './common';

// ---------- Mirage: calm, day ----------

const mirageA = `
  A4:h. F#4:q | G4:q. F#4:e Eb4:h | D4:h. r:q | C5:q. Bb4:e G4:q Eb4:q |
  D5:q. C5:e Bb4:h | Bb4:q. A4:e G4:q Eb4:q | G4:q. F#4:e Eb4:q C4:q | D4:w |`;
const mirageChordsA = 'D | Eb | D | Cm | Gm | Eb | Cm | D';
const drone = (bars: number) => Array(bars).fill('D3:e D4:s D4:s A3:e D4:e D3:e D4:s D4:s A3:e D4:e').join(' | ');
const mirageHarp = (c: C) => arp(c, [0, 1, 2, 3, 2, 1, 2, 3], { low: 'D4', step: 2, flats: true });
const mirageStrings = (c: C) => '!pp ' + pad(c, { low: 'D4', high: 'A4', flats: true });
const sand = (bars: number) => drums(bars, 16, { conga: 'o.....o...o.....' });

const mirage: SongDef = {
  id: 'mirage',
  name: 'Mirage',
  region: 2,
  energy: 'calm',
  mood: 'day',
  bpm: 80,
  beats: 4,
  pitches: 'D Eb F# G A Bb C',
  parts: louder({
    oboe: { instrument: 'oboe', volume: 0.75, pan: 0.1, reverb: 0.5 },
    flute: { instrument: 'flute', volume: 0.6, pan: 0.35, reverb: 0.55 },
    sitar: { instrument: 'sitar', volume: 0.5, pan: -0.35, reverb: 0.45 },
    harp: { instrument: 'harp', volume: 0.45, pan: 0.4, reverb: 0.5 },
    strings: { instrument: 'strings', volume: 0.5, pan: -0.1, reverb: 0.6 },
    cello: { instrument: 'cello', volume: 0.5, reverb: 0.4 },
    drums: { instrument: 'drums', volume: 0.5, reverb: 0.4 },
  }, 1.3),
  sections: {
    I: { chords: 'D | D', lines: { sitar: '!mp ' + drone(2), drums: sand(2) } },
    A: {
      chords: mirageChordsA,
      lines: {
        oboe: '!mf ' + mirageA,
        sitar: '!p ' + drone(8),
        strings: mirageStrings,
        cello: (c) => '!p ' + pattern(c, 'R---------------', { low: 'C2', flats: true }),
        drums: sand(8),
      },
    },
    B: {
      chords: 'Gm | Cm | D | D | Gm | Eb | Cm | D',
      lines: {
        flute: '!mf D6:h. Bb5:q | C6:q. Bb5:e G5:h | A5:q F#5:q D5:h | r:w | G5:q. A5:e Bb5:q D6:q | Eb6:h. D6:q | C6:q. Bb5:e A5:q G5:q | F#5:w |',
        oboe: '!p Bb4:w | G4:w | F#4:w | A4:w | Bb4:w | G4:w | Eb4:w | D4:w |',
        harp: mirageHarp,
        strings: mirageStrings,
        cello: (c) => '!p ' + pattern(c, 'R-------5-------', { low: 'C2', flats: true }),
        drums: sand(8),
      },
    },
    A2: {
      chords: mirageChordsA,
      lines: {
        oboe: '!mf ' + mirageA,
        flute: '!mp ' + transpose(mirageA, 12, true),
        sitar: '!p ' + drone(8),
        harp: mirageHarp,
        strings: mirageStrings,
        cello: (c) => '!p ' + pattern(c, 'R---------------', { low: 'C2', flats: true }),
        drums: sand(8),
      },
    },
    C: {
      chords: 'D | Eb | D | D',
      lines: {
        sitar: '!mf A4:q Bb4:e A4:e G4:q F#4:q | G4:q. F#4:e Eb4:h | D4:q. Eb4:e F#4:q A4:q | D5:w |',
        strings: mirageStrings,
        cello: (c) => '!p ' + pattern(c, 'R---------------', { low: 'C2', flats: true }),
      },
    },
  },
  intro: ['I'],
  body: ['A', 'B', 'A2', 'C'],
};

// ---------- Caravan Blades: middling, day ----------

const caravanA = `
  E4:e F4:e E4:e D4:e C#4:q A3:q | D4:e F4:e Bb4:q. A4:e F4:q | A4:q. G#4:e A4:q C#5:q | D5:q. C#5:e Bb4:q F4:q |
  A4:e Bb4:e A4:e G#4:e A4:q D5:q | E5:q. D5:e C#5:q G#4:q | F4:q. E4:e D4:q Bb3:q | A3:h. r:q |`;
const caravanB = `
  F5:q. E5:e D5:q A4:q | Bb4:q. A4:e F4:q D4:q | E4:q. F4:e G#4:q C#5:q | A4:h. r:q |
  D5:q. E5:e F5:q A5:q | Bb5:h. A5:e G#5:e | F5:q E5:q D5:q Bb4:q | C#5:w |`;
const caravanChordsA = 'A | Bb | A | Bb | Dm | C#m | Bb | A';
const caravanChordsB = 'Dm | Bb | C#m | A | Dm | Bb | Bb | A';
const trot = (c: C) => pattern(c, 'R.8.5.8.R.8.5.8.', { low: 'A2', flats: true });
const caravanKit = (bars: number) =>
  drums(bars, 16, { conga: 'x..x..x.x.x.x...', tamb: '....x.......x...', kick: 'x.......x.x.....', ftom: fillEvery(8, '........x.x.xxxx') });
const caravanBass = (c: C) => pattern(c, 'R.......R.R.....', { low: 'E1', flats: true });

const caravanBlades: SongDef = {
  id: 'caravan-blades',
  name: 'Caravan Blades',
  region: 2,
  energy: 'mid',
  mood: 'day',
  bpm: 120,
  beats: 4,
  pitches: 'A Bb C# D E F G#',
  parts: {
    sitar: { instrument: 'sitar', volume: 0.8, pan: -0.15, reverb: 0.35 },
    oboe: { instrument: 'oboe', volume: 0.7, pan: 0.2, reverb: 0.4 },
    strings: { instrument: 'strings', volume: 0.6, pan: 0.3, reverb: 0.4 },
    pizz: { instrument: 'pizzicato', volume: 0.65, pan: -0.3, reverb: 0.25 },
    bass: { instrument: 'contrabass', volume: 0.65, reverb: 0.2 },
    taiko: { instrument: 'taiko', volume: 0.6, reverb: 0.35 },
    drums: { instrument: 'drums', volume: 0.55, pan: 0.1, reverb: 0.3 },
  },
  sections: {
    I: { chords: 'A | Bb', lines: { pizz: trot, drums: drums(2, 16, { conga: 'x..x..x.x.x.x...' }) } },
    A: {
      chords: caravanChordsA,
      lines: { sitar: '!f ' + caravanA, pizz: trot, bass: caravanBass, strings: (c) => '!p ' + pad(c, { low: 'D4', high: 'A4', flats: true }), drums: caravanKit(8) },
    },
    B: {
      chords: caravanChordsB,
      lines: {
        oboe: '!f ' + caravanB,
        sitar: '!mp D4:w | D4:w | C#4:w | C#4:w | F4:w | F4:w | D4:h E4:h | E4:w |',
        pizz: trot,
        bass: caravanBass,
        strings: (c) => '!mp ' + pad(c, { low: 'D4', high: 'A4', flats: true, rhythm: [3, 3, 2, 3, 3, 2] }),
        drums: caravanKit(8),
      },
    },
    C: {
      chords: 'A | A | Bb | Bb | A | A | Bb | A',
      lines: {
        strings: '!mf A3:h. Bb3:q | C#4:h. D4:q | D4:h F4:h | Bb3:w | E4:h. F4:q | G#4:h A4:h | Bb4:q A4:q G#4:q F4:q | E4:w |',
        taiko: drums(8, 16, { C3: 'X.....x...x.x...' }),
        bass: caravanBass,
        drums: drums(8, 16, { conga: 'x.x.x..xx.x.x..x', tamb: 'o.o.o.o.o.o.o.o.' }),
      },
    },
    A2: {
      chords: caravanChordsA,
      lines: {
        sitar: '!f ' + caravanA,
        oboe: '!mf ' + transpose(caravanA, 12, true),
        pizz: trot,
        bass: caravanBass,
        strings: (c) => '!mp ' + pad(c, { low: 'D4', high: 'A4', flats: true }),
        taiko: drums(8, 16, { C3: everyBars(2) }),
        drums: caravanKit(8),
      },
    },
  },
  intro: ['I'],
  body: ['A', 'B', 'C', 'A2', 'B'],
};

// ---------- Sun-Throne Duel: intense, the Desert's ruler ----------

const duelA = `
  E4:q. B4:e B4:q G#4:q | A4:q. C5:e C5:q F4:q | G#4:q. B4:e E5:q D5:q | D5:h. A4:q |
  C5:q. B4:e A4:q E4:q | F4:q. G#4:e A4:q C5:q | B4:q. D5:e G#4:q B4:q | E5:h. r:q |`;
const duelCounter = `
  G#3:h B3:h | A3:h C4:h | B3:h G#3:h | A3:h F3:h | E3:h A3:h | C4:h A3:h | D4:h B3:h | G#3:w |`;
const duelB = `
  E4:h. C4:q | D4:h. F4:q | G#4:q. A4:e B4:q E5:q | E5:h. r:q |
  F5:h. C5:q | D5:q. C5:e A4:q F4:q | G#4:q. A4:e B4:q D5:q | E5:w |`;
const duelChordsA = 'E | F | E | Dm | Am | F | G#dim | E';
const duelChordsB = 'Am | Dm | E | E | F | Dm | E | E';
const blades = (c: C) => pattern(c, 'XRR8RR5RRXRR8RR5R8', { low: 'E4' });
const duelKit = (bars: number) =>
  drums(bars, 16, { kick: 'x..x..x.x..x..x.', snare: '....X.......X...', tamb: 'x.x.x.x.x.x.x.x.', crash: everyBars(8), tom: fillEvery(4, '..........x.xxxx') });
const duelTaiko = (bars: number) => drums(bars, 16, { C3: 'X..x..x.X.......' });
const duelTimp = (c: C) => pattern(c, 'R...R...R.R.R...', { low: 'D2' });

const sunThroneDuel: SongDef = {
  id: 'sun-throne',
  name: 'Sun-Throne Duel',
  region: 2,
  energy: 'intense',
  mood: 'any',
  bpm: 144,
  beats: 4,
  pitches: 'E F G# A B C D',
  parts: {
    brass: { instrument: 'brass', volume: 0.8, pan: 0.1, reverb: 0.35 },
    horn: { instrument: 'horn', volume: 0.7, pan: -0.25, reverb: 0.4 },
    sitar: { instrument: 'sitar', volume: 0.7, pan: -0.35, reverb: 0.3 },
    choir: { instrument: 'choir', volume: 0.6, reverb: 0.55 },
    strings: { instrument: 'strings', volume: 0.6, pan: 0.3, reverb: 0.3 },
    cello: { instrument: 'cello', volume: 0.65, pan: -0.15, reverb: 0.25 },
    bass: { instrument: 'contrabass', volume: 0.7, reverb: 0.2 },
    timpani: { instrument: 'timpani', volume: 0.65, reverb: 0.35 },
    taiko: { instrument: 'taiko', volume: 0.65, reverb: 0.35 },
    drums: { instrument: 'drums', volume: 0.5, reverb: 0.25 },
  },
  sections: {
    I: {
      chords: 'E | E | F | E',
      lines: {
        strings: (c) => '!mf ' + blades(c),
        taiko: duelTaiko(4),
        timpani: '!p (E2:s)x16 | !mp (E2:s)x16 | !mf (F2:s)x16 | !ff E2:q r:q r:h |',
        brass: rest(3) + ' | !ff [E4 G#4 B4]:h. r:q |',
      },
    },
    A: {
      chords: duelChordsA,
      lines: {
        brass: '!f ' + duelA,
        horn: '!mf ' + duelCounter,
        strings: blades,
        cello: (c) => pattern(c, 'R.R.R.R.R.R.R.R.', { low: 'C2' }),
        bass: (c) => pattern(c, 'R.......R...R...', { low: 'E1' }),
        timpani: duelTimp,
        taiko: duelTaiko(8),
        drums: duelKit(8),
      },
    },
    A2: {
      chords: duelChordsA,
      lines: {
        brass: '!ff ' + duelA,
        sitar: '!f ' + duelA,
        horn: '!f ' + duelCounter,
        choir: (c) => '!mf ' + pad(c, { low: 'E4', high: 'B5', voices: 4 }),
        strings: blades,
        cello: (c) => pattern(c, 'R.R.R.R.R.R.R.R.', { low: 'C2' }),
        bass: (c) => pattern(c, 'R.......R...R...', { low: 'E1' }),
        timpani: duelTimp,
        taiko: duelTaiko(8),
        drums: duelKit(8),
      },
    },
    B: {
      chords: duelChordsB,
      lines: {
        choir: '!ff ' + duelB,
        horn: '!f ' + duelB,
        brass: (c) => '!f ' + pad(c, { low: 'E3', high: 'E4', rhythm: [3, 3, 2, 3, 3, 2] }),
        strings: blades,
        cello: (c) => pattern(c, 'R.R.R.R.R.R.R.R.', { low: 'C2' }),
        bass: (c) => pattern(c, 'R.......R...R...', { low: 'E1' }),
        timpani: duelTimp,
        taiko: duelTaiko(8),
        drums: duelKit(8),
      },
    },
    C: {
      chords: 'E | E | F | F | E | E | Dm | E',
      lines: {
        sitar: `!f E4:e F4:e G#4:e A4:e B4:q. A4:e | G#4:q F4:q E4:h | F4:e G#4:e A4:e C5:e B4:q A4:q | A4:h. r:q |
          B4:e C5:e B4:e A4:e G#4:q F4:q | E4:q. F4:e G#4:q B4:q | A4:q. F4:e D4:q F4:q | E4:w |`,
        cello: (c) => '!mp ' + pattern(c, 'R.R.R.R.R.R.R.R.', { low: 'C2' }),
        taiko: drums(8, 16, { C3: 'X..x..x.X..x.xxx' }),
        drums: drums(8, 16, { tamb: 'x.x.x.x.x.x.x.x.', tom: fillEvery(8, 'x.x.x.x.xxxxXXXX') }),
      },
    },
  },
  intro: ['I'],
  body: ['A', 'A2', 'B', 'C', 'A2', 'B'],
};

export const GLASS_DESERT: SongDef[] = [mirage, caravanBlades, sunThroneDuel];
