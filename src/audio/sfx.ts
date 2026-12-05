// Sound effects, all synthesized. Each takes the audio time to play at.

import type { Element } from '../rules';
import { drum, noise, tone, midiToHz, type Ctx } from './synth';
import { creatureOf, cry, VOICE_TRIM, type Weapon } from './creatures';
import { utter } from './voice';
import type { Sampler } from './sampler';
import type { InstrumentId } from './instruments';

export type StepKind = 'walk' | 'wade' | 'swim' | 'fly' | 'slow';

export type Sfx =
  | { name: 'uiClick' }
  | { name: 'uiHover' }
  | { name: 'select' }
  | { name: 'back' }
  | { name: 'deny' }
  | { name: 'toggle'; on: boolean }
  | { name: 'facing' }
  | { name: 'confirm' }
  | { name: 'step'; kind: StepKind; heavy: boolean }
  | { name: 'flap'; soft: boolean }
  | { name: 'land'; heavy: boolean }
  | { name: 'swing' }
  /** A hit landing: what it was struck with (or the spell's Element), and how hard. */
  | { name: 'impact'; amount: number; magic: boolean; weapon?: Weapon; element?: Element | null }
  /** A Familiar's or Master's own cry as it attacks, casts, is summoned (a Master: summons) or dies. */
  | { name: 'voice'; kind: string; act: 'attack' | 'magic' | 'summon' | 'death'; pan?: number }
  | { name: 'arrow' }
  | { name: 'cast'; element: Element | null; heal: boolean }
  | { name: 'heal'; stone: boolean }
  | { name: 'death' }
  | { name: 'summonCharge' }
  | { name: 'summonAppear'; element: Element | null }
  | { name: 'capture'; mine: boolean; flip?: boolean }
  /** A summoned Familiar lands: a deep boom and a chime, heavier the higher its Grade. */
  | { name: 'summonLand'; grade: number }
  /** A bow drawn back (`ms`: how long the draw lasts). */
  | { name: 'draw'; ms: number }
  /** Power gathering for a spell or a Burst: a rising shimmer in the Element's key. */
  | { name: 'charge'; element: Element | null; heal: boolean; ms: number }
  | { name: 'water'; rise: boolean }
  | { name: 'hour' }
  | { name: 'yourTurn' }
  | { name: 'stranded' }
  | { name: 'dawn' }
  | { name: 'dusk' }
  | { name: 'victory' }
  | { name: 'defeat' }
  | { name: 'newMatch' };

const v = (x: number, spread = 0.06) => x * (1 + (Math.random() * 2 - 1) * spread);

/** Notes as MIDI numbers, played as a quick arpeggio. */
function arpeggio(ctx: Ctx, out: AudioNode, t: number, notes: number[], gap: number, o: { type?: OscillatorType; gain?: number; dur?: number } = {}) {
  notes.forEach((m, i) =>
    tone(ctx, out, { freq: midiToHz(m), type: o.type ?? 'triangle', t: t + i * gap, dur: o.dur ?? 0.12, gain: o.gain ?? 0.12, release: 0.25 }),
  );
}

const ELEMENT_ROOT: Record<Element, number> = { fire: 69, air: 76, earth: 57, water: 64 };

/** Instruments the stings use; loaded in the background, the synthesized versions play until they are. */
export const STING_INSTRUMENTS: InstrumentId[] = ['harp', 'celesta', 'brass', 'horn', 'timpani', 'strings', 'choir', 'drums', 'cello'];

/** Play sampled notes `[midi, start offset s, length s, velocity]` if the instrument is loaded; false if not. */
function sampled(sampler: Sampler | undefined, id: InstrumentId, out: AudioNode, t: number, notes: [number, number, number, number][]): boolean {
  if (!sampler?.isReady(id)) return false;
  // stings stack many notes: keep them under the effects' level
  const g = out.context.createGain();
  g.gain.value = 0.55;
  g.connect(out);
  for (const [midi, at, dur, vel] of notes) sampler.play(id, g, { midi, t: t + at, dur, vel });
  setTimeout(() => g.disconnect(), (Math.max(...notes.map((n) => n[1] + n[2])) + 4) * 1000 + (t - out.context.currentTime) * 1000);
  return true;
}

/** A quick harp glissando over `notes`. */
const gliss = (notes: number[], gap: number, vel = 80): [number, number, number, number][] => notes.map((m, i) => [m, i * gap, 0.6, vel]);

const ELEMENT_SCALE: Record<Element, number[]> = {
  fire: [57, 60, 62, 64, 67, 69, 72, 74, 76],
  air: [64, 66, 68, 71, 73, 76, 78, 80, 83],
  earth: [50, 53, 55, 57, 60, 62, 65, 67, 69],
  water: [60, 62, 63, 67, 68, 72, 74, 75, 79],
};

function weaponHit(ctx: Ctx, out: AudioNode, t: number, w: Weapon, hard: number) {
  switch (w) {
    case 'blade':
      // a bright slash and a steely ring
      noise(ctx, out, { t, dur: 0.06, gain: 0.12 + 0.08 * hard, filter: 'bandpass', freq: 5000, freqEnd: 1800, q: 1.2, release: 0.05 });
      tone(ctx, out, { freq: v(2150, 0.03), type: 'sine', t, dur: 0.01, gain: 0.035, release: 0.35 });
      tone(ctx, out, { freq: v(3420, 0.03), type: 'sine', t, dur: 0.01, gain: 0.025, release: 0.25 });
      return;
    case 'claw':
      for (let i = 0; i < 3; i++) noise(ctx, out, { t: t + i * 0.028, dur: 0.035, gain: 0.11, filter: 'bandpass', freq: v(3200, 0.15), freqEnd: 1500, q: 2, release: 0.03 });
      return;
    case 'bite':
      tone(ctx, out, { freq: 900, freqEnd: 300, type: 'square', t, dur: 0.012, gain: 0.06, cutoff: 3000, release: 0.02 });
      noise(ctx, out, { t: t + 0.02, dur: 0.09, gain: 0.12 + 0.06 * hard, filter: 'lowpass', freq: 1800, freqEnd: 500, release: 0.08 });
      return;
    case 'blunt':
      drum(ctx, out, t, 48, 0.2 + 0.15 * hard, 0.2);
      noise(ctx, out, { t, dur: 0.08, gain: 0.12 + 0.08 * hard, filter: 'lowpass', freq: 1400, freqEnd: 300, release: 0.12 });
      return;
    case 'pierce':
      noise(ctx, out, { t, dur: 0.03, gain: 0.14, filter: 'bandpass', freq: 2600, q: 3, release: 0.04 });
      tone(ctx, out, { freq: 520, freqEnd: 180, type: 'triangle', t, dur: 0.04, gain: 0.08, release: 0.05 });
      return;
    case 'sting':
      tone(ctx, out, { freq: 2400, freqEnd: 900, type: 'triangle', t, dur: 0.05, gain: 0.05, release: 0.05 });
      noise(ctx, out, { t, dur: 0.025, gain: 0.08, filter: 'highpass', freq: 3000, release: 0.03 });
      return;
    case 'slam':
      drum(ctx, out, t, 34, 0.35 + 0.15 * hard, 0.45);
      noise(ctx, out, { t: t + 0.02, dur: 0.3, gain: 0.1 + 0.06 * hard, filter: 'lowpass', freq: 900, freqEnd: 120, release: 0.35 });
      return;
  }
}

function spellHit(ctx: Ctx, out: AudioNode, t: number, e: Element | null | undefined, hard: number) {
  switch (e) {
    case 'fire':
      // a burst of flame with crackles
      noise(ctx, out, { t, dur: 0.25, gain: 0.14 + 0.08 * hard, filter: 'lowpass', freq: 3500, freqEnd: 400, release: 0.25 });
      for (let i = 0; i < 6; i++) noise(ctx, out, { t: t + 0.03 + i * v(0.045, 0.4), dur: 0.006, gain: 0.08, filter: 'highpass', freq: 2500, release: 0.01 });
      return;
    case 'air':
      noise(ctx, out, { t, dur: 0.18, gain: 0.16, filter: 'bandpass', freq: 3000, freqEnd: 600, q: 1.5, release: 0.12 });
      tone(ctx, out, { freq: 1800, freqEnd: 240, type: 'sawtooth', t, dur: 0.04, gain: 0.03, cutoff: 4000, release: 0.06 });
      return;
    case 'earth':
      drum(ctx, out, t, 40, 0.3, 0.35);
      for (let i = 0; i < 4; i++) noise(ctx, out, { t: t + 0.02 + i * v(0.05, 0.3), dur: 0.03, gain: 0.08, filter: 'bandpass', freq: v(900, 0.3), q: 1.5, release: 0.05 });
      return;
    case 'water':
      noise(ctx, out, { t, dur: 0.22, gain: 0.15, filter: 'bandpass', freq: 2200, freqEnd: 500, q: 1.2, release: 0.15 });
      for (let i = 0; i < 4; i++) tone(ctx, out, { freq: v(600 + i * 180, 0.1), freqEnd: v(1200 + i * 200, 0.1), type: 'sine', t: t + 0.05 + i * 0.05, dur: 0.03, gain: 0.04, release: 0.03 });
      return;
    default:
      tone(ctx, out, { freq: 1200, freqEnd: 400, type: 'triangle', t, dur: 0.08, gain: 0.06, release: 0.15 });
  }
}

export function playSfx(ctx: Ctx, out: AudioNode, s: Sfx, t: number, sampler?: Sampler): void {
  switch (s.name) {
    case 'uiClick':
      tone(ctx, out, { freq: v(1400, 0.03), freqEnd: 900, type: 'square', t, dur: 0.012, gain: 0.05, release: 0.03, cutoff: 4000 });
      return;
    case 'uiHover':
      tone(ctx, out, { freq: v(2200, 0.02), type: 'sine', t, dur: 0.01, gain: 0.018, release: 0.02 });
      return;
    case 'select':
      tone(ctx, out, { freq: 660, type: 'triangle', t, dur: 0.04, gain: 0.1, release: 0.06 });
      tone(ctx, out, { freq: 990, type: 'triangle', t: t + 0.045, dur: 0.05, gain: 0.09, release: 0.08 });
      return;
    case 'back':
      tone(ctx, out, { freq: 700, freqEnd: 420, type: 'triangle', t, dur: 0.07, gain: 0.09, release: 0.06 });
      return;
    case 'deny':
      tone(ctx, out, { freq: 180, type: 'square', t, dur: 0.06, gain: 0.05, release: 0.04, cutoff: 900 });
      tone(ctx, out, { freq: 150, type: 'square', t: t + 0.08, dur: 0.07, gain: 0.05, release: 0.05, cutoff: 900 });
      return;
    case 'toggle':
      tone(ctx, out, { freq: s.on ? 520 : 780, freqEnd: s.on ? 780 : 520, type: 'sine', t, dur: 0.06, gain: 0.08, release: 0.05 });
      return;
    case 'facing':
      tone(ctx, out, { freq: v(880, 0.04), type: 'sine', t, dur: 0.015, gain: 0.05, release: 0.03 });
      return;
    case 'confirm':
      arpeggio(ctx, out, t, [72, 79], 0.05, { gain: 0.09, dur: 0.05 });
      return;
    case 'step':
      switch (s.kind) {
        case 'walk':
        case 'slow':
          drum(ctx, out, t, v(s.heavy ? 55 : 90, 0.1), s.heavy ? 0.22 : 0.12, 0.08);
          noise(ctx, out, { t, dur: 0.02, gain: 0.03, filter: 'lowpass', freq: 1200, release: 0.04 });
          return;
        case 'wade':
          noise(ctx, out, { t, dur: 0.06, gain: 0.12, filter: 'bandpass', freq: v(1100), freqEnd: 600, q: 1.5, release: 0.08 });
          return;
        case 'swim':
          noise(ctx, out, { t, dur: 0.1, gain: 0.13, filter: 'bandpass', freq: v(700), freqEnd: 1300, q: 2, release: 0.1 });
          tone(ctx, out, { freq: v(500, 0.15), freqEnd: 900, type: 'sine', t: t + 0.03, dur: 0.04, gain: 0.03, release: 0.03 });
          return;
        case 'fly':
          noise(ctx, out, { t, dur: 0.08, gain: 0.16, filter: 'bandpass', freq: v(500), freqEnd: 250, q: 0.8, attack: 0.03, release: 0.06 });
          return;
      }
      return;
    case 'flap':
      noise(ctx, out, { t, dur: 0.07, gain: s.soft ? 0.08 : 0.16, filter: 'bandpass', freq: v(450), freqEnd: 220, q: 0.8, attack: 0.025, release: 0.06 });
      return;
    case 'land':
      drum(ctx, out, t, v(s.heavy ? 60 : 95, 0.08), s.heavy ? 0.2 : 0.1, 0.1);
      noise(ctx, out, { t, dur: 0.05, gain: 0.06, filter: 'lowpass', freq: 900, release: 0.08 });
      return;
    case 'swing':
      // air cut by a weapon: a rising whoosh with a lower body under it
      noise(ctx, out, { t, dur: 0.12, gain: 0.18, filter: 'bandpass', freq: v(700), freqEnd: 3200, q: 1.4, attack: 0.05, release: 0.05 });
      noise(ctx, out, { t: t + 0.02, dur: 0.1, gain: 0.1, filter: 'lowpass', freq: 500, freqEnd: 1200, attack: 0.04, release: 0.05 });
      return;
    case 'impact': {
      const hard = Math.min(1, s.amount / 6);
      if (s.amount <= 0) {
        // a glancing clink: no damage
        tone(ctx, out, { freq: 1900, type: 'square', t, dur: 0.02, gain: 0.04, release: 0.12, cutoff: 5000 });
        tone(ctx, out, { freq: 2850, type: 'sine', t, dur: 0.01, gain: 0.02, release: 0.2 });
        return;
      }
      // the body of the blow: a sharp transient and a thump, bigger the harder it lands
      const hit = ctx.createGain();
      hit.gain.value = 0.72;
      hit.connect(out);
      noise(ctx, hit, { t, dur: 0.008, gain: 0.12 + 0.08 * hard, filter: 'highpass', freq: 2000, release: 0.02 });
      drum(ctx, hit, t, s.magic ? 75 : 58, 0.18 + 0.25 * hard, 0.16 + 0.12 * hard);
      if (s.magic) spellHit(ctx, hit, t, s.element, hard);
      else weaponHit(ctx, hit, t, s.weapon ?? 'blunt', hard);
      // a heavy blow rings on a moment
      if (hard > 0.6) tone(ctx, hit, { freq: 46, type: 'sine', t: t + 0.02, dur: 0.05, gain: 0.12 * hard, release: 0.4 });
      return;
    }
    case 'voice': {
      const c = creatureOf(s.kind);
      const which = s.act === 'attack' ? c.attack : s.act === 'magic' ? c.magic : s.act === 'summon' ? c.summon : c.death;
      // big voices are a little louder; breathy cries (hisses, whispers) and soft throats need lifting
      const breathy = which === 'hiss' || which === 'whisper';
      const soft = (c.voice.source === 'triangle' || c.voice.source === 'sine') && c.voice.pitch < 350;
      const level = (0.32 + Math.min(0.1, (c.voice.size - 1) * 0.1)) * (breathy ? 2.4 : 1) * (soft ? 1.8 : 1);
      utter(ctx, out, t, c.voice, cry(which, Math.random()), level * (VOICE_TRIM[s.kind] ?? 1), s.pan ?? 0);
      return;
    }
    case 'arrow':
      // the string snaps forward (a low twang), then the shaft whistles away
      tone(ctx, out, { freq: v(190, 0.04), freqEnd: 165, type: 'triangle', t, dur: 0.02, gain: 0.1, release: 0.18 });
      tone(ctx, out, { freq: v(380, 0.04), freqEnd: 330, type: 'sine', t, dur: 0.01, gain: 0.04, release: 0.1 });
      noise(ctx, out, { t: t + 0.02, dur: 0.22, gain: 0.1, filter: 'bandpass', freq: 4200, freqEnd: 1600, q: 4, attack: 0.03, release: 0.05 });
      return;
    case 'cast': {
      if (s.heal) {
        arpeggio(ctx, out, t, [72, 76, 79, 84], 0.06, { type: 'sine', gain: 0.07, dur: 0.15 });
        return;
      }
      const root = s.element ? ELEMENT_ROOT[s.element] : 72;
      switch (s.element) {
        case 'fire':
          noise(ctx, out, { t, dur: 0.35, gain: 0.09, filter: 'lowpass', freq: 600, freqEnd: 3500, attack: 0.05, release: 0.2 });
          tone(ctx, out, { freq: midiToHz(root - 12), freqEnd: midiToHz(root + 12), type: 'sawtooth', t, dur: 0.3, gain: 0.04, cutoff: 1500, release: 0.1 });
          return;
        case 'air':
          noise(ctx, out, { t, dur: 0.4, gain: 0.24, filter: 'bandpass', freq: 400, freqEnd: 5000, q: 4, attack: 0.1, release: 0.15 });
          return;
        case 'earth':
          drum(ctx, out, t, 40, 0.25, 0.4);
          noise(ctx, out, { t, dur: 0.3, gain: 0.07, filter: 'lowpass', freq: 400, freqEnd: 150, release: 0.2 });
          return;
        case 'water':
          for (let i = 0; i < 4; i++) {
            tone(ctx, out, { freq: v(midiToHz(root + i * 3), 0.05), freqEnd: midiToHz(root + i * 3 + 7), type: 'sine', t: t + i * 0.06, dur: 0.05, gain: 0.06, release: 0.04 });
          }
          return;
        default:
          arpeggio(ctx, out, t, [root, root + 7, root + 12], 0.04, { type: 'square', gain: 0.05, dur: 0.06 });
          tone(ctx, out, { freq: midiToHz(root + 12), freqEnd: midiToHz(root + 24), type: 'sine', t, dur: 0.25, gain: 0.05 });
          return;
      }
    }
    case 'heal':
      if (sampled(sampler, 'celesta', out, t, (s.stone ? [84, 91] : [79, 84, 88, 91]).map((m, i) => [m, i * 0.07, 0.4, s.stone ? 60 : 80]))) {
        if (!s.stone) sampled(sampler, 'harp', out, t, gliss([67, 72, 76, 79], 0.04, 55));
        return;
      }
      arpeggio(ctx, out, t, s.stone ? [84, 91] : [79, 84, 88], 0.07, { type: 'sine', gain: s.stone ? 0.05 : 0.08, dur: 0.12 });
      return;
    case 'death':
      // the body falls (a thud and dust), then a soft fading chime as it fades away
      drum(ctx, out, t + 0.15, 52, 0.22, 0.25);
      noise(ctx, out, { t: t + 0.15, dur: 0.35, gain: 0.07, filter: 'lowpass', freq: 1200, freqEnd: 180, release: 0.3 });
      if (!sampled(sampler, 'celesta', out, t + 0.35, [[76, 0, 0.5, 55], [71, 0.16, 0.5, 45], [64, 0.32, 0.9, 40]])) {
        tone(ctx, out, { freq: 330, freqEnd: 110, type: 'triangle', t: t + 0.3, dur: 0.5, gain: 0.05, release: 0.3 });
      }
      return;
    case 'summonCharge':
      tone(ctx, out, { freq: 200, freqEnd: 800, type: 'sine', t, dur: 0.45, gain: 0.06, attack: 0.2, vibrato: [30, 9] });
      noise(ctx, out, { t, dur: 0.45, gain: 0.03, filter: 'bandpass', freq: 800, freqEnd: 4000, q: 3, attack: 0.3 });
      return;
    case 'summonAppear': {
      const root = s.element ? ELEMENT_ROOT[s.element] : 72;
      if (sampled(sampler, 'harp', out, t, gliss(s.element ? ELEMENT_SCALE[s.element] : [60, 64, 67, 72, 76, 79, 84], 0.035, 75))) {
        tone(ctx, out, { freq: midiToHz(root - 12), type: 'sine', t, dur: 0.5, gain: 0.07, attack: 0.05, release: 0.6 });
        return;
      }
      arpeggio(ctx, out, t, [root, root + 4, root + 7, root + 12, root + 16], 0.05, { type: 'triangle', gain: 0.07, dur: 0.2 });
      tone(ctx, out, { freq: midiToHz(root - 12), type: 'sine', t, dur: 0.5, gain: 0.08, attack: 0.05, release: 0.6 });
      return;
    }
    case 'capture': {
      // a bell chord, major for the player's side, minor for the opponent; a flip shatters
      // the old colour first (a glassy crack), then rings twice, the second chord an octave up
      const chord = s.mine ? [72, 76, 79, 84] : [72, 75, 79, 84];
      const bell = (at: number, shift: number, gain: number) => {
        for (const [i, m] of chord.entries()) {
          tone(ctx, out, { freq: midiToHz(m + shift), type: 'sine', t: at + i * 0.03, dur: 0.05, gain, release: 1.2 });
          tone(ctx, out, { freq: midiToHz(m + shift) * 2.76, type: 'sine', t: at + i * 0.03, dur: 0.02, gain: gain / 4, release: 0.5 });
        }
      };
      if (s.flip) {
        noise(ctx, out, { t: t - 0.25, dur: 0.18, gain: 0.07, filter: 'highpass', freq: 3000, release: 0.12 });
        tone(ctx, out, { freq: 1900, freqEnd: 600, type: 'triangle', t: t - 0.25, dur: 0.12, gain: 0.04, release: 0.1 });
        bell(t, 0, 0.08);
        bell(t + 0.22, 12, 0.06);
      } else bell(t, 0, 0.08);
      tone(ctx, out, { freq: midiToHz(48), type: 'sine', t, dur: 0.1, gain: 0.07, attack: 0.02, release: 0.8 });
      return;
    }
    case 'summonLand': {
      const w = 0.6 + 0.4 * (s.grade / 10);
      tone(ctx, out, { freq: 70 - s.grade * 2, freqEnd: 40, type: 'sine', t, dur: 0.25, gain: 0.16 * w, attack: 0.005, release: 0.5 });
      noise(ctx, out, { t, dur: 0.12, gain: 0.08 * w, filter: 'lowpass', freq: 600, freqEnd: 150, release: 0.2 });
      for (const [i, m] of [72, 79, 84].entries()) tone(ctx, out, { freq: midiToHz(m), type: 'sine', t: t + 0.04 + i * 0.04, dur: 0.04, gain: 0.05 * w, release: 1.1 });
      return;
    }
    case 'draw': {
      // the string creaking back: a narrow noise rising in pitch
      const d = s.ms / 1000;
      noise(ctx, out, { t, dur: d, gain: 0.035, filter: 'bandpass', freq: 500, freqEnd: 1400, q: 6, attack: d * 0.6, release: 0.05 });
      return;
    }
    case 'charge': {
      // a soft rising tone with a shimmer over it, in the Element's key (a heal sits higher)
      const d = s.ms / 1000;
      const root = s.heal ? 79 : s.element ? ELEMENT_ROOT[s.element] : 72;
      tone(ctx, out, { freq: midiToHz(root - 12), freqEnd: midiToHz(root), type: 'sine', t, dur: d, gain: 0.05, attack: d * 0.8, release: 0.1 });
      noise(ctx, out, { t, dur: d, gain: 0.02, filter: 'bandpass', freq: 2000, freqEnd: 5000, q: 2, attack: d * 0.8, release: 0.1 });
      return;
    }
    case 'water':
      noise(ctx, out, { t, dur: 1.0, gain: 0.08, filter: 'lowpass', freq: s.rise ? 300 : 1500, freqEnd: s.rise ? 1500 : 300, attack: 0.3, release: 0.4 });
      tone(ctx, out, { freq: s.rise ? 110 : 220, freqEnd: s.rise ? 220 : 110, type: 'sine', t, dur: 1.0, gain: 0.08, attack: 0.2, release: 0.3 });
      return;
    case 'hour':
      tone(ctx, out, { freq: midiToHz(88), type: 'sine', t, dur: 0.02, gain: 0.04, release: 0.4 });
      tone(ctx, out, { freq: midiToHz(95), type: 'sine', t: t + 0.08, dur: 0.02, gain: 0.03, release: 0.5 });
      return;
    case 'yourTurn':
      if (sampled(sampler, 'harp', out, t, [[67, 0, 0.5, 70], [74, 0.08, 0.6, 75]])) return;
      arpeggio(ctx, out, t, [67, 72, 76], 0.07, { type: 'triangle', gain: 0.06, dur: 0.07 });
      return;
    case 'stranded':
      tone(ctx, out, { freq: 300, freqEnd: 200, type: 'square', t, dur: 0.15, gain: 0.04, cutoff: 800, release: 0.1 });
      noise(ctx, out, { t, dur: 0.1, gain: 0.04, filter: 'bandpass', freq: 900, q: 2 });
      return;
    case 'dawn':
      if (sampled(sampler, 'harp', out, t, gliss([52, 56, 59, 64, 68, 71, 76, 80, 83, 88], 0.06, 70))) {
        sampled(sampler, 'celesta', out, t + 0.6, [[88, 0, 1, 60], [95, 0.2, 1.2, 50]]);
        return;
      }
      arpeggio(ctx, out, t, [64, 67, 71, 76, 79], 0.12, { type: 'sine', gain: 0.06, dur: 0.3 });
      return;
    case 'dusk':
      if (sampled(sampler, 'celesta', out, t, [[88, 0, 0.5, 60], [83, 0.16, 0.5, 55], [79, 0.32, 0.5, 52], [76, 0.48, 0.6, 50], [71, 0.66, 1.2, 48]])) {
        sampled(sampler, 'harp', out, t + 0.66, [[40, 0, 1.5, 70], [47, 0.02, 1.5, 60]]);
        return;
      }
      arpeggio(ctx, out, t, [76, 71, 67, 64, 59], 0.14, { type: 'sine', gain: 0.06, dur: 0.3 });
      return;
    case 'victory':
      // a brass fanfare over a timpani roll, a crash on the final chord
      if (sampled(sampler, 'brass', out, t, [[60, 0, 0.11, 100], [64, 0.13, 0.11, 100], [67, 0.26, 0.11, 105], [60, 0.42, 1.6, 115], [64, 0.42, 1.6, 110], [67, 0.42, 1.6, 110], [72, 0.42, 1.6, 120]])) {
        sampled(sampler, 'horn', out, t, [[48, 0.42, 1.6, 100], [55, 0.42, 1.6, 95]]);
        sampled(sampler, 'timpani', out, t, [...Array.from({ length: 8 }, (_, i): [number, number, number, number] => [43, i * 0.05, 0.1, 50 + i * 6]), [48, 0.42, 1, 120]]);
        sampled(sampler, 'drums', out, t, [[49, 0.42, 1.5, 100]]);
        sampled(sampler, 'strings', out, t, [[72, 0.42, 1.6, 90], [76, 0.42, 1.6, 85], [79, 0.42, 1.6, 85]]);
        return;
      }
      arpeggio(ctx, out, t, [60, 64, 67, 72], 0.12, { type: 'square', gain: 0.07, dur: 0.1 });
      arpeggio(ctx, out, t + 0.55, [72, 76, 79, 84], 0.0, { type: 'triangle', gain: 0.07, dur: 1.0 });
      drum(ctx, out, t + 0.55, 60, 0.3, 0.4);
      return;
    case 'defeat':
      // a falling cello line under a low choir, the timpani tolling
      if (sampled(sampler, 'cello', out, t, [[55, 0, 0.45, 85], [53, 0.5, 0.45, 80], [51, 1.0, 0.45, 78], [50, 1.5, 1.4, 75]])) {
        sampled(sampler, 'choir', out, t, [[60, 0, 1.4, 55], [63, 0, 1.4, 50], [67, 0, 1.4, 50], [55, 1.5, 1.6, 55], [62, 1.5, 1.6, 50], [67, 1.5, 1.6, 50]]);
        sampled(sampler, 'timpani', out, t, [[43, 0, 1, 70], [43, 1.5, 1.2, 60]]);
        return;
      }
      arpeggio(ctx, out, t, [67, 63, 60, 55], 0.25, { type: 'triangle', gain: 0.08, dur: 0.3 });
      tone(ctx, out, { freq: midiToHz(43), type: 'sawtooth', t: t + 0.75, dur: 1.2, gain: 0.05, cutoff: 600, release: 0.8 });
      return;
    case 'newMatch':
      if (sampled(sampler, 'horn', out, t, [[60, 0, 0.14, 90], [67, 0.16, 0.14, 95], [72, 0.32, 0.8, 100]])) {
        sampled(sampler, 'timpani', out, t, [[48, 0.32, 0.8, 90]]);
        return;
      }
      arpeggio(ctx, out, t, [60, 67, 72], 0.08, { type: 'square', gain: 0.05, dur: 0.06 });
      return;
  }
}
