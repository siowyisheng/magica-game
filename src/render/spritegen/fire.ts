// Fire familiars.
import { type V3, add } from './model';
import { both, breathe, eyes, flame, flick, membrane, mouthAt } from './kit';
import type { Design } from './designs';

export const FIRE: Record<string, Design> = {};

// Wisp: a floating ball of flame. Wild: it wears a porcelain fox mask and is
// circled by orbiting embers; a Side-coloured rope with tassels binds it.
FIRE.wisp = {
  palette: { spark: '#ffe46a' },
  build(m, p) {
    const { swell } = breathe(p);
    const y = 0.42 + 0.02 * Math.sin(p.frame * 0.9);
    const c: V3 = [0, y, 0];
    m.ball(c, 0.17 * swell, 'flame*');
    for (let i = 0; i < 5; i++) {
      const a = -1 + i * 0.5;
      flame(m, add(c, [Math.sin(a) * 0.1, 0.06, Math.cos(a) * 0.02 - 0.03]), 0.22 - Math.abs(a) * 0.08, 0.07, p, i);
    }
    // fox mask
    const mask = m.group();
    m.ell(add(c, [0, 0.0, 0.13]), [0.12, 0.13, 0.06], 'white', [0, 0, 0], mask);
    m.ell(add(c, [0, -0.06, 0.18]), [0.05, 0.05, 0.05], 'white', [0, 0, 0], mask); // muzzle
    both((s) => m.spike(add(c, [s * 0.08, 0.1, 0.12]), add(c, [s * 0.13, 0.22, 0.1]), 0.04, 'white', mask));
    both((s) => m.ell(add(c, [s * 0.065, 0.065, 0.175]), [0.03, 0.012, 0.01], 'side', [0, 0, s * -0.5]));
    m.ell(add(c, [0, 0.1, 0.175]), [0.012, 0.025, 0.01], 'side');
    m.eye(add(c, [0.045, 0.02, 0.19]), [0.3, 0, 1], 'glow', 'spark');
    m.eye(add(c, [-0.045, 0.02, 0.19]), [-0.3, 0, 1], 'glow', 'spark');
    // rope with tassels
    const rope = m.group();
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      m.ball(add(c, [Math.sin(a) * 0.165, -0.08, Math.cos(a) * 0.15]), 0.022, 'side', rope);
    }
    both((s) => {
      const t = add(c, [s * 0.1, -0.1, 0.11]);
      m.tube([t, add(t, [s * 0.01, -0.08, 0.01]), add(t, [s * 0.015, -0.14 + flick(p, s, 0.01), 0.02])], [0.012, 0.012, 0.022], 'side2');
    });
    // orbiting embers
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + p.frame * 0.35;
      m.ball(add(c, [Math.cos(a) * 0.27, 0.02 + Math.sin(a) * 0.06, Math.sin(a) * 0.2]), 0.022, 'lava*');
    }
  },
};

// Drake: a winged fire dragon. Wild: obsidian crystal horns and wings whose
// membranes are sheets of flame.
FIRE.drake = {
  palette: { iris: '#ffd23c', obsidian: '#3b2f52', elem: '#f0b060' },
  build(m, p) {
    const { swell, lift, b } = breathe(p);
    const hover = 0.08;
    const body = m.group();
    m.ell([0, 0.3 + hover, -0.04], [0.13 * swell, 0.13 * swell, 0.2], 'side', [-0.2, 0, 0], body);
    m.ell([0, 0.27 + hover, 0.06], [0.09, 0.1, 0.1], 'elem', [-0.2, 0, 0]); // belly
    // legs tucked
    both((s) => {
      const g = m.group();
      m.tube([[s * 0.08, 0.25 + hover, -0.06], [s * 0.1, 0.12 + hover, 0.0], [s * 0.09, 0.06 + hover, 0.05]], [0.05, 0.035, 0.03], 'side', g);
      m.ell([s * 0.09, 0.05 + hover, 0.07], [0.03, 0.02, 0.04], 'obsidian');
    });
    // neck and head
    const hc: V3 = [0, 0.64 + lift + hover, 0.14];
    m.tube([[0, 0.38 + hover, 0.08], [0, 0.5 + hover + lift, 0.16], [0, 0.6 + lift + hover, 0.13]], [0.075, 0.06, 0.06], 'side', body);
    m.ell(hc, [0.085, 0.075, 0.1], 'side');
    m.ell(add(hc, [0, -0.025, 0.1]), [0.06, 0.04, 0.07], 'side'); // snout
    m.ell(add(hc, [0, -0.05, 0.09]), [0.05, 0.02, 0.06], 'elem'); // jaw
    eyes(m, hc, 0.085, 'slit', 'iris', 0.6, 0.15);
    mouthAt(m, add(hc, [0, -0.04, 0.1]), 0.055, -0.4, 'fang', 0.4);
    both((s) => m.tube([add(hc, [s * 0.05, 0.05, -0.04]), add(hc, [s * 0.09, 0.13, -0.12]), add(hc, [s * 0.08, 0.17, -0.2])], [0.03, 0.02, 0.006], 'obsidian'));
    both((s) => m.spike(add(hc, [s * 0.03, 0.07, 0.0]), add(hc, [s * 0.05, 0.13, -0.03]), 0.018, 'crystal'));
    // tail with flame tip
    const sw = flick(p, 4, 0.02);
    m.tube([[0, 0.25 + hover, -0.2], [0.05, 0.18 + hover, -0.34], [0.16 + sw, 0.14 + hover, -0.4], [0.26 + sw, 0.2 + hover, -0.38]], [0.07, 0.05, 0.03, 0.012], 'side', body);
    flame(m, [0.26 + sw, 0.21 + hover, -0.38], 0.09, 0.035, p, 6);
    // wings: bone arms and flame membranes
    both((s) => {
      const up = 0.06 * b;
      const root: V3 = [s * 0.08, 0.42 + hover, -0.08];
      const elbow: V3 = [s * 0.28, 0.56 + up + hover, -0.12];
      const tip: V3 = [s * 0.5, 0.7 + up + hover, -0.16];
      const g = m.group();
      m.tube([root, elbow, tip], [0.03, 0.022, 0.01], 'side2', g);
      const rim: V3[] = [tip, [s * 0.55, 0.58 + up + hover, -0.22], [s * 0.47, 0.42 + up + hover, -0.2], [s * 0.34, 0.34 + hover, -0.16], [s * 0.16, 0.3 + hover, -0.1]];
      membrane(m, root, rim, 'flame*');
      // ribs from the elbow through the membrane
      for (const q of rim.slice(1, 4)) m.tube([elbow, q], [0.012, 0.006], 'side2', g);
    });
  },
};

// Salamander: a quick, low fire lizard on four splayed legs with a long tail.
// Wild: a crest of living flame runs down its spine, and its tail tip is a torch.
FIRE.salamander = {
  palette: { iris: '#ffe46a', belly: '#ffb86a' },
  build(m, p) {
    const { swell, lift } = breathe(p);
    const body = m.group();
    // long low body, belly lighter
    m.ell([0, 0.17, 0.0], [0.11 * swell, 0.085, 0.2], 'side', [0, 0, 0], body);
    m.ell([0, 0.13, 0.02], [0.09, 0.05, 0.17], 'belly', [0, 0, 0], body);
    // splayed legs, elbows out
    both((s) => {
      for (const z of [0.12, -0.12]) {
        const g = m.group();
        m.tube([[s * 0.08, 0.16, z], [s * 0.17, 0.12, z + 0.02], [s * 0.18, 0.03, z + 0.04]], [0.035, 0.03, 0.025], 'side', g);
        m.ell([s * 0.19, 0.02, z + 0.06], [0.035, 0.015, 0.04], 'side2');
      }
    });
    // tail sweeping back and up a little
    const w = flick(p, 2, 0.03);
    const tail: V3[] = [[0, 0.16, -0.18], [0.03 + w, 0.14, -0.32], [0.08 + w, 0.17, -0.42], [0.1 + w, 0.24, -0.46]];
    m.tube(tail, [0.07, 0.05, 0.03, 0.02], 'side');
    flame(m, tail[3], 0.14, 0.04, p, 5);
    // head: flat, wide, on a short neck, raised a little
    const hc: V3 = [0, 0.24 + lift, 0.22];
    m.tube([[0, 0.18, 0.14], hc], [0.07, 0.065], 'side');
    m.ell(hc, [0.1, 0.07, 0.11], 'side');
    m.ell(add(hc, [0, -0.025, 0.07]), [0.075, 0.035, 0.06], 'belly');
    eyes(m, add(hc, [0, 0.02, 0]), 0.085, 'glow', 'iris', 0.75, 0.25);
    mouthAt(m, hc, 0.1, -0.2);
    // wild: flame crest from the head down the spine
    for (let i = 0; i < 6; i++) {
      const z = 0.2 - i * 0.08;
      flame(m, [0, 0.25 - Math.abs(z) * 0.12 + (i === 0 ? lift : 0), z], 0.12 - i * 0.012, 0.035, p, i);
    }
  },
};
