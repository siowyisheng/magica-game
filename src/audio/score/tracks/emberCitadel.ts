// The Ember Citadel: dark and martial. A cello lament in the ashen halls; trombones
// and taiko at the forge; everything at once for the Oni on his throne.

import { arp, drums, pad, pattern, transpose } from '../harmony';
import type { SongDef } from '../song';
import { everyBars, fillEvery, louder, rest, type C } from './common';

// ---------- Ashen Halls: calm, night ----------

const ashenA = `
  A3:h. F3:q | D4:q. C#4:e D4:q F4:q | G4:h. Bb3:q | A3:h. r:q |
  F4:q. E4:e D4:q A3:q | Bb3:q. A3:e G3:q D4:q | G4:q. F4:e E4:q Bb3:q | C#4:h A3:h |`;
const ashenChordsA = 'Dm | Bb | Gm | A | Dm | Gm | Edim | A';
const ashenChoir = (c: C) => '!pp ' + pad(c, { low: 'D4', high: 'A4', flats: true });
const ashenHarp = (c: C) => arp(c, [0, 2, 1, 3], { low: 'D3', high: 'D5', step: 4, flats: true });
const ashenBass = (c: C) => '!p ' + pattern(c, 'R---------------', { low: 'E1', flats: true });

const ashenHalls: SongDef = {
  id: 'ashen-halls',
  name: 'Ashen Halls',
  region: 4,
  energy: 'calm',
  mood: 'night',
  bpm: 76,
  beats: 4,
  pitches: 'D E F G A Bb C#',
  parts: louder({
    cello: { instrument: 'cello', volume: 0.85, pan: -0.1, reverb: 0.5 },
    clarinet: { instrument: 'clarinet', volume: 0.7, pan: 0.2, reverb: 0.5 },
    choir: { instrument: 'choir', volume: 0.55, reverb: 0.7 },
    harp: { instrument: 'harp', volume: 0.5, pan: 0.4, reverb: 0.55 },
    strings: { instrument: 'strings', volume: 0.45, pan: 0.25, reverb: 0.6 },
    bass: { instrument: 'contrabass', volume: 0.55, reverb: 0.4 },
    timpani: { instrument: 'timpani', volume: 0.45, reverb: 0.6 },
  }, 1.3),
  sections: {
    I: { chords: 'Dm | A', lines: { harp: ashenHarp, timpani: '!p D2:w | A2:w |' } },
    A: {
      chords: ashenChordsA,
      lines: { cello: '!mf ' + ashenA, choir: ashenChoir, harp: ashenHarp, bass: ashenBass, timpani: '!pp D2:w | r:w | r:w | A2:w | D2:w | r:w | r:w | A2:w |' },
    },
    B: {
      chords: 'Gm | Dm | Bb | A | Gm | Dm | Edim | A7',
      lines: {
        clarinet: '!mf D5:h. Bb4:q | A4:h F4:h | F4:q. G4:e A4:q D5:q | C#5:w | Bb4:h. G4:q | A4:q. F4:e D4:q F4:q | E4:q. F4:e G4:q Bb4:q | A4:h G4:h |',
        cello: (c) => '!p ' + pattern(c, 'R-------5-------', { low: 'C2', flats: true }),
        strings: (c) => '!pp ' + pad(c, { low: 'D4', high: 'A4', flats: true }),
        harp: ashenHarp,
        bass: ashenBass,
      },
    },
    A2: {
      chords: ashenChordsA,
      lines: {
        cello: '!mf ' + ashenA,
        clarinet: '!p ' + transpose(ashenA, 12, true),
        choir: (c) => '!p ' + pad(c, { low: 'D4', high: 'A4', voices: 4, flats: true }),
        harp: ashenHarp,
        bass: ashenBass,
        timpani: '!pp D2:w | r:w | r:w | A2:w | D2:w | r:w | r:w | A2:w |',
      },
    },
    C: {
      chords: 'Bb | Gm | A | A',
      lines: {
        cello: '!mp D4:w | Bb3:w | C#4:w | A3:w |',
        choir: (c) => '!pp ' + pad(c, { low: 'D4', high: 'A4', flats: true }),
        bass: ashenBass,
        timpani: '!pp r:w | r:w | !p (A2:s)x16 | !mp A2:q r:q r:h |',
      },
    },
  },
  intro: ['I'],
  body: ['A', 'B', 'A2', 'C'],
};

// ---------- Forge of War: middling, any ----------

const forgeA = `
  A2:q. E3:e E3:q A3:q | Bb3:q. A3:e F3:q D3:q | E3:q. F3:e E3:q C3:q | D3:h. G3:q |
  A3:q. Bb3:e A3:q F3:q | D4:q. C4:e Bb3:q F3:q | G3:q. A3:e Bb3:q D4:q | E4:h A3:h |`;
const forgeB = `
  F4:q. E4:e D4:q A4:q | C5:q. Bb4:e A4:q E4:q | D4:q. F4:e Bb4:q D5:q | E5:h. C5:q |
  F5:q. E5:e D5:q A4:q | C5:q. Bb4:e A4:q E4:q | F4:q. G4:e Bb4:q D5:q | D5:h. r:q |`;
const forgeChordsA = 'Am | Bb | Am | Gm | Dm | Bb | Gm | Am';
const forgeChordsB = 'Dm | Am | Bb | C | Dm | Am | Bb | Bb';
const hammer = (c: C) => pattern(c, 'R.R.b.R.R.R.b.R.', { low: 'A3', flats: true });
const forgeBass = (c: C) => pattern(c, 'R.....R.R.......', { low: 'E1', flats: true });
const anvil = (bars: number) => drums(bars, 16, { C3: 'X..x..x.X...x...' });
const forgeKit = (bars: number) => drums(bars, 16, { kick: 'x.....x.x.......', snare: '....X.......X...', tamb: '..x...x...x...x.', crash: everyBars(8), tom: fillEvery(8, '........x.x.xxxx') });

const forgeOfWar: SongDef = {
  id: 'forge-of-war',
  name: 'Forge of War',
  region: 4,
  energy: 'mid',
  mood: 'any',
  bpm: 126,
  beats: 4,
  pitches: 'A Bb C D E F G',
  parts: {
    trombone: { instrument: 'trombone', volume: 0.85, pan: -0.15, reverb: 0.35 },
    brass: { instrument: 'brass', volume: 0.7, pan: 0.15, reverb: 0.35 },
    horn: { instrument: 'horn', volume: 0.7, pan: -0.3, reverb: 0.45 },
    choir: { instrument: 'choir', volume: 0.55, reverb: 0.6 },
    strings: { instrument: 'strings', volume: 0.6, pan: 0.3, reverb: 0.35 },
    bass: { instrument: 'contrabass', volume: 0.7, reverb: 0.2 },
    taiko: { instrument: 'taiko', volume: 0.7, reverb: 0.35 },
    drums: { instrument: 'drums', volume: 0.5, reverb: 0.25 },
  },
  sections: {
    I: { chords: 'Am | Bb', lines: { taiko: anvil(2), trombone: '!mf A2:w | Bb2:h. r:q |' } },
    A: {
      chords: forgeChordsA,
      lines: { trombone: '!f ' + forgeA, strings: (c) => '!mp ' + hammer(c), bass: forgeBass, taiko: anvil(8), drums: forgeKit(8) },
    },
    B: {
      chords: forgeChordsB,
      lines: {
        brass: '!f ' + forgeB,
        trombone: (c) => '!mf ' + pattern(c, 'R-------R---5---', { low: 'E2', flats: true }),
        strings: (c) => '!mp ' + hammer(c),
        choir: (c) => '!mp ' + pad(c, { low: 'D4', high: 'A4', flats: true }),
        bass: forgeBass,
        taiko: anvil(8),
        drums: forgeKit(8),
      },
    },
    C: {
      chords: 'F | Gm | Am | Am | F | Gm | Bb | Bb',
      lines: {
        horn: '!f C5:h. A4:q | Bb4:h. D5:q | E5:h C5:h | A4:w | F4:q. G4:e A4:q C5:q | D5:q. C5:e Bb4:q G4:q | F4:q. G4:e Bb4:q D5:q | F5:w |',
        choir: (c) => '!mf ' + pad(c, { low: 'C4', high: 'C5', voices: 4, flats: true }),
        strings: (c) => '!p ' + pad(c, { low: 'A3', high: 'F4', flats: true, rhythm: [4, 4, 4, 4] }),
        bass: (c) => pattern(c, 'R-------R-------', { low: 'E1', flats: true }),
        taiko: drums(8, 16, { C3: 'X.......X.......' }),
      },
    },
    A2: {
      chords: forgeChordsA,
      lines: {
        trombone: '!ff ' + forgeA,
        horn: '!f ' + transpose(forgeA, 12, true),
        brass: (c) => '!mf ' + pad(c, { low: 'F3', high: 'F4', flats: true, rhythm: [3, 3, 2, 3, 3, 2] }),
        strings: (c) => '!mf ' + hammer(c),
        bass: forgeBass,
        taiko: anvil(8),
        drums: forgeKit(8),
      },
    },
    D: {
      chords: 'Am | Am | Bb | Bb | Am | Am | Gm | Am',
      lines: {
        taiko: drums(8, 16, { C3: 'X..x..x.X..x.x.x' }),
        trombone: (c) => '!mf ' + pattern(c, 'R..R..R.R.......', { low: 'E2', flats: true }),
        choir: (c) => '!p ' + pad(c, { low: 'D4', high: 'A4', flats: true }),
        bass: forgeBass,
        drums: drums(8, 16, { tamb: 'x.x.x.x.x.x.x.x.', tom: fillEvery(4, 'x.x.x.x.xxxxXXXX') }),
      },
    },
  },
  intro: ['I'],
  body: ['A', 'B', 'C', 'A2', 'D', 'B'],
};

// ---------- The Oni's Throne: intense, the Citadel's ruler (Battle 30) ----------

const oniA = `
  C#4:q. G#4:e G#4:q C#5:q | E5:q. C#5:e A4:h | F#4:q. A4:e C#5:q F#4:q | G#4:h. C5:q |
  E5:q. D#5:e C#5:q G#4:q | A4:q. C#5:e E5:q A4:q | F#4:q. A4:e D#5:q C#5:q | C5:h G#4:h |`;
const oniCounter = `E4:w | E4:w | C#4:w | C4:h D#4:h | G#3:w | C#4:w | A3:w | G#3:w |`;
const oniB = `
  C#5:h. E5:q | E5:h B4:h | A4:h. C#5:q | G#4:h E4:h |
  A4:q. B4:e C#5:q E5:q | G#5:h. E5:q | D#5:q. C5:e G#4:q D#5:q | C5:w |`;
const oniChordsA = 'C#m | A | F#m | G# | C#m | A | D#dim | G#';
const oniChordsB = 'A | E | F#m | C#m | A | E | G# | G#';
const fury = (c: C) => pattern(c, 'XRR8RR5RRXRR8RR5R8', { low: 'C#4' });
const oniPound = (c: C) => pattern(c, 'R.R.R.R.R.R.R.R.', { low: 'C2' });
const oniBass = (c: C) => pattern(c, 'R..R..R.R..R..R.', { low: 'E1' });
const oniTimp = (c: C) => pattern(c, 'R..R..R.R.R.R...', { low: 'D2' });
const oniTaiko = (bars: number) => drums(bars, 16, { C3: 'X..x..x.X..x..x.' });
const oniKit = (bars: number) =>
  drums(bars, 16, { kick: 'x.xx..x.x.xx..x.', snare: '....X.......X...', hat: 'x.x.x.x.x.x.x.x.', crash: everyBars(4), tom: fillEvery(4, '........xxxxXXXX') });

const onisThrone: SongDef = {
  id: 'onis-throne',
  name: "The Oni's Throne",
  region: 4,
  energy: 'intense',
  mood: 'any',
  bpm: 160,
  beats: 4,
  pitches: 'C# D# E F# G# A B C',
  parts: {
    brass: { instrument: 'brass', volume: 0.85, pan: 0.1, reverb: 0.35 },
    horn: { instrument: 'horn', volume: 0.75, pan: -0.25, reverb: 0.4 },
    trombone: { instrument: 'trombone', volume: 0.65, pan: -0.35, reverb: 0.35 },
    choir: { instrument: 'choir', volume: 0.7, reverb: 0.6 },
    strings: { instrument: 'strings', volume: 0.6, pan: 0.3, reverb: 0.35 },
    cello: { instrument: 'cello', volume: 0.7, pan: -0.2, reverb: 0.25 },
    bass: { instrument: 'contrabass', volume: 0.7, reverb: 0.2 },
    timpani: { instrument: 'timpani', volume: 0.7, reverb: 0.4 },
    taiko: { instrument: 'taiko', volume: 0.7, reverb: 0.4 },
    drums: { instrument: 'drums', volume: 0.5, reverb: 0.25 },
  },
  sections: {
    I: {
      chords: 'C#m | C#m | A | G#',
      lines: {
        cello: oniPound,
        taiko: oniTaiko(4),
        timpani: '!p (C#3:s)x16 | !mp (C#3:s)x16 | !mf (A2:s)x16 | !f (G#2:s)x12 !ff (G#2:s)x4 |',
        choir: rest(2) + ' | !mf [C#4 E4 A4]:w | !ff [C4 D#4 G#4]:w |',
        brass: rest(3) + ' | !ff [G#3 C4 D#4]:h. r:q |',
      },
    },
    A: {
      chords: oniChordsA,
      lines: { brass: '!f ' + oniA, horn: '!mf ' + oniCounter, strings: fury, cello: oniPound, bass: oniBass, timpani: oniTimp, taiko: oniTaiko(8), drums: oniKit(8) },
    },
    A2: {
      chords: oniChordsA,
      lines: {
        brass: '!ff ' + oniA,
        horn: '!f ' + oniCounter,
        trombone: '!f ' + transpose(oniA, -12),
        choir: (c) => '!mf ' + pad(c, { low: 'C#4', high: 'G#5', voices: 4 }),
        strings: fury,
        cello: oniPound,
        bass: oniBass,
        timpani: oniTimp,
        taiko: oniTaiko(8),
        drums: oniKit(8),
      },
    },
    B: {
      chords: oniChordsB,
      lines: {
        choir: '!ff ' + oniB,
        horn: '!f ' + transpose(oniB, -12),
        brass: (c) => '!f ' + pad(c, { low: 'E3', high: 'E4', rhythm: [3, 3, 2, 3, 3, 2] }),
        strings: fury,
        cello: oniPound,
        bass: oniBass,
        timpani: oniTimp,
        taiko: oniTaiko(8),
        drums: oniKit(8),
      },
    },
    C: {
      chords: 'F#m | G# | C#m | A | F#m | G# | A | G#',
      lines: {
        strings: '!ff A5:h. F#5:q | G#5:h C6:h | C#6:h. G#5:q | E5:w | F#5:q A5:q C#6:q F#6:q | D#6:h C6:h | C#6:q B5:q A5:q E5:q | G#5:w |',
        cello: (c) => transpose(fury(c), -24),
        horn: (c) => '!f ' + pad(c, { low: 'G#3', high: 'G#4', rhythm: [8, 8] }),
        choir: (c) => '!mf ' + pad(c, { low: 'C#4', high: 'G#5', voices: 4 }),
        bass: oniBass,
        timpani: oniTimp,
        taiko: oniTaiko(8),
        drums: oniKit(8),
      },
    },
    D: {
      chords: 'C#m | C#m | A | A | F#m | F#m | G# | G#',
      lines: {
        choir: (c) => '!f ' + pad(c, { low: 'C#4', high: 'G#4', rhythm: [6, 6, 4] }),
        trombone: '!f C#3:w | - | A2:w | - | F#2:w | - | G#2:w | - |',
        brass: rest(6) + ' | !f [G#3 C4 D#4]:q. [G#3 C4 D#4]:q. [G#3 C4 D#4]:q | !ff [G#3 C4 D#4]:q. [G#3 C4 D#4]:q. [G#3 C4 D#4]:q |',
        cello: oniPound,
        taiko: drums(8, 16, { C3: 'X..x..x.X..x.xxx' }),
        timpani: '!mp (C#3:s)x16 | (C#3:s)x16 | (A2:s)x16 | (A2:s)x16 | !mf (F#2:s)x16 | (F#2:s)x16 | !f (G#2:s)x16 | !ff (G#2:s)x16 |',
        drums: drums(8, 16, { tom: fillEvery(2, 'x.x.x.x.xxxxXXXX') }),
      },
    },
  },
  intro: ['I'],
  body: ['A', 'A2', 'B', 'C', 'D', 'A2', 'B'],
};

export const EMBER_CITADEL: SongDef[] = [ashenHalls, forgeOfWar, onisThrone];
