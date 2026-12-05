// Earth familiars as creatures of stone, root and thorn: none of them a person.
import { type V3, add, lerp3 } from './model';
import { both, flick } from './kit';
import { claws, grow, horn, leg, quad, sTube, turnY } from './creature';
import type { Design } from './designs';

export const EARTH2: Record<string, Design> = {};

// Clay: a rock pangolin reared up on its hind legs, overlapping plates of
// stone down its back and a heavy tail, crystal claws ready.
EARTH2.clod = {
  palette: { iris: '#ffcf5a', crystal: '#c7a8ff' },
  build(m, p) {
    const sw = 1 + 0.04 * p.breath;
    const from = m.parts.length;
    const fromD = m.decals.length;
    // body curving up from the tail to a raised chest
    const spine = sTube(m, [[0.05, 0.05, -0.32], [0.02, 0.1, -0.2], [0, 0.18, -0.08], [0, 0.3, 0.0], [0, 0.38, 0.04]], [0.03, 0.08, 0.11 * sw, 0.1 * sw, 0.08], 'side2');
    m.ell([0, 0.26, 0.07], [0.07, 0.1, 0.05], 'sideL', [-0.3, 0, 0]);
    // overlapping scale plates down the back and tail
    for (let i = 0; i < spine.length; i += 2) {
      const c = spine[i];
      const t = i / (spine.length - 1);
      const r = 0.04 + Math.sin(t * Math.PI) * 0.08;
      m.ell(add(c, [0, r * 0.4, -0.02]), [r * 1.15, r * 0.45, r * 0.8], i % 4 ? 'side' : 'rock', [-0.6 + t * 1.2, 0, 0]);
    }
    // hind legs planted
    both((s) => leg(m, [[s * 0.08, 0.16, -0.06], [s * 0.11, 0.08, 0.0], [s * 0.1, 0.025, 0.03]], [0.05, 0.04, 0.03], 'side2', { claw: 'crystal', clawLen: 0.04 }));
    // forearms raised with big digging claws
    both((s) => {
      const sh: V3 = [s * 0.08, 0.33, 0.06];
      const hand: V3 = [s * 0.11, 0.3 + (s > 0 ? 0.03 * p.breath : 0), 0.17];
      sTube(m, [sh, [s * 0.12, 0.27, 0.1], hand], [0.035, 0.03, 0.025], 'side2');
      claws(m, hand, [0, -0.3, 1], 0.06, 'crystal', 3, 0.7);
    });
    // narrow armoured head
    const hc: V3 = [-0.01, 0.44 + 0.01 * p.breath, 0.1];
    const T = (v: V3) => turnY(add(hc, v), hc, -0.3);
    sTube(m, [hc, T([0, -0.02, 0.07]), T([0, -0.035, 0.12])], [0.055, 0.035, 0.02], 'sideL');
    m.ell(T([0, 0.02, -0.01]), [0.065, 0.04, 0.07], 'side', [-0.2, 0, 0]);
    for (const s of [-1, 1]) m.eye(T([s * 0.042, 0.0, 0.04]), [s * 0.8, 0.1, 0.6], 'glow', 'iris');
    // crystals breaking out of the plates
    for (const [i, h] of [[5, 0.1], [8, 0.13], [11, 0.09]] as [number, number][]) {
      const c = spine[Math.min(spine.length - 1, i)];
      horn(m, [add(c, [0, 0.06, -0.02]), add(c, [0.02, 0.06 + h * 0.6, -0.05]), add(c, [0.03, 0.06 + h, -0.08])], 0.03, 'crystal');
    }
    grow(m, from, fromD, [0, 0, 0], 1.3);
  },
};

// Briar: a bramble hedgehog the size of a boulder, a coat of thorns with roses
// blooming between them, snout low and glaring.
EARTH2.thorn = {
  palette: { iris: '#ffe066', pink: '#ff6fa0', leaf: '#5fae4a' },
  build(m, p) {
    const sw = 1 + 0.04 * p.breath;
    const c: V3 = [0, 0.24, -0.02];
    m.ell(c, [0.22 * sw, 0.2 * sw, 0.25], 'bark');
    // thorn coat: spikes radiating from the back
    for (let i = 0; i < 26; i++) {
      const a = (i * 2.399) % (Math.PI * 2);
      const e = (i / 26) * 1.3 + 0.1;
      const dir: V3 = [Math.cos(a) * Math.sin(e + 0.4), Math.cos(e) * 0.9 + 0.2, -Math.abs(Math.sin(a)) * Math.sin(e + 0.4) - 0.3];
      const base = add(c, [dir[0] * 0.17, dir[1] * 0.15, dir[2] * 0.17]);
      horn(m, [base, add(base, [dir[0] * 0.07, dir[1] * 0.07, dir[2] * 0.07]), add(base, [dir[0] * 0.13 - 0.0, dir[1] * 0.12, dir[2] * 0.15])], 0.022, i % 3 ? 'side' : 'side2');
    }
    // roses
    for (let i = 0; i < 4; i++) {
      const a = i * 1.7 + 0.5;
      const pos = add(c, [Math.cos(a) * 0.16, 0.13 + (i % 2) * 0.04, Math.sin(a) * 0.1 - 0.08]);
      m.ball(pos, 0.035, 'pink');
      m.ball(add(pos, [0, 0.015, 0.012]), 0.018, 'red');
      both((s) => m.ell(add(pos, [s * 0.035, -0.02, 0.0]), [0.025, 0.008, 0.015], 'leaf', [0, 0, s * 0.4]));
    }
    // face and snout
    const hc: V3 = [-0.02, 0.2, 0.2];
    const T = (v: V3) => turnY(add(hc, v), hc, -0.3);
    m.ell(hc, [0.11, 0.1, 0.09], 'sideL');
    sTube(m, [T([0, -0.02, 0.05]), T([0, -0.04, 0.12]), T([0, -0.05, 0.16])], [0.05, 0.03, 0.02], 'sideL');
    m.ball(T([0, -0.045, 0.17]), 0.018, 'dark');
    for (const s of [-1, 1]) m.eye(T([s * 0.05, 0.03, 0.07]), [s * 0.6, 0.1, 1], 'glow', 'iris');
    m.ell(T([0, 0.06, 0.04]), [0.09, 0.025, 0.04], 'side2', [0.4, 0, 0]); // brow of thorn-bark
    // stubby clawed feet
    both((s) => {
      for (const z of [0.12, -0.14]) leg(m, [[s * 0.13, 0.1, z], [s * 0.14, 0.03, z + 0.02]], [0.04, 0.035], 'bark', { claw: 'bone', clawLen: 0.03 });
    });
  },
};

// Thorne: a vine spider, long-legged and high-bodied, its abdomen a seed pod
// with a glowing heart; it slings sharpened stones from a web of vines.
EARTH2.sling = {
  palette: { iris: '#d0ff6a', leaf: '#5fae4a', glow: '#c8ff5a' },
  build(m, p) {
    const sw = 1 + 0.05 * p.breath;
    const y = 0.33;
    // abdomen pod
    m.ell([0, y + 0.06, -0.16], [0.14 * sw, 0.12 * sw, 0.16 * sw], 'side', [-0.4, 0, 0]);
    for (let i = 0; i < 4; i++) m.ell([0, y + 0.06, -0.16], [0.145 * sw, 0.122 * sw, 0.02], i % 2 ? 'side2' : 'leaf', [-0.4, (i / 4) * Math.PI, 0]);
    m.ell([0, y + 0.17, -0.2], [0.05, 0.03, 0.06], 'glow*', [-0.4, 0, 0]);
    // head-thorax
    const hc: V3 = [0, y, 0.06];
    m.ell(hc, [0.09, 0.07, 0.1], 'side2');
    // eight eyes in two rows
    for (const s of [-1, 1]) {
      m.eye(add(hc, [s * 0.03, 0.035, 0.085]), [s * 0.3, 0.3, 1], 'glow', 'iris');
      m.eye(add(hc, [s * 0.06, 0.045, 0.065]), [s * 0.7, 0.3, 0.7], 'glow', 'iris');
    }
    // fangs
    both((s) => horn(m, [add(hc, [s * 0.025, -0.03, 0.08]), add(hc, [s * 0.03, -0.08, 0.1]), add(hc, [s * 0.01, -0.11, 0.08])], 0.016, 'bone'));
    // eight long vine legs with high knees
    both((s) => {
      for (let i = 0; i < 4; i++) {
        const z = 0.12 - i * 0.075;
        const top: V3 = [s * 0.07, y, z];
        const reach = s * (i % 2 ? 0.03 : -0.03);
        const knee: V3 = [s * (0.22 + i * 0.01), y + 0.16 - i * 0.02, z + 0.06 - i * 0.05 + reach];
        const foot: V3 = [s * (0.3 + (i === 0 ? -0.04 : 0)), 0.01, z + 0.12 - i * 0.12 + reach];
        sTube(m, [top, knee, lerp3(knee, foot, 0.6), foot], [0.02, 0.016, 0.012, 0.006], i % 2 ? 'leaf' : 'side');
        m.ell(knee, [0.018, 0.01, 0.018], 'leaf'); // a leaf at each knee
      }
    });
    // pedipalps holding a sling stone up
    both((s) => sTube(m, [add(hc, [s * 0.05, 0.0, 0.08]), add(hc, [s * 0.08, 0.08, 0.14]), add(hc, [s * 0.04, 0.16, 0.16])], [0.014, 0.012, 0.01], 'side'));
    const stone: V3 = add(hc, [0, 0.2 + 0.02 * Math.sin(p.frame), 0.17]);
    m.ell(stone, [0.04, 0.035, 0.04], 'rock', [0.4, 0.3, 0]);
    m.ball(add(stone, [0.01, 0.01, 0.035]), 0.012, 'glow*');
    // a silk vine from the spinnerets
    m.tube([[0, y + 0.02, -0.31], [0.05, y + 0.1, -0.36], [0.06 + flick(p, 1, 0.01), y + 0.25, -0.33]], [0.006, 0.005, 0.004], 'leaf');
  },
};

// Mortar: a horned rock toad, squat and huge-mouthed, its back crusted with
// boulders and moss, a crown of stone horns.
EARTH2.dryad = {
  palette: { iris: '#ffb43a', leaf: '#6fbf4a', stone: '#9a9088' },
  build(m, p) {
    const sw = 1 + 0.06 * p.breath;
    const body = m.group();
    m.ell([0, 0.22, -0.04], [0.22 * sw, 0.17, 0.22], 'side', [-0.15, 0, 0], body);
    m.ell([0, 0.16, 0.08], [0.17, 0.11 * sw, 0.12], 'sideL', [0.1, 0, 0], body); // throat, swelling
    // boulders and moss on the back
    for (const [x, z, r] of [[0.08, -0.08, 0.07], [-0.1, -0.1, 0.06], [0.0, -0.18, 0.08], [0.12, -0.2, 0.05], [-0.06, 0.0, 0.05]] as [number, number, number][]) {
      m.ell([x, 0.35 - Math.abs(x) * 0.6, z], [r, r * 0.8, r], 'stone', [0.3, x * 5, 0]);
      m.ell([x, 0.35 - Math.abs(x) * 0.6 + r * 0.6, z], [r * 0.7, r * 0.25, r * 0.7], 'leaf');
    }
    // broad head and wide mouth
    const hc: V3 = [-0.01, 0.3 + 0.01 * p.breath, 0.12];
    const T = (v: V3) => turnY(add(hc, v), hc, -0.25);
    m.ell(hc, [0.17, 0.09, 0.12], 'side', [0.1, 0, 0]);
    m.ell(T([0, -0.04, 0.09]), [0.15, 0.012, 0.04], 'dark', [0.2, 0, 0]); // the long mouth line
    // eyes on top, in rocky sockets
    both((s) => {
      const ec = T([s * 0.09, 0.07, 0.04]);
      m.ell(ec, [0.05, 0.045, 0.05], 'stone');
      m.eye(add(ec, [s * 0.012, 0.012, 0.04]), [s * 0.5, 0.3, 1], 'glow', 'iris');
    });
    // a crown of horns
    for (let i = 0; i < 5; i++) {
      const a = (i - 2) * 0.35;
      horn(m, [T([Math.sin(a) * 0.12, 0.07, -0.04 - Math.abs(a) * 0.02]), T([Math.sin(a) * 0.17, 0.15, -0.09]), T([Math.sin(a) * 0.2, 0.2 - Math.abs(a) * 0.04, -0.16])], 0.03, 'stone');
    }
    // splayed legs: front ones braced, hind folded
    both((s) => {
      leg(m, [[s * 0.15, 0.2, 0.1], [s * 0.24, 0.12, 0.14], [s * 0.22, 0.02, 0.2]], [0.045, 0.035, 0.028], 'side', { claw: 'side2', clawLen: 0.04 });
      leg(m, [[s * 0.18, 0.18, -0.12], [s * 0.3, 0.14, -0.06], [s * 0.27, 0.03, 0.02]], [0.07, 0.05, 0.03], 'side', { claw: 'side2', clawLen: 0.045 });
    });
  },
};

// Elder: an ancient walking tree, no arms, striding on great roots, a hollow
// face glowing in the trunk and a crown of Side-coloured leaves.
EARTH2.treant = {
  palette: { iris: '#c8ff6a', glow: '#c8ff6a', leaf: '#5fae4a' },
  build(m, p) {
    const sw = 1 + 0.02 * p.breath;
    // trunk, leaning forward
    const trunk = sTube(m, [[0, 0.18, -0.02], [0, 0.4, 0.02], [0.02, 0.6, 0.0]], [0.15, 0.13 * sw, 0.11], 'bark');
    // bark ridges
    for (let i = 0; i < 5; i++) {
      const a = -1.2 + i * 0.6;
      m.tube([[Math.sin(a) * 0.15, 0.2, Math.cos(a) * 0.15 - 0.02], [Math.sin(a) * 0.13, 0.42, Math.cos(a) * 0.13 + 0.02]], [0.02, 0.018], 'wood');
    }
    // the face: a dark hollow with glowing eyes and a gnarled brow
    const fc: V3 = [-0.02, 0.42, 0.13];
    m.ell(add(fc, [0, -0.06, 0.0]), [0.05, 0.035, 0.02], 'dark');
    m.ell(add(fc, [0, -0.06, 0.008]), [0.03, 0.015, 0.02], 'glow*');
    for (const s of [-1, 1]) {
      m.ell(add(fc, [s * 0.05, 0.03, -0.005]), [0.035, 0.025, 0.02], 'dark', [0, 0, s * 0.3]);
      m.eye(add(fc, [s * 0.05, 0.03, 0.012]), [s * 0.4, 0, 1], 'glow', 'iris');
    }
    m.ell(add(fc, [0, 0.075, 0.0]), [0.11, 0.025, 0.035], 'wood', [0.3, 0, 0]);
    // root legs, mid-stride
    both((s) => {
      const fwd = s < 0 ? 0.14 : -0.1;
      sTube(m, [[s * 0.08, 0.22, 0.0], [s * 0.16, 0.12, fwd * 0.5], [s * 0.18, 0.02, fwd]], [0.07, 0.05, 0.035], 'bark');
      for (let k = -1; k <= 1; k++) horn(m, [[s * 0.18, 0.03, fwd], [s * (0.2 + k * 0.04), 0.01, fwd + 0.05 + Math.abs(k) * -0.02], [s * (0.24 + k * 0.07), 0.005, fwd + 0.1 - Math.abs(k) * 0.05]], 0.022, 'bark');
    });
    // branches and canopy
    const top = trunk[trunk.length - 1];
    const cg = m.group();
    for (let i = 0; i < 4; i++) {
      const a = i * 1.6;
      const end = add(top, [Math.cos(a) * 0.18, 0.12 + (i % 2) * 0.06, Math.sin(a) * 0.12]);
      sTube(m, [top, lerp3(top, end, 0.5), end], [0.05, 0.035, 0.02], 'bark');
    }
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2;
      m.ball(add(top, [Math.cos(a) * 0.2, 0.16 + Math.sin(i * 1.9) * 0.06, Math.sin(a) * 0.15]), 0.1 + (i % 3) * 0.015, i % 3 === 0 ? 'leaf' : 'side', cg);
    }
    m.ball(add(top, [0, 0.24, -0.02]), 0.13, 'side', cg);
    // glowing fungi up the trunk
    for (let i = 0; i < 3; i++) m.ell([0.13 - i * 0.03, 0.26 + i * 0.1, -0.06 - i * 0.03], [0.04, 0.012, 0.03], 'glow*');
  },
};

// Bunker: a fortress tortoise, its shell a bastion ringed with iron spikes and
// a watchtower on top, head thrust out with a hooked beak.
EARTH2.turtle = {
  palette: { iris: '#ffb43a', metal: '#7d8594' },
  build(m, p) {
    const sw = 1 + 0.03 * p.breath;
    const c: V3 = [0, 0.26, -0.04];
    m.ell(c, [0.25 * sw, 0.17, 0.27 * sw], 'side');
    m.ell(add(c, [0, -0.1, 0]), [0.27, 0.05, 0.29], 'side2');
    // scute plates
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      m.ell(add(c, [Math.cos(a) * 0.15, 0.1, Math.sin(a) * 0.16]), [0.07, 0.04, 0.07], 'sideL', [Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5]);
    }
    // iron spikes round the rim
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 + 0.3;
      const b = add(c, [Math.cos(a) * 0.24, -0.06, Math.sin(a) * 0.26]);
      m.spike(b, add(b, [Math.cos(a) * 0.1, 0.03, Math.sin(a) * 0.1]), 0.025, 'metal');
    }
    // the watchtower
    const t0 = add(c, [0, 0.14, -0.02]);
    m.tube([t0, add(t0, [0, 0.16, 0])], [0.06, 0.055], 'stone');
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      m.ell(add(t0, [Math.cos(a) * 0.055, 0.18, Math.sin(a) * 0.055]), [0.016, 0.022, 0.016], 'stone');
    }
    m.ell(add(t0, [0, 0.1, 0.055]), [0.012, 0.02, 0.008], 'spark*'); // a lit window
    m.tube([add(t0, [0, 0.18, 0]), add(t0, [0, 0.27, 0])], [0.005, 0.005], 'wood');
    m.poly([add(t0, [0, 0.27, 0]), add(t0, [0.07 + flick(p, 1, 0.01), 0.25, 0]), add(t0, [0, 0.22, 0])], 'side2');
    // legs like pillars, with claws
    both((s) => {
      for (const z of [0.16, -0.2]) leg(m, [[s * 0.18, 0.18, z], [s * 0.22, 0.05, z + 0.02]], [0.06, 0.055], 'sideL', { claw: 'bone', clawLen: 0.04 });
    });
    // head on a thick neck, beak hooked
    const hc: V3 = [-0.03, 0.3 + 0.01 * p.breath, 0.36];
    const T = (v: V3) => turnY(add(hc, v), hc, -0.3);
    sTube(m, [[0, 0.22, 0.2], [-0.01, 0.27, 0.29], hc], [0.07, 0.065, 0.06], 'sideL');
    m.ell(hc, [0.07, 0.065, 0.08], 'sideL');
    horn(m, [T([0, 0.0, 0.07]), T([0, -0.02, 0.11]), T([0, -0.06, 0.12])], 0.03, 'bone');
    for (const s of [-1, 1]) m.eye(T([s * 0.05, 0.02, 0.04]), [s * 0.8, 0.1, 0.6], 'glow', 'iris');
    m.ell(T([0, 0.045, 0.03]), [0.065, 0.018, 0.04], 'side2', [0.4, 0, 0]);
  },
};

// Rook: a stone ankylosaur, a living fortress of plates with crystal spikes
// along its flanks and a great club tail raised to swing.
EARTH2.titan = {
  palette: { iris: '#9ff6ff', crystal: '#9fe6ff', stone: '#8e8780', rock: '#6a625c' },
  build(m, p) {
    const q = quad(m, p, { mat: 'rock', belly: 'stone', len: 0.24, h: 0.36, girth: 0.2, legR: 0.055, paw: 'stone', stride: 0.3, crouch: 0.3, pillar: true });
    // broad armoured back
    m.ell([0, 0.36, -0.04], [0.25, 0.13, 0.32], 'side');
    for (let i = 0; i < 4; i++) for (const s of [-1, 0, 1]) m.ell([s * 0.13, 0.45 - Math.abs(s) * 0.04, 0.16 - i * 0.12], [0.06, 0.03, 0.05], 'stone', [0, 0, s * 0.4]);
    // crystal spikes along the flanks
    both((s) => {
      for (let i = 0; i < 4; i++) {
        const b: V3 = [s * 0.23, 0.36, 0.16 - i * 0.12];
        horn(m, [b, add(b, [s * 0.06, 0.05, -0.01]), add(b, [s * 0.11, 0.09, -0.03])], 0.03, 'crystal');
      }
    });
    // club tail, raised
    const tail = sTube(m, [q.tail, add(q.tail, [0.04, 0.03, -0.1]), add(q.tail, [0.12, 0.06, -0.18]), add(q.tail, [0.2, 0.12, -0.22])], [0.07, 0.055, 0.04, 0.03], 'rock');
    const club = tail[tail.length - 1];
    m.ell(club, [0.09, 0.07, 0.08], 'stone', [0.3, 0.3, 0]);
    both((s) => m.spike(club, add(club, [s * 0.1, 0.02, 0]), 0.035, 'crystal'));
    // low, wide head
    const hc: V3 = add(q.chest, [-0.02, 0.02 + 0.01 * p.breath, 0.2]);
    const T = (v: V3) => turnY(add(hc, v), hc, -0.25);
    m.ell(hc, [0.11, 0.08, 0.1], 'rock');
    m.ell(T([0, 0.05, -0.01]), [0.12, 0.03, 0.09], 'side', [0.2, 0, 0]);
    sTube(m, [T([0, -0.02, 0.06]), T([0, -0.03, 0.12])], [0.06, 0.045], 'stone');
    both((s) => horn(m, [T([s * 0.1, 0.03, -0.04]), T([s * 0.15, 0.04, -0.08]), T([s * 0.17, 0.02, -0.13])], 0.025, 'crystal'));
    for (const s of [-1, 1]) m.eye(T([s * 0.08, 0.02, 0.06]), [s * 0.8, 0.1, 0.7], 'glow', 'iris');
    // runes on the plates
    for (let i = 0; i < 3; i++) m.ell([0, 0.49, 0.1 - i * 0.12], [0.02, 0.006, 0.02], 'crystal*');
  },
};

// Scarab: a great rhinoceros beetle, a curved horn raised high, wing cases
// parted to show glowing amber underwings.
EARTH2.beetle = {
  palette: { iris: '#ffcf5a', glow: '#ffb43a' },
  build(m, p) {
    const sw = 1 + 0.03 * p.breath;
    const open = 0.15 + 0.1 * p.breath;
    // abdomen and parted elytra
    m.ell([0, 0.22, -0.08], [0.15 * sw, 0.12, 0.2], 'side2');
    both((s) => {
      m.ell([s * (0.07 + open * 0.3), 0.27, -0.1], [0.09, 0.07, 0.2], 'side', [0.15, s * open, s * 0.3]);
      // thin underwings, half unfurled from beneath the cases
      const wg = m.group();
      m.poly([[s * 0.04, 0.3, 0.0], [s * (0.2 + open * 0.6), 0.36, -0.12], [s * (0.24 + open * 0.6), 0.3, -0.3], [s * 0.08, 0.27, -0.24]], 'crystal', wg);
      m.tube([[s * 0.04, 0.3, 0.0], [s * (0.2 + open * 0.6), 0.36, -0.12], [s * (0.24 + open * 0.6), 0.3, -0.3]], [0.006, 0.005, 0.004], 'side2', wg);
    });
    // pronotum and head
    m.ell([0, 0.26, 0.12], [0.13, 0.1, 0.09], 'side', [0.3, 0, 0]);
    const hc: V3 = [-0.01, 0.22, 0.22];
    m.ell(hc, [0.07, 0.06, 0.06], 'side2');
    for (const s of [-1, 1]) m.eye([s * 0.055 - 0.01, 0.24, 0.25], [s * 0.8, 0.2, 0.6], 'glow', 'iris');
    // the great horn and a smaller one from the pronotum
    horn(m, [[-0.01, 0.22, 0.27], [-0.01, 0.3, 0.36], [-0.01, 0.46, 0.38], [-0.01, 0.56, 0.3]], 0.04, 'side');
    horn(m, [[0, 0.34, 0.14], [0, 0.42, 0.18], [0, 0.45, 0.24]], 0.03, 'side');
    // six legs
    both((s) => {
      for (let i = 0; i < 3; i++) {
        const z = 0.14 - i * 0.12;
        sTube(m, [[s * 0.1, 0.18, z], [s * 0.21, 0.2, z + 0.03 - i * 0.03], [s * 0.26, 0.01, z + 0.08 - i * 0.08]], [0.022, 0.017, 0.01], 'side2');
        m.spike([s * 0.21, 0.2, z + 0.03 - i * 0.03], [s * 0.25, 0.26, z - i * 0.03], 0.01, 'side2');
      }
    });
  },
};

