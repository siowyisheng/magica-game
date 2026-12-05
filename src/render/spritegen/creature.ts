// Helpers for non-humanoid creature designs: smooth curved tubes (spines,
// tails, necks, horns), jointed legs with claws, feathered wings, and rows of
// spikes. Model space as in model.ts; the camera sees the creature's −x side in
// the side view, so heads turned a little toward −x show their face there.

import { Model, type Mat, type Pose, type V3, add, lerp3, norm3, scale, sub } from './model';

/** Points along a Catmull-Rom curve through `pts` (passing every point). */
export function curve(pts: V3[], per = 6): V3[] {
  if (pts.length < 3) return pts;
  const out: V3[] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(pts.length - 1, i + 2)];
    for (let k = 0; k < per; k++) {
      const t = k / per;
      const t2 = t * t;
      const t3 = t2 * t;
      out.push(
        [0, 1, 2].map(
          (a) => 0.5 * (2 * p1[a] + (-p0[a] + p2[a]) * t + (2 * p0[a] - 5 * p1[a] + 4 * p2[a] - p3[a]) * t2 + (-p0[a] + 3 * p1[a] - 3 * p2[a] + p3[a]) * t3),
        ) as V3,
      );
    }
  }
  out.push(pts[pts.length - 1]);
  return out;
}

/** Radius at fraction t through a list of radii (linear between them). */
function radiusAt(radii: number[], t: number): number {
  const f = t * (radii.length - 1);
  const i = Math.min(radii.length - 2, Math.floor(f));
  return radii[i] + (radii[i + 1] - radii[i]) * (f - i);
}

/** A smooth tapering tube through control points, with radii spread evenly along it. */
export function sTube(m: Model, pts: V3[], radii: number[], mat: Mat, g = m.group()): V3[] {
  const c = curve(pts);
  const rs = c.map((_, i) => radiusAt(radii, i / (c.length - 1)));
  m.tube(c, rs, mat, g);
  return c;
}

/** A curved horn or claw: a smooth tube tapering to a point. */
export function horn(m: Model, pts: V3[], r: number, mat: Mat, g = m.group()) {
  return sTube(m, pts, [r, r * 0.7, 0.004], mat, g);
}

/** Small curved claws at a foot, pointing along `dir`. */
export function claws(m: Model, foot: V3, dir: V3, len: number, mat: Mat = 'bone', n = 3, spread = 0.5) {
  const d = norm3(dir);
  const side = norm3([d[2], 0, -d[0]]);
  for (let i = 0; i < n; i++) {
    const o = n === 1 ? 0 : (i / (n - 1) - 0.5) * spread;
    const base = add(foot, scale(side, o * len * 1.4));
    const tip = add(base, add(scale(d, len), [side[0] * o * len, -len * 0.45, side[2] * o * len]));
    horn(m, [base, lerp3(base, tip, 0.5), tip], len * 0.3, mat);
  }
}

/** A jointed leg through hip, knee(s) and foot, with an optional paw and claws. */
export function leg(
  m: Model,
  pts: V3[],
  radii: number[],
  mat: Mat,
  o: { paw?: Mat; pawR?: number; claw?: Mat; clawLen?: number; dir?: V3 } = {},
) {
  sTube(m, pts, radii, mat);
  const foot = pts[pts.length - 1];
  const pr = o.pawR ?? radii[radii.length - 1] * 1.25;
  const dir = o.dir ?? [0, 0, 1];
  if (o.paw) m.ell(add(foot, [dir[0] * pr * 0.5, -pr * 0.35, dir[2] * pr * 0.5]), [pr, pr * 0.7, pr * 1.3], o.paw, [0, Math.atan2(dir[0], dir[2]), 0]);
  if (o.claw) claws(m, add(foot, [dir[0] * pr * 1.1, -pr * 0.3, dir[2] * pr * 1.1]), dir, o.clawLen ?? pr * 0.9, o.claw);
}

/** A row of spikes along a curve, pointing along `up` (default straight up). */
export function spikes(m: Model, path: V3[], n: number, h: number | ((t: number) => number), r: number, mat: Mat, up: V3 = [0, 1, 0], lean: V3 = [0, 0, -0.4], t0 = 0.05, t1 = 0.95) {
  const c = curve(path);
  for (let i = 0; i < n; i++) {
    const t = n === 1 ? 0.5 : t0 + ((t1 - t0) * i) / (n - 1);
    const p = c[Math.round(t * (c.length - 1))];
    const hh = typeof h === 'number' ? h : h(t);
    const tip = add(p, add(scale(norm3(up), hh), scale(lean, hh)));
    m.spike(p, tip, r, mat);
  }
}

export interface QuadOpts {
  mat: Mat;
  /** Underside / chest colour. */
  belly?: Mat;
  /** Half the body length (shoulder to hip). */
  len: number;
  /** Height of the back at the shoulders. */
  h: number;
  /** Body half-width at the chest. */
  girth: number;
  legR: number;
  paw?: Mat;
  claw?: Mat;
  /** Hind quarters lower (−) or higher (+) than the shoulders. */
  slope?: number;
  /** How far the stride reaches (0 standing square). */
  stride?: number;
  /** Lean forward, as if about to pounce or charge (0..1). */
  crouch?: number;
  /** Hoofed / pillar legs (no paws, straight). */
  pillar?: boolean;
}

/**
 * A four-legged body in mid-stride: deep chest, a back that can slope, and legs
 * with one fore and one hind leg reaching forward, so the side view has motion.
 * Returns anchors for a neck, head and tail.
 */
export function quad(m: Model, p: Pose, o: QuadOpts) {
  const sw = 1 + 0.04 * p.breath;
  const L = o.len;
  const H = o.h;
  const G = o.girth;
  const st = o.stride ?? 0.5;
  const cr = o.crouch ?? 0;
  const hipY = H + (o.slope ?? 0) - cr * H * 0.12;
  const chestY = H - G * 0.55 - cr * H * 0.1;
  const body = m.group();
  const chest: V3 = [0, chestY, L * 0.55];
  const hip: V3 = [0, hipY - G * 0.6, -L * 0.7];
  sTube(m, [add(chest, [0, 0, L * 0.25]), chest, [0, (chestY + hip[1]) / 2 + G * 0.05, -L * 0.1], hip], [G * 0.9 * sw, G * sw, G * 0.8, G * 0.82], o.mat, body);
  if (o.belly) m.ell(add(chest, [0, -G * 0.25, L * 0.32]), [G * 0.62, G * 0.75, G * 0.45], o.belly, [0.35, 0, 0], body);
  const r = o.legR;
  const legSet = (front: boolean, s: number) => {
    const reach = (s > 0 === front ? 1 : -1) * st;
    const top: V3 = front ? [s * G * 0.62, chestY - G * 0.2, L * 0.6] : [s * G * 0.6, hip[1] - G * 0.1, -L * 0.72];
    const fz = top[2] + reach * L * 0.55;
    const foot: V3 = [s * G * 0.66, r * 0.9, fz];
    let pts: V3[];
    if (o.pillar) pts = [top, lerp3(top, foot, 0.55), foot];
    else if (front) pts = [top, [s * G * 0.66, top[1] * 0.5, (top[2] + fz) / 2 + L * 0.06], [s * G * 0.66, r * 2.2, fz - L * 0.02], foot];
    else pts = [top, [s * G * 0.66, top[1] * 0.62, top[2] + L * 0.18 + reach * L * 0.2], [s * G * 0.66, top[1] * 0.28, (top[2] + fz) / 2 - L * 0.22], foot];
    leg(m, pts, front ? [r * 1.35, r * 1.05, r * 0.9, r * 0.85] : [r * 1.8, r * 1.25, r * 0.9, r * 0.85], o.mat, { paw: o.paw, claw: o.claw, pawR: r * (o.pillar ? 1.35 : 1.25) });
  };
  for (const s of [-1, 1]) {
    legSet(true, s);
    legSet(false, s);
  }
  const neck: V3 = add(chest, [0, G * 0.45, L * 0.3]);
  const tail: V3 = add(hip, [0, G * 0.3, -G * 0.8]);
  return { chest, hip, neck, tail, body };
}

/**
 * A feathered wing on side `s` (+1 right, −1 left): an arm bone from the
 * shoulder out to a wrist, then primary feathers fanning down and back from it,
 * coverts over the top. `raise` lifts the wing (0 folded-ish, 1 raised high).
 */
export function featherWing(
  m: Model,
  shoulder: V3,
  s: number,
  o: { span: number; raise: number; mat: Mat; tip?: Mat; n?: number; back?: number; feather?: number },
) {
  const span = o.span;
  const up = o.raise;
  const n = o.n ?? 6;
  const back = o.back ?? 0.35;
  const elbow: V3 = add(shoulder, [s * span * 0.42, span * (0.18 + 0.25 * up), -span * back * 0.4]);
  const wrist: V3 = add(shoulder, [s * span * 0.8, span * (0.3 + 0.55 * up), -span * back]);
  const g = m.group();
  sTube(m, [shoulder, elbow, wrist], [span * 0.07, span * 0.055, span * 0.04], o.mat, g);
  const fl = span * (o.feather ?? 0.7);
  // overlapping blade-shaped feathers fanning from the wrist (outer, long) to the elbow (inner, short)
  const roots: V3[] = [];
  const tips: V3[] = [];
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    const root = lerp3(wrist, lerp3(elbow, shoulder, 0.5), t);
    const ang = -0.1 - t * 1.25;
    const dir: V3 = [s * Math.cos(ang) * 0.9, Math.sin(ang), -0.3 - t * 0.25];
    roots.push(root);
    tips.push(add(root, scale(norm3(dir), fl * (1.05 - t * 0.4))));
  }
  for (let i = n - 1; i >= 0; i--) {
    const fg = m.group();
    const mat = i % 2 ? o.mat : (o.tip ?? o.mat);
    const next = i < n - 1 ? i + 1 : i - 1;
    const wide = lerp3(tips[i], tips[next], 0.95);
    const shaft = lerp3(roots[i], tips[i], 0.82);
    m.poly([roots[i], roots[next], lerp3(wide, shaft, 0.15), tips[i]], mat, fg);
    m.tube([roots[i], shaft, tips[i]], [span * 0.022, span * 0.018, span * 0.008], mat, fg);
  }
  // coverts over the root of the feathers
  m.ell(lerp3(shoulder, elbow, 0.6), [span * 0.16, span * 0.08, span * 0.1], o.mat, [0, 0, s * (0.5 + 0.3 * up)], g);
  return { elbow, wrist };
}

/** A leathery bat/dragon wing: finger bones from a wrist with membrane between them. */
export function batWing(m: Model, shoulder: V3, s: number, o: { span: number; raise: number; bone: Mat; skin: Mat; fingers?: number; back?: number }) {
  const span = o.span;
  const back = o.back ?? 0.3;
  const elbow: V3 = add(shoulder, [s * span * 0.3, span * (0.25 + 0.2 * o.raise), -span * back * 0.4]);
  const wrist: V3 = add(shoulder, [s * span * 0.55, span * (0.45 + 0.35 * o.raise), -span * back]);
  const g = m.group();
  sTube(m, [shoulder, elbow, wrist], [span * 0.06, span * 0.045, span * 0.035], o.bone, g);
  const nf = o.fingers ?? 4;
  const tips: V3[] = [];
  for (let i = 0; i < nf; i++) {
    const t = i / (nf - 1);
    const ang = 0.25 - t * 1.5;
    const len = span * (0.55 - t * 0.12);
    tips.push(add(wrist, [s * Math.cos(ang) * len, Math.sin(ang) * len, -span * (0.1 + 0.25 * t)]));
  }
  const mg = m.group();
  const root = add(shoulder, [0, -span * 0.1, -span * 0.12]);
  m.poly([shoulder, wrist, tips[0]], o.skin, mg);
  for (let i = 0; i < nf - 1; i++) {
    // scalloped edge: the membrane dips between finger tips
    const dip = lerp3(lerp3(tips[i], tips[i + 1], 0.5), wrist, 0.22);
    m.poly([wrist, tips[i], dip], o.skin, mg);
    m.poly([wrist, dip, tips[i + 1]], o.skin, mg);
  }
  m.poly([wrist, tips[nf - 1], root], o.skin, mg);
  m.poly([shoulder, wrist, root], o.skin, mg);
  for (const tip of tips) m.tube([wrist, tip], [span * 0.025, span * 0.012], o.bone, g);
  m.spike(wrist, add(wrist, [s * span * 0.04, span * 0.1, span * 0.02]), span * 0.03, 'bone');
  return { wrist, tips };
}

/** Wing beat from the breathing cycle: 0..1. */
export const beat = (p: Pose) => 0.5 + 0.5 * Math.sin(p.breath * Math.PI - Math.PI / 2);

/** Rotate a point about the y axis around `c` (used to turn a head a little). */
export function turnY(pt: V3, c: V3, a: number): V3 {
  const d = sub(pt, c);
  return add(c, [d[0] * Math.cos(a) + d[2] * Math.sin(a), d[1], -d[0] * Math.sin(a) + d[2] * Math.cos(a)]);
}

/** Scale everything added since part `from` (and decal `fromD`) about `c`. */
export function grow(m: Model, from: number, fromD: number, c: V3, k: number) {
  const S = (v: V3): V3 => [c[0] + (v[0] - c[0]) * k, c[1] + (v[1] - c[1]) * k, c[2] + (v[2] - c[2]) * k];
  for (let i = from; i < m.parts.length; i++) {
    const pt = m.parts[i];
    if (pt.kind === 'sph') {
      pt.c = S(pt.c);
      pt.r *= k;
    } else if (pt.kind === 'ell') {
      pt.c = S(pt.c);
      pt.r = [pt.r[0] * k, pt.r[1] * k, pt.r[2] * k];
    } else pt.pts = pt.pts.map(S);
  }
  for (let i = fromD; i < m.decals.length; i++) m.decals[i].p = S(m.decals[i].p);
}

