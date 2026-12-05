// Air familiars.
import { type V3, add } from './model';
import { beast, both, breathe, eyes, flick, membrane, mouthAt } from './kit';
import type { Design } from './designs';
import { featherWing } from './creature';

export const AIR: Record<string, Design> = {};

// Hawk: a fierce bird of prey. Wild: its tail is a little storm cloud and its
// crest crackles with lightning.
AIR.hawk = {
  palette: { iris: '#ffd23c', beak: '#f0c040' },
  build(m, p) {
    const { swell, lift, b } = breathe(p);
    const y = 0.12;
    const body = m.group();
    m.ell([0, y + 0.25, 0], [0.12 * swell, 0.16, 0.12 * swell], 'side', [-0.35, 0, 0], body);
    m.ell([0, y + 0.22, 0.07], [0.08, 0.11, 0.06], 'white', [-0.35, 0, 0]); // breast
    const hc: V3 = [0, y + 0.45 + lift, 0.08];
    m.ball(hc, 0.09, 'white');
    m.ell(add(hc, [0, 0.03, -0.02]), [0.09, 0.05, 0.08], 'side2'); // cap
    const beak = m.group();
    m.tube([add(hc, [0, -0.0, 0.08]), add(hc, [0, -0.02, 0.13]), add(hc, [0, -0.06, 0.14])], [0.03, 0.02, 0.006], 'beak', beak);
    eyes(m, hc, 0.09, 'glow', 'iris', 0.6, 0.05);
    // talons
    both((s) => m.tube([[s * 0.04, y + 0.1, 0.02], [s * 0.05, y - 0.02, 0.05], [s * 0.05, y - 0.07, 0.08]], [0.02, 0.016, 0.01], 'beak'));
    // wings spread wide, primaries fanned
    both((s) => featherWing(m, [s * 0.08, y + 0.32, -0.04], s, { span: 0.3, raise: 0.45 + 0.3 * b, mat: 'side', tip: 'side2', n: 8, back: 0.3 }));
    // wild: storm-cloud tail and lightning crest
    const cloud = m.group();
    for (let i = 0; i < 5; i++) m.ball([(i - 2) * 0.05, y + 0.08 + (i % 2) * 0.03, -0.17 - Math.abs(i - 2) * 0.015], 0.055, 'cloud', cloud);
    m.ell([0, y + 0.06, -0.16], [0.13, 0.04, 0.05], 'side2');
    const zig: V3[] = [add(hc, [0, 0.07, -0.02]), add(hc, [0.03, 0.13, -0.05]), add(hc, [-0.01, 0.15, -0.07]), add(hc, [0.03, 0.22 + flick(p, 1, 0.01), -0.1])];
    m.tube(zig, [0.016, 0.014, 0.012, 0.006], 'spark*');
    m.tube([[0.02, y + 0.06, -0.2], [-0.03, y + 0.0, -0.22], [0.02, y - 0.06, -0.24]], [0.012, 0.01, 0.006], 'spark*');
  },
};

// Bat: a round little fruit bat hovering on wide membrane wings, big ears up.
// Wild: lightning crackles between its wingtips.
AIR.bat = {
  palette: { iris: '#ffe46a', fur: '#5a4a6a' },
  build(m, p) {
    const { swell, b } = breathe(p);
    const y = 0.22 + 0.025 * Math.sin(p.frame * 1.3);
    const body = m.group();
    m.ell([0, y + 0.14, 0], [0.11 * swell, 0.12, 0.1 * swell], 'side', [0, 0, 0], body);
    m.ell([0, y + 0.12, 0.06], [0.07, 0.08, 0.05], 'sideL', [0, 0, 0], body); // belly fluff
    const hc: V3 = [0, y + 0.3, 0.02];
    m.ball(hc, 0.1, 'side');
    // big ears
    both((s) => {
      m.spike(add(hc, [s * 0.05, 0.06, -0.01]), add(hc, [s * 0.12, 0.2, -0.02]), 0.045, 'side');
      m.spike(add(hc, [s * 0.05, 0.065, 0.0]), add(hc, [s * 0.11, 0.17, -0.005]), 0.022, 'pink');
    });
    eyes(m, hc, 0.1, 'glow', 'iris', 0.4, 0.0);
    mouthAt(m, hc, 0.1, -0.4, 'fang');
    m.ball(add(hc, [0, -0.015, 0.095]), 0.016, 'pink'); // nose
    // little feet tucked
    both((s) => m.ell([s * 0.04, y + 0.02, 0.02], [0.025, 0.02, 0.03], 'fur'));
    // wings, flapping with the breath
    const tips: V3[] = [];
    both((s) => {
      const up = 0.1 * (b - 0.5);
      const root: V3 = [s * 0.08, y + 0.2, -0.02];
      const tip: V3 = [s * 0.38, y + 0.34 + up, -0.2];
      tips.push(tip);
      membrane(m, root, [[s * 0.16, y + 0.34 + up * 0.5, -0.08], tip, [s * 0.34, y + 0.16 + up, -0.18], [s * 0.24, y + 0.12 + up * 0.5, -0.14], [s * 0.15, y + 0.06, -0.08], [s * 0.09, y + 0.1, -0.04]], 'side2');
      m.tube([root, [s * 0.16, y + 0.34 + up * 0.5, -0.08], tip], [0.014, 0.01, 0.006], 'fur'); // wing finger
    });
    // wild: a zigzag spark between the wingtips, over its head
    const zig: V3[] = [];
    for (let i = 0; i <= 6; i++) {
      const t = i / 6;
      const x = tips[0][0] + (tips[1][0] - tips[0][0]) * t;
      zig.push([x, tips[0][1] + 0.1 * Math.sin(t * Math.PI) + (i % 2 ? 0.03 : -0.02) + flick(p, i, 0.01), -0.2]);
    }
    m.tube(zig, zig.map(() => 0.009), 'spark*');
  },
};

// Griffin: an eagle-headed lion with broad feathered wings.
// Wild: its wings are storm clouds shot through with lightning.
AIR.griffin = {
  palette: { iris: '#ffd23c', beak: '#f0c040' },
  build(m, p) {
    const { b } = breathe(p);
    const { hc, neck0, tail } = beast(m, p, { fur: 'side', light: 'white', pawMat: 'beak', size: 1.1 });
    // feathered neck and white eagle head over the beast's head
    m.ell(add(neck0, [0, 0.05, 0.03]), [0.1, 0.1, 0.08], 'white', [0.4, 0, 0]);
    m.ball(add(hc, [0, 0.01, 0.0]), 0.122, 'white');
    const beak = m.group();
    m.tube([add(hc, [0, 0.0, 0.1]), add(hc, [0, -0.02, 0.19]), add(hc, [0, -0.08, 0.21])], [0.05, 0.03, 0.008], 'beak', beak);
    eyes(m, add(hc, [0, 0.01, 0]), 0.122, 'glow', 'iris', 0.55, 0.15);
    both((s) => m.spike(add(hc, [s * 0.05, 0.06, -0.05]), add(hc, [s * 0.08, 0.13, -0.11]), 0.02, 'white')); // feather tufts
    // lion tail with a tuft
    m.tube([tail[0], tail[1], tail[2]], [0.025, 0.02, 0.015], 'side');
    m.ball(tail[2], 0.035, 'side2');
    // great feathered wings raised to strike, storm-grey tips crackling
    both((s) => {
      featherWing(m, [s * 0.09, 0.46, 0.06], s, { span: 0.34, raise: 0.7 + 0.25 * b, mat: 'white', tip: 'side2', n: 8, back: 0.3 });
      m.tube([[s * 0.2, 0.7 + 0.05 * b, -0.06], [s * 0.26, 0.6, -0.08], [s * 0.3, 0.66 + flick(p, s > 0 ? 1 : 2, 0.01), -0.1], [s * 0.36, 0.56, -0.12]], [0.01, 0.009, 0.008, 0.005], 'spark*');
    });
  },
};
