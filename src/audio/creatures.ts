// What every Familiar and Master sounds like: its voice, the cries it gives when
// it attacks, casts, is summoned (or, for a Master, summons) and dies, and the
// weapon its attacks land with. Wordless: vowels, grunts, roars and calls.

import type { Syllable, Voice } from './voice';

export type Weapon = 'blade' | 'claw' | 'bite' | 'blunt' | 'pierce' | 'sting' | 'slam';

/** Kinds of cry. Each is a short run of syllables, sung by the creature's voice. */
export type Cry =
  | 'grunt'
  | 'effort'
  | 'shout'
  | 'kiai'
  | 'roar'
  | 'growl'
  | 'snarl'
  | 'bark'
  | 'howl'
  | 'screech'
  | 'chirp'
  | 'trill'
  | 'hoot'
  | 'squeak'
  | 'hiss'
  | 'chant'
  | 'incant'
  | 'laugh'
  | 'cackle'
  | 'giggle'
  | 'gurgle'
  | 'rumble'
  | 'wail'
  | 'sing'
  | 'bellow'
  | 'buzz'
  | 'bleat'
  | 'croak'
  | 'whisper'
  | 'fall'
  | 'gasp';

/** The syllables of each cry; `r` (0..1) varies it a little each time. */
export function cry(c: Cry, r: number): Syllable[] {
  const w = 1 + (r - 0.5) * 0.12; // a slightly different pitch each time
  switch (c) {
    case 'grunt':
      return [{ c: 'h', v: 'ə', dur: 0.13, p: [1.1 * w, 0.85 * w] }];
    case 'effort':
      return [
        { c: 'h', v: 'ə', dur: 0.07, p: [1 * w, 1.05 * w], g: 0.6 },
        { gap: 0.03, c: 'h', v: 'a', dur: 0.2, p: [1.25 * w, 0.9 * w] },
      ];
    case 'shout':
      return [{ c: 'h', v: ['i', 'a'], dur: 0.26, p: [1.25 * w, 0.95 * w] }];
    case 'kiai':
      return [{ c: 'k', v: ['i', 'a'], dur: 0.2, p: [1.5 * w, 1.3 * w] }];
    case 'roar':
      return [{ c: 'r', v: ['a', 'o'], dur: 0.75, p: [0.95 * w, 0.72 * w] }];
    case 'growl':
      return [{ c: 'r', v: ['u', 'ə'], dur: 0.45, p: [0.8 * w, 0.78 * w] }];
    case 'snarl':
      return [{ c: 'r', v: ['æ', 'a'], dur: 0.3, p: [1.05 * w, 0.85 * w] }];
    case 'bark':
      return [
        { c: 'h', v: ['a', 'u'], dur: 0.1, p: [1.3 * w, 1 * w] },
        { gap: 0.07, c: 'h', v: ['a', 'u'], dur: 0.12, p: [1.35 * w, 0.95 * w] },
      ];
    case 'howl':
      return [
        { v: ['u', 'o'], dur: 0.35, p: [0.85 * w, 1.3 * w] },
        { v: ['o', 'u'], dur: 0.7, p: [1.3 * w, 0.9 * w] },
      ];
    case 'screech':
      return [{ c: 'k', v: ['i', 'e'], dur: 0.38, p: [1.5 * w, 0.95 * w] }];
    case 'chirp':
      return [
        { v: 'i', dur: 0.06, p: [1 * w, 1.6 * w] },
        { gap: 0.04, v: 'i', dur: 0.08, p: [1.1 * w, 1.8 * w] },
      ];
    case 'trill':
      return Array.from({ length: 6 }, (_, i) => ({ v: 'i' as const, dur: 0.045, p: [(i % 2 ? 1.2 : 1.45) * w, (i % 2 ? 1.35 : 1.6) * w] as [number, number], gap: 0.01 }));
    case 'hoot':
      return [
        { v: 'u', dur: 0.14, p: [1 * w, 1.02 * w] },
        { gap: 0.06, v: 'u', dur: 0.26, p: [1.06 * w, 0.88 * w] },
      ];
    case 'squeak':
      return [
        { v: 'i', dur: 0.06, p: [2 * w, 2.5 * w] },
        { gap: 0.03, v: 'i', dur: 0.05, p: [2.2 * w, 2.6 * w], g: 0.7 },
      ];
    case 'hiss':
      return [{ c: 's', v: 'i', dur: 0.4, p: [1 * w, 0.9 * w], g: 0.25 }];
    case 'chant':
      // a rising three-note incantation (the Master calling a Familiar)
      return [
        { c: 'm', v: 'o', dur: 0.22, p: [1 * w, 1 * w] },
        { v: 'a', dur: 0.22, p: [1.12 * w, 1.12 * w] },
        { c: 'h', v: ['a', 'e'], dur: 0.45, p: [1.335 * w, 1.3 * w] },
      ];
    case 'incant':
      return [
        { v: ['o', 'a'], dur: 0.3, p: [1 * w, 1.335 * w] },
        { c: 'h', v: 'a', dur: 0.28, p: [1.5 * w, 1.33 * w] },
      ];
    case 'laugh':
      return [0, 1, 2, 3].map((i) => ({ c: 'h' as const, v: 'a' as const, dur: 0.08, p: [(1.3 - i * 0.06) * w, (1.22 - i * 0.06) * w] as [number, number], gap: i ? 0.05 : 0 }));
    case 'cackle':
      return [0, 1, 2, 3, 4].map((i) => ({ c: 'h' as const, v: 'e' as const, dur: 0.07, p: [(1.6 - i * 0.05) * w, (1.5 - i * 0.05) * w] as [number, number], gap: i ? 0.035 : 0 }));
    case 'giggle':
      return [0, 1, 2].map((i) => ({ c: 'h' as const, v: 'i' as const, dur: 0.06, p: [(1.5 + i * 0.1) * w, (1.4 + i * 0.1) * w] as [number, number], gap: i ? 0.04 : 0 }));
    case 'gurgle':
      return [0, 1, 2].map((i) => ({ v: ['u', 'o'] as ['u', 'o'], dur: 0.08, p: [(0.9 + i * 0.15) * w, (1.3 + i * 0.15) * w] as [number, number], gap: i ? 0.03 : 0 }));
    case 'rumble':
      return [{ c: 'm', v: ['u', 'o'], dur: 0.8, p: [0.62 * w, 0.55 * w] }];
    case 'wail':
      return [{ v: ['o', 'i'], dur: 0.9, p: [1 * w, 1.5 * w] }];
    case 'sing':
      return [
        { v: 'a', dur: 0.24, p: [1 * w, 1 * w] },
        { v: 'a', dur: 0.24, p: [1.26 * w, 1.26 * w] },
        { v: ['a', 'o'], dur: 0.5, p: [1.5 * w, 1.5 * w] },
      ];
    case 'bellow':
      return [{ v: ['a', 'i'], dur: 0.6, p: [1 * w, 1.6 * w] }];
    case 'buzz':
      return [{ c: 'r', v: 'ə', dur: 0.4, p: [1 * w, 1.05 * w] }];
    case 'bleat':
      return [{ c: 'm', v: ['e', 'æ'], dur: 0.38, p: [1 * w, 0.97 * w] }];
    case 'croak':
      return [
        { c: 'r', v: ['o', 'a'], dur: 0.14, p: [1 * w, 0.9 * w] },
        { gap: 0.08, c: 'r', v: ['o', 'a'], dur: 0.18, p: [0.95 * w, 0.85 * w] },
      ];
    case 'whisper':
      return [{ c: 's', v: ['a', 'i'], dur: 0.45, p: [1 * w, 1.05 * w], g: 0.4 }];
    case 'fall':
      return [{ c: 'h', v: ['a', 'u'], dur: 0.55, p: [1.05 * w, 0.6 * w] }];
    case 'gasp':
      return [{ c: 'h', v: ['ə', 'u'], dur: 0.3, p: [1.2 * w, 0.75 * w], g: 0.7 }];
  }
}

export interface Creature {
  voice: Voice;
  attack: Cry;
  /** When it casts (magic Abilities, heals, Empower). */
  magic: Cry;
  /** A Familiar's call as it is summoned; a Master's incantation as it summons. */
  summon: Cry;
  death: Cry;
  weapon: Weapon;
}

// voice presets
const man = (pitch = 125, o: Partial<Voice> = {}): Voice => ({ pitch, size: 1.05, rough: 0.05, breath: 0.12, ...o });
const woman = (pitch = 235, o: Partial<Voice> = {}): Voice => ({ pitch, size: 0.86, rough: 0, breath: 0.15, ...o });
const beast = (pitch: number, size: number, rough: number, o: Partial<Voice> = {}): Voice => ({ pitch, size, rough, breath: 0.2, ...o });
const tiny = (pitch: number, o: Partial<Voice> = {}): Voice => ({ pitch, size: 0.6, rough: 0, breath: 0.1, source: 'triangle', ...o });
const spirit = (pitch: number, o: Partial<Voice> = {}): Voice => ({ pitch, size: 0.9, rough: 0, breath: 0.25, source: 'triangle', vibrato: 25, ...o });

const C = (voice: Voice, attack: Cry, magic: Cry, summon: Cry, death: Cry, weapon: Weapon): Creature => ({ voice, attack, magic, summon, death, weapon });

export const CREATURES: Record<string, Creature> = {
  // ---- Fire ----
  imp: C(tiny(420, { source: 'sawtooth', size: 0.7 }), 'giggle', 'cackle', 'cackle', 'squeak', 'claw'),
  hound: C(beast(260, 0.85, 0.35), 'bark', 'snarl', 'howl', 'gasp', 'bite'),
  salamander: C(beast(300, 0.75, 0.1, { breath: 0.5 }), 'hiss', 'hiss', 'chirp', 'gasp', 'bite'),
  archer: C(man(135), 'effort', 'shout', 'shout', 'fall', 'pierce'),
  wisp: C(spirit(520), 'wail', 'sing', 'sing', 'wail', 'sting'),
  newt: C(beast(170, 1.05, 0.4), 'snarl', 'hiss', 'growl', 'gasp', 'claw'),
  golem: C(beast(70, 1.9, 0.6, { source: 'square' }), 'rumble', 'rumble', 'rumble', 'rumble', 'blunt'),
  pyromancer: C(man(115, { breath: 0.18 }), 'shout', 'incant', 'laugh', 'fall', 'blunt'),
  minotaur: C(beast(95, 1.5, 0.55), 'bellow', 'roar', 'bellow', 'fall', 'pierce'),
  drake: C(beast(110, 1.7, 0.7), 'roar', 'roar', 'roar', 'roar', 'bite'),
  // ---- Air ----
  sprite: C(tiny(640), 'giggle', 'trill', 'giggle', 'squeak', 'sting'),
  bat: C(tiny(900, { source: 'square' }), 'squeak', 'squeak', 'squeak', 'squeak', 'bite'),
  hawk: C(beast(700, 0.65, 0.15, { source: 'square' }), 'screech', 'screech', 'screech', 'screech', 'claw'),
  monk: C(man(140), 'kiai', 'kiai', 'shout', 'gasp', 'blunt'),
  muse: C(woman(260, { vibrato: 30 }), 'shout', 'sing', 'sing', 'gasp', 'sting'),
  harpy: C(woman(330, { rough: 0.35, size: 0.8 }), 'screech', 'screech', 'cackle', 'screech', 'claw'),
  angel: C(spirit(300, { vibrato: 20 }), 'shout', 'sing', 'sing', 'wail', 'blade'),
  giant: C(beast(65, 2.1, 0.5), 'roar', 'rumble', 'roar', 'fall', 'slam'),
  griffin: C(beast(420, 0.95, 0.45), 'screech', 'roar', 'screech', 'screech', 'claw'),
  djinn: C(man(90, { size: 1.4, rough: 0.2, vibrato: 15 }), 'laugh', 'incant', 'laugh', 'wail', 'slam'),
  // ---- Earth ----
  clod: C(beast(150, 1.2, 0.2, { source: 'triangle' }), 'gurgle', 'gurgle', 'gurgle', 'gurgle', 'blunt'),
  thorn: C(beast(210, 0.95, 0.5, { breath: 0.4 }), 'growl', 'whisper', 'whisper', 'gasp', 'sting'),
  sling: C(man(165, { size: 0.9 }), 'effort', 'shout', 'shout', 'gasp', 'blunt'),
  beetle: C(beast(140, 0.9, 0.7, { source: 'square' }), 'buzz', 'buzz', 'buzz', 'buzz', 'pierce'),
  dryad: C(woman(225, { breath: 0.3 }), 'shout', 'incant', 'sing', 'gasp', 'blunt'),
  treant: C(beast(80, 1.8, 0.35, { source: 'triangle' }), 'rumble', 'rumble', 'rumble', 'rumble', 'slam'),
  turtle: C(beast(105, 1.35, 0.3), 'grunt', 'growl', 'grunt', 'gasp', 'blunt'),
  mammoth: C(beast(180, 1.3, 0.3, { source: 'square' }), 'bellow', 'bellow', 'bellow', 'bellow', 'pierce'),
  wyrm: C(beast(85, 1.9, 0.65), 'roar', 'roar', 'roar', 'roar', 'bite'),
  titan: C(beast(60, 2.2, 0.45), 'roar', 'rumble', 'roar', 'rumble', 'slam'),
  // ---- Water ----
  bubble: C(tiny(380, { source: 'sine' }), 'gurgle', 'gurgle', 'gurgle', 'gurgle', 'blunt'),
  crab: C(beast(320, 0.75, 0.3, { breath: 0.5 }), 'hiss', 'hiss', 'chirp', 'hiss', 'claw'),
  kappa: C(beast(190, 1.0, 0.35), 'croak', 'croak', 'croak', 'croak', 'claw'),
  siren: C(woman(280, { vibrato: 35, source: 'triangle' }), 'shout', 'sing', 'sing', 'wail', 'sting'),
  undine: C(spirit(340, { vibrato: 30 }), 'sing', 'sing', 'sing', 'wail', 'blunt'),
  shark: C(beast(120, 1.4, 0.5, { breath: 0.4 }), 'snarl', 'growl', 'growl', 'gurgle', 'bite'),
  priestess: C(woman(245, { vibrato: 20 }), 'shout', 'incant', 'sing', 'gasp', 'blunt'),
  wolf: C(beast(230, 0.95, 0.4), 'snarl', 'snarl', 'howl', 'howl', 'bite'),
  hydra: C(beast(140, 1.5, 0.6, { breath: 0.4 }), 'roar', 'hiss', 'roar', 'roar', 'bite'),
  kraken: C(beast(55, 2.3, 0.5, { source: 'triangle' }), 'rumble', 'gurgle', 'rumble', 'rumble', 'slam'),

  // ---- Masters ----
  corsair: C(man(118, { rough: 0.2 }), 'shout', 'laugh', 'laugh', 'fall', 'blade'),
  lancer: C(man(130), 'shout', 'shout', 'chant', 'fall', 'pierce'),
  harpist: C(woman(250, { vibrato: 25 }), 'shout', 'sing', 'sing', 'gasp', 'pierce'),
  savage: C(man(110, { rough: 0.35 }), 'roar', 'roar', 'chant', 'fall', 'pierce'),
  tracker: C(man(128), 'grunt', 'effort', 'chant', 'gasp', 'blunt'),
  witch: C(woman(290, { rough: 0.2, breath: 0.3 }), 'cackle', 'cackle', 'chant', 'gasp', 'blunt'),
  sylph: C(woman(330, { breath: 0.4, size: 0.78 }), 'giggle', 'trill', 'chant', 'gasp', 'sting'),
  duelist: C(man(140), 'kiai', 'kiai', 'chant', 'gasp', 'blade'),
  valkyr: C(woman(240, { rough: 0.1 }), 'shout', 'shout', 'chant', 'fall', 'blade'),
  lich: C(man(95, { rough: 0.4, breath: 0.5, source: 'square' }), 'hiss', 'laugh', 'chant', 'wail', 'blunt'),
  seraph: C(spirit(270, { vibrato: 18 }), 'shout', 'sing', 'chant', 'wail', 'blade'),
  regent: C(man(122), 'shout', 'shout', 'chant', 'fall', 'blade'),
  warlock: C(man(100, { rough: 0.15 }), 'laugh', 'laugh', 'chant', 'fall', 'blunt'),
  satyr: C(man(170, { vibrato: 60, size: 0.95 }), 'bleat', 'bleat', 'chant', 'bleat', 'blunt'),
  efreet: C(beast(95, 1.5, 0.45), 'roar', 'laugh', 'chant', 'roar', 'blade'),
  templar: C(man(115), 'shout', 'shout', 'chant', 'fall', 'blunt'),
  banshee: C(woman(310, { breath: 0.45, vibrato: 40 }), 'wail', 'wail', 'chant', 'wail', 'claw'),
  ronin: C(man(132), 'kiai', 'kiai', 'chant', 'gasp', 'blade'),
  oni: C(beast(80, 1.7, 0.55), 'roar', 'roar', 'chant', 'roar', 'blunt'),
  vampire: C(man(120, { breath: 0.4 }), 'hiss', 'laugh', 'chant', 'gasp', 'claw'),
  herald: C(man(145), 'shout', 'shout', 'chant', 'fall', 'pierce'),
  oracle: C(woman(230, { breath: 0.3, vibrato: 20 }), 'shout', 'incant', 'chant', 'gasp', 'blunt'),
  gorgon: C(woman(220, { rough: 0.3, breath: 0.5 }), 'hiss', 'hiss', 'chant', 'hiss', 'claw'),
  naga: C(woman(210, { breath: 0.55 }), 'hiss', 'hiss', 'chant', 'hiss', 'pierce'),
  magus: C(man(108, { breath: 0.3, vibrato: 12 }), 'shout', 'incant', 'chant', 'fall', 'blunt'),
  shadow: C(man(112, { breath: 0.8 }), 'whisper', 'whisper', 'chant', 'whisper', 'blade'),
  selkie: C(woman(255, { vibrato: 25 }), 'shout', 'sing', 'chant', 'gasp', 'pierce'),
  lamia: C(woman(225, { breath: 0.5, rough: 0.15 }), 'hiss', 'hiss', 'chant', 'hiss', 'claw'),
  hermit: C(man(105, { breath: 0.35 }), 'grunt', 'incant', 'chant', 'fall', 'blunt'),
  dwarf: C(man(98, { rough: 0.25, size: 1.15 }), 'shout', 'shout', 'chant', 'fall', 'blade'),
};

/**
 * Each creature's level, so all 70 sit at about the same loudness (measured from an
 * offline render of their four cries: -29 dB RMS, peaks at most 0.55).
 */
export const VOICE_TRIM: Record<string, number> = {
  imp: 2.07,
  hound: 1.01,
  salamander: 1.17,
  archer: 1.15,
  wisp: 0.22,
  newt: 1.12,
  golem: 0.32,
  pyromancer: 1.19,
  minotaur: 0.75,
  drake: 0.57,
  sprite: 3.89,
  bat: 2.39,
  hawk: 0.59,
  monk: 1.06,
  muse: 0.65,
  harpy: 0.72,
  angel: 0.23,
  giant: 0.5,
  griffin: 0.64,
  djinn: 0.74,
  clod: 0.94,
  thorn: 1.12,
  sling: 1.28,
  beetle: 1.58,
  dryad: 0.9,
  treant: 0.5,
  turtle: 1.07,
  mammoth: 0.5,
  wyrm: 0.63,
  titan: 0.44,
  bubble: 1.72,
  crab: 1.38,
  kappa: 1.67,
  siren: 0.36,
  undine: 0.26,
  shark: 0.81,
  priestess: 0.85,
  wolf: 0.52,
  hydra: 0.68,
  kraken: 0.44,
  corsair: 1.38,
  lancer: 0.93,
  harpist: 0.65,
  savage: 1.07,
  tracker: 1.32,
  witch: 1.14,
  sylph: 0.82,
  duelist: 0.99,
  valkyr: 0.97,
  lich: 0.72,
  seraph: 0.29,
  regent: 0.96,
  warlock: 1.4,
  satyr: 1.01,
  efreet: 0.82,
  templar: 1.05,
  banshee: 0.39,
  ronin: 0.97,
  oni: 0.67,
  vampire: 1.22,
  herald: 0.9,
  oracle: 0.96,
  gorgon: 1.29,
  naga: 1.02,
  magus: 0.98,
  shadow: 1.0,
  selkie: 0.73,
  lamia: 1.38,
  hermit: 1.16,
  dwarf: 1.05,
};

/** A creature for a kind with no entry (a Master or Familiar added later). */
export function creatureOf(kind: string): Creature {
  return CREATURES[kind] ?? C(man(125), 'shout', 'incant', 'chant', 'fall', 'blunt');
}
