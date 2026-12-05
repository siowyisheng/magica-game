// The 15 Tracks, three per Region (calm, middling, intense), in Region order.

import type { SongDef } from '../song';
import { GREENMEADS } from './greenmeads';
import { SUNKEN_MARSH } from './sunkenMarsh';
import { GLASS_DESERT } from './glassDesert';
import { FROSTPEAKS } from './frostpeaks';
import { EMBER_CITADEL } from './emberCitadel';

export const SONGS: SongDef[] = [...GREENMEADS, ...SUNKEN_MARSH, ...GLASS_DESERT, ...FROSTPEAKS, ...EMBER_CITADEL];
