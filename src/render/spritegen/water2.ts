// Water familiars as creatures of the deep: none of them a person.
import { type Model, type Pose, type V3, add, lerp3 } from './model';
import { both, flick } from './kit';
import { claws, grow, horn, leg, sTube, spikes, turnY } from './creature';
import type { Design } from './designs';

export const WATER2: Record<string, Design> = {};

/** A swirl of water and foam on the ground, as if the creature has burst out of it. */
function splash(m: Model, p: Pose, c: V3, r: number) {
  const g = m.group();
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2 + p.frame * 0.3;
    m.ball(add(c, [Math.cos(a) * r, 0.02 + (i % 3) * 0.012, Math.sin(a) * r * 0.85]), 0.035 + (i % 2) * 0.01, i % 4 === 0 ? 'white' : 'water', g);
  }
  for (let i = 0; i < 4; i++) {
    const a = i * 1.6 + p.frame * 0.4;
    m.ball(add(c, [Math.cos(a) * r * 1.2, 0.1 + 0.04 * ((i + p.frame) % 3), Math.sin(a) * r]), 0.014, 'white');
  }
}

/** A fin: a fan of rays with membrane between, from `root` along `dirs`. */
function fin(m: Model, root: V3, tips: V3[], mat: string, ray: string) {
  const g = m.group();
  for (let i = 0; i < tips.length - 1; i++) m.poly([root, tips[i], tips[i + 1]], mat, g);
  for (const t of tips) m.tube([root, t], [0.008, 0.004], ray, g);
}

// Harpun: a narwhal leviathan breaching from a whirl of sea, its spiral tusk of
// ice thrust forward like a lance, scarred hide and glowing sigils down its flank.
WATER2.shark = {
  palette: { iris: '#bff4ff', ice: '#d4f6ff', crystal: '#9fe6ff' },
  build(m, p) {
    const sw = 1 + 0.03 * p.breath;
    const rise = 0.01 * p.breath;
    // body arching up out of the water
    const path: V3[] = [[0.06, 0.04, -0.3], [0.03, 0.18, -0.2], [0, 0.33 + rise, -0.04], [-0.02, 0.43 + rise, 0.12], [-0.03, 0.47 + rise, 0.22]];
    const body = sTube(m, path, [0.07, 0.13 * sw, 0.15 * sw, 0.13, 0.1], 'side');
    // pale belly along the underside
    for (let i = 4; i < body.length - 2; i += 3) m.ell(add(body[i], [0, -0.07, 0.04]), [0.09, 0.05, 0.07], 'white', [0.6, 0, 0]);
    // mottling and glowing sigils
    for (let i = 5; i < body.length - 4; i += 4) both((s) => m.ell(add(body[i], [s * 0.12, 0.03, 0]), [0.012, 0.03, 0.03], 'crystal*', [0.3, 0, s * 0.2]));
    for (let i = 3; i < body.length - 3; i += 5) m.ell(add(body[i], [0.03, 0.12, -0.02]), [0.03, 0.012, 0.025], 'side2');
    // head
    const hc = body[body.length - 1];
    const T = (v: V3) => turnY(add(hc, v), hc, -0.2);
    m.ell(add(hc, [0, 0, 0.03]), [0.1, 0.09, 0.1], 'side');
    m.ell(T([0, -0.05, 0.05]), [0.08, 0.04, 0.07], 'white');
    for (const s of [-1, 1]) m.eye(T([s * 0.075, 0.0, 0.06]), [s * 0.8, 0.1, 0.6], 'glow', 'iris');
    m.ell(T([0, 0.04, 0.05]), [0.08, 0.02, 0.05], 'side2', [0.4, 0, 0]); // brow
    // the spiral tusk
    const t0 = T([0, -0.01, 0.1]);
    const t1 = add(t0, [-0.03, 0.12, 0.3]);
    m.tube([t0, t1], [0.032, 0.004], 'ice');
    for (let i = 0; i < 7; i++) {
      const k = i / 7;
      m.ell(lerp3(t0, t1, k + 0.04), [0.032 * (1 - k) + 0.004, 0.008, 0.008], 'crystal', [0.5, 0, i * 0.9]);
    }
    // pectoral flippers bracing on the water
    both((s) => fin(m, add(path[2], [s * 0.1, -0.06, 0.06]), [add(path[2], [s * 0.26, -0.2, 0.1]), add(path[2], [s * 0.28, -0.24, 0.0]), add(path[2], [s * 0.18, -0.2, -0.04])], 'side', 'side2'));
    // dorsal ridge and tail flukes raised behind
    spikes(m, path.slice(1, 4), 4, 0.06, 0.02, 'side2', [0, 1, -0.3], [0, 0, -0.5], 0.2, 0.8);
    const tt: V3 = [0.1, 0.12 + flick(p, 2, 0.015), -0.42];
    sTube(m, [path[0], [0.08, 0.06, -0.36], tt], [0.06, 0.04, 0.03], 'side');
    both((s) => fin(m, tt, [add(tt, [s * 0.18, 0.1, -0.04]), add(tt, [s * 0.14, 0.02, -0.08]), add(tt, [s * 0.04, -0.02, -0.03])], 'side', 'side2'));
    splash(m, p, [0.02, 0.0, -0.12], 0.24);
  },
};

// Dew: a pufferfish swollen to a sphere of spines, glaring, a beak of teeth;
// it hovers in its own bubble trail.
WATER2.bubble = {
  palette: { iris: '#fff07a', water: '#7fd6ff' },
  build(m, p) {
    const sw = 1 + 0.07 * p.breath;
    const from = m.parts.length;
    const fromD = m.decals.length;
    const c: V3 = [0, 0.33 + 0.02 * Math.sin(p.frame), 0];
    m.ball(c, 0.15 * sw, 'side');
    m.ell(add(c, [0, -0.06, 0.03]), [0.13 * sw, 0.09, 0.12 * sw], 'sideL');
    // spots
    for (let i = 0; i < 6; i++) {
      const a = i * 1.1 - 0.4;
      m.ell(add(c, [Math.sin(a) * 0.12 * sw, 0.07, Math.cos(a) * 0.07 - 0.04]), [0.018, 0.012, 0.018], 'side2');
    }
    // spines
    for (let i = 0; i < 30; i++) {
      const a = (i * 2.399) % (Math.PI * 2);
      const e = Math.acos(1 - (2 * (i + 0.5)) / 30);
      const d: V3 = [Math.sin(e) * Math.cos(a), Math.cos(e), Math.sin(e) * Math.sin(a)];
      if (d[2] > 0.7 && d[1] < 0.5) continue; // keep the face clear
      const b = add(c, [d[0] * 0.14 * sw, d[1] * 0.14 * sw, d[2] * 0.14 * sw]);
      m.spike(b, add(b, [d[0] * 0.07, d[1] * 0.07, d[2] * 0.07]), 0.014, 'bone');
    }
    // face: big glaring eyes and a beak full of teeth
    for (const s of [-1, 1]) m.eye(add(c, [s * 0.07, 0.045, 0.13]), [s * 0.5, 0.25, 1], 'glow', 'iris');
    m.ell(add(c, [0, 0.085, 0.12]), [0.1, 0.022, 0.03], 'side2', [0.5, 0, 0]);
    m.ell(add(c, [0, -0.04, 0.15 * sw]), [0.045, 0.03, 0.02], 'dark');
    m.mouth(add(c, [0, -0.04, 0.16 * sw]), [0, 0, 1], 'mouth', 'snarl');
    // fins
    both((s) => fin(m, add(c, [s * 0.13, -0.02, 0.0]), [add(c, [s * 0.22, 0.06, -0.03]), add(c, [s * 0.24, -0.02, -0.06]), add(c, [s * 0.2, -0.08, -0.04])], 'side2', 'side'));
    fin(m, add(c, [0, 0.0, -0.14]), [add(c, [0.05, 0.08, -0.25]), add(c, [0.02, 0.0, -0.28]), add(c, [0.04, -0.08, -0.25])], 'side2', 'side');
    // bubble trail
    for (let i = 0; i < 4; i++) m.ball([0.06 * Math.sin(i * 2 + p.frame), 0.04 + i * 0.03, -0.1 + i * 0.02], 0.012 + i * 0.003, 'water');
    grow(m, from, fromD, [0, 0, 0], 1.3);
  },
};

// Ripple: a giant poison frog crouched to leap, glossy hide in warning stripes,
// glowing toxic warts, mouth wide.
WATER2.kappa = {
  palette: { iris: '#ffe066', glow: '#b8ff5a', water: '#63c1f2' },
  build(m, p) {
    const sw = 1 + 0.05 * p.breath;
    const body = m.group();
    m.ell([0, 0.2, -0.04], [0.15 * sw, 0.14, 0.18], 'side', [-0.4, 0, 0], body);
    m.ell([0, 0.16, 0.06], [0.11, 0.1 * sw, 0.09], 'sideL', [-0.1, 0, 0], body);
    // warning stripes and glowing warts
    for (let i = 0; i < 3; i++) m.ell([0, 0.28 - i * 0.04, -0.02 - i * 0.07], [0.12 - i * 0.015, 0.022, 0.03], 'dark', [-0.4 - i * 0.2, 0, 0]);
    for (let i = 0; i < 6; i++) m.ball([Math.sin(i * 2.1) * 0.11, 0.27 - (i % 3) * 0.04, -0.05 - (i % 3) * 0.06], 0.016, 'glow*');
    // head: wide, eyes bulging on top
    const hc: V3 = [-0.01, 0.3 + 0.01 * p.breath, 0.12];
    const T = (v: V3) => turnY(add(hc, v), hc, -0.25);
    m.ell(hc, [0.13, 0.08, 0.1], 'side');
    both((s) => {
      const ec = T([s * 0.07, 0.06, 0.02]);
      m.ball(ec, 0.045, 'side');
      m.eye(add(ec, [s * 0.015, 0.012, 0.035]), [s * 0.5, 0.3, 1], 'slit', 'iris');
      m.ell(add(ec, [0, 0.035, 0.01]), [0.04, 0.01, 0.025], 'side2', [0.4, 0, s * 0.4]);
    });
    m.ell(T([0, -0.03, 0.08]), [0.12, 0.012, 0.035], 'dark', [0.2, 0, 0]);
    m.ell(T([0, -0.045, 0.08]), [0.1, 0.012, 0.03], 'red', [0.2, 0, 0]);
    // legs: front planted, hind folded and coiled to spring
    both((s) => {
      leg(m, [[s * 0.1, 0.18, 0.1], [s * 0.15, 0.1, 0.15], [s * 0.13, 0.02, 0.2]], [0.035, 0.028, 0.022], 'side', { claw: 'sideL', clawLen: 0.035 });
      sTube(m, [[s * 0.12, 0.18, -0.14], [s * 0.26, 0.2, -0.02], [s * 0.24, 0.06, -0.18], [s * 0.18, 0.02, 0.0]], [0.07, 0.05, 0.03, 0.025], 'side');
      claws(m, [s * 0.18, 0.02, 0.02], [s * 0.2, 0, 1], 0.05, 'sideL', 3, 0.9);
    });
    for (let i = 0; i < 3; i++) m.ball([0.05 * (i - 1), 0.02, 0.24 + 0.01 * i], 0.02, 'water');
  },
};

// Naiad: a giant moray eel rearing from a rocky lair, jaws gaping on rows of
// fangs, a frilled fin running its length.
WATER2.siren = {
  palette: { iris: '#ffe066', rock: '#5a6470', coral: '#ff7f6a' },
  build(m, p) {
    const sw = flick(p, 1, 0.02);
    // the lair: a ring of rocks and coral
    const lg = m.group();
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      m.ell([Math.cos(a) * 0.16, 0.05, Math.sin(a) * 0.13], [0.07, 0.06, 0.06], 'rock', [0, a, 0], lg);
    }
    for (let i = 0; i < 3; i++) horn(m, [[-0.14 + i * 0.13, 0.08, -0.12], [-0.15 + i * 0.13, 0.17, -0.13], [-0.12 + i * 0.13, 0.22, -0.11]], 0.02, 'coral');
    // body rising in a curve
    const path: V3[] = [[0, 0.06, 0], [0.04, 0.24, -0.04], [0.02 + sw, 0.44, 0.02], [-0.03 + sw, 0.58, 0.1], [-0.04 + sw, 0.64, 0.2]];
    const sw2 = 1 + 0.06 * p.breath;
    const body = sTube(m, path, [0.1 * sw2, 0.095 * sw2, 0.09 * sw2, 0.085, 0.08], 'side');
    for (let i = 2; i < body.length - 2; i += 3) both((s) => m.ell(add(body[i], [s * 0.07, 0.02, -0.02]), [0.02, 0.02, 0.025], 'side2'));
    // frilled dorsal fin along the back
    const fg = m.group();
    for (let i = 2; i < body.length - 3; i++) {
      const a = body[i];
      const b = body[i + 1];
      m.poly([a, b, add(b, [0, 0.03, -0.09]), add(a, [0, 0.03, -0.09])], 'sideL', fg);
    }
    // head with gaping jaws
    const hc = body[body.length - 1];
    const T = (v: V3) => turnY(add(hc, v), hc, -0.25);
    const hg = m.group();
    m.ell(add(hc, [0, 0.03, 0.04]), [0.085, 0.07, 0.12], 'side', [-0.35, 0, 0], hg);
    m.ell(T([0, 0.075, 0.06]), [0.075, 0.02, 0.07], 'side2', [-0.2, 0, 0]);
    // lower jaw dropped wide open
    sTube(m, [T([0, -0.05, -0.01]), T([0, -0.11 - 0.02 * p.breath, 0.07]), T([0, -0.12 - 0.03 * p.breath, 0.14])], [0.06, 0.05, 0.03], 'side');
    m.ell(T([0, -0.03, 0.09]), [0.055, 0.05, 0.06], 'red', [0.5, 0, 0]);
    both((s) => {
      for (let i = 0; i < 4; i++) {
        m.spike(T([s * 0.04, 0.0, 0.05 + i * 0.03]), T([s * 0.037, -0.04, 0.06 + i * 0.03]), 0.01, 'white');
        m.spike(T([s * 0.035, -0.09, 0.05 + i * 0.025]), T([s * 0.032, -0.055, 0.06 + i * 0.025]), 0.01, 'white');
      }
    });
    for (const s of [-1, 1]) m.eye(T([s * 0.07, 0.05, 0.07]), [s * 0.8, 0.2, 0.6], 'glow', 'iris');
  },
};

// Mender: a great glowing jellyfish drifting above the ground, its bell ringed
// with light, a heart of healing glow and a curtain of trailing tendrils.
WATER2.undine = {
  palette: { glow: '#9ff0ff', pink: '#ff9ad0', iris: '#e8fbff' },
  build(m, p) {
    const sw = 1 + 0.06 * p.breath;
    const c: V3 = [0, 0.58 + 0.025 * Math.sin(p.frame * 0.8), 0];
    // the bell
    m.ell(c, [0.2 * sw, 0.13, 0.2 * sw], 'side');
    m.ell(add(c, [0, 0.02, 0]), [0.12, 0.08, 0.12], 'glow*');
    m.ell(add(c, [0, -0.09, 0]), [0.21 * sw, 0.035, 0.21 * sw], 'sideL');
    // rim lights
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      m.ball(add(c, [Math.cos(a) * 0.2 * sw, -0.1, Math.sin(a) * 0.2 * sw]), 0.014, 'glow*');
    }
    // two deep-sea eyes in the bell
    for (const s of [-1, 1]) m.eye(add(c, [s * 0.07, 0.0, 0.18]), [s * 0.3, 0, 1], 'glow', 'iris');
    // oral arms: frilled, hanging in the centre
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + 0.4;
      const w = flick(p, i, 0.03);
      sTube(m, [add(c, [Math.cos(a) * 0.04, -0.1, Math.sin(a) * 0.04]), add(c, [Math.cos(a) * 0.07 + w, -0.25, Math.sin(a) * 0.06]), add(c, [Math.cos(a) * 0.05 - w, -0.42, Math.sin(a) * 0.05])], [0.03, 0.025, 0.01], 'pink');
    }
    // long tendrils in a curtain
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const w = flick(p, i + 3, 0.02);
      const r0 = 0.18 * sw;
      m.tube([add(c, [Math.cos(a) * r0, -0.1, Math.sin(a) * r0]), add(c, [Math.cos(a) * r0 * 0.9 + w, -0.3, Math.sin(a) * r0 * 0.9]), add(c, [Math.cos(a) * r0 * 0.8 - w, -0.5, Math.sin(a) * r0 * 0.8 - 0.03])], [0.008, 0.006, 0.003], i % 2 ? 'glow*' : 'sideL');
    }
    // drops of light falling from it
    for (let i = 0; i < 3; i++) m.ball([Math.sin(i * 2.4) * 0.1, 0.05 + ((i * 0.1 + p.frame * 0.03) % 0.15), Math.cos(i * 2.4) * 0.08], 0.012, 'glow*');
  },
};

// Tide: a hippocamp rearing up, a war-horse's forequarters with webbed hooves
// thrashing, a mane of fins and a coiled fish tail beneath.
WATER2.priestess = {
  palette: { iris: '#bff4ff', water: '#63c1f2', crystal: '#9fe6ff' },
  build(m, p) {
    const sw = 1 + 0.04 * p.breath;
    // coiled tail on the ground, rising into the chest
    const path: V3[] = [[0.18, 0.06, -0.06], [0.1, 0.05, -0.24], [-0.12, 0.06, -0.2], [-0.12, 0.1, 0.0], [0, 0.22, 0.04], [0, 0.4, 0.06]];
    const body = sTube(m, path, [0.03, 0.05, 0.07, 0.09, 0.12 * sw, 0.13 * sw], 'side');
    for (let i = 4; i < body.length - 4; i += 3) m.ell(add(body[i], [0, 0.04, 0]), [0.03, 0.012, 0.03], 'sideL');
    // tail fluke
    fin(m, path[0], [add(path[0], [0.16, 0.12, 0.06]), add(path[0], [0.18, 0.02, 0.1]), add(path[0], [0.12, -0.02, 0.14])], 'sideL', 'side');
    // chest and neck, arched
    m.ell([0, 0.44, 0.1], [0.11 * sw, 0.13, 0.12], 'side', [0.4, 0, 0]);
    const hc: V3 = [-0.03, 0.72 + 0.01 * p.breath, 0.2];
    const T = (v: V3) => turnY(add(hc, v), hc, -0.3);
    sTube(m, [[0, 0.5, 0.1], [-0.01, 0.62, 0.1], add(hc, [0, -0.02, -0.03])], [0.08, 0.065, 0.055], 'side');
    // horse head with a long face
    m.ell(hc, [0.06, 0.065, 0.07], 'side');
    sTube(m, [T([0, -0.02, 0.03]), T([0, -0.06, 0.1]), T([0, -0.08, 0.15])], [0.05, 0.045, 0.038], 'side');
    m.ball(T([0, -0.085, 0.16]), 0.03, 'side2');
    for (const s of [-1, 1]) m.eye(T([s * 0.05, 0.01, 0.03]), [s * 0.8, 0.1, 0.6], 'glow', 'iris');
    both((s) => m.spike(T([s * 0.03, 0.05, -0.02]), T([s * 0.05, 0.12, -0.05]), 0.02, 'side'));
    // a horn of coral-ice
    horn(m, [T([0, 0.05, 0.03]), T([0, 0.13, 0.07]), T([0, 0.2, 0.06])], 0.02, 'crystal');
    // fin mane
    for (let i = 0; i < 6; i++) {
      const b = lerp3(T([0, 0.05, -0.04]), [0, 0.5, 0.0], i / 5);
      fin(m, b, [add(b, [0.0, 0.08, -0.06]), add(b, [0.03, 0.03, -0.11])], 'water', 'sideL');
    }
    // forelegs thrashing, webbed hooves
    both((s) => {
      const up = s < 0 ? 0.1 : 0.0;
      sTube(m, [[s * 0.07, 0.42, 0.14], [s * 0.1, 0.4 + up, 0.25], [s * 0.09, 0.3 + up, 0.29]], [0.035, 0.03, 0.025], 'side');
      fin(m, [s * 0.09, 0.3 + up, 0.29], [[s * 0.13, 0.25 + up, 0.31], [s * 0.09, 0.24 + up, 0.34], [s * 0.05, 0.25 + up, 0.31]], 'sideL', 'side2');
    });
    splash(m, p, [0, 0.0, -0.08], 0.26);
  },
};

