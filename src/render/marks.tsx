// Impact marks: what a blow leaves on its target as it lands (claw streaks, jaws, a
// starburst, flames, frost shards...), one per attacker kind (see attackStyles.ts).
// A mark pops in at the impact, then follows through: it swells, drifts and fades while
// bits (embers, droplets, petals, debris) fly off. Marks live in their own layer, on
// their own clock, so they outlast the animation that started them.

import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import type { Element } from '../rules/types';
import { ELEMENT_COLORS } from './sprites';
import type { Mark } from './attackStyles';

const N = 64;

/** Draws a mark, white or in its own colours, on a 64×64 canvas centred at 32,32. */
const DRAW: Record<Mark, (c: CanvasRenderingContext2D) => void> = {
  impact: (c) => star(c, 8, 28, 10, '#ffffff'),
  claw: (c) => {
    for (const k of [-1, 0, 1]) slashStroke(c, 10 + k * 3, 14 - k * 9, 54 + k * 3, 48 - k * 9, 5, '#ffffff');
  },
  bite: (c) => {
    // two rows of fangs closing
    c.fillStyle = '#ffffff';
    for (const [y, dir] of [[18, 1], [46, -1]] as [number, number][])
      for (let i = 0; i < 5; i++) {
        const x = 12 + i * 10;
        c.beginPath();
        c.moveTo(x - 4, y);
        c.lineTo(x + 4, y);
        c.lineTo(x, y + dir * 13);
        c.fill();
      }
    c.fillRect(8, 15, 48, 3);
    c.fillRect(8, 46, 48, 3);
  },
  crush: (c) => {
    // a jagged starburst with a few chips knocked off it
    star(c, 9, 30, 9, '#ffffff');
    for (const [x, y] of [[8, 10], [56, 14], [54, 54], [10, 52]]) c.fillRect(x - 2, y - 2, 5, 5);
  },
  pierce: (c) => {
    c.fillStyle = '#ffffff';
    c.beginPath();
    c.moveTo(2, 30);
    c.lineTo(62, 32);
    c.lineTo(2, 34);
    c.fill();
    star(c, 6, 14, 5, '#ffffff', 50, 32);
  },
  sting: (c) => star(c, 4, 26, 4, '#ffffff'),
  slash: (c) => {
    // a crescent cut
    c.fillStyle = '#ffffff';
    c.beginPath();
    c.arc(18, 46, 40, -Math.PI * 0.48, -Math.PI * 0.02);
    c.arc(12, 52, 36, -Math.PI * 0.02, -Math.PI * 0.48, true);
    c.fill();
  },
  shock: (c) => {
    for (const [w, col] of [[6, '#ffe46a'], [2, '#ffffff']] as [number, string][]) {
      c.strokeStyle = col;
      c.lineWidth = w;
      c.lineJoin = 'miter';
      for (const a of [0.3, 2.4, 4.4]) {
        c.beginPath();
        c.moveTo(32, 32);
        let x = 32;
        let y = 32;
        for (let i = 1; i <= 3; i++) {
          x = 32 + Math.cos(a + (i % 2 ? 0.4 : -0.3)) * i * 9;
          y = 32 + Math.sin(a + (i % 2 ? 0.4 : -0.3)) * i * 9;
          c.lineTo(x, y);
        }
        c.stroke();
      }
    }
  },
  splash: (c) => {
    c.fillStyle = '#63c1f2';
    for (let i = 0; i < 9; i++) {
      const a = -Math.PI * 0.95 + (i / 8) * Math.PI * 0.9;
      c.beginPath();
      c.ellipse(32 + Math.cos(a) * 18, 40 + Math.sin(a) * 18, 7, 3, a, 0, Math.PI * 2);
      c.fill();
    }
    c.fillStyle = '#e8fbff';
    c.beginPath();
    c.ellipse(32, 42, 16, 6, 0, 0, Math.PI * 2);
    c.fill();
  },
  burn: (c) => {
    for (const [s, col] of [[1, '#ff6a14'], [0.7, '#ffc23a'], [0.4, '#fff6c8']] as [number, string][]) {
      c.fillStyle = col;
      for (const [x, h] of [[20, 26], [32, 34], [44, 24]]) {
        c.beginPath();
        c.moveTo(x - 9 * s, 54);
        c.quadraticCurveTo(x - 10 * s, 54 - h * s * 0.6, x, 54 - h * s);
        c.quadraticCurveTo(x + 10 * s, 54 - h * s * 0.6, x + 9 * s, 54);
        c.fill();
      }
    }
  },
  frost: (c) => {
    for (const [w, col] of [[5, '#9fe6ff'], [2, '#ffffff']] as [number, string][]) {
      c.strokeStyle = col;
      c.lineWidth = w;
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const ex = 32 + Math.cos(a) * 26;
        const ey = 32 + Math.sin(a) * 26;
        c.beginPath();
        c.moveTo(32, 32);
        c.lineTo(ex, ey);
        // little branches
        for (const k of [0.55, 0.78]) {
          const bx = 32 + Math.cos(a) * 26 * k;
          const by = 32 + Math.sin(a) * 26 * k;
          for (const s of [-1, 1]) {
            c.moveTo(bx, by);
            c.lineTo(bx + Math.cos(a + s * 0.8) * 7, by + Math.sin(a + s * 0.8) * 7);
          }
        }
        c.stroke();
      }
    }
  },
  quake: (c) => {
    c.strokeStyle = '#ffffff';
    c.lineWidth = 4;
    for (const a of [0.2, 1.4, 2.6, 3.7, 5.0]) {
      c.beginPath();
      c.moveTo(32, 32);
      let x = 32;
      let y = 32;
      for (let i = 1; i <= 3; i++) {
        x += Math.cos(a + (i % 2 ? 0.35 : -0.35)) * 10;
        y += Math.sin(a + (i % 2 ? 0.35 : -0.35)) * 10;
        c.lineTo(x, y);
      }
      c.stroke();
    }
  },
  petal: (c) => {
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      c.fillStyle = i % 2 ? '#ff6fa0' : '#ffb0cc';
      c.beginPath();
      c.ellipse(32 + Math.cos(a) * 18, 32 + Math.sin(a) * 18, 7, 4, a, 0, Math.PI * 2);
      c.fill();
    }
  },
  holy: (c) => {
    c.fillStyle = '#fff3b0';
    c.fillRect(28, 4, 8, 56);
    c.fillRect(10, 20, 44, 8);
    star(c, 8, 22, 8, '#ffffff', 32, 24);
  },
};

function star(c: CanvasRenderingContext2D, points: number, outer: number, inner: number, col: string, cx = 32, cy = 32) {
  c.fillStyle = col;
  c.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const a = (i / (points * 2)) * Math.PI * 2 - Math.PI / 2;
    const r = i % 2 ? inner : outer;
    c.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
  }
  c.fill();
}

/** A blade stroke: thin at both ends, widest in the middle. */
function slashStroke(c: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number, w: number, col: string) {
  const nx = -(y1 - y0);
  const ny = x1 - x0;
  const l = Math.hypot(nx, ny);
  const mx = (x0 + x1) / 2 + (nx / l) * w;
  const my = (y0 + y1) / 2 + (ny / l) * w;
  c.fillStyle = col;
  c.beginPath();
  c.moveTo(x0, y0);
  c.quadraticCurveTo(mx + (nx / l) * w, my + (ny / l) * w, x1, y1);
  c.quadraticCurveTo(mx - (nx / l) * w, my - (ny / l) * w, x0, y0);
  c.fill();
}

const texCache = new Map<string, THREE.Texture>();
/**
 * A mark's picture: the shape, white or in its own colours, ringed by a rim in the
 * attacker's Element colour (dark for marks drawn in their own colours), so it reads on
 * light and dark ground alike.
 */
function markTexture(m: Mark, element: Element | null): THREE.Texture {
  const tint = LOOK[m].tint;
  const key = `${m}:${tint ? element : ''}`;
  let t = texCache.get(key);
  if (!t) {
    const shape = document.createElement('canvas');
    shape.width = shape.height = N;
    DRAW[m](shape.getContext('2d')!);
    // the rim: the shape's silhouette, recoloured, stamped around it
    const rim = document.createElement('canvas');
    rim.width = rim.height = N;
    const rc = rim.getContext('2d')!;
    rc.drawImage(shape, 0, 0);
    rc.globalCompositeOperation = 'source-in';
    rc.fillStyle = tint && element ? ELEMENT_COLORS[element] : '#2a1e30';
    rc.fillRect(0, 0, N, N);
    const cv = document.createElement('canvas');
    cv.width = cv.height = N;
    const c = cv.getContext('2d')!;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      c.drawImage(rim, Math.round(Math.cos(a) * 2.5), Math.round(Math.sin(a) * 2.5));
    }
    c.drawImage(shape, 0, 0);
    t = new THREE.CanvasTexture(cv);
    t.colorSpace = THREE.SRGBColorSpace;
    texCache.set(key, t);
  }
  return t;
}

/** A small square bit (an ember, a droplet, a chip of stone). */
const bitTex = (() => {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 8;
  const c = cv.getContext('2d')!;
  c.fillStyle = '#ffffff';
  c.fillRect(1, 1, 6, 6);
  const t = new THREE.CanvasTexture(cv);
  t.magFilter = THREE.NearestFilter;
  return t;
})();

interface MarkLook {
  /** White, rimmed in the attacker's Element colour; else drawn in its own colours with a dark rim. */
  tint: boolean;
  size: number;
  /** Bits thrown off: their colour (null: none), and whether they fall or float up. */
  bits: string | null;
  rise: boolean;
  /** Spins as it fades; grows a lot (a shockwave) or a little. */
  spin: number;
  swell: number;
  /** Shown low, at the feet (quake). */
  low?: boolean;
}

const LOOK: Record<Mark, MarkLook> = {
  impact: { tint: true, size: 0.8, bits: null, rise: false, spin: 0, swell: 0.3 },
  claw: { tint: true, size: 0.9, bits: null, rise: false, spin: 0, swell: 0.1 },
  bite: { tint: true, size: 0.8, bits: '#ff6060', rise: false, spin: 0, swell: 0.05 },
  crush: { tint: true, size: 1.0, bits: '#8e8780', rise: false, spin: 0, swell: 0.4 },
  pierce: { tint: true, size: 0.9, bits: null, rise: false, spin: 0, swell: 0.15 },
  sting: { tint: true, size: 0.6, bits: null, rise: false, spin: 0.004, swell: 0.3 },
  slash: { tint: true, size: 0.9, bits: null, rise: false, spin: 0, swell: 0.1 },
  shock: { tint: false, size: 0.9, bits: '#ffe46a', rise: false, spin: 0.002, swell: 0.25 },
  splash: { tint: false, size: 0.9, bits: '#63c1f2', rise: false, spin: 0, swell: 0.2 },
  burn: { tint: false, size: 0.85, bits: '#ffb43a', rise: true, spin: 0, swell: 0.15 },
  frost: { tint: false, size: 0.85, bits: '#bfeeff', rise: false, spin: 0.003, swell: 0.2 },
  quake: { tint: true, size: 1.3, bits: '#8e8780', rise: false, spin: 0, swell: 0.3, low: true },
  petal: { tint: false, size: 0.8, bits: '#ff8fb8', rise: true, spin: 0.004, swell: 0.4 },
  holy: { tint: false, size: 0.9, bits: '#fff3b0', rise: true, spin: 0, swell: 0.15 },
};

const LIFE_MS = 460;
const BITS = 6;
const POOL = 16;

interface Live {
  mark: Mark;
  at: THREE.Vector3;
  element: Element | null;
  born: number;
  /** A random tilt, so repeated marks don't look stamped. */
  tilt: number;
  /** Bit directions. */
  dirs: [number, number][];
}

const live: Live[] = [];

/** Starts a mark at a world position (the middle of the target's body). */
export function spawnMark(mark: Mark, at: THREE.Vector3, element: Element | null) {
  live.push({
    mark,
    at: at.clone(),
    element,
    born: performance.now(),
    tilt: (Math.random() - 0.5) * (mark === 'claw' || mark === 'slash' ? 0.9 : 0.5),
    dirs: Array.from({ length: BITS }, (_, i) => {
      const a = (i / BITS) * Math.PI * 2 + Math.random() * 0.6;
      return [Math.cos(a), Math.sin(a)];
    }),
  });
  if (live.length > POOL) live.shift();
}

const ease = (p: number) => 1 - (1 - p) * (1 - p);

/** The layer drawing every live mark. Mount once, in the scene. */
export function MarkLayer() {
  const mains = useRef<(THREE.Sprite | null)[]>([]);
  const bits = useRef<(THREE.Sprite | null)[]>([]);
  const mainMats = useMemo(
    () => Array.from({ length: POOL }, () => new THREE.SpriteMaterial({ transparent: true, depthTest: false, depthWrite: false, opacity: 0 })),
    [],
  );
  const bitMats = useMemo(
    () => Array.from({ length: POOL * BITS }, () => new THREE.SpriteMaterial({ map: bitTex, transparent: true, depthTest: false, depthWrite: false, opacity: 0 })),
    [],
  );
  useFrame(() => {
    const now = performance.now();
    while (live.length && now - live[0].born > LIFE_MS) live.shift();
    for (let i = 0; i < POOL; i++) {
      const m = live[i];
      const sp = mains.current[i];
      if (!sp) continue;
      sp.visible = !!m;
      for (let k = 0; k < BITS; k++) {
        const b = bits.current[i * BITS + k];
        if (b) b.visible = !!m && !!LOOK[m.mark].bits;
      }
      if (!m) continue;
      const look = LOOK[m.mark];
      const p = Math.min(1, (now - m.born) / LIFE_MS);
      const mat = mainMats[i];
      const tex = markTexture(m.mark, m.element);
      if (mat.map !== tex) {
        mat.map = tex;
        mat.needsUpdate = true;
      }
      // impact: snap in over-size; follow-through: settle, swell and fade
      const pop = p < 0.12 ? 0.4 + 0.8 * (p / 0.12) : 1.2 - 0.2 * ease((p - 0.12) / 0.88) + look.swell * ease((p - 0.12) / 0.88);
      const s = look.size * pop;
      sp.scale.set(s, s, 1);
      sp.position.copy(m.at);
      if (look.low) sp.position.y -= 0.45;
      if (look.rise) sp.position.y += 0.25 * p;
      mat.rotation = m.tilt + look.spin * (now - m.born);
      mat.opacity = p < 0.6 ? 1 : 1 - (p - 0.6) / 0.4;
      if (!look.bits) continue;
      for (let k = 0; k < BITS; k++) {
        const b = bits.current[i * BITS + k];
        if (!b) continue;
        const bm = bitMats[i * BITS + k];
        const [dx, dy] = m.dirs[k];
        const d = 0.55 * ease(p);
        b.position.copy(m.at);
        b.position.x += dx * d;
        b.position.z += dx * d * 0.3;
        b.position.y += dy * d * 0.6 + (look.rise ? 0.35 * p : -0.5 * p * p);
        const bs = 0.09 * (1 - 0.5 * p);
        b.scale.set(bs, bs, 1);
        bm.color.set(look.bits);
        bm.opacity = 1 - p;
      }
    }
  });
  return (
    <>
      {mainMats.map((mat, i) => (
        <sprite key={`m${i}`} ref={(el) => (mains.current[i] = el)} material={mat} visible={false} renderOrder={22} raycast={() => null} />
      ))}
      {bitMats.map((mat, i) => (
        <sprite key={`b${i}`} ref={(el) => (bits.current[i] = el)} material={mat} visible={false} renderOrder={22} raycast={() => null} />
      ))}
    </>
  );
}
