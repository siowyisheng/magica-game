// Water familiars.
import { type V3, add } from './model';
import { arm, beast, both, breathe, eyes, flick, mouthAt } from './kit';
import type { Design } from './designs';
import { grow } from './creature';

export const WATER: Record<string, Design> = {};

// Crab: an armoured crab with a Side-coloured shell and eyes on stalks.
// Wild: one claw is enormous, and a coral reef garden grows on its back.
WATER.crab = {
  palette: { iris: '#2c2836', coral: '#ff7f9a', anemone: '#a0f0d0' },
  build(m, p) {
    // drawn 1.3× about its feet: a crab the size of a boar
    const from = m.parts.length;
    const fromD = m.decals.length;
    const { swell, lift } = breathe(p);
    // legs
    both((s) => {
      for (let i = 0; i < 3; i++) {
        const z = 0.06 - i * 0.07;
        m.tube([[s * 0.15, 0.13, z], [s * 0.26, 0.15, z - 0.01], [s * 0.3, 0.02, z - 0.02]], [0.025, 0.02, 0.012], 'side2');
      }
    });
    const shell = m.group();
    m.ell([0, 0.16, 0], [0.2 * swell, 0.1, 0.15 * swell], 'side', [0, 0, 0], shell);
    m.ell([0, 0.12, 0.04], [0.17, 0.05, 0.12], 'side2', [0, 0, 0], shell);
    // eyes on stalks
    both((s) => {
      m.tube([[s * 0.05, 0.22, 0.1], [s * 0.06, 0.3 + lift, 0.12]], [0.014, 0.014], 'side2');
      m.ball([s * 0.06, 0.31 + lift, 0.12], 0.028, 'white');
      m.eye([s * 0.065, 0.315 + lift, 0.148], [s * 0.2, 0.1, 1], 'glow', 'iris');
    });
    mouthAt(m, [0, 0.15, 0.1], 0.06, -0.1);
    // claws: small left, huge right
    arm(m, [-0.15, 0.17, 0.08], [-0.22, 0.2, 0.15], [-0.18, 0.22, 0.2], 0.025, 'side', 'side', 0.035);
    m.tube([[0.15, 0.17, 0.08], [0.25, 0.22, 0.14]], [0.035, 0.04], 'side');
    const claw: V3 = [0.27, 0.3 + lift, 0.18];
    const cg = m.group();
    m.ell(claw, [0.1, 0.09, 0.07], 'side', [0, 0, 0.4], cg);
    m.ell(add(claw, [-0.02, 0.1, 0.0]), [0.06, 0.04, 0.045], 'side', [0, 0, -0.5]);
    m.spike(add(claw, [0.03, 0.04, 0.03]), add(claw, [-0.08, 0.13 + flick(p, 0, 0.01), 0.03]), 0.03, 'side2');
    // wild: coral garden on the back
    const back: V3 = [0, 0.24, -0.05];
    m.tube([back, add(back, [0.02, 0.1, -0.02]), add(back, [0.07, 0.17, -0.03])], [0.025, 0.018, 0.01], 'coral');
    m.tube([add(back, [0.02, 0.1, -0.02]), add(back, [-0.05, 0.16, -0.02])], [0.015, 0.008], 'coral');
    m.tube([add(back, [-0.09, 0, 0]), add(back, [-0.11, 0.08, 0.0]), add(back, [-0.08, 0.13, 0.01])], [0.02, 0.014, 0.008], 'coral');
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      m.spike(add(back, [0.09, 0, 0.04]), add(back, [0.09 + Math.cos(a) * 0.04, 0.06 + flick(p, i, 0.01), 0.04 + Math.sin(a) * 0.03]), 0.012, 'anemone');
    }
    m.ball(add(back, [-0.02, 0.01, 0.06]), 0.03, 'white'); // pearl
    grow(m, from, fromD, [0, 0, 0], 1.3);
  },
};

// Wolf: a proud wolf in Side-coloured fur with a white ruff and muzzle.
// Wild: a mane of icicles and frost crystals along its neck and spine, and a
// frost-tipped tail.
WATER.wolf = {
  palette: { iris: '#9ff0ff' },
  build(m, p) {
    const { hc, neck0, tail } = beast(m, p, { fur: 'side', light: 'white', size: 1.05 });
    // thick neck ruff
    m.ell(add(neck0, [0, 0.04, 0.03]), [0.11, 0.09, 0.08], 'side', [0.4, 0, 0]);
    m.ell(add(neck0, [0, -0.02, 0.06]), [0.08, 0.07, 0.05], 'white', [0.4, 0, 0]);
    // bushy tail with an icy tip
    m.tube([tail[0], tail[1], tail[2]], [0.045, 0.06, 0.04], 'side');
    m.spike(tail[2], add(tail[2], [0.01, 0.08, -0.02]), 0.035, 'ice');
    // wild: icicle mane fanning back from the head and down the spine
    for (let i = 0; i < 6; i++) {
      const a = -1 + i * 0.4;
      const b0: V3 = add(hc, [Math.sin(a) * 0.07, 0.02, -0.07]);
      m.spike(b0, add(b0, [Math.sin(a) * 0.09, 0.1 - Math.abs(a) * 0.04, -0.1]), 0.022, 'ice');
    }
    for (let i = 0; i < 4; i++) {
      const q: V3 = [0, 0.48 - i * 0.03, 0.12 - i * 0.09];
      m.spike(q, add(q, [0, 0.1 - i * 0.015, -0.05]), 0.028 - i * 0.003, 'ice');
    }
  },
};

// Kraken: a giant octopus with a smooth, tall Side-coloured mantle swept
// back, tentacles spreading over the ground and two curling up in front.
// Wild: one huge cyclops eye, a barnacled gold crown, and glowing suckers.
WATER.kraken = {
  palette: { iris: '#ffcf3a', glow: '#9ff6ff', elem: '#f0a0b8' },
  build(m, p) {
    const { swell, lift } = breathe(p);
    // ground tentacles: out, then curling up at the tips
    for (let i = 0; i < 6; i++) {
      const a = Math.PI * 0.62 + (i / 5) * Math.PI * 1.76; // around the back and sides
      const ca = Math.sin(a);
      const sa = Math.cos(a);
      const w = flick(p, i, 0.025);
      const pts: V3[] = [
        [ca * 0.1, 0.1, sa * 0.08],
        [ca * 0.25, 0.04, sa * 0.2],
        [ca * 0.4 + w, 0.05, sa * 0.3],
        [ca * 0.46, 0.13 + w, sa * 0.33],
        [ca * 0.4 - w, 0.18, sa * 0.28],
      ];
      const g = m.group();
      m.tube(pts, [0.065, 0.055, 0.038, 0.024, 0.01], 'side', g);
      for (let k = 1; k < 4; k++) m.ball(add(pts[k], [0, -0.022, 0.01]), 0.013, 'glow*');
    }
    // two front tentacles rising beside the eye
    for (const s of [-1, 1]) {
      const w = flick(p, s + 5, 0.02);
      const pts: V3[] = [
        [s * 0.1, 0.12, 0.1],
        [s * 0.2, 0.1, 0.22],
        [s * 0.25, 0.22 + w, 0.26],
        [s * 0.22, 0.36, 0.22],
        [s * 0.16 - w, 0.42, 0.18],
      ];
      const g = m.group();
      m.tube(pts, [0.06, 0.05, 0.04, 0.026, 0.012], 'side', g);
      for (let k = 1; k < 4; k++) m.ball(add(pts[k], [-s * 0.02, 0, 0.02]), 0.013, 'elem');
    }
    // mantle: a lower body and a tall dome swept back
    const mantle = m.group();
    m.ell([0, 0.25 + lift * 0.3, 0], [0.2 * swell, 0.16, 0.18 * swell], 'side', [0, 0, 0], mantle);
    m.ell([0, 0.46 + lift, -0.1], [0.23 * swell, 0.2, 0.22 * swell], 'side', [-0.55, 0, 0], mantle);
    m.ell([0, 0.58 + lift, -0.22], [0.15, 0.13, 0.14], 'side', [-0.7, 0, 0], mantle);
    for (const [x, y, z] of [[0.15, 0.48, 0.04], [-0.16, 0.44, 0.03], [0.08, 0.6, -0.04], [-0.09, 0.58, -0.02], [0.0, 0.52, 0.08]] as V3[]) m.ball([x, y + lift, z], 0.024, 'side2');
    // wild: cyclops eye
    const ec: V3 = [0, 0.31 + lift * 0.3, 0.15];
    m.ball(ec, 0.1, 'white');
    m.ball(add(ec, [0, 0, 0.055]), 0.06, 'iris');
    m.ell(add(ec, [0, 0, 0.1]), [0.014, 0.04, 0.01], 'dark');
    m.ball(add(ec, [0.028, 0.034, 0.098]), 0.014, 'white');
    m.ell(add(ec, [0, p.blink ? 0.0 : 0.08, 0.03]), [0.11, p.blink ? 0.104 : 0.04, 0.09], 'side2'); // lid
    // barnacled crown on the dome
    const cc: V3 = [0, 0.7 + lift, -0.27];
    const crown = m.group();
    m.ell(cc, [0.1, 0.03, 0.09], 'gold', [-0.45, 0, 0], crown);
    for (let i = 0; i < 5; i++) {
      const a = -1.1 + i * 0.55;
      m.spike(add(cc, [Math.sin(a) * 0.09, 0.02, Math.cos(a) * 0.04]), add(cc, [Math.sin(a) * 0.1, 0.11, Math.cos(a) * 0.04 - 0.03]), 0.022, 'gold', crown);
    }
    m.ball(add(cc, [0.05, 0.03, 0.06]), 0.018, 'white');
    m.ball(add(cc, [-0.04, 0.02, 0.07]), 0.015, 'stone');
  },
};

// Hydra: a three-headed sea serpent rising from coils.
// Wild: each head wears a crest of ice, and frost-mist trails from its jaws.
WATER.hydra = {
  palette: { iris: '#ffe46a', belly: '#e8e0b0' },
  build(m, p) {
    const { swell, lift } = breathe(p);
    // coils on the ground
    const coil = m.group();
    m.ell([0, 0.12, -0.02], [0.2 * swell, 0.1, 0.17 * swell], 'side', [0, 0, 0], coil);
    m.tube([[0.18, 0.08, -0.04], [0.22, 0.06, -0.16], [0.12, 0.05, -0.25], [-0.02, 0.06, -0.27], [-0.12, 0.1, -0.23]], [0.07, 0.06, 0.05, 0.035, 0.015], 'side', coil);
    m.ell([0, 0.1, 0.12], [0.13, 0.06, 0.05], 'belly');
    // three necks with heads
    const heads: [number, number, number][] = [[-0.23, 0.44, 0.05], [0, 0.6, 0.12], [0.23, 0.44, 0.05]];
    heads.forEach(([x, y, z], i) => {
      const w = flick(p, i, 0.015);
      const hc: V3 = [x + w, y + lift, z];
      m.tube([[x * 0.4, 0.16, 0.02], [x * 0.8, (y + 0.16) / 2, z * 0.5 - 0.02], add(hc, [0, -0.05, -0.04])], [0.065, 0.055, 0.05], 'side');
      m.ell(hc, [0.08, 0.065, 0.09], 'side');
      m.ell(add(hc, [0, -0.02, 0.07]), [0.05, 0.03, 0.05], 'side');
      eyes(m, hc, 0.07, 'glow', 'iris', 0.6, 0.2);
      mouthAt(m, add(hc, [0, -0.01, 0.04]), 0.07, -0.3, 'fang');
      // wild: ice crest and frost mist
      for (let k = 0; k < 3; k++) m.spike(add(hc, [0, 0.04, -0.02 - k * 0.03]), add(hc, [0, 0.11 - k * 0.02, -0.06 - k * 0.04]), 0.016, 'ice');
      m.ball(add(hc, [0, -0.04, 0.14 + 0.02 * p.breath]), 0.02, 'cloud');
    });
  },
};
