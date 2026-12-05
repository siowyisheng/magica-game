// Earth familiars.
import { type V3, add } from './model';
import { both, breathe, eyes, flick, mouthAt } from './kit';
import type { Design } from './designs';

export const EARTH: Record<string, Design> = {};

// Wyrm: a long earth serpent on stubby legs, its body coiled in an S so its
// length shows from every side, head reared up, in Side-coloured scales.
// Wild: amethyst crystal spines along its back and a spiral drill horn.
EARTH.wyrm = {
  palette: { iris: '#ffcf3a', gem: '#b07aff', elem: '#e0c080' },
  build(m, p) {
    const { swell, lift } = breathe(p);
    const sw = flick(p, 1, 0.02);
    const spine: V3[] = [
      [-0.3 + sw, 0.04, -0.2],
      [-0.12, 0.07, -0.3],
      [0.14, 0.1, -0.27],
      [0.27, 0.13, -0.08],
      [0.12, 0.15, 0.06],
      [-0.08, 0.18, 0.08],
      [-0.1, 0.3 + lift * 0.5, 0.14],
      [-0.02, 0.43 + lift, 0.18],
    ];
    const radii = [0.025, 0.05, 0.075, 0.09 * swell, 0.095 * swell, 0.09, 0.08, 0.075];
    const body = m.group();
    m.tube(spine, radii, 'side', body);
    // pale belly scutes on the underside
    for (let i = 1; i < 7; i++) m.ell(add(spine[i], [0, -radii[i] * 0.55, 0]), [radii[i] * 0.8, radii[i] * 0.4, radii[i] * 0.8], 'elem');
    // stubby clawed legs
    for (const [i, s] of [[3, 1], [3, -1], [5, 1], [5, -1]] as [number, number][]) {
      const q = spine[i];
      const g = m.group();
      m.tube([add(q, [s * 0.06, -0.02, 0.03]), [q[0] + s * 0.1, 0.025, q[2] + 0.05]], [0.035, 0.028], 'side2', g);
      m.ell([q[0] + s * 0.1, 0.015, q[2] + 0.07], [0.03, 0.015, 0.035], 'bone');
    }
    // head: broad, with a jaw and a frill
    const hc: V3 = add(spine[7], [0.01, 0.05, 0.08]);
    m.ell(hc, [0.085, 0.07, 0.1], 'side');
    m.ell(add(hc, [0, -0.045, 0.05]), [0.065, 0.03, 0.07], 'elem');
    both((s) => m.poly([add(hc, [s * 0.06, 0.02, -0.05]), add(hc, [s * 0.17, 0.06, -0.12]), add(hc, [s * 0.13, -0.04, -0.1])], 'side2'));
    eyes(m, hc, 0.085, 'slit', 'iris', 0.55, 0.2);
    mouthAt(m, add(hc, [0, -0.03, 0.06]), 0.06, -0.4, 'fang', 0.3);
    // wild: drill horn
    const horn = m.group();
    const h0 = add(hc, [0, 0.06, 0.05]);
    m.spike(h0, add(h0, [0, 0.09, 0.1]), 0.034, 'gold', horn);
    for (let i = 0; i < 3; i++) m.ball(add(h0, [0, 0.02 + i * 0.024, 0.024 + i * 0.03]), 0.024 - i * 0.006, 'metal', horn);
    // crystal spines along the back
    for (let i = 2; i < 7; i++) {
      const q = spine[i];
      m.spike(add(q, [0, radii[i] * 0.7, 0]), add(q, [0, radii[i] + 0.09 - i * 0.004, -0.02]), 0.032, i % 2 ? 'gem' : 'crystal');
    }
  },
};

// Mammoth: a shaggy war mammoth with a raised trunk, sweeping tusks and a
// fringe of long hair. Wild: its tusks are glowing crystal.
EARTH.mammoth = {
  palette: { iris: '#2c2836', tusk: '#9fe6ff' },
  build(m, p) {
    const { swell, lift } = breathe(p);
    // pillar legs
    both((s) => {
      for (const z of [0.12, -0.12]) {
        const g = m.group();
        m.tube([[s * 0.11, 0.26, z], [s * 0.115, 0.08, z]], [0.07, 0.065], 'side2', g);
        m.ell([s * 0.115, 0.03, z + 0.01], [0.07, 0.035, 0.07], 'bone');
      }
    });
    // huge shaggy body with a shoulder hump
    const body = m.group();
    m.ell([0, 0.36, -0.02], [0.2 * swell, 0.16, 0.24 * swell], 'side', [0, 0, 0], body);
    m.ell([0, 0.48 + lift * 0.5, 0.08], [0.16, 0.1, 0.13], 'side', [0.3, 0, 0], body);
    // hair fringe hanging from the belly and flanks
    for (let i = 0; i < 7; i++) {
      const z = 0.18 - i * 0.06;
      both((s) => m.tube([[s * 0.17, 0.3, z], [s * 0.19, 0.2 + (i % 2) * 0.02, z]], [0.03, 0.012], 'side2'));
    }
    m.tube([[0, 0.38, -0.25], [0.02, 0.3, -0.3], [0.03, 0.24, -0.29]], [0.02, 0.015, 0.02], 'side2'); // tail
    // head with big ears and a raised trunk
    const hc: V3 = [0, 0.45 + lift, 0.24];
    m.ball(hc, 0.11, 'side');
    both((s) => m.ell(add(hc, [s * 0.1, 0.0, -0.04]), [0.025, 0.08, 0.06], 'side2', [0, 0.2 * s, 0]));
    eyes(m, hc, 0.11, 'glow', 'iris', 0.6, 0.15);
    m.tube([add(hc, [0, -0.04, 0.08]), add(hc, [0, -0.15, 0.13]), add(hc, [0, -0.17, 0.2]), add(hc, [0, -0.1 + 0.02 * p.breath, 0.25])], [0.045, 0.035, 0.028, 0.022], 'side');
    // wild: crystal tusks sweeping out and up
    both((s) => m.tube([add(hc, [s * 0.05, -0.07, 0.06]), add(hc, [s * 0.09, -0.16, 0.14]), add(hc, [s * 0.12, -0.1, 0.24]), add(hc, [s * 0.09, 0.0, 0.27])], [0.025, 0.022, 0.016, 0.006], 'tusk*'));
  },
};
