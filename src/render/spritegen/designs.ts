// Sprite designs: one per unit kind. Masters are people; Familiars are always
// creatures (beasts, monsters, elementals), never people, posed mid-motion so
// they read in the side view too. Colours: 'side' (the Side Colour) is the main
// colour, 'elem' a shade of the Element, plus natural materials.
// The *2 files hold the creature redesigns; the older files keep the creatures
// that were already beasts.

import { Model, type Pose } from './model';
import { FIRE } from './fire';
import { FIRE2 } from './fire2';
import { AIR2 } from './air2';
import { EARTH2 } from './earth2';
import { WATER2 } from './water2';
import { AIR } from './air';
import { EARTH } from './earth';
import { WATER } from './water';
import { MASTER_DESIGNS } from './masters';

export interface Design {
  /** Material colours for this kind (merged over the defaults). */
  palette?: Record<string, string>;
  build: (m: Model, p: Pose) => void;
}

export const DESIGNS: Record<string, Design> = { ...MASTER_DESIGNS, ...FIRE, ...AIR, ...EARTH, ...WATER, ...FIRE2, ...AIR2, ...EARTH2, ...WATER2 };
