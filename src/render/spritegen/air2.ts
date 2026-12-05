// Air familiars as creatures of the sky: none of them a person.
import { type V3, add, lerp3 } from './model';
import { both, flick } from './kit';
import { beat, claws, grow, featherWing, horn, quad, sTube, spikes, turnY } from './creature';
import type { Design } from './designs';

export const AIR2: Record<string, Design> = {};

/** A ring of beads in the plane spanned by unit vectors u and v. */
function ring(m: import('./model').Model, c: V3, R: number, r: number, u: V3, v: V3, mat: string, n = 28, g = m.group()) {
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    m.ball(add(c, [u[0] * Math.cos(a) * R + v[0] * Math.sin(a) * R, u[1] * Math.cos(a) * R + v[1] * Math.sin(a) * R, u[2] * Math.cos(a) * R + v[2] * Math.sin(a) * R]), r, mat, g);
  }
  return g;
}

/** A forked lightning bolt from a to b. */
function bolt(m: import('./model').Model, a: V3, b: V3, p: { frame: number }, seed: number, r = 0.008) {
  const pts: V3[] = [a];
  for (let i = 1; i < 4; i++) {
    const t = i / 4;
    const j = Math.sin(seed * 7.3 + i * 4.1 + p.frame * 1.7) * 0.03;
    pts.push(add(lerp3(a, b, t), [j, -j * 0.5, j * 0.6]));
  }
  pts.push(b);
  m.tube(pts, pts.map(() => r), 'spark*');
}

// Spark: a lightning moth, wings spread wide with storm-eye markings, feathered
// antennae and a crackle between its wingtips.
AIR2.sprite = {
  palette: { iris: '#bff4ff', spark: '#fff07a' },
  build(m, p) {
    const w = beat(p);
    const y = 0.36 + 0.02 * Math.sin(p.frame * 0.9);
    // drawn at 1.3× about the centre: a big moth
    const real = m.parts.length;
    const realD = m.decals.length;
    const body = m.group();
    m.ell([0, y, 0.04], [0.05, 0.05, 0.06], 'side2', [0, 0, 0], body);
    sTube(m, [[0, y, 0.0], [0, y - 0.04, -0.09], [0, y - 0.07, -0.17]], [0.045, 0.04, 0.015], 'side', body);
    for (let i = 0; i < 3; i++) m.ell([0, y - 0.02 - i * 0.022, -0.05 - i * 0.04], [0.042 - i * 0.006, 0.012, 0.012], 'sideL', [0.5, 0, 0]);
    // fluffy collar and head
    m.ell([0, y + 0.02, 0.07], [0.06, 0.045, 0.04], 'cloud', [0, 0, 0]);
    const hc: V3 = [0, y + 0.02, 0.11];
    m.ball(hc, 0.035, 'side2');
    for (const s of [-1, 1]) m.eye(add(hc, [s * 0.024, 0.005, 0.022]), [s * 0.8, 0, 0.6], 'glow', 'iris');
    // feathered antennae
    both((s) => {
      const a = sTube(m, [add(hc, [s * 0.015, 0.03, 0.01]), add(hc, [s * 0.06, 0.1, 0.03]), add(hc, [s * 0.11, 0.13, -0.01])], [0.006, 0.006, 0.004], 'side2');
      for (let i = 2; i < a.length; i += 2) m.spike(a[i], add(a[i], [s * 0.025, 0.01, 0.02]), 0.006, 'cloud');
    });
    // four wings: big forewings, smaller hindwings, each with an eye-spot
    both((s) => {
      const lift = 0.08 * w;
      const fw: V3[] = [[s * 0.03, y + 0.02, 0.04], [s * 0.2, y + 0.2 + lift, 0.02], [s * 0.34, y + 0.18 + lift, -0.05], [s * 0.3, y + 0.03 + lift * 0.5, -0.08], [s * 0.05, y - 0.01, -0.02]];
      const g = m.group();
      for (let i = 1; i < fw.length - 1; i++) m.poly([fw[0], fw[i], fw[i + 1]], 'side', g);
      m.ell([s * 0.22, y + 0.12 + lift * 0.8, -0.03], [0.045, 0.04, 0.02], 'cloud', [0, s * 0.3, 0]);
      m.ell([s * 0.22, y + 0.12 + lift * 0.8, -0.03], [0.022, 0.02, 0.026], 'spark*', [0, s * 0.3, 0]);
      sTube(m, [[s * 0.04, y + 0.03, 0.03], [s * 0.18, y + 0.15 + lift, 0.0], [s * 0.33, y + 0.18 + lift, -0.05]], [0.008, 0.007, 0.005], 'side2');
      const hw: V3[] = [[s * 0.03, y - 0.02, -0.03], [s * 0.22, y - 0.02 + lift * 0.4, -0.08], [s * 0.2, y - 0.16, -0.12], [s * 0.06, y - 0.08, -0.08]];
      const g2 = m.group();
      for (let i = 1; i < hw.length - 1; i++) m.poly([hw[0], hw[i], hw[i + 1]], 'sideL', g2);
      // tails on the hind wings, crackling
      m.tube([[s * 0.17, y - 0.12, -0.11], [s * 0.2, y - 0.22, -0.14], [s * 0.18, y - 0.28, -0.13]], [0.012, 0.01, 0.006], 'sideL');
    });
    bolt(m, [0.18, y - 0.28, -0.13], [-0.18, y - 0.28, -0.13], p, 1, 0.006);
    // a sparkle trail beneath
    for (let i = 0; i < 4; i++) m.ball([Math.sin(i * 2.3 + p.frame) * 0.08, 0.06 + i * 0.05, -0.05 + Math.cos(i * 1.7) * 0.06], 0.012, 'spark*');
    grow(m, real, realD, [0, 0.3, 0], 1.3);
  },
};

// Squall: a cloud manta gliding over a bank of storm cloud, wingtips curled,
// a long barbed tail and lightning flickering in its cloud wake.
AIR2.monk = {
  palette: { iris: '#e8fbff', cloud: '#e2eaf6', dark: '#3a3f55' },
  build(m, p) {
    const w = beat(p);
    const y = 0.4 + 0.015 * Math.sin(p.frame);
    const real = m.parts.length;
    const realD = m.decals.length;
    const body = m.group();
    m.ell([0, y, 0.0], [0.13, 0.06, 0.17], 'side', [0.12, 0, 0], body);
    m.ell([0, y - 0.035, 0.02], [0.1, 0.03, 0.13], 'sideL', [0.12, 0, 0], body); // pale belly
    // wings: broad triangles that curl up at the tips
    both((s) => {
      const tipY = y + 0.06 + 0.1 * w;
      const g = m.group();
      const pts: V3[] = [[s * 0.05, y + 0.02, 0.15], [s * 0.3, y + 0.02 + 0.04 * w, 0.06], [s * 0.46, tipY, -0.06], [s * 0.3, y - 0.01, -0.1], [s * 0.06, y, -0.15]];
      for (let i = 1; i < pts.length - 1; i++) m.poly([[s * 0.05, y + 0.01, 0.0], pts[i], pts[i + 1]], 'side', g);
      m.poly([[s * 0.05, y + 0.01, 0.0], pts[0], pts[1]], 'side', g);
      // leading-edge stripe
      sTube(m, [pts[0], pts[1], pts[2]], [0.018, 0.014, 0.006], 'side2');
      for (let i = 0; i < 3; i++) m.ell(lerp3(pts[1], pts[3], 0.3 + i * 0.2), [0.02, 0.006, 0.02], 'cloud');
    });
    // cephalic horns curling forward, eyes on the sides
    both((s) => {
      horn(m, [[s * 0.07, y + 0.01, 0.15], [s * 0.09, y + 0.02, 0.22], [s * 0.06, y - 0.03, 0.26]], 0.025, 'side2');
      m.eye([s * 0.1, y + 0.03, 0.12], [s, 0.3, 0.6], 'glow', 'iris', 'calm');
    });
    // tail with a lightning barb
    const t = sTube(m, [[0, y, -0.16], [0.04, y - 0.02, -0.3], [0.1 + flick(p, 1, 0.02), y - 0.08, -0.42], [0.16, y - 0.18, -0.48]], [0.025, 0.015, 0.009, 0.005], 'side');
    m.spike(t[t.length - 1], add(t[t.length - 1], [0.04, -0.06, -0.02]), 0.018, 'spark*');
    grow(m, real, realD, [0, y, 0], 1.3);
    // a wisp of storm cloud beneath
    const cg = m.group();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + p.frame * 0.15;
      m.ball([Math.cos(a) * 0.13, 0.08 + (i % 2) * 0.03, Math.sin(a) * 0.11], 0.05 + (i % 3) * 0.012, i % 2 ? 'cloud' : 'dark', cg);
    }
    bolt(m, [0.05, 0.08, 0.05], [0.02, y - 0.05, 0.02], p, 3, 0.007);
  },
};

// Nimbus: a feathered sky serpent rising in coils from a cloud, a crest and
// ruff of plumes, small wings at its shoulders.
AIR2.muse = {
  palette: { iris: '#fff6a0', gold: '#f4c84a' },
  build(m, p) {
    const w = beat(p);
    const sw = flick(p, 1, 0.015);
    const path: V3[] = [
      [0.12, 0.08, -0.2],
      [0.22, 0.12, 0.02],
      [0.02, 0.16, 0.14],
      [-0.18, 0.24, 0.02],
      [-0.1, 0.38, -0.12],
      [0.06 + sw, 0.5, -0.06],
      [0.04 + sw, 0.62, 0.06],
    ];
    const body = sTube(m, path, [0.035, 0.055, 0.065, 0.065, 0.06, 0.055, 0.05], 'side');
    // pale belly scutes along the inside of the curve
    for (let i = 3; i < body.length - 3; i += 3) m.ell(add(body[i], [0, -0.02, 0.025]), [0.035, 0.022, 0.03], 'sideL');
    // feathered fringe along the back
    spikes(m, path.slice(1), 9, 0.07, 0.018, 'elem', [0, 1, -0.3], [0, 0, -0.5], 0.1, 0.85);
    // head
    const hc: V3 = [0.03 + sw, 0.7, 0.12];
    const T = (v: V3) => turnY(add(hc, v), hc, -0.3);
    const head = m.group();
    m.ell(hc, [0.06, 0.055, 0.075], 'side', [0.2, 0, 0], head);
    sTube(m, [T([0, -0.01, 0.04]), T([0, -0.02, 0.1]), T([0, -0.025, 0.13])], [0.038, 0.028, 0.018], 'side', head);
    m.mouth(T([0, -0.04, 0.1]), [0, -0.3, 1], 'mouth', 'snarl');
    for (const s of [-1, 1]) m.eye(T([s * 0.042, 0.015, 0.045]), [s * 0.8, 0.2, 0.7], 'slit', 'iris');
    // a tall plume crest and a ruff
    for (let i = 0; i < 5; i++) {
      const a = (i - 2) * 0.28;
      horn(m, [T([Math.sin(a) * 0.03, 0.04, -0.02]), T([Math.sin(a) * 0.07, 0.13, -0.06]), T([Math.sin(a) * 0.1, 0.18 - Math.abs(a) * 0.05, -0.14])], 0.022, i % 2 ? 'elem' : 'gold');
    }
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const b = add(path[5], [0, 0.05, 0]);
      m.spike(b, add(b, [Math.cos(a) * 0.1, Math.sin(a) * 0.06 - 0.02, Math.sin(a) * 0.06 - 0.04]), 0.025, i % 2 ? 'elem' : 'sideL');
    }
    // little wings at the shoulders
    both((s) => featherWing(m, add(path[5], [s * 0.04, 0.03, -0.02]), s, { span: 0.24, raise: 0.4 + 0.4 * w, mat: 'elem', tip: 'sideL', n: 6, back: 0.4 }));
    // tail plume and cloud
    for (let i = 0; i < 3; i++) m.spike(path[0], add(path[0], [0.05 * (i - 1), 0.06, -0.12]), 0.02, 'gold');
    const cg = m.group();
    for (let i = 0; i < 5; i++) m.ball([Math.cos(i * 1.3) * 0.16, 0.05 + (i % 2) * 0.03, Math.sin(i * 1.3) * 0.12], 0.07, 'cloud', cg);
  },
};

// Shriek: a storm hornet, banded and armoured, hovering on a blur of wings,
// mandibles wide and a stinger that crackles.
AIR2.harpy = {
  palette: { iris: '#ffeb5a', crystal: '#d8f4ff' },
  build(m, p) {
    const w = beat(p);
    const y = 0.4 + 0.015 * Math.sin(p.frame * 1.3);
    // abdomen: banded, curled under with the sting forward
    const ab = sTube(m, [[0, y, -0.04], [0, y - 0.04, -0.14], [0, y - 0.13, -0.2], [0, y - 0.22, -0.15]], [0.07, 0.085, 0.06, 0.025], 'side');
    for (let i = 1; i < 4; i++) {
      const c = ab[Math.round((i / 4.5) * (ab.length - 1))];
      m.ell(c, [0.075 - i * 0.008, 0.02, 0.075 - i * 0.008], 'dark', [0.6 + i * 0.3, 0, 0]);
    }
    const st = ab[ab.length - 1];
    horn(m, [st, add(st, [0, -0.04, 0.04]), add(st, [0, -0.05, 0.1])], 0.015, 'spark*');
    // thorax and head
    m.ell([0, y + 0.02, 0.05], [0.07, 0.065, 0.07], 'side2');
    const hc: V3 = [-0.01, y + 0.04, 0.14];
    const T = (v: V3) => turnY(add(hc, v), hc, -0.3);
    m.ell(hc, [0.06, 0.06, 0.05], 'side');
    m.ell(T([0, -0.02, 0.03]), [0.035, 0.025, 0.02], 'gold');
    // compound eyes
    both((s) => {
      m.ell(T([s * 0.045, 0.015, 0.02]), [0.022, 0.035, 0.022], 'dark', [0, s * 0.4, 0]);
      m.eye(T([s * 0.05, 0.02, 0.035]), [s * 0.7, 0.1, 0.7], 'glow', 'iris');
    });
    // mandibles
    both((s) => horn(m, [T([s * 0.03, -0.04, 0.03]), T([s * 0.045, -0.07, 0.07]), T([s * 0.01, -0.08, 0.1])], 0.012, 'dark'));
    // antennae
    both((s) => sTube(m, [T([s * 0.02, 0.05, 0.02]), T([s * 0.05, 0.12, 0.04]), T([s * 0.09, 0.14, 0.1])], [0.006, 0.005, 0.004], 'dark'));
    // legs dangling, ready to grab
    both((s) => {
      for (let i = 0; i < 3; i++) {
        const top: V3 = [s * 0.05, y - 0.03, 0.08 - i * 0.04];
        const k: V3 = [s * 0.11, y - 0.08, 0.1 - i * 0.05];
        const f: V3 = [s * 0.08, y - 0.2 + i * 0.02, 0.12 - i * 0.07];
        sTube(m, [top, k, f], [0.012, 0.01, 0.006], i ? 'side2' : 'side');
      }
    });
    // four glassy wings, raised in a blur
    both((s) => {
      for (const [k, len, mat] of [[1, 0.34, 'crystal'], [0.7, 0.24, 'cloud']] as [number, number, string][]) {
        const root: V3 = [s * 0.04, y + 0.07, 0.05];
        const tip: V3 = [s * (0.12 + 0.18 * k), y + 0.08 + len * (0.4 + 0.5 * w), -0.08 - 0.1 * k];
        const back: V3 = [s * (0.08 + 0.12 * k), y + 0.06 + len * 0.3 * w, -0.16];
        const fr: V3 = [s * (0.1 + 0.14 * k), y + 0.1 + len * 0.5 * (0.4 + 0.5 * w), 0.0];
        const g = m.group();
        m.poly([root, fr, tip], mat, g);
        m.poly([root, tip, back], mat, g);
        m.tube([root, fr, tip], [0.006, 0.005, 0.004], 'dark', g);
      }
    });
    bolt(m, add(st, [0, -0.05, 0.1]), [0.02, 0.02, 0.16], p, 5, 0.007);
  },
};

// Halo: an ophanim, wheels within wheels of gold set with watching eyes, six
// wings folded around a blazing core.
AIR2.angel = {
  palette: { iris: '#7fd8ff', gold: '#f2c64a', spark: '#fff3b0' },
  build(m, p) {
    const w = beat(p);
    const c: V3 = [0, 0.48 + 0.02 * Math.sin(p.frame * 0.8), 0];
    const t = p.frame * 0.25;
    // the core
    m.ball(c, 0.075, 'spark*');
    m.eye(add(c, [0, 0, 0.075]), [0, 0, 1], 'glow', 'iris');
    // two crossed wheels, each studded with eyes
    const u1: V3 = [Math.cos(t), 0, Math.sin(t)];
    const v1: V3 = [0, 1, 0];
    const u2: V3 = [0.92, 0.39, 0];
    const v2: V3 = [0, 0, 1];
    ring(m, c, 0.2, 0.022, u1, v1, 'gold', 34);
    ring(m, c, 0.27, 0.024, [Math.cos(0.5), Math.sin(0.5), 0], v2, 'gold', 44);
    ring(m, c, 0.13, 0.016, u2, [0, -0.39 * 0, 1], 'side', 26);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.3;
      const pt = add(c, [Math.cos(0.5) * Math.cos(a) * 0.27, Math.sin(0.5) * Math.cos(a) * 0.27, Math.sin(a) * 0.27]);
      if (pt[2] < c[2] - 0.05) continue;
      m.ball(pt, 0.03, 'white');
      m.eye(add(pt, [0, 0, 0.028]), [0, 0, 1], 'glow', 'iris');
    }
    // six wings: two up, two out, two down
    both((s) => {
      featherWing(m, add(c, [s * 0.05, 0.06, -0.08]), s, { span: 0.34, raise: 0.85 + 0.15 * w, mat: 'white', tip: 'side', n: 7, back: 0.25 });
      featherWing(m, add(c, [s * 0.06, -0.02, -0.09]), s, { span: 0.3, raise: 0.1 + 0.15 * w, mat: 'white', tip: 'sideL', n: 6, back: 0.3 });
      featherWing(m, add(c, [s * 0.04, -0.12, -0.06]), s, { span: 0.22, raise: -0.6, mat: 'side', tip: 'white', n: 5, back: 0.2, feather: 0.55 });
    });
    // motes of light
    for (let i = 0; i < 5; i++) m.ball(add(c, [Math.cos(i * 1.26 + t) * 0.35, Math.sin(i * 2.1) * 0.25, Math.sin(i * 1.26 + t) * 0.2]), 0.014, 'spark*');
  },
};

// Ruin: a storm lion, mane a roiling thundercloud shot with lightning, mid-roar,
// one great paw raised.
AIR2.giant = {
  palette: { iris: '#ffe066', cloud: '#d6deec', dark: '#4a4f66' },
  build(m, p) {
    const q = quad(m, p, { mat: 'side', belly: 'sideL', len: 0.26, h: 0.5, girth: 0.15, legR: 0.045, paw: 'side2', claw: 'bone', stride: 0.45, crouch: 0.3, slope: -0.04 });
    const hc: V3 = add(q.neck, [-0.03, 0.1 + 0.01 * p.breath, 0.1]);
    const T = (v: V3) => turnY(add(hc, v), hc, -0.3);
    // thundercloud mane
    const mg = m.group();
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      m.ball(T([Math.cos(a) * 0.14, Math.sin(a) * 0.13 + 0.01, -0.07 - Math.abs(Math.sin(a)) * 0.02]), 0.06 + (i % 3) * 0.012, i % 3 === 0 ? 'dark' : 'cloud', mg);
    }
    m.ball(T([0, 0, -0.1]), 0.15, 'cloud', mg);
    m.ball(add(q.chest, [0, 0.05, 0.05]), 0.13, 'cloud', mg);
    // head and roaring jaw
    const head = m.group();
    m.ell(hc, [0.1, 0.1, 0.1], 'side', [0.2, 0, 0], head);
    m.ell(T([0, -0.04, 0.1]), [0.075, 0.055, 0.07], 'sideL', [0.2, 0, 0], head);
    m.ell(T([0, 0.03, 0.08]), [0.05, 0.035, 0.06], 'side', [0.5, 0, 0], head); // bridge of the nose
    m.ell(T([0, -0.0, 0.16]), [0.03, 0.02, 0.02], 'dark', [0.3, 0, 0]);
    sTube(m, [T([0, -0.08, 0.04]), T([0, -0.12, 0.09]), T([0, -0.12, 0.12])], [0.05, 0.04, 0.03], 'sideL');
    m.mouth(T([0, -0.07, 0.12]), [0, -0.2, 1], 'mouth', 'snarl');
    both((s) => m.mouth(T([s * 0.03, -0.065, 0.13]), [s * 0.4, -0.2, 1], 'fang'));
    for (const s of [-1, 1]) m.eye(T([s * 0.055, 0.035, 0.075]), [s * 0.6, 0.15, 1], 'glow', 'iris');
    m.ell(T([0, 0.06, 0.07]), [0.085, 0.022, 0.035], 'side2', [0.4, 0, 0]); // heavy brow ridge
    // lightning through the mane
    bolt(m, T([0.12, 0.12, -0.05]), T([0.18, -0.08, -0.02]), p, 2);
    bolt(m, T([-0.14, 0.1, -0.06]), T([-0.16, -0.12, -0.04]), p, 4);
    // tail with a storm tuft
    const tail = sTube(m, [q.tail, add(q.tail, [0.04, 0.1, -0.1]), add(q.tail, [0.06, 0.22, -0.12])], [0.025, 0.02, 0.018], 'side');
    m.ball(tail[tail.length - 1], 0.05, 'cloud');
    bolt(m, tail[tail.length - 1], add(tail[tail.length - 1], [0.05, 0.1, 0.02]), p, 6);
    claws(m, add(q.chest, [-0.1, -0.3, 0.2]), [0, 0, 1], 0.03, 'bone');
  },
};

// Vortex: a living tornado, a funnel of wind and debris twisting up to a
// storm crown with one blazing eye, lightning forking from its sides.
AIR2.djinn = {
  palette: { iris: '#fff07a', cloud: '#dfe8f4', dark: '#4a5068', rock: '#7a7064' },
  build(m, p) {
    const t = p.frame * 0.5;
    const g = m.group();
    const n = 14;
    for (let i = 0; i < n; i++) {
      const k = i / (n - 1);
      const y = 0.05 + k * 0.62;
      const off = Math.sin(k * 3 + t) * 0.04 * k;
      const r = 0.03 + Math.pow(k, 1.6) * 0.2;
      m.ell([off, y, Math.cos(k * 3 + t) * 0.02], [r, 0.035, r * 0.85], i % 4 === 0 ? 'side' : i % 2 ? 'cloud' : 'white', [0, k * 2 + t, 0.08], g);
    }
    // wind streaks spiralling round the funnel
    for (let j = 0; j < 3; j++) {
      const pts: V3[] = [];
      for (let i = 0; i < 9; i++) {
        const k = i / 8;
        const a = k * 5 + j * 2.1 + t;
        const r = 0.06 + Math.pow(k, 1.5) * 0.24;
        pts.push([Math.cos(a) * r, 0.08 + k * 0.6, Math.sin(a) * r]);
      }
      m.tube(pts, pts.map((_, i) => 0.006 + i * 0.001), 'white');
    }
    // storm crown
    const top: V3 = [0.03, 0.78, 0];
    const cg = m.group();
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2 + t * 0.3;
      m.ball(add(top, [Math.cos(a) * 0.19, Math.sin(i * 1.7) * 0.03, Math.sin(a) * 0.15]), 0.075, i % 3 ? 'dark' : 'cloud', cg);
    }
    m.ball(top, 0.11, 'dark', cg);
    // the eye of the storm
    m.ell(add(top, [0, 0.0, 0.1]), [0.06, 0.04, 0.02], 'spark*');
    m.eye(add(top, [0, 0.0, 0.12]), [0, 0, 1], 'slit', 'iris');
    // debris caught in the wind
    for (let i = 0; i < 5; i++) {
      const a = i * 1.26 + t;
      m.ell([Math.cos(a) * 0.3, 0.15 + i * 0.1, Math.sin(a) * 0.24], [0.03, 0.022, 0.025], 'rock', [a, a, 0]);
    }
    // lightning arms
    bolt(m, add(top, [0.15, -0.05, 0]), [0.42, 0.42, 0.05], p, 1, 0.01);
    bolt(m, add(top, [-0.15, -0.05, 0]), [-0.42, 0.5, 0.05], p, 3, 0.01);
  },
};
