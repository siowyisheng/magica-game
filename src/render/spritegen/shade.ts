// Cel shading for rasterized sprite models: three flat tones per material
// (hue-shifted shadows and lights, anime style), specular glints on glossy
// materials, flat-bright emissive materials, ink outlines (silhouette and
// between overlapping parts) and face decals.

import type { GBuffer, ScreenDecal } from './render';

// ---------- colour helpers (no DOM, no three) ----------

type RGB = [number, number, number];
type HSL = [number, number, number];

export function hexToRgb(hex: string): RGB {
  const h = hex.replace('#', '');
  const v = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
}

function rgbToHsl([r, g, b]: RGB): HSL {
  r /= 255;
  g /= 255;
  b /= 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  h *= 60;
  return [h, s, l];
}

function hslToRgb([h, s, l]: HSL): RGB {
  h = ((h % 360) + 360) % 360;
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return [Math.round((r + m) * 255), Math.round((g + m) * 255), Math.round((b + m) * 255)];
}

export const hsl = (h: number, s: number, l: number): string => {
  const [r, g, b] = hslToRgb([h, Math.max(0, Math.min(1, s)), Math.max(0, Math.min(1, l))]);
  return '#' + [r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('');
};

/** Move hue `h` toward `target` by up to `amt` degrees. */
function hueToward(h: number, target: number, amt: number): number {
  let d = ((target - h + 540) % 360) - 180;
  if (Math.abs(d) < amt) return target;
  return h + Math.sign(d) * amt;
}

export interface Ramp {
  ink: RGB;
  /** Ink for lines between parts, inside the silhouette. */
  line: RGB;
  /** Core shadow, on the side turned fully away from the light. */
  deep: RGB;
  shadow: RGB;
  base: RGB;
  light: RGB;
  hi: RGB;
  emissive: boolean;
  glossy: boolean;
}

/**
 * Tone ramp for a base colour: shadows cooler, lights warmer. The steps are gentle
 * (shadow ≈ 80% lightness, light a quarter of the way to white) so a sprite reads as
 * one balanced shape rather than a patchwork of harsh darks and glares.
 */
export function makeRamp(hex: string, emissive = false, glossy = false): Ramp {
  const [h, s, l] = rgbToHsl(hexToRgb(hex));
  const mix = (a: RGB, b: RGB, t: number): RGB => [0, 1, 2].map((i) => Math.round(a[i] + (b[i] - a[i]) * t)) as RGB;
  if (emissive) {
    const ink = hslToRgb([hueToward(h, 0, 20), Math.min(1, s + 0.05), l * 0.55]);
    const shadow = hslToRgb([hueToward(h, 0, 10), Math.min(1, s + 0.05), l * 0.86]);
    return {
      ink,
      line: shadow,
      deep: shadow,
      shadow,
      base: hexToRgb(hex),
      light: hslToRgb([hueToward(h, 55, 14), s, Math.min(0.9, l + (1 - l) * 0.35)]),
      hi: hslToRgb([hueToward(h, 55, 20), s * 0.7, Math.min(0.95, l + (1 - l) * 0.65)]),
      emissive,
      glossy,
    };
  }
  const grey = s < 0.08;
  const ink = hslToRgb([hueToward(h, 265, 22), grey ? 0.16 : Math.min(0.5, s * 0.6 + 0.08), Math.min(0.24, l * 0.42)]);
  const shadow = hslToRgb([grey ? h : hueToward(h, 255, 9), grey ? s + 0.03 : Math.min(1, s * 0.98 + 0.03), l * 0.8]);
  return {
    ink,
    // lines inside the figure are softer than its outline
    line: mix(ink, shadow, 0.45),
    deep: hslToRgb([grey ? h : hueToward(h, 255, 16), grey ? s + 0.04 : Math.min(1, s * 1.02 + 0.05), l * 0.64]),
    shadow,
    base: hexToRgb(hex),
    light: hslToRgb([grey ? h : hueToward(h, 55, 6), s * 0.95, Math.min(0.92, l + (1 - l) * 0.24)]),
    hi: hslToRgb([grey ? h : hueToward(h, 55, 9), s * 0.7, Math.min(0.95, l + (1 - l) * 0.55)]),
    emissive,
    glossy,
  };
}

/** Resolves a material key to a ramp. */
export type Palette = (mat: string) => Ramp;

const LIGHT = (() => {
  const v = [-0.5, 0.72, 0.48];
  const l = Math.hypot(...v);
  return v.map((x) => x / l) as [number, number, number];
})();
const HALF = (() => {
  const v = [LIGHT[0], LIGHT[1], LIGHT[2] + 1];
  const l = Math.hypot(...v);
  return v.map((x) => x / l) as [number, number, number];
})();

const INK: RGB = [27, 20, 38];
const WHITE: RGB = [255, 255, 255];

export interface ShadeOpts {
  blink: boolean;
  /** Pixels per model unit (picks decal size). */
  px: number;
  /** Depth step (model units) that draws an ink line between parts. */
  lineDepth?: number;
}

export function shade(gb: GBuffer, palette: Palette, o: ShadeOpts): Uint8ClampedArray {
  const { w, h } = gb;
  const out = new Uint8ClampedArray(w * h * 4);
  const ramps = gb.mats.map((m) => palette(m));
  const put = (x: number, y: number, c: RGB, a = 255) => {
    if (x < 0 || y < 0 || x >= w || y >= h) return;
    const k = (y * w + x) * 4;
    out[k] = c[0];
    out[k + 1] = c[1];
    out[k + 2] = c[2];
    out[k + 3] = a;
  };
  const filled = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && gb.mat[y * w + x] >= 0;

  // tones
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const m = gb.mat[i];
      if (m < 0) continue;
      const r = ramps[m];
      const n = [gb.nx[i], gb.ny[i], gb.nz[i]];
      let c: RGB;
      if (r.emissive) {
        // flat parts (polygons) glow evenly; round ones are hottest at the core
        const flat = gb.flatPart ? gb.flatPart[i] === 1 : false;
        c = flat ? r.base : n[2] > 0.94 ? r.hi : n[2] > 0.78 ? r.light : n[2] > 0.4 ? r.base : r.shadow;
      } else {
        const d = n[0] * LIGHT[0] + n[1] * LIGHT[1] + n[2] * LIGHT[2];
        c = d > 0.7 ? r.light : d > 0.1 ? r.base : d > -0.4 ? r.shadow : r.deep;
        if (r.glossy) {
          const sp = n[0] * HALF[0] + n[1] * HALF[1] + n[2] * HALF[2];
          if (sp > 0.965) c = r.hi;
        }
      }
      put(x, y, c);
    }

  // ink lines between overlapping parts: drawn on the far side of the edge,
  // in the ink of the nearer part
  const lineDepth = o.lineDepth ?? 0.045;
  const lines: [number, number, RGB][] = [];
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (gb.mat[i] < 0) continue;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const qx = x + dx;
        const qy = y + dy;
        if (!filled(qx, qy)) continue;
        const q = qy * w + qx;
        const jump = gb.depth[i] - gb.depth[q];
        const differs = gb.group[i] !== gb.group[q];
        if ((differs && jump > lineDepth) || jump > lineDepth * 4) {
          lines.push([qx, qy, ramps[gb.mat[i]].line]);
        }
      }
    }
  for (const [x, y, c] of lines) put(x, y, c);

  // silhouette ink, outside the shape: as thick as one pixel of the base resolution
  // (a sprite drawn at twice the detail gets a 2px outline, so its weight holds)
  const ds = decalScale(o.px);
  const inked = new Uint8Array(w * h);
  const sil: [number, number, RGB][] = [];
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      if (filled(x, y)) continue;
      let best = -1;
      let bestDepth = -Infinity;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        if (!filled(x + dx, y + dy)) continue;
        const q = (y + dy) * w + x + dx;
        if (gb.depth[q] > bestDepth) {
          bestDepth = gb.depth[q];
          best = q;
        }
      }
      if (best >= 0) {
        const r = ramps[gb.mat[best]];
        sil.push([x, y, r.emissive ? r.shadow : r.ink]);
      }
    }
  for (const [x, y, c] of sil) {
    put(x, y, c);
    inked[y * w + x] = 1;
  }
  for (let t = 1; t < ds; t++) {
    const more: [number, number, RGB][] = [];
    for (const [x, y, c] of sil)
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const qx = x + dx;
        const qy = y + dy;
        if (qx < 0 || qy < 0 || qx >= w || qy >= h || filled(qx, qy) || inked[qy * w + qx]) continue;
        inked[qy * w + qx] = 1;
        more.push([qx, qy, c]);
      }
    for (const [x, y, c] of more) put(x, y, c);
    sil.splice(0, sil.length, ...more);
  }

  // decals, drawn in blocks of ds×ds pixels at high resolution so faces keep their proportions
  const big = o.px / ds >= 52;
  const putBlock = (x: number, y: number, c: RGB, a?: number) => {
    for (let j = 0; j < ds; j++) for (let i = 0; i < ds; i++) put(x + i, y + j, c, a);
  };
  for (const d of gb.decals) {
    if (ds >= 2 && d.kind === 'eye') drawEyeHD(d, palette, o.blink, ds, put);
    else if (ds >= 2 && (d.kind === 'mouth' || d.kind === 'nose')) drawMouthHD(d, palette, ds, put);
    else if (d.kind === 'nose') continue;
    else drawDecal({ ...d, x: d.x / ds, y: d.y / ds }, palette, o.blink, big, (x, y, c, a) => putBlock(x * ds, y * ds, c, a));
  }
  return out;
}

/** Pixels per base-resolution pixel: 1 up to about 68 px per model unit, then 2, 3… */
export function decalScale(px: number): number {
  return Math.max(1, Math.round(px / 72));
}

function drawDecal(d: ScreenDecal, palette: Palette, blink: boolean, big: boolean, put: (x: number, y: number, c: RGB, a?: number) => void) {
  const side = d.vn[2] < 0.5; // seen from the side: narrower
  if (d.kind === 'mouth') {
    put(Math.floor(d.x), Math.floor(d.y), INK);
    if (big && !side) put(Math.floor(d.x) + 1, Math.floor(d.y), INK);
    return;
  }
  if (d.kind === 'fang') {
    put(Math.floor(d.x), Math.floor(d.y), WHITE);
    return;
  }
  if (d.kind === 'blush') {
    put(Math.floor(d.x), Math.floor(d.y), [242, 150, 160]);
    return;
  }
  const iris = palette(d.color ?? 'iris');
  const style = d.style === 'glint' ? 'glow' : d.style === 'snake' ? 'slit' : (d.style ?? 'anime');
  // patterns: L lash/ink, I iris, D iris dark, H highlight, W light iris, . none
  let rows: string[];
  if (blink && style !== 'glow') {
    rows = style === 'anime' ? (big ? ['...', 'LLL'] : ['..', 'LL']) : style === 'dot' || style === 'slit' ? ['L'] : big ? ['LLL'] : ['LL'];
  } else {
    switch (style) {
      case 'anime':
        rows = big ? ['LLL', 'DHI', 'DIW', '.II'] : ['LL', 'IH', 'DI'];
        break;
      case 'beast':
        rows = big ? ['IHI', 'DIW'] : ['IH', 'DI'];
        break;
      case 'slit':
        rows = big ? ['WL', 'IL', 'IL'] : ['W', 'L'];
        break;
      case 'glow':
        rows = big ? ['HW', 'WI'] : blink ? ['I'] : ['H', 'W'];
        if (!big && !blink && !side) rows = ['HW'];
        break;
      case 'dot':
        rows = big ? ['LH', 'LL'] : ['L'];
        break;
    }
  }
  if (side) rows = rows.map((r) => (r.length > 1 ? r.slice(0, Math.max(1, r.length - 1)) : r));
  const wpx = rows[0].length;
  const x0 = Math.round(d.x - wpx / 2);
  const y0 = Math.round(d.y - rows.length / 2);
  rows.forEach((row, j) =>
    [...row].forEach((ch, i) => {
      const c: RGB | null =
        ch === 'L' ? INK : ch === 'I' ? iris.base : ch === 'D' ? iris.shadow : ch === 'H' ? WHITE : ch === 'W' ? iris.light : null;
      if (c) put(x0 + i, y0 + j, c);
    }),
  );
}

/**
 * Detailed eyes for high-resolution sprites, drawn pixel by pixel. Each pattern is
 * the eye on the right of the face as seen on screen (inner corner on the left) and is
 * mirrored for the other eye. Shapes carry the expression: fierce eyes slant down to
 * the nose, cute ones are round with two catch-lights.
 * Keys: L lid/lash ink, P pupil, D dark iris, I iris, W light iris, H highlight,
 * S sclera, . nothing.
 */
const EYES_HD: Record<string, string[]> = {
  // sharp, narrowed hero eyes: a heavy upper lash flicking out, a tall dark iris, little white
  // small hero eyes for people five heads tall: a lash line over a tall iris, no outline box
  anime: ['.LLLL', 'LHIPL', '.IIPW', '..WW.'],
  // a predator's glare: the lid slants down to the nose, the iris peers from under it
  beast: ['.....LLL', '..LLLLL.', 'LLIIHIL.', 'LIPPIWL.', '.LIIWL..', '..LL....'],
  slit: ['.....LL', '..LLLL.', 'LLWIPIL', '.LIIPWL', '..LLLL.'],
  // a burning slash set in a dark socket
  glow: ['......LL', '...LLLHL', '.LLWHHHL', 'LIWWWHL.', 'LIIWWL..', '.LLL....'],
  dot: ['.LLL.', 'LHHLL', 'LHLLL', 'LLLLL', '.LLL.'],
  glint: ['...LH', '.LHWW', 'LWWI.', '.LL..'],
  snake: ['.LLLL', 'LWIPL', '.IIPW', '..LL.'],
};
const BLINK_HD: Record<string, string[]> = {
  anime: ['........', '.LLLLLLL'],
  beast: ['.....LLL', 'LLLLLL..'],
  slit: ['.....LL', 'LLLLL..'],
  dot: ['LLLLL'],
  snake: ['.....', 'LLLLL'],
};

function drawEyeHD(d: ScreenDecal, palette: Palette, blink: boolean, ds: number, put: (x: number, y: number, c: RGB, a?: number) => void) {
  const iris = palette(d.color ?? 'iris');
  const style = d.style ?? 'anime';
  const glows = style === 'glow' || style === 'glint';
  let rows = blink && !glows ? BLINK_HD[style] : EYES_HD[style];
  // the eye on the left of the screen is the mirror image
  const mirror = d.vn[0] < -0.08;
  if (mirror) rows = rows.map((r) => [...r].reverse().join(''));
  // turned away: foreshortened, losing columns on the inner side
  const side = d.vn[2] < 0.5;
  if (side) rows = rows.map((r) => (mirror ? r.slice(0, r.length - 2) : r.slice(2)));
  const k = Math.max(1, Math.round(ds / 2));
  const wpx = rows[0].length * k;
  const x0 = Math.round(d.x - wpx / 2);
  const y0 = Math.round(d.y - (rows.length * k) / 2);
  const sclera: RGB = [246, 242, 236];
  // brows: one or two rows above the eye, slanted by the mood
  if (d.mood && !(glows && d.mood === 'calm')) {
    let b = BROWS[d.mood];
    if (mirror) b = b.map((r) => [...r].reverse().join(''));
    if (side) b = b.map((r) => (mirror ? r.slice(0, r.length - 2) : r.slice(2)));
    const bc = d.brow ? palette(d.brow).ink : INK;
    const gap = d.mood === 'surprised' ? 2 : 1;
    const bx0 = Math.round(d.x - (b[0].length * k) / 2);
    b.forEach((row, j) =>
      [...row].forEach((ch, i) => {
        if (ch !== 'L') return;
        for (let bb = 0; bb < k; bb++) for (let a = 0; a < k; a++) put(bx0 + i * k + a, y0 - (b.length - j + gap - 1) * k - k + bb, bc);
      }),
    );
  }
  rows.forEach((row, j) =>
    [...row].forEach((ch, i) => {
      const c: RGB | null =
        ch === 'L' ? INK : ch === 'P' ? [18, 14, 26] : ch === 'D' ? iris.shadow : ch === 'I' ? iris.base : ch === 'W' ? iris.light : ch === 'H' ? WHITE : ch === 'S' ? sclera : null;
      if (!c) return;
      for (let b = 0; b < k; b++) for (let a = 0; a < k; a++) put(x0 + i * k + a, y0 + j * k + b, c);
    }),
  );
}

/** Brows over the eye on the right of the screen (inner corner on the left). */
const BROWS: Record<string, string[]> = {
  calm: ['.LLLL'],
  // knitted down toward the nose
  fierce: ['...LL', 'LLL..'],
  smug: ['..LLL', 'LL...'],
  sad: ['LLL..', '...L.'],
  surprised: ['.LLL.', 'L...L'],
  happy: ['.LLL.', 'L...L'],
};

/** Mouths (and the nose) on high-resolution sprites. R: inside of the mouth. */
const MOUTHS_HD: Record<string, string[]> = {
  line: ['LLL'],
  smile: ['L...L', '.LLL.'],
  grin: ['LLLLL', 'LHHHL', '.LLL.'],
  smirk: ['....L', 'LLLL.'],
  frown: ['.LLL.', 'L...L'],
  shout: ['.LLL.', 'LRRRL', 'LRRRL', '.LLL.'],
  snarl: ['LLLLL', 'HRRRH', '.LLL.'],
};

function drawMouthHD(d: ScreenDecal, palette: Palette, ds: number, put: (x: number, y: number, c: RGB, a?: number) => void) {
  const k = Math.max(1, Math.round(ds / 2));
  if (d.kind === 'nose') {
    // a shadowed dot beside the nose bridge, on the side away from the light
    const c = palette('skin').shadow;
    const x = Math.round(d.x) + (d.vn[0] > 0.15 ? -k : 0);
    for (let b = 0; b < k * 2; b++) for (let a = 0; a < k; a++) put(x + a, Math.round(d.y) - k + b, c);
    return;
  }
  let rows = MOUTHS_HD[d.mstyle ?? 'line'];
  if (d.vn[0] < -0.08) rows = rows.map((r) => [...r].reverse().join(''));
  if (d.vn[2] < 0.5 && rows[0].length > 3) rows = rows.map((r) => r.slice(1, -1));
  const inner: RGB = [112, 36, 48];
  const x0 = Math.round(d.x - (rows[0].length * k) / 2);
  const y0 = Math.round(d.y - (rows.length * k) / 2);
  rows.forEach((row, j) =>
    [...row].forEach((ch, i) => {
      const c: RGB | null = ch === 'L' ? INK : ch === 'H' ? WHITE : ch === 'R' ? inner : null;
      if (!c) return;
      for (let b = 0; b < k; b++) for (let a = 0; a < k; a++) put(x0 + i * k + a, y0 + j * k + b, c);
    }),
  );
}
