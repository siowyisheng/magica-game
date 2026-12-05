// Projectile pictures: small pixel-art sprites, one per Missile (see attackStyles.ts),
// drawn procedurally onto a 32×32 grid with a dark outline, pointing right (+x) so they
// can be turned along their flight. Also: how each one flies (turns, spins, wobbles)
// and the colour of its glow and trail.

import * as THREE from 'three';
import type { Missile } from './attackStyles';

export interface MissileLook {
  /** Turn to point along the flight (else upright). */
  orient: boolean;
  /** Spin, radians per ms (0 = none). */
  spin: number;
  /** Bob or wobble while flying. */
  wobble: number;
  /** World size of the sprite. */
  size: number;
  /** Additive glow behind it, and its afterimage trail colour (null: none). */
  glow: string | null;
  trail: string | null;
}

const N = 32;
type Grid = (string | null)[];

class Painter {
  g: Grid = new Array(N * N).fill(null);
  px(x: number, y: number, c: string) {
    x = Math.round(x);
    y = Math.round(y);
    if (x >= 0 && y >= 0 && x < N && y < N) this.g[y * N + x] = c;
  }
  /** A filled ellipse. */
  ell(cx: number, cy: number, rx: number, ry: number, c: string) {
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++)
      for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
        const dx = (x + 0.5 - cx) / rx;
        const dy = (y + 0.5 - cy) / ry;
        if (dx * dx + dy * dy <= 1) this.px(x, y, c);
      }
  }
  disc(cx: number, cy: number, r: number, c: string) {
    this.ell(cx, cy, r, r, c);
  }
  /** A thick line, its width tapering from w0 to w1. */
  line(x0: number, y0: number, x1: number, y1: number, c: string, w0 = 1, w1 = w0) {
    const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 2) + 1;
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const w = w0 + (w1 - w0) * t;
      this.disc(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, Math.max(0.5, w / 2), c);
    }
  }
  /** A filled polygon. */
  poly(pts: [number, number][], c: string) {
    const ys = pts.map((p) => p[1]);
    for (let y = Math.floor(Math.min(...ys)); y <= Math.ceil(Math.max(...ys)); y++) {
      const xs: number[] = [];
      for (let i = 0; i < pts.length; i++) {
        const [ax, ay] = pts[i];
        const [bx, by] = pts[(i + 1) % pts.length];
        const yy = y + 0.5;
        if ((ay <= yy && by > yy) || (by <= yy && ay > yy)) xs.push(ax + ((yy - ay) / (by - ay)) * (bx - ax));
      }
      xs.sort((a, b) => a - b);
      for (let k = 0; k + 1 < xs.length; k += 2) for (let x = Math.ceil(xs[k] - 0.5); x <= Math.floor(xs[k + 1] - 0.5); x++) this.px(x, y, c);
    }
  }
  /** A dark outline around everything drawn so far. */
  outline(c = '#1b1426') {
    const out = this.g.slice();
    for (let y = 0; y < N; y++)
      for (let x = 0; x < N; x++) {
        if (this.g[y * N + x]) continue;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const qx = x + dx;
          const qy = y + dy;
          if (qx >= 0 && qy >= 0 && qx < N && qy < N && this.g[qy * N + qx] && !this.g[qy * N + qx]!.startsWith('~')) {
            out[y * N + x] = c;
            break;
          }
        }
      }
    this.g = out;
  }
  texture(): THREE.Texture {
    const cv = document.createElement('canvas');
    cv.width = cv.height = N;
    const ctx = cv.getContext('2d')!;
    for (let i = 0; i < N * N; i++) {
      const c = this.g[i];
      if (!c) continue;
      // a leading ~ marks a soft, half-transparent pixel (glow, spray), left unoutlined
      ctx.globalAlpha = c.startsWith('~') ? 0.55 : 1;
      ctx.fillStyle = c.replace('~', '');
      ctx.fillRect(i % N, Math.floor(i / N), 1, 1);
    }
    const t = new THREE.CanvasTexture(cv);
    t.colorSpace = THREE.SRGBColorSpace;
    t.magFilter = THREE.NearestFilter;
    t.minFilter = THREE.NearestFilter;
    t.generateMipmaps = false;
    return t;
  }
}

/** A teardrop of flame: layered from a dark rim to a white-hot core, the tail to the left. */
function fireball(p: Painter, cx: number, r: number, tail: number, cols: [string, string, string, string]) {
  const [rim, mid, hot, core] = cols;
  for (const [k, c] of [[1, rim], [0.72, mid], [0.48, hot], [0.24, core]] as [number, string][]) {
    p.poly([[cx + r * k * 0.9, 16 - r * k], [cx + r * k * 1.15, 16], [cx + r * k * 0.9, 16 + r * k], [cx - tail * k, 16 + r * 0.25 * k], [cx - tail * k * 1.05, 16], [cx - tail * k, 16 - r * 0.25 * k]], c);
    p.disc(cx, 16, r * k, c);
  }
}

const DRAW: Record<Missile, (p: Painter) => void> = {
  foxfire: (p) => {
    fireball(p, 19, 6, 14, ['#3a6cf0', '#5fb4ff', '#bfe8ff', '#ffffff']);
    p.px(8, 12, '~#9fd8ff');
    p.px(6, 19, '~#9fd8ff');
  },
  firebolt: (p) => {
    fireball(p, 20, 8, 17, ['#c0281a', '#ff6a14', '#ffc23a', '#fff6c8']);
    for (const [x, y] of [[6, 10], [4, 21], [9, 24], [10, 7]]) p.px(x, y, '~#ffb43a');
  },
  flameBarb: (p) => {
    fireball(p, 10, 5, 9, ['#c0281a', '#ff6a14', '#ffc23a', '#fff6c8']);
    // a hooked black stinger, glowing hot at the tip
    p.poly([[10, 11], [24, 14], [31, 16], [24, 18], [10, 21]], '#2a2028');
    p.poly([[12, 14], [24, 15], [28, 16], [24, 17], [12, 18]], '#5a4248');
    p.poly([[26, 15], [31, 16], [26, 17]], '#ffc23a');
  },
  phoenix: (p) => {
    // a long feather of fire: shaft, vanes, burning tip
    p.ell(17, 16, 11, 5, '#c0281a');
    p.ell(18, 16, 9, 3.5, '#ff6a14');
    p.ell(19, 15.5, 6, 2, '#ffc23a');
    p.line(5, 16, 29, 16, '#fff6c8', 1);
    for (let x = 8; x < 26; x += 3) {
      p.px(x, 11, '~#ff6a14');
      p.px(x + 1, 21, '~#ff6a14');
    }
    fireball(p, 8, 3, 6, ['#c0281a', '#ff6a14', '#ffc23a', '#fff6c8']);
  },
  sonic: (p) => {
    // three ring arcs opening forward
    for (const [r, c] of [[12, '#e8f8ff'], [8, '#9fe0ff'], [4, '#5fb4ff']] as [number, string][])
      for (let a = -1.0; a <= 1.0; a += 0.05) {
        p.px(8 + Math.cos(a) * r, 16 + Math.sin(a) * r * 1.3, c);
        p.px(8 + Math.cos(a) * (r - 1), 16 + Math.sin(a) * (r - 1) * 1.3, c);
      }
  },
  feather: (p) => {
    p.poly([[4, 16], [12, 11], [26, 14], [30, 16], [26, 18], [12, 21]], '#d8dde8');
    p.poly([[8, 16], [14, 13], [25, 15], [28, 16]], '#ffffff');
    p.line(4, 16, 29, 16, '#8a8f9c', 1);
    p.poly([[4, 16], [9, 13], [9, 19]], '#5a5f6c');
  },
  stormBarb: (p) => {
    // a lightning bolt, forking
    const pts: [number, number][] = [[2, 18], [9, 13], [13, 18], [20, 12], [23, 17], [30, 14]];
    for (let i = 0; i < pts.length - 1; i++) p.line(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], '#ffe46a', 3);
    for (let i = 0; i < pts.length - 1; i++) p.line(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], '#ffffff', 1);
    p.line(13, 18, 17, 24, '#ffe46a', 1.5);
    p.disc(28, 15, 2.5, '#fff7c0');
  },
  windBlade: (p) => {
    // a crescent of wind, curving forward
    for (let a = -1.25; a <= 1.25; a += 0.03) {
      const k = 1 - Math.abs(a) / 1.25;
      p.disc(14 + Math.cos(a) * 12, 16 + Math.sin(a) * 13, 0.6 + 2.4 * k, '#bfeeff');
      p.disc(14 + Math.cos(a) * 12.5, 16 + Math.sin(a) * 13.5, 0.5 + 1.2 * k, '#ffffff');
    }
  },
  stingers: (p) => {
    // three barbed quills, banded yellow and black
    for (const [y, x] of [[8, 6], [16, 0], [24, 6]]) {
      p.poly([[x + 2, y - 3], [x + 24, y], [x + 2, y + 3]], '#2a2230');
      for (let k = 0; k < 3; k++) p.poly([[x + 4 + k * 6, y - 2.6 + k * 0.6], [x + 7 + k * 6, y - 2.2 + k * 0.6], [x + 7 + k * 6, y + 2.2 - k * 0.6], [x + 4 + k * 6, y + 2.6 - k * 0.6]], '#ffd23c');
      p.px(x + 23, y, '#ffffff');
    }
  },
  twister: (p) => {
    // a small funnel of wind (drawn upright)
    for (let i = 0; i < 9; i++) {
      const y = 5 + i * 2.6;
      const w = 11 - i * 1.05;
      const off = Math.sin(i * 0.9) * 1.5;
      p.ell(16 + off, y, w, 1.6, i % 2 ? '#cfe6f5' : '#ffffff');
    }
    p.px(6, 9, '~#ffffff');
    p.px(26, 13, '~#ffffff');
  },
  boulder: (p) => {
    p.disc(16, 16, 10, '#6f6862');
    p.disc(14, 14, 8, '#8e8780');
    p.disc(12, 12, 3, '#aaa39b');
    p.line(17, 9, 20, 15, '#4a4440', 1);
    p.line(20, 15, 17, 21, '#4a4440', 1);
    p.ell(17, 24, 5, 2, '#5fae4a');
  },
  cannonball: (p) => {
    p.disc(4, 16, 3, '~#d6dde6');
    p.disc(9, 15, 4, '~#e6edf5');
    p.disc(21, 16, 8, '#2c2836');
    p.disc(19, 14, 5, '#4a4655');
    p.disc(17, 12, 1.5, '#9a96a5');
  },
  crystal: (p) => {
    p.poly([[2, 16], [12, 9], [30, 16], [12, 23]], '#7a4cc8');
    p.poly([[6, 16], [12, 11], [26, 16]], '#b98cff');
    p.poly([[12, 11], [18, 13], [26, 16]], '#e6d8ff');
  },
  bubble: (p) => {
    p.disc(16, 16, 10, '#63c1f2');
    p.disc(16, 16, 8.5, '~#bfeeff');
    p.disc(12, 12, 2.5, '#ffffff');
    p.disc(20, 21, 1, '#ffffff');
  },
  waterLance: (p) => {
    p.poly([[2, 14], [22, 13], [31, 16], [22, 19], [2, 18]], '#3a78d8');
    p.poly([[4, 15], [22, 14.5], [29, 16], [22, 17], [4, 17]], '#63c1f2');
    p.line(6, 16, 27, 16, '#e8fbff', 1);
    for (const [x, y] of [[3, 11], [6, 21], [1, 16]]) p.px(x, y, '~#bfeeff');
  },
  iceTusk: (p) => {
    p.poly([[1, 12], [31, 16], [1, 20]], '#9fe6ff');
    for (let x = 4; x < 28; x += 4) p.line(x, 12 + x * 0.12, x + 2, 20 - x * 0.12, '#e8fbff', 1);
    p.line(2, 14, 29, 16, '#ffffff', 1);
  },
  tideOrb: (p) => {
    p.disc(16, 16, 11, '#3a78d8');
    p.disc(16, 16, 9, '#63c1f2');
    // a breaking wave curling inside
    for (let a = 0; a < 4.5; a += 0.08) p.disc(16 + Math.cos(a) * (2 + a * 1.3), 16 + Math.sin(a) * (2 + a * 1.3), 1, '#e8fbff');
  },
  lightFeather: (p) => {
    p.ell(17, 16, 12, 5, '#f2c64a');
    p.ell(18, 16, 10, 3.5, '#fff3b0');
    p.line(5, 16, 30, 16, '#ffffff', 1);
    for (const [x, y] of [[4, 10], [8, 23], [26, 9]]) p.px(x, y, '~#fff3b0');
  },
  petal: (p) => {
    for (const a of [0, 1.26, 2.51, 3.77, 5.03]) {
      p.ell(16 + Math.cos(a) * 6, 16 + Math.sin(a) * 6, 5, 5, '#ff6fa0');
      p.ell(16 + Math.cos(a) * 6, 16 + Math.sin(a) * 6, 3, 3, '#ffb0cc');
    }
    p.disc(16, 16, 3, '#ffe066');
  },
  droplet: (p) => {
    p.poly([[4, 16], [18, 9], [26, 12], [28, 16], [26, 20], [18, 23]], '#2fae9a');
    p.ell(20, 16, 7, 6, '#5fe0c8');
    p.disc(22, 13, 2, '#ffffff');
  },
  bullet: (p) => {
    p.line(1, 16, 20, 16, '~#ffe46a', 2);
    p.disc(24, 16, 4, '#9a9aa8');
    p.disc(23, 15, 2, '#d6dde6');
  },
  javelin: (p) => {
    p.line(1, 16, 22, 16, '#8a5a34', 2);
    p.poly([[20, 13], [31, 16], [20, 19]], '#9fe6ff');
    p.line(21, 16, 29, 16, '#ffffff', 1);
    p.poly([[1, 14], [5, 16], [1, 18]], '#d8443a');
  },
  note: (p) => {
    p.ell(11, 23, 5, 4, '#f2c64a');
    p.line(15, 23, 15, 6, '#f2c64a', 2);
    p.poly([[15, 6], [24, 10], [24, 14], [15, 10]], '#f2c64a');
    p.disc(10, 22, 1.5, '#fff3b0');
  },
  axe: (p) => {
    p.line(4, 26, 22, 8, '#8a5a34', 2);
    p.poly([[17, 6], [27, 4], [29, 14], [21, 14]], '#b9c3d2');
    p.line(27, 5, 29, 13, '#ffffff', 1);
    p.ell(9, 21, 2, 2, '#d8443a');
  },
  arrow: (p) => {
    p.line(3, 16, 25, 16, '#8a5a34', 1.6);
    p.poly([[23, 12], [31, 16], [23, 20]], '#b9c3d2');
    p.poly([[2, 12], [8, 16], [2, 20], [5, 16]], '#f4f6fb');
  },
};

const LOOK: Record<Missile, Partial<MissileLook>> = {
  foxfire: { glow: '#7fc4ff', trail: '#7fc4ff', wobble: 0.06 },
  firebolt: { glow: '#ff8a2a', trail: '#ff6a14', size: 0.75 },
  flameBarb: { glow: '#ff8a2a', trail: '#ff6a14' },
  phoenix: { glow: '#ff8a2a', trail: '#ffb43a', size: 0.8 },
  sonic: { glow: '#9fe0ff', trail: null, size: 0.7 },
  feather: { glow: null, trail: '#ffffff' },
  stormBarb: { glow: '#ffe46a', trail: '#ffe46a', wobble: 0.04 },
  windBlade: { glow: '#bfeeff', trail: '#bfeeff', size: 0.75 },
  stingers: { glow: null, trail: '#ffe46a' },
  twister: { orient: false, spin: 0, wobble: 0.1, glow: '#cfe6f5', trail: '#ffffff', size: 0.7 },
  boulder: { orient: false, spin: 0.012, glow: null, trail: null, size: 0.6 },
  cannonball: { glow: null, trail: '#d6dde6', size: 0.55 },
  crystal: { glow: '#b98cff', trail: '#b98cff' },
  bubble: { orient: false, wobble: 0.08, glow: '#9fe6ff', trail: null, size: 0.5 },
  waterLance: { glow: '#63c1f2', trail: '#63c1f2', size: 0.8 },
  iceTusk: { glow: '#bfeeff', trail: '#e8fbff', size: 0.85 },
  tideOrb: { orient: false, spin: 0.008, glow: '#63c1f2', trail: '#63c1f2', size: 0.6 },
  lightFeather: { glow: '#fff3b0', trail: '#fff3b0', wobble: 0.08 },
  petal: { orient: false, spin: 0.01, wobble: 0.08, glow: '#ffb0cc', trail: null, size: 0.45 },
  droplet: { glow: '#5fe0c8', trail: '#5fe0c8', size: 0.5 },
  bullet: { glow: '#ffe46a', trail: null, size: 0.45 },
  javelin: { glow: null, trail: '#ffffff', size: 0.85 },
  note: { orient: false, wobble: 0.12, glow: '#fff3b0', trail: '#fff3b0', size: 0.5 },
  axe: { orient: false, spin: 0.025, glow: null, trail: null, size: 0.55 },
  arrow: { glow: null, trail: null, size: 0.7 },
};

const texCache = new Map<Missile, THREE.Texture>();

export function missileTexture(m: Missile): THREE.Texture {
  let t = texCache.get(m);
  if (!t) {
    const p = new Painter();
    DRAW[m](p);
    p.outline();
    t = p.texture();
    texCache.set(m, t);
  }
  return t;
}

export function missileLook(m: Missile): MissileLook {
  const look = { orient: true, spin: 0, wobble: 0, size: 0.6, glow: null, trail: null, ...LOOK[m] };
  // the sizes above are relative; at board scale they read best a third larger
  return { ...look, size: look.size * 1.3 };
}
