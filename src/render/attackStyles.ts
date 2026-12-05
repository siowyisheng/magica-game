// How each unit kind attacks on screen: the way it lunges in melee, the mark its
// blow leaves on the target, and the missile it shoots or casts. Every style keeps the
// same beats (windup, impact at MELEE_IMPACT, follow-through); only the motion and the
// picture change. Pure data and maths: no three.js.

/**
 * Melee motions. All of them land on the target at p = IMPACT.
 * - bonk: pull back, butt forward, recover (the plain default)
 * - pounce: crouch, leap in an arc, land on the target with a squash, hop back
 * - charge: back off and paw the ground, a long low dash with a stretch, slide back
 * - strike: rear up tall, snap down and forward (serpents, scorpions)
 * - slam: rise high, drop with a heavy squash and a shake
 * - swoop: climb, then dive onto the target and climb away
 * - roll: curl up and roll into it, spinning
 * - puff: swell up, then dart in
 * - bite: a feinting snap, then the real one
 * - slash: a quick step with a lean (weapon fighters)
 */
export type Lunge = 'bonk' | 'pounce' | 'charge' | 'strike' | 'slam' | 'swoop' | 'roll' | 'puff' | 'bite' | 'slash';

/** What appears on the target as the blow lands. */
export type Mark = 'impact' | 'claw' | 'bite' | 'crush' | 'pierce' | 'sting' | 'slash' | 'shock' | 'splash' | 'burn' | 'frost' | 'quake' | 'petal' | 'holy';

/** Projectile pictures (see missiles.ts). */
export type Missile =
  | 'foxfire'
  | 'firebolt'
  | 'flameBarb'
  | 'phoenix'
  | 'sonic'
  | 'feather'
  | 'stormBarb'
  | 'windBlade'
  | 'stingers'
  | 'twister'
  | 'boulder'
  | 'cannonball'
  | 'crystal'
  | 'bubble'
  | 'waterLance'
  | 'iceTusk'
  | 'tideOrb'
  | 'lightFeather'
  | 'petal'
  | 'droplet'
  | 'bullet'
  | 'javelin'
  | 'note'
  | 'axe'
  | 'arrow';

export interface AttackStyle {
  lunge: Lunge;
  mark: Mark;
  missile?: Missile;
}

const S = (lunge: Lunge, mark: Mark, missile?: Missile): AttackStyle => ({ lunge, mark, missile });

export const ATTACK_STYLES: Record<string, AttackStyle> = {
  // fire
  imp: S('pounce', 'burn', 'foxfire'),
  hound: S('bite', 'bite'),
  salamander: S('bite', 'burn', 'firebolt'),
  archer: S('strike', 'sting', 'flameBarb'),
  wisp: S('puff', 'burn'),
  newt: S('pounce', 'claw'),
  golem: S('charge', 'crush'),
  pyromancer: S('swoop', 'burn', 'phoenix'),
  minotaur: S('charge', 'crush'),
  drake: S('swoop', 'burn'),
  // air
  sprite: S('swoop', 'shock'),
  bat: S('swoop', 'shock', 'sonic'),
  hawk: S('swoop', 'claw', 'feather'),
  monk: S('swoop', 'shock', 'stormBarb'),
  muse: S('strike', 'slash', 'windBlade'),
  harpy: S('strike', 'sting', 'stingers'),
  angel: S('puff', 'holy', 'lightFeather'),
  giant: S('pounce', 'shock'),
  griffin: S('swoop', 'claw'),
  djinn: S('roll', 'shock', 'twister'),
  // earth
  clod: S('roll', 'crush'),
  thorn: S('roll', 'petal', 'petal'),
  sling: S('pounce', 'bite'),
  beetle: S('charge', 'pierce'),
  dryad: S('pounce', 'crush', 'boulder'),
  treant: S('slam', 'crush'),
  turtle: S('slam', 'crush', 'cannonball'),
  mammoth: S('charge', 'pierce'),
  wyrm: S('strike', 'pierce', 'crystal'),
  titan: S('slam', 'quake'),
  // water
  bubble: S('puff', 'sting'),
  crab: S('bite', 'slash', 'bubble'),
  kappa: S('pounce', 'splash'),
  siren: S('strike', 'bite', 'waterLance'),
  undine: S('puff', 'splash', 'droplet'),
  shark: S('charge', 'pierce', 'iceTusk'),
  priestess: S('pounce', 'splash', 'tideOrb'),
  wolf: S('bite', 'frost'),
  hydra: S('strike', 'bite'),
  kraken: S('slam', 'crush'),
  // Masters that shoot
  corsair: S('slash', 'pierce', 'bullet'),
  lancer: S('slash', 'pierce', 'javelin'),
  harpist: S('slash', 'impact', 'note'),
  savage: S('slash', 'slash', 'axe'),
  tracker: S('slash', 'pierce', 'arrow'),
};

/** A Master or kind without an entry fights with a weapon: a slash. */
export function attackStyle(kindId: string | undefined): AttackStyle {
  return (kindId && ATTACK_STYLES[kindId]) || { lunge: 'slash', mark: 'slash' };
}

/** The mark a missile leaves where it lands. */
export function missileMark(kindId: string | undefined): Mark {
  return attackStyle(kindId).mark;
}

/** Fraction of a melee step when the blow lands (matches anim.ts). */
export const IMPACT = 0.55;

export interface LungePose {
  /** Distance toward the target (hex units of world space). */
  d: number;
  /** Height above the ground. */
  y: number;
  /** Squash and stretch of the sprite (1 = none). */
  sx: number;
  sy: number;
  /** Lean toward the target, radians (positive leans in). */
  lean: number;
  /** Shake sideways (world units). */
  shake: number;
}

const ease = (p: number) => (p < 0.5 ? 2 * p * p : 1 - 2 * (1 - p) * (1 - p));
const clamp01 = (p: number) => Math.max(0, Math.min(1, p));
/** Progress through [a, b] of p, clamped. */
const seg = (p: number, a: number, b: number) => clamp01((p - a) / (b - a));

/**
 * The pose of a melee attack at progress p (0..1). Three beats: windup until WIND,
 * the strike landing at IMPACT, and the follow-through and recovery after.
 */
export function lungePose(l: Lunge, p: number, t: number): LungePose {
  const o: LungePose = { d: 0, y: 0, sx: 1, sy: 1, lean: 0, shake: 0 };
  const WIND = 0.42;
  const w = ease(seg(p, 0, WIND)); // windup progress
  const s = seg(p, WIND, IMPACT); // strike progress
  const r = ease(seg(p, IMPACT + 0.08, 1)); // recovery progress
  const land = p >= IMPACT && p < IMPACT + 0.08; // the frames right after the blow
  const after = seg(p, IMPACT, IMPACT + 0.08);
  switch (l) {
    case 'pounce': {
      // crouch low and coil, leap in an arc, land with a squash, hop home
      if (p < WIND) {
        o.d = -0.18 * w;
        o.sy = 1 - 0.2 * w;
        o.sx = 1 + 0.12 * w;
        o.lean = -0.08 * w;
      } else if (p < IMPACT) {
        o.d = -0.18 + 0.98 * s;
        o.y = 0.55 * Math.sin(Math.PI * s * 0.9);
        o.sy = 1.18;
        o.sx = 0.9;
        o.lean = 0.35;
      } else if (land) {
        o.d = 0.8;
        o.sy = 0.78 + 0.22 * after;
        o.sx = 1.2 - 0.2 * after;
        o.lean = 0.2;
      } else {
        o.d = 0.8 * (1 - r);
        o.y = 0.22 * Math.sin(Math.PI * r);
        o.lean = 0.15 * (1 - r);
      }
      break;
    }
    case 'charge': {
      // back off, paw the ground, dash long and low, recoil, slide back
      if (p < WIND) {
        o.d = -0.5 * w;
        o.sy = 1 - 0.08 * w;
        o.lean = 0.12 * w;
        o.shake = w > 0.6 ? Math.sin(t * 0.7) * 0.02 : 0;
      } else if (p < IMPACT) {
        o.d = -0.5 + 1.45 * s * s;
        o.sx = 1 + 0.22 * s;
        o.sy = 1 - 0.1 * s;
        o.lean = 0.3;
      } else if (land) {
        o.d = 0.95 - 0.1 * after;
        o.sx = 0.85 + 0.15 * after;
        o.sy = 1.08;
        o.shake = Math.sin(t * 1.1) * 0.05 * (1 - after);
        o.lean = 0.1;
      } else o.d = 0.85 * (1 - r);
      break;
    }
    case 'strike': {
      // rear up tall and lean back, then snap down and forward
      if (p < WIND) {
        o.d = -0.15 * w;
        o.y = 0.22 * w;
        o.sy = 1 + 0.18 * w;
        o.sx = 1 - 0.08 * w;
        o.lean = -0.22 * w;
        o.shake = w > 0.8 ? Math.sin(t * 0.9) * 0.012 : 0;
      } else if (p < IMPACT) {
        o.d = -0.15 + 0.9 * s;
        o.y = 0.22 * (1 - s);
        o.sy = 1.18 - 0.3 * s;
        o.sx = 0.92 + 0.15 * s;
        o.lean = -0.22 + 0.62 * s;
      } else if (land) {
        o.d = 0.75;
        o.sy = 0.9;
        o.sx = 1.08;
        o.lean = 0.4 - 0.2 * after;
      } else {
        o.d = 0.75 * (1 - r);
        o.lean = 0.2 * (1 - r);
      }
      break;
    }
    case 'slam': {
      // rise high, drop like a hammer, a heavy squash and a shake
      if (p < WIND) {
        o.d = -0.08 * w;
        o.y = 0.5 * w;
        o.sy = 1 + 0.12 * w;
        o.sx = 1 - 0.06 * w;
        o.lean = -0.12 * w;
      } else if (p < IMPACT) {
        o.d = -0.08 + 0.58 * s;
        o.y = 0.5 * (1 - s * s);
        o.sy = 1.12;
        o.lean = 0.25 * s;
      } else if (land) {
        o.d = 0.5;
        o.sy = 0.72 + 0.28 * after;
        o.sx = 1.25 - 0.25 * after;
        o.shake = Math.sin(t * 1.3) * 0.06 * (1 - after);
        o.lean = 0.15;
      } else o.d = 0.5 * (1 - r);
      break;
    }
    case 'swoop': {
      // climb and draw back, dive onto the target, climb away and return
      if (p < WIND) {
        o.d = -0.3 * w;
        o.y = 0.55 * w;
        o.lean = -0.15 * w;
        o.sy = 1 + 0.06 * w;
      } else if (p < IMPACT) {
        o.d = -0.3 + 1.05 * s;
        o.y = 0.55 * (1 - s) * (1 - s);
        o.lean = 0.45;
        o.sx = 1 + 0.15 * s;
        o.sy = 0.95;
      } else if (land) {
        o.d = 0.75 + 0.1 * after;
        o.y = 0.1 * after;
        o.lean = 0.3;
      } else {
        o.d = 0.85 * (1 - r);
        o.y = 0.1 + 0.3 * Math.sin(Math.PI * r) - 0.1 * r;
        o.lean = -0.1 * Math.sin(Math.PI * r);
      }
      break;
    }
    case 'roll': {
      // curl up spinning, roll in, bounce off
      const spin = p < IMPACT + 0.08 ? Math.cos(t * 0.06) : 1;
      if (p < WIND) {
        o.d = -0.25 * w;
        o.sy = 1 - 0.15 * w;
        o.sx = (1 - 0.05 * w) * (w > 0.3 ? spin : 1);
      } else if (p < IMPACT) {
        o.d = -0.25 + 1.1 * s;
        o.y = 0.08 * Math.abs(Math.sin(s * Math.PI * 2));
        o.sx = spin;
        o.sy = 0.88;
      } else if (land) {
        o.d = 0.85 - 0.2 * after;
        o.y = 0.2 * Math.sin(Math.PI * after);
        o.sx = spin;
        o.sy = 0.85 + 0.15 * after;
      } else {
        o.d = 0.65 * (1 - r);
        o.y = 0.12 * Math.sin(Math.PI * r);
      }
      break;
    }
    case 'puff': {
      // swell up, dart in, deflate on the way back
      if (p < WIND) {
        o.sx = o.sy = 1 + 0.28 * w;
        o.y = 0.06 * w;
        o.shake = w > 0.7 ? Math.sin(t * 0.9) * 0.015 : 0;
      } else if (p < IMPACT) {
        o.d = 0.8 * s;
        o.sx = 1.28 + 0.1 * s;
        o.sy = 1.28 - 0.15 * s;
        o.y = 0.06;
        o.lean = 0.2;
      } else if (land) {
        o.d = 0.8;
        o.sx = o.sy = 1.15 - 0.15 * after;
      } else o.d = 0.8 * (1 - r);
      break;
    }
    case 'bite': {
      // a feinting snap, a short pull back, then the real lunge
      const feint = Math.sin(Math.PI * seg(p, 0.05, 0.22));
      if (p < WIND) {
        o.d = 0.22 * feint - 0.3 * ease(seg(p, 0.22, WIND));
        o.lean = 0.15 * feint - 0.1 * ease(seg(p, 0.22, WIND));
        o.sy = 1 - 0.08 * ease(seg(p, 0.22, WIND));
      } else if (p < IMPACT) {
        o.d = -0.3 + 1.05 * s;
        o.sx = 1 + 0.12 * s;
        o.lean = 0.3;
      } else if (land) {
        o.d = 0.75;
        o.shake = Math.sin(t * 1.2) * 0.04 * (1 - after); // worrying at it
        o.lean = 0.25;
      } else o.d = 0.75 * (1 - r);
      break;
    }
    case 'slash': {
      // a step back with the weapon raised, a fast cut forward with a lean, recover
      if (p < WIND) {
        o.d = -0.28 * w;
        o.y = 0.08 * w;
        o.lean = -0.18 * w;
      } else if (p < IMPACT) {
        o.d = -0.28 + 0.93 * s;
        o.y = 0.08 * (1 - s);
        o.lean = -0.18 + 0.5 * s;
        o.sx = 1 + 0.08 * s;
      } else if (land) {
        o.d = 0.65;
        o.lean = 0.32 - 0.1 * after;
      } else {
        o.d = 0.65 * (1 - r);
        o.lean = 0.22 * (1 - r);
      }
      break;
    }
    default: {
      // bonk: wind up (pull back), lunge, recover
      if (p < 0.45) o.d = -0.38 * ease(p / 0.45);
      else if (p < 0.6) o.d = -0.38 + 1.03 * ((p - 0.45) / 0.15);
      else o.d = 0.65 * (1 - ease((p - 0.6) / 0.4));
      o.y = p < 0.45 ? 0.12 * (p / 0.45) : p < 0.6 ? 0.12 : 0.12 * (1 - (p - 0.6) / 0.4);
    }
  }
  return o;
}
