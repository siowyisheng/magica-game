// A tiny modelling kit for unit sprites: creatures are built from spheres,
// ellipsoids, tubes (sphere chains) and flat polygons in model space, plus
// face decals (eyes, mouths). Model space: x right, y up, z forward (the way
// the creature faces). Feet stand at y = 0; models fill roughly y ∈ [0, 1].

export type V3 = [number, number, number];

/** Material keys; colours come from the kind's palette (see palette.ts). */
export type Mat = string;

export interface Sphere {
  kind: 'sph';
  c: V3;
  r: number;
  mat: Mat;
  g: number;
}

export interface Ellipsoid {
  kind: 'ell';
  c: V3;
  r: V3;
  /** Euler rotation (x, then y, then z), radians. */
  rot: V3;
  mat: Mat;
  g: number;
}

export interface Poly {
  kind: 'poly';
  pts: V3[];
  mat: Mat;
  g: number;
}

export type Part = Sphere | Ellipsoid | Poly;

/** glint and snake are the person-sized versions of glow and slit. */
export type EyeStyle = 'anime' | 'beast' | 'slit' | 'glow' | 'dot' | 'glint' | 'snake';
/** A face's expression: sets the brows over the eyes and the mouth's shape. */
export type Mood = 'calm' | 'fierce' | 'smug' | 'sad' | 'surprised' | 'happy';
export type MouthStyle = 'line' | 'smile' | 'grin' | 'smirk' | 'frown' | 'shout' | 'snarl';

export interface Decal {
  kind: 'eye' | 'mouth' | 'fang' | 'blush' | 'nose';
  p: V3;
  /** Outward surface normal at p. */
  n: V3;
  style?: EyeStyle;
  /** Iris / glow colour key. */
  color?: Mat;
  /** Eyes: draw brows for this expression (high-resolution sprites). */
  mood?: Mood;
  /** Brow colour key (default ink). */
  brow?: Mat;
  /** Mouths: the shape drawn on high-resolution sprites. */
  mstyle?: MouthStyle;
}

export interface Pose {
  /** 0 = exhaled, 1 = fully inhaled. */
  breath: number;
  /** Idle frame index (for flicker). */
  frame: number;
  blink: boolean;
}

export const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const scale = (a: V3, s: number): V3 => [a[0] * s, a[1] * s, a[2] * s];
export const lerp3 = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const len3 = (a: V3) => Math.hypot(a[0], a[1], a[2]);
export const norm3 = (a: V3): V3 => {
  const l = len3(a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
/** Mirror a point across x = 0. */
export const mx = (a: V3, s: number): V3 => [a[0] * s, a[1], a[2]];

export class Model {
  parts: Part[] = [];
  decals: Decal[] = [];
  /** Height of a person's neck, set by figure(): proportions are stretched about it. */
  neckY?: number;
  private gid = 0;

  /** A new line group: parts in different groups get ink lines between them. */
  group(): number {
    return ++this.gid;
  }

  ball(c: V3, r: number, mat: Mat, g = this.group()): number {
    this.parts.push({ kind: 'sph', c, r, mat, g });
    return g;
  }

  ell(c: V3, r: V3, mat: Mat, rot: V3 = [0, 0, 0], g = this.group()): number {
    this.parts.push({ kind: 'ell', c, r, rot, mat, g });
    return g;
  }

  /** A tapering tube through `pts` with a radius per point. */
  tube(pts: V3[], radii: number[], mat: Mat, g = this.group()): number {
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      const ra = radii[i];
      const rb = radii[i + 1];
      const l = len3(sub(b, a));
      const n = Math.max(1, Math.ceil(l / (Math.max(0.006, Math.min(ra, rb)) * 0.55)));
      for (let k = i === 0 ? 0 : 1; k <= n; k++) {
        const t = k / n;
        this.parts.push({ kind: 'sph', c: lerp3(a, b, t), r: Math.max(0.004, ra + (rb - ra) * t), mat, g });
      }
    }
    return g;
  }

  /** A pointed cone-like spike from base `a` (radius r) to tip `b`. */
  spike(a: V3, b: V3, r: number, mat: Mat, g = this.group()): number {
    return this.tube([a, b], [r, 0.004], mat, g);
  }

  poly(pts: V3[], mat: Mat, g = this.group()): number {
    this.parts.push({ kind: 'poly', pts, mat, g });
    return g;
  }

  eye(p: V3, n: V3, style: EyeStyle, color: Mat = 'iris', mood?: Mood, brow?: Mat): void {
    this.decals.push({ kind: 'eye', p, n: norm3(n), style, color, mood, brow });
  }

  mouth(p: V3, n: V3, kind: 'mouth' | 'fang' | 'blush' | 'nose' = 'mouth', mstyle?: MouthStyle): void {
    this.decals.push({ kind, p, n: norm3(n), mstyle });
  }
}

/**
 * Heroic proportions for a person built chibi-style: the body below the neck is
 * stretched to `body`× its height and the head (with anything above the neck) shrunk
 * to `head`×, so the figure stands about five heads tall. Widths below the neck are
 * kept, so limbs and torso come out long and slender. Feet stay on the ground.
 */
export function heroic(m: Model, body = 1.45, head = 0.72) {
  const ny = m.neckY;
  if (ny === undefined) return;
  const band = 0.04;
  const f = (p: V3): V3 => {
    const y = p[1];
    if (y <= ny) return [p[0], y * body, p[2]];
    const t = Math.min(1, (y - ny) / band);
    const s = 1 + (head - 1) * t;
    return [p[0] * s, ny * body + (y - ny) * head, p[2] * s];
  };
  const k = (y: number) => (y <= ny ? 1 : 1 + (head - 1) * Math.min(1, (y - ny) / band));
  for (const pt of m.parts) {
    if (pt.kind === 'sph') {
      const s = k(pt.c[1]);
      pt.c = f(pt.c);
      pt.r *= s;
    } else if (pt.kind === 'ell') {
      const s = k(pt.c[1]);
      const flat = pt.rot[0] === 0 && pt.rot[1] === 0 && pt.rot[2] === 0;
      pt.c = f(pt.c);
      pt.r = [pt.r[0] * s, pt.r[1] * s * (flat && s === 1 ? body : 1), pt.r[2] * s];
    } else pt.pts = pt.pts.map(f);
  }
  for (const d of m.decals) d.p = f(d.p);
  // a tall hat or a raised staff may now reach past the top of the sprite: shrink to fit
  let top = 0;
  for (const pt of m.parts) top = Math.max(top, pt.kind === 'sph' ? pt.c[1] + pt.r : pt.kind === 'ell' ? pt.c[1] + Math.max(...pt.r) : Math.max(...pt.pts.map((q) => q[1])));
  const fit = 0.97 / top;
  if (fit >= 1) return;
  const g = (p: V3): V3 => [p[0] * fit, p[1] * fit, p[2] * fit];
  for (const pt of m.parts) {
    if (pt.kind === 'sph') {
      pt.c = g(pt.c);
      pt.r *= fit;
    } else if (pt.kind === 'ell') {
      pt.c = g(pt.c);
      pt.r = g(pt.r);
    } else pt.pts = pt.pts.map(g);
  }
  for (const d of m.decals) d.p = g(d.p);
}
