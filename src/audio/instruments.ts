// The music's instruments (see instruments/README.md): their General MIDI programs and sample zones.

import manifest from './instruments/manifest.json';

export type InstrumentId = keyof typeof manifest;
export const INSTRUMENTS = Object.keys(manifest) as InstrumentId[];
export const MANIFEST = manifest;

/** General MIDI program → instrument (drums use channel 10 instead). */
export function instrumentForProgram(program: number): InstrumentId | null {
  for (const id of INSTRUMENTS) if (manifest[id].program === program) return id;
  return null;
}
export function programOf(id: InstrumentId): number {
  return manifest[id].program;
}
