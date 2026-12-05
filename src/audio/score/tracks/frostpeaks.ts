// The Frostpeaks: cold and Nordic. A celesta waltz in the snow; horns calling across
// the pass; an avalanche of strings, brass and choir for the ruler.

import { arp, drums, pad, pattern, transpose } from '../harmony';
import type { SongDef } from '../song';
import { everyBars, fillEvery, louder, rest, type C } from './common';

// ---------- Snowfall Vigil: calm, night (3/4) ----------

const snowA = `
  F#5:h D5:q | B5:h. | A5:q F#5:q D5:q | E5:h. |
  D5:q F#5:q B5:q | G5:h E5:q | A#5:q C#6:q F#6:q | F#6:h. |`;
const snowChordsA = 'Bm | G | D | A | Bm | Em | F# | F#';
const snowHarp = (c: C) => arp(c, [0, 1, 2, 3, 2, 1], { low: 'B2', high: 'B4' });
const snowStrings = (c: C) => '!pp ' + pad(c, { low: 'D4', high: 'B4' });
const snowCello = (c: C) => '!p ' + pattern(c, 'B-----------', { low: 'C2' });

const snowfallVigil: SongDef = {
  id: 'snowfall-vigil',
  name: 'Snowfall Vigil',
  region: 3,
  energy: 'calm',
  mood: 'night',
  bpm: 66,
  beats: 3,
  pitches: 'B C# D E F# G A A#',
  parts: louder({
    celesta: { instrument: 'celesta', volume: 0.75, pan: 0.15, reverb: 0.65 },
    flute: { instrument: 'flute', volume: 0.6, pan: 0.3, reverb: 0.6 },
    choir: { instrument: 'choir', volume: 0.6, pan: -0.1, reverb: 0.7 },
    harp: { instrument: 'harp', volume: 0.55, pan: -0.4, reverb: 0.55 },
    strings: { instrument: 'strings', volume: 0.5, pan: 0.2, reverb: 0.65 },
    cello: { instrument: 'cello', volume: 0.5, reverb: 0.45 },
  }, 1.3),
  sections: {
    I: { chords: 'Bm | Bm', lines: { harp: snowHarp, celesta: '!p r:h F#6:q | r:h. |' } },
    A: { chords: snowChordsA, lines: { celesta: '!mf ' + snowA, harp: snowHarp, strings: snowStrings, cello: snowCello } },
    B: {
      chords: 'G | A | F#m | Bm | G | A | F# | Bm',
      lines: {
        flute: '!mp D6:q B5:q G5:q | C#6:h A5:q | A5:q F#5:q C#5:q | D5:h. | B5:q D6:q G6:q | E6:h C#6:q | A#5:q C#6:q F#6:q | F#6:h. |',
        celesta: '!p r:h. | r:h E6:q | r:h. | r:h F#6:q | r:h. | r:h A6:q | r:h. | r:h B6:q |',
        harp: snowHarp,
        strings: snowStrings,
        cello: snowCello,
      },
    },
    A2: {
      chords: snowChordsA,
      lines: {
        celesta: '!mf ' + snowA,
        flute: '!pp ' + transpose(snowA, -12),
        choir: (c) => '!pp ' + pad(c, { low: 'D4', high: 'B4' }),
        harp: snowHarp,
        cello: snowCello,
      },
    },
    C: {
      chords: 'Em | Bm | G | D | Em | Bm | C#dim | F#',
      lines: {
        choir: '!mp E4:h. | F#4:h. | G4:h B4:q | A4:h. | G4:h E4:q | D4:h F#4:q | E4:h G4:q | F#4:h. |',
        strings: (c) => '!pp ' + pad(c, { low: 'B4', high: 'F#5' }),
        harp: snowHarp,
        cello: snowCello,
      },
    },
  },
  intro: ['I'],
  body: ['A', 'B', 'A2', 'C'],
};

// ---------- Horns of the Pass: middling, any ----------

const passA = `
  G3:q. D4:e D4:q G4:q | Bb4:q. G4:e Eb4:h | F4:q. D4:e Bb3:q D4:q | C4:h. F4:q |
  G4:q. A4:e Bb4:q D5:q | Eb5:q. D5:e Bb4:q G4:q | C5:q. Bb4:e G4:q Eb4:q | F#4:h. r:q |`;
const passB = `
  Eb5:q. D5:e C5:q G4:q | Bb4:q. A4:e G4:q D4:q | G4:q Bb4:q Eb5:q G5:q | F5:h. D5:q |
  Eb5:q. F5:e G5:q C6:q | Bb5:h. G5:q | G5:q. F5:e Eb5:q Bb4:q | A4:h F#4:h |`;
const passChordsA = 'Gm | Eb | Bb | F | Gm | Eb | Cm | D';
const passChordsB = 'Cm | Gm | Eb | Bb | Cm | Gm | Eb | D';
const climb = (c: C) => pattern(c, 'R.5.8.5.R.5.8.5.', { low: 'G3', flats: true });
const passBass = (c: C) => pattern(c, 'R.......R...5...', { low: 'E1', flats: true });
const passTimp = (c: C) => pattern(c, 'R.......R...R...', { low: 'D2', flats: true });
const passKit = (bars: number) => drums(bars, 16, { kick: 'x.......x.......', snare: '....x.......x...', tom: fillEvery(4, '........x.x.x.xx'), crash: everyBars(8) });

const hornsOfThePass: SongDef = {
  id: 'horns-pass',
  name: 'Horns of the Pass',
  region: 3,
  energy: 'mid',
  mood: 'any',
  bpm: 108,
  beats: 4,
  pitches: 'G A Bb C D Eb F F#',
  parts: {
    horn: { instrument: 'horn', volume: 0.85, pan: -0.15, reverb: 0.5 },
    strings: { instrument: 'strings', volume: 0.6, pan: 0.25, reverb: 0.45 },
    flute: { instrument: 'flute', volume: 0.6, pan: 0.35, reverb: 0.5 },
    celesta: { instrument: 'celesta', volume: 0.45, pan: 0.45, reverb: 0.6 },
    trombone: { instrument: 'trombone', volume: 0.55, pan: -0.3, reverb: 0.4 },
    choir: { instrument: 'choir', volume: 0.5, reverb: 0.6 },
    bass: { instrument: 'contrabass', volume: 0.65, reverb: 0.25 },
    timpani: { instrument: 'timpani', volume: 0.6, reverb: 0.4 },
    drums: { instrument: 'drums', volume: 0.5, reverb: 0.3 },
  },
  sections: {
    I: {
      chords: 'Gm | D',
      lines: {
        horn: '!f G3:q. D4:e G4:h | F#4:h. r:q |',
        timpani: '!mf G2:h. D2:q | !p (D2:s)x12 !f D2:q |',
      },
    },
    A: {
      chords: passChordsA,
      lines: { horn: '!f ' + passA, strings: (c) => '!mp ' + climb(c), bass: passBass, timpani: passTimp, drums: passKit(8) },
    },
    B: {
      chords: passChordsB,
      lines: {
        strings: '!f ' + passB,
        horn: (c) => '!mf ' + pad(c, { low: 'G3', high: 'G4', rhythm: [8, 8], flats: true }),
        trombone: (c) => '!mf ' + pattern(c, 'R-------5-------', { low: 'E2', flats: true }),
        bass: passBass,
        timpani: passTimp,
        drums: passKit(8),
      },
    },
    C: {
      chords: 'Eb | F | Gm | Gm | Eb | F | D | D',
      lines: {
        flute: '!mf G5:h Bb5:h | A5:h C6:h | D6:h. Bb5:q | G5:w | G5:q Bb5:q Eb6:q D6:q | C6:q A5:q F5:q C6:q | A5:h F#5:h | D5:w |',
        celesta: (c) => '!p ' + arp(c, [0, 1, 2, 3, 4, 3, 2, 1], { low: 'G5', step: 2, flats: true }),
        choir: (c) => '!p ' + pad(c, { low: 'D4', high: 'Bb4', flats: true }),
        bass: (c) => pattern(c, 'R---------------', { low: 'E1', flats: true }),
      },
    },
    A2: {
      chords: passChordsA,
      lines: {
        horn: '!ff ' + passA,
        trombone: '!f ' + transpose(passA, -12, true),
        strings: (c) => '!mf ' + climb(c),
        choir: (c) => '!mp ' + pad(c, { low: 'D4', high: 'Bb4', flats: true }),
        bass: passBass,
        timpani: passTimp,
        drums: passKit(8),
      },
    },
    B2: {
      chords: passChordsB,
      lines: {
        strings: '!f ' + passB,
        flute: '!mf ' + passB,
        horn: (c) => '!f ' + pad(c, { low: 'G3', high: 'G4', rhythm: [3, 1, 4, 3, 1, 4], flats: true }),
        bass: passBass,
        timpani: passTimp,
        drums: passKit(8),
      },
    },
  },
  intro: ['I'],
  body: ['A', 'B', 'C', 'A2', 'B2'],
};

// ---------- Avalanche: intense, the Frostpeaks' ruler ----------

const avalancheA = `
  C5:h. G4:q | Ab4:q. C5:e Eb5:h | Bb4:q. G4:e Eb4:q G4:q | F4:h. D4:q |
  Eb4:q. F4:e G4:q C5:q | Eb5:q. D5:e C5:q Ab4:q | Ab4:q. G4:e F4:q C5:q | B4:h D5:h |`;
const avalancheCounter = `Eb4:w | Eb4:w | G3:w | Bb3:h F3:h | G3:w | Ab3:w | C4:w | D4:h B3:h |`;
const avalancheB = `
  F4:h. Ab4:q | G4:h Eb4:h | C5:h. Ab4:q | Bb4:w |
  C5:q. Bb4:e Ab4:q F4:q | G4:q. Ab4:e G4:q Eb4:q | Eb4:h C4:h | D4:w |`;
const avalancheChordsA = 'Cm | Ab | Eb | Bb | Cm | Ab | Fm | G';
const avalancheChordsB = 'Fm | Cm | Ab | Eb | Fm | Cm | Ab | G';
const rush = (c: C) => pattern(c, 'abcbabcbabcbabcb', { low: 'C4', flats: true });
const pound = (c: C) => pattern(c, 'R.R.R.R.R.R.R.R.', { low: 'C2', flats: true });
const avBass = (c: C) => pattern(c, 'R.......R..R..R.', { low: 'E1', flats: true });
const avTimp = (c: C) => pattern(c, 'R..R..R.R...R...', { low: 'D2', flats: true });
const avKit = (bars: number) =>
  drums(bars, 16, { kick: 'x..x..x.x..x..x.', snare: '....X.......X..x', hat: 'x.x.x.x.x.x.x.x.', crash: everyBars(8), tom: fillEvery(4, '........x.x.xxxx') });

const avalanche: SongDef = {
  id: 'avalanche',
  name: 'Avalanche',
  region: 3,
  energy: 'intense',
  mood: 'any',
  bpm: 152,
  beats: 4,
  pitches: 'C D Eb F G Ab Bb B',
  parts: {
    brass: { instrument: 'brass', volume: 0.8, pan: 0.1, reverb: 0.35 },
    horn: { instrument: 'horn', volume: 0.7, pan: -0.25, reverb: 0.4 },
    choir: { instrument: 'choir', volume: 0.65, reverb: 0.6 },
    strings: { instrument: 'strings', volume: 0.6, pan: 0.3, reverb: 0.35 },
    cello: { instrument: 'cello', volume: 0.7, pan: -0.2, reverb: 0.25 },
    bass: { instrument: 'contrabass', volume: 0.7, reverb: 0.2 },
    timpani: { instrument: 'timpani', volume: 0.7, reverb: 0.4 },
    taiko: { instrument: 'taiko', volume: 0.6, reverb: 0.4 },
    drums: { instrument: 'drums', volume: 0.5, reverb: 0.25 },
  },
  sections: {
    I: {
      chords: 'Cm | Cm | Ab | G',
      lines: {
        strings: (c) => '!mf ' + rush(c),
        timpani: '!p (C3:s)x16 | !mp (C3:s)x16 | !mf (Ab2:s)x16 | !f (G2:s)x12 !ff (G2:s)x4 |',
        brass: rest(3) + ' | !ff [G3 B3 D4]:h. r:q |',
        drums: rest(3) + ' | !mf (snare:s)x12 !ff (snare:s)x4 |',
      },
    },
    A: {
      chords: avalancheChordsA,
      lines: { brass: '!f ' + avalancheA, horn: '!mf ' + avalancheCounter, strings: rush, cello: pound, bass: avBass, timpani: avTimp, drums: avKit(8) },
    },
    A2: {
      chords: avalancheChordsA,
      lines: {
        brass: '!ff ' + avalancheA,
        horn: '!f ' + avalancheCounter,
        choir: (c) => '!mf ' + pad(c, { low: 'C4', high: 'G5', voices: 4, flats: true }),
        strings: rush,
        cello: pound,
        bass: avBass,
        timpani: avTimp,
        drums: avKit(8),
      },
    },
    B: {
      chords: avalancheChordsB,
      lines: {
        choir: '!ff ' + avalancheB,
        horn: '!f ' + avalancheB,
        brass: (c) => '!f ' + pad(c, { low: 'Eb3', high: 'Eb4', rhythm: [3, 3, 2, 3, 3, 2], flats: true }),
        strings: rush,
        cello: pound,
        bass: avBass,
        timpani: avTimp,
        drums: avKit(8),
      },
    },
    C: {
      chords: 'Ab | Bb | Cm | Cm | Ab | Bb | G | G',
      lines: {
        strings: '!ff C6:h. Eb6:q | D6:h Bb5:h | G5:w | G5:h. r:q | Ab5:q C6:q Eb6:q Ab6:q | F6:h D6:h | D6:q B5:q G5:q D6:q | B5:w |',
        cello: (c) => transpose(rush(c), -24, true),
        horn: (c) => '!f ' + pad(c, { low: 'G3', high: 'G4', rhythm: [8, 8], flats: true }),
        choir: (c) => '!mf ' + pad(c, { low: 'C4', high: 'G5', voices: 4, flats: true }),
        bass: avBass,
        timpani: avTimp,
        drums: avKit(8),
      },
    },
    D: {
      chords: 'Cm | Cm | Ab | Ab | Fm | Fm | G | G',
      lines: {
        brass: '!mf C4:w | Eb4:w | Eb4:w | C4:w | !f F4:w | Ab4:w | !ff G4:w | B4:w |',
        cello: (c) => '!mp ' + transpose(rush(c), -24, true),
        choir: (c) => '!p ' + pad(c, { low: 'C4', high: 'G4', flats: true }),
        taiko: drums(8, 16, { C3: 'X.......x.......' }),
        timpani: '!p (C3:s)x16 | (C3:s)x16 | !mp (Ab2:s)x16 | (Ab2:s)x16 | !mf (F2:s)x16 | (F2:s)x16 | !f (G2:s)x16 | !ff (G2:s)x16 |',
        drums: drums(8, 16, { tom: fillEvery(2, 'x.......x.x.x.x.'), snare: fillEvery(8, 'xxxxxxxxXXXXXXXX') }),
      },
    },
  },
  intro: ['I'],
  body: ['A', 'A2', 'B', 'C', 'D', 'A2', 'B'],
};

export const FROSTPEAKS: SongDef[] = [snowfallVigil, hornsOfThePass, avalanche];
