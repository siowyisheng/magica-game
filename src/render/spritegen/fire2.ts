// Fire familiars as creatures: every one a beast, none a person.
import { type V3, add, lerp3 } from './model';
import { both, flame, flick } from './kit';
import { beat, claws, featherWing, horn, leg, quad, sTube, spikes, turnY } from './creature';
import type { Design } from './designs';

export const FIRE2: Record<string, Design> = {};

// Scamp: an ember fox crouched to pounce, ears back, three tails of living
// flame fanned out behind it.
FIRE2.imp = {
  palette: { iris: '#ffd23c' },
  build(m, p) {
    const q = quad(m, p, { mat: 'side', belly: 'sideL', len: 0.15, h: 0.3, girth: 0.085, legR: 0.024, paw: 'side2', stride: 0.6, crouch: 0.5, slope: 0.03 });
    const hc: V3 = add(q.neck, [-0.02, 0.1 + 0.01 * p.breath, 0.07]);
    const T = (v: V3) => turnY(add(hc, v), hc, -0.3);
    sTube(m, [q.neck, add(q.neck, [-0.01, 0.05, 0.03]), hc], [0.06, 0.055, 0.05], 'side', q.body);
    const head = m.group();
    m.ell(hc, [0.08, 0.07, 0.075], 'side', [0, 0, 0], head);
    m.ell(T([0, -0.015, 0.04]), [0.075, 0.05, 0.05], 'sideL', [0, -0.3, 0], head); // cheek ruff
    sTube(m, [T([0, -0.005, 0.05]), T([0, -0.02, 0.11]), T([0, -0.028, 0.15])], [0.04, 0.025, 0.012], 'side', head);
    m.ball(T([0, -0.026, 0.155]), 0.014, 'dark');
    // ears swept back, alert
    both((s) => {
      const g = m.group();
      horn(m, [T([s * 0.045, 0.045, -0.01]), T([s * 0.07, 0.12, -0.05]), T([s * 0.075, 0.17, -0.1])], 0.03, 'side', g);
      m.spike(T([s * 0.047, 0.055, -0.003]), T([s * 0.068, 0.13, -0.06]), 0.014, 'side2', g);
    });
    for (const s of [-1, 1]) m.eye(T([s * 0.042, 0.012, 0.062]), [s * 0.6, 0.1, 1], 'slit', 'iris');
    m.mouth(T([0.012, -0.045, 0.12]), [0.3, -0.4, 1], 'fang');
    // three flame tails fanned high
    for (let i = 0; i < 3; i++) {
      const a = (i - 1) * 0.55 + flick(p, i, 0.05);
      const base = q.tail;
      const tip: V3 = add(base, [Math.sin(a) * 0.16, 0.2 + (i === 1 ? 0.05 : 0), -0.12 - Math.cos(a) * 0.03]);
      sTube(m, [base, add(base, [Math.sin(a) * 0.06, 0.04, -0.08]), tip], [0.04, 0.045, 0.03], 'side');
      flame(m, tip, 0.13, 0.042, p, i * 3);
    }
  },
};

// Cinder: a hellhound, lean and spiked, head low and jaws open, ram horns of
// black iron and a mane and tail of fire; its paws are molten.
FIRE2.hound = {
  palette: { iris: '#ffe066', metal: '#4a4452' },
  build(m, p) {
    const q = quad(m, p, { mat: 'side', belly: 'side2', len: 0.2, h: 0.4, girth: 0.1, legR: 0.03, paw: 'lava*', claw: 'bone', stride: 0.55, crouch: 0.6, slope: 0.04 });
    const hc: V3 = add(q.neck, [-0.02, 0.06 + 0.01 * p.breath, 0.12]);
    const T = (v: V3) => turnY(add(hc, v), hc, -0.25);
    sTube(m, [add(q.neck, [0, -0.02, -0.04]), add(q.neck, [-0.01, 0.04, 0.05]), hc], [0.085, 0.07, 0.065], 'side', q.body);
    const head = m.group();
    m.ell(hc, [0.085, 0.075, 0.09], 'side', [0.2, 0, 0], head);
    sTube(m, [T([0, -0.01, 0.06]), T([0, -0.02, 0.13]), T([0, -0.02, 0.18])], [0.05, 0.04, 0.03], 'side', head);
    m.ball(T([0, -0.012, 0.19]), 0.018, 'dark');
    // lower jaw, open
    sTube(m, [T([0, -0.06, 0.05]), T([0, -0.09, 0.12]), T([0, -0.1, 0.16])], [0.035, 0.028, 0.02], 'side2');
    m.ell(T([0, -0.065, 0.12]), [0.03, 0.012, 0.04], 'lava*');
    both((s) => m.mouth(T([s * 0.022, -0.045, 0.165]), [s * 0.4, -0.3, 1], 'fang'));
    for (const s of [-1, 1]) m.eye(T([s * 0.05, 0.03, 0.07]), [s * 0.6, 0.15, 1], 'glow', 'iris');
    // brow ridge and curled iron horns
    m.ell(T([0, 0.04, 0.05]), [0.075, 0.02, 0.04], 'side2', [0.3, 0, 0]);
    both((s) => horn(m, [T([s * 0.05, 0.05, -0.01]), T([s * 0.12, 0.1, -0.06]), T([s * 0.15, 0.05, -0.12]), T([s * 0.13, -0.01, -0.08])], 0.032, 'metal'));
    // fire mane down the neck and spine, spikes between
    for (let i = 0; i < 4; i++) {
      const b = lerp3(add(hc, [0, 0.05, -0.06]), add(q.chest, [0, 0.08, -0.05]), i / 3);
      flame(m, b, 0.17 - i * 0.02, 0.05, p, i);
    }
    spikes(m, [add(q.chest, [0, 0.07, -0.08]), add(q.hip, [0, 0.07, 0.05])], 3, 0.06, 0.018, 'metal');
    const tail = sTube(m, [q.tail, add(q.tail, [0.03, 0.06, -0.08]), add(q.tail, [0.06 + flick(p, 4, 0.015), 0.15, -0.12])], [0.03, 0.025, 0.018], 'side');
    flame(m, tail[tail.length - 1], 0.17, 0.05, p, 7);
  },
};

// Archon: a fire scorpion, pincers raised, its segmented tail arched high
// over its back with a burning stinger.
FIRE2.archer = {
  palette: { iris: '#ffcf3a', shell: '#3a2c2a' },
  build(m, p) {
    const sw = 1 + 0.04 * p.breath;
    const body = m.group();
    // carapace: head-plate and segmented abdomen
    m.ell([0, 0.17, 0.12], [0.12 * sw, 0.07, 0.1], 'side', [0.1, 0, 0], body);
    for (let i = 0; i < 4; i++) m.ell([0, 0.17 + i * 0.006, 0.02 - i * 0.075], [0.13 - i * 0.008, 0.075, 0.06], i % 2 ? 'side' : 'side2', [0, 0, 0]);
    for (const s of [-1, 1]) {
      for (let k = 0; k < 3; k++) m.eye([s * (0.035 + k * 0.025), 0.22, 0.2 - k * 0.012], [s * 0.4, 0.5, 1], 'glow', 'iris');
    }
    // eight legs, splayed
    both((s) => {
      for (let i = 0; i < 4; i++) {
        const z = 0.08 - i * 0.07;
        const top: V3 = [s * 0.1, 0.16, z];
        const knee: V3 = [s * 0.21, 0.23, z + 0.02 - i * 0.015];
        const foot: V3 = [s * 0.27, 0.01, z - 0.01 - i * 0.03 + (i % 2 ? 0.02 * s : 0)];
        sTube(m, [top, knee, foot], [0.022, 0.017, 0.007], 'side2');
      }
    });
    // pincers raised and open
    both((s) => {
      const sh: V3 = [s * 0.1, 0.18, 0.18];
      const el: V3 = [s * 0.2, 0.26, 0.24];
      const wr: V3 = [s * 0.16, 0.32 + (s > 0 ? 0.02 * p.breath : 0), 0.36];
      sTube(m, [sh, el, wr], [0.03, 0.03, 0.035], 'side');
      const claw = m.group();
      m.ell(add(wr, [0, 0.01, 0.04]), [0.055, 0.045, 0.07], 'side', [0.3, s * 0.2, 0], claw);
      horn(m, [add(wr, [s * 0.01, 0.035, 0.08]), add(wr, [s * 0.0, 0.05, 0.14]), add(wr, [-s * 0.03, 0.04, 0.18])], 0.022, 'side', claw);
      horn(m, [add(wr, [-s * 0.02, -0.01, 0.09]), add(wr, [-s * 0.02, 0.0, 0.14]), add(wr, [-s * 0.04, 0.025, 0.17])], 0.017, 'side2');
    });
    // tail arched high over the back
    const sway = flick(p, 2, 0.015);
    const tail = sTube(
      m,
      [[0, 0.2, -0.22], [0.02, 0.36, -0.3], [0.03 + sway, 0.56, -0.26], [0.03 + sway, 0.7, -0.12], [0.02 + sway, 0.69, 0.0]],
      [0.05, 0.045, 0.04, 0.035, 0.03],
      'side',
    );
    for (let i = 1; i < 6; i++) m.ball(tail[Math.round((i / 6) * (tail.length - 1))], 0.045 - i * 0.003, i % 2 ? 'side2' : 'side');
    const st = tail[tail.length - 1];
    m.ball(st, 0.045, 'lava*');
    horn(m, [st, add(st, [0, -0.04, 0.05]), add(st, [0, -0.11, 0.06])], 0.022, 'shell');
    flame(m, add(st, [0, 0.03, 0]), 0.14, 0.04, p, 5);
  },
};

// Ashen: a cinder raptor, a horizontal hunter balanced on two clawed legs,
// head low and jaws parted, a crest of embers and a long stiff tail.
FIRE2.newt = {
  palette: { iris: '#ffcf3a', elem: '#ff9a4a' },
  build(m, p) {
    const sw = 1 + 0.04 * p.breath;
    const body = m.group();
    const spine = sTube(m, [[0, 0.42, 0.2], [0, 0.4, 0.06], [0, 0.4, -0.08], [0.04, 0.44, -0.24], [0.1, 0.46, -0.38], [0.15, 0.47, -0.48]], [0.08 * sw, 0.1 * sw, 0.09, 0.06, 0.035, 0.012], 'side', body);
    m.ell([0, 0.36, 0.08], [0.07, 0.07, 0.1], 'elem', [0.2, 0, 0], body);
    // neck reaching forward, head low
    const hc: V3 = [-0.03, 0.47 + 0.01 * p.breath, 0.34];
    const T = (v: V3) => turnY(add(hc, v), hc, -0.3);
    sTube(m, [[0, 0.43, 0.15], [-0.01, 0.48, 0.24], hc], [0.065, 0.055, 0.05], 'side', body);
    const head = m.group();
    m.ell(T([0, 0.0, 0.03]), [0.065, 0.06, 0.1], 'side', [0.1, 0, 0], head);
    sTube(m, [T([0, -0.035, 0.03]), T([0, -0.05, 0.1]), T([0, -0.045, 0.14])], [0.04, 0.03, 0.02], 'elem');
    for (const s of [-1, 1]) m.eye(T([s * 0.045, 0.02, 0.06]), [s * 0.7, 0.2, 1], 'slit', 'iris');
    both((s) => m.mouth(T([s * 0.02, -0.03, 0.12]), [s * 0.5, -0.2, 1], 'fang'));
    // ember crest from head down the back
    spikes(m, [T([0, 0.05, 0.05]), T([0, 0.06, -0.05]), [0, 0.5, 0.12], [0, 0.49, -0.02], [0.03, 0.5, -0.2]], 7, (t) => 0.09 - t * 0.05, 0.022, 'lava*', [0, 1, 0], [0, 0, -0.6]);
    // strong hind legs in stride, big sickle claws
    both((s) => {
      const fwd = s < 0 ? 0.1 : -0.06;
      const hip: V3 = [s * 0.07, 0.38, -0.04];
      leg(m, [hip, [s * 0.1, 0.27, 0.06 + fwd * 0.4], [s * 0.09, 0.14, -0.06 + fwd], [s * 0.085, 0.03, 0.0 + fwd]], [0.07, 0.045, 0.03, 0.025], 'side', { paw: 'side2', pawR: 0.03, claw: 'bone', clawLen: 0.04 });
      horn(m, [[s * 0.09, 0.07, -0.0 + fwd], [s * 0.1, 0.11, 0.03 + fwd], [s * 0.1, 0.1, 0.06 + fwd]], 0.012, 'bone');
    });
    // small grasping arms
    both((s) => {
      const sh: V3 = [s * 0.06, 0.37, 0.16];
      sTube(m, [sh, [s * 0.08, 0.3, 0.2], [s * 0.07, 0.3, 0.25]], [0.022, 0.018, 0.014], 'side');
      claws(m, [s * 0.07, 0.3, 0.255], [0, -0.4, 1], 0.03, 'bone', 2);
    });
    // tail tip smoulders
    flame(m, spine[spine.length - 1], 0.1, 0.03, p, 4);
  },
};

// Magma: a magma behemoth, a rhino of cooled black rock split by glowing lava
// seams, a great horn of obsidian and smoking vents along its back.
FIRE2.golem = {
  palette: { rock: '#4a3f3c', stone: '#5c504a', crystal: '#2a2236', iris: '#ffd23c' },
  build(m, p) {
    const q = quad(m, p, { mat: 'rock', len: 0.27, h: 0.48, girth: 0.17, legR: 0.055, paw: 'stone', stride: 0.35, crouch: 0.4, pillar: true });
    // lava seams across the hide
    for (let i = 0; i < 5; i++) {
      const z = 0.18 - i * 0.1;
      both((s) => m.ell([s * 0.16, 0.36 + (i % 2) * 0.04, z], [0.012, 0.07, 0.016], 'lava*', [0.3 * s, 0, 0.3]));
    }
    // side-coloured armour plates on the back
    for (let i = 0; i < 3; i++) m.ell([0, 0.48 - i * 0.01, 0.12 - i * 0.14], [0.13, 0.05, 0.08], 'side', [0.2, 0, 0]);
    const hc: V3 = add(q.chest, [-0.02, 0.02 + 0.01 * p.breath, 0.24]);
    const T = (v: V3) => turnY(add(hc, v), hc, -0.25);
    const head = m.group();
    m.ell(hc, [0.11, 0.1, 0.13], 'rock', [0.3, 0, 0], head);
    m.ell(T([0, -0.03, 0.1]), [0.08, 0.07, 0.08], 'stone', [0.2, 0, 0], head);
    // great horn and a smaller one
    horn(m, [T([0, 0.02, 0.15]), T([0, 0.12, 0.21]), T([0, 0.26, 0.2]), T([0, 0.34, 0.13])], 0.055, 'crystal');
    horn(m, [T([0, 0.07, 0.07]), T([0, 0.15, 0.08]), T([0, 0.19, 0.04])], 0.03, 'crystal');
    for (const s of [-1, 1]) m.eye(T([s * 0.09, 0.03, 0.06]), [s, 0.2, 0.5], 'glow', 'iris');
    m.ell(T([0, -0.08, 0.12]), [0.05, 0.015, 0.03], 'lava*');
    both((s) => m.spike(T([s * 0.08, 0.08, -0.04]), T([s * 0.12, 0.13, -0.08]), 0.025, 'stone')); // ears of rock
    // smoking vents
    for (let i = 0; i < 3; i++) {
      const b: V3 = [0.03 * (i - 1), 0.53 - i * 0.02, 0.04 - i * 0.14];
      m.spike(add(b, [0, -0.04, 0]), add(b, [0, 0.04, 0]), 0.04, 'stone');
      flame(m, add(b, [0, 0.04, 0]), 0.1 + 0.03 * (i % 2), 0.03, p, i * 2);
    }
    sTube(m, [q.tail, add(q.tail, [0.03, -0.08, -0.06]), add(q.tail, [0.05, -0.16, -0.05])], [0.04, 0.03, 0.02], 'rock');
  },
};

// Blaze: a phoenix landed with wings half spread, a long crest of flame and a
// train of fiery tail plumes.
FIRE2.pyromancer = {
  palette: { iris: '#fff0a0', phoenix: '#ff6a2a', spark: '#ffe46a' },
  build(m, p) {
    const sw = 1 + 0.04 * p.breath;
    const w = beat(p);
    const body = m.group();
    m.ell([0, 0.4, 0.0], [0.11 * sw, 0.14, 0.12 * sw], 'side', [0.45, 0, 0], body);
    m.ell([0, 0.38, 0.07], [0.08, 0.11, 0.06], 'flame*', [0.4, 0, 0], body); // glowing breast
    // neck curving up, head turned
    const hc: V3 = [-0.02, 0.66 + 0.01 * p.breath, 0.1];
    const T = (v: V3) => turnY(add(hc, v), hc, -0.35);
    sTube(m, [[0, 0.48, 0.05], [0, 0.57, 0.04], hc], [0.065, 0.05, 0.05], 'side', body);
    m.ball(hc, 0.065, 'side');
    horn(m, [T([0, 0.0, 0.05]), T([0, -0.02, 0.1]), T([0, -0.05, 0.12])], 0.025, 'gold');
    for (const s of [-1, 1]) m.eye(T([s * 0.045, 0.015, 0.035]), [s * 0.7, 0.2, 1], 'glow', 'iris');
    for (let i = 0; i < 4; i++) flame(m, T([0, 0.04, -0.02 - i * 0.03]), 0.16 - i * 0.025, 0.03, p, i, 'phoenix*');
    // legs and talons
    both((s) => {
      leg(m, [[s * 0.05, 0.3, -0.02], [s * 0.06, 0.16, 0.03], [s * 0.065, 0.03, 0.04]], [0.022, 0.016, 0.014], 'gold', { claw: 'gold', clawLen: 0.04 });
    });
    // wings half raised, feathers tipped in fire
    both((s) => featherWing(m, [s * 0.08, 0.5, -0.02], s, { span: 0.34, raise: 0.35 + 0.35 * w, mat: 'side', tip: 'flame*', n: 9, back: 0.35 }));
    // a train of tail plumes
    for (let i = 0; i < 5; i++) {
      const a = (i - 2) * 0.22;
      const tip: V3 = [Math.sin(a) * 0.2 + 0.03 * Math.sin(p.frame + i), 0.08 + Math.abs(i - 2) * 0.03, -0.42 + Math.abs(a) * 0.1];
      sTube(m, [[0, 0.3, -0.1], [Math.sin(a) * 0.09, 0.2, -0.24], tip], [0.03, 0.03, 0.02], i % 2 ? 'side' : 'phoenix*');
      flame(m, tip, 0.08, 0.025, p, i + 5);
    }
  },
};

// Taurus: a great fire bull lowered to charge, hump of muscle, molten horns
// swept forward, smoke snorting from its nostrils and hooves that scorch.
FIRE2.minotaur = {
  palette: { iris: '#ffcf3a', bone: '#2d2630' },
  build(m, p) {
    const q = quad(m, p, { mat: 'side', belly: 'side2', len: 0.23, h: 0.5, girth: 0.16, legR: 0.045, paw: 'bone', stride: 0.55, crouch: 0.6, slope: -0.08, pillar: true });
    // the hump, swelling into the shoulders
    m.ell(add(q.chest, [0, 0.07, -0.06]), [0.15, 0.1, 0.19], 'side', [0.35, 0, 0], q.body);
    const hc: V3 = add(q.chest, [-0.02, -0.02 + 0.01 * p.breath, 0.24]);
    const T = (v: V3) => turnY(add(hc, v), hc, -0.25);
    const head = m.group();
    m.ell(hc, [0.115, 0.115, 0.12], 'side', [0.6, 0, 0], head);
    m.ell(T([0, -0.07, 0.09]), [0.085, 0.065, 0.065], 'side2', [0.3, 0, 0], head); // muzzle
    m.ell(T([0, -0.075, 0.15]), [0.03, 0.03, 0.012], 'gold', [0, 0, 0]); // nose ring
    for (const s of [-1, 1]) m.eye(T([s * 0.08, 0.035, 0.07]), [s * 0.8, 0.1, 0.8], 'glow', 'iris');
    // brow and shaggy forelock
    m.ell(T([0, 0.06, 0.05]), [0.1, 0.03, 0.05], 'side2', [0.4, 0, 0]);
    // molten horns swept out and forward, and glowing nostrils
    both((s) => {
      horn(m, [T([s * 0.09, 0.06, 0.0]), T([s * 0.2, 0.08, -0.02]), T([s * 0.27, 0.16, 0.03]), T([s * 0.26, 0.25, 0.09])], 0.045, 'lava*');
      m.ball(T([s * 0.03, -0.065, 0.14]), 0.012, 'lava*');
    });
    // burning hooves
    for (const f of [q.chest, q.hip]) both((s) => flame(m, [s * 0.11, 0.0, f[2] + 0.02], 0.06, 0.03, p, s + f[2] * 10));
    const tail = sTube(m, [q.tail, add(q.tail, [0.04, 0.04, -0.06]), add(q.tail, [0.09, -0.05, -0.1]), add(q.tail, [0.1, -0.16, -0.08])], [0.025, 0.02, 0.015, 0.012], 'side');
    flame(m, tail[tail.length - 1], 0.08, 0.03, p, 9);
  },
};
