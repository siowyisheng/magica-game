// The World Map's picture: a small pixel-art continent (320×180, shown scaled up) that
// follows the road through the five regions, each with its own ground and landmarks.

/** Where each Battle sits on the World Map (pixels of the 320×180 picture), in order. */
export const SPOTS: [number, number][] = [
  // the Greenmeads (south-west)
  [26, 146], [44, 132], [34, 112], [56, 100], [76, 112], [92, 130],
  // the Sunken Marsh (south)
  [112, 144], [130, 154], [146, 140], [162, 152], [178, 138], [184, 118],
  // the Glass Desert (the middle)
  [168, 100], [148, 90], [130, 74], [146, 56], [168, 64], [188, 80],
  // the Frostpeaks (north-east)
  [206, 66], [214, 46], [232, 34], [254, 42], [246, 62], [264, 76],
  // the Ember Citadel (east)
  [282, 92], [268, 108], [284, 122], [300, 112], [292, 140], [304, 158],
];

export const ART_W = 320;
export const ART_H = 180;

const REGION_GROUND: [string, string][] = [
  ['#5f9e3a', '#4f8a31'],
  ['#4a6d43', '#3d5c3a'],
  ['#d9b25a', '#c99f4a'],
  ['#dfe8f0', '#c7d3df'],
  ['#5a3530', '#4a2a28'],
];

function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Smooth value noise in [0, 1]. */
function noise(seed: number) {
  const r = rng(seed);
  const g = Array.from({ length: 41 * 24 }, () => r());
  const at = (x: number, y: number) => g[(y % 24) * 41 + (x % 41)];
  return (x: number, y: number, scale: number) => {
    const fx = x / scale;
    const fy = y / scale;
    const x0 = Math.floor(fx);
    const y0 = Math.floor(fy);
    const tx = fx - x0;
    const ty = fy - y0;
    const sx = tx * tx * (3 - 2 * tx);
    const sy = ty * ty * (3 - 2 * ty);
    const a = at(x0, y0) + (at(x0 + 1, y0) - at(x0, y0)) * sx;
    const b = at(x0, y0 + 1) + (at(x0 + 1, y0 + 1) - at(x0, y0 + 1)) * sx;
    return a + (b - a) * sy;
  };
}

function segDist(px: number, py: number, [ax, ay]: [number, number], [bx, by]: [number, number]) {
  const dx = bx - ax;
  const dy = by - ay;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(px - ax - t * dx, py - ay - t * dy);
}

/** Paint the continent into a 320×180 canvas. */
export function drawWorld(cv: HTMLCanvasElement) {
  cv.width = ART_W;
  cv.height = ART_H;
  const ctx = cv.getContext('2d')!;
  const img = ctx.createImageData(ART_W, ART_H);
  const n = noise(11);
  const n2 = noise(23);
  const put = (x: number, y: number, hex: string) => {
    if (x < 0 || y < 0 || x >= ART_W || y >= ART_H) return;
    const i = (y * ART_W + x) * 4;
    img.data[i] = parseInt(hex.slice(1, 3), 16);
    img.data[i + 1] = parseInt(hex.slice(3, 5), 16);
    img.data[i + 2] = parseInt(hex.slice(5, 7), 16);
    img.data[i + 3] = 255;
  };
  const region = new Int8Array(ART_W * ART_H).fill(-1);
  for (let y = 0; y < ART_H; y++)
    for (let x = 0; x < ART_W; x++) {
      // land lies along the road, with a ragged coast
      let d = Infinity;
      let near = 0;
      for (let i = 0; i < SPOTS.length - 1; i++) {
        const di = segDist(x, y, SPOTS[i], SPOTS[i + 1]);
        if (di < d) {
          d = di;
          near = i;
        }
      }
      const coast = 24 + 16 * n(x, y, 18) + 6 * n2(x, y, 5);
      if (d < coast) {
        // the region of the nearest spot, its border wobbling
        let best = Infinity;
        let r = 0;
        for (let i = 0; i < SPOTS.length; i++) {
          const dd = Math.hypot(x - SPOTS[i][0], y - SPOTS[i][1]) + 10 * n2(x + i * 7, y, 9);
          if (dd < best) {
            best = dd;
            r = Math.floor(i / 6);
          }
        }
        void near;
        region[y * ART_W + x] = r;
        const [a, b] = REGION_GROUND[r];
        put(x, y, n2(x, y, 3) > 0.55 || (x + y) % 7 === 0 ? b : a);
        // a pale shore
        if (d > coast - 2) put(x, y, r === 4 ? '#2a1a19' : '#e6d9a8');
      } else {
        const deep = d > coast + 10;
        put(x, y, (x * 3 + y * 5) % 11 === 0 && !deep ? '#2f5f8f' : deep ? '#1b3354' : '#224472');
      }
    }
  ctx.putImageData(img, 0, 0);
  // landmarks, on their own region's ground, away from the road
  const r = rng(5);
  const free = (x: number, y: number, want: number) => {
    if (region[y * ART_W + x] !== want) return false;
    for (let i = 0; i < SPOTS.length - 1; i++) if (segDist(x, y, SPOTS[i], SPOTS[i + 1]) < 7) return false;
    return true;
  };
  const px = (x: number, y: number, c: string, w = 1, h = 1) => {
    ctx.fillStyle = c;
    ctx.fillRect(x, y, w, h);
  };
  const stamp: Record<number, (x: number, y: number) => void> = {
    // trees
    0: (x, y) => {
      px(x - 1, y - 3, '#2f6b24', 3, 3);
      px(x, y - 4, '#3d8a2e');
      px(x, y, '#5a3a1e');
    },
    // reeds and pools
    1: (x, y) => {
      if (r() < 0.4) {
        px(x - 2, y - 1, '#2f5f8f', 5, 2);
        px(x - 1, y - 1, '#4a86b8', 2, 1);
      } else {
        px(x, y - 3, '#6f8f3a', 1, 3);
        px(x + 2, y - 2, '#6f8f3a', 1, 2);
        px(x - 1, y - 2, '#8aa84a', 1, 2);
      }
    },
    // dunes and cacti
    2: (x, y) => {
      if (r() < 0.3) {
        px(x, y - 4, '#4f8a31', 1, 4);
        px(x - 1, y - 3, '#4f8a31');
        px(x + 1, y - 2, '#4f8a31');
      } else {
        px(x - 2, y, '#b98d3f', 5, 1);
        px(x - 1, y - 1, '#e8c776', 3, 1);
      }
    },
    // mountains with snowy caps
    3: (x, y) => {
      for (let i = 0; i < 5; i++) px(x - i, y - 5 + i, i < 2 ? '#ffffff' : '#8d9aab', 2 * i + 1, 1);
    },
    // lava cracks and ash cones
    4: (x, y) => {
      if (r() < 0.5) {
        px(x - 1, y, '#e5532d', 3, 1);
        px(x + 1, y - 1, '#ffb347');
      } else {
        for (let i = 0; i < 3; i++) px(x - i, y - 3 + i, '#2a1a19', 2 * i + 1, 1);
        px(x, y - 3, '#e5532d');
      }
    },
  };
  for (let k = 0; k < 900; k++) {
    const x = Math.floor(r() * ART_W);
    const y = Math.floor(r() * ART_H);
    const want = region[y * ART_W + x];
    if (want < 0 || !free(x, y, want) || r() < 0.35) continue;
    stamp[want](x, y);
  }
  // the region rulers' seats
  const seat = (i: number, c1: string, c2: string) => {
    const [x, y] = SPOTS[i];
    px(x - 5, y - 9, c1, 11, 6);
    px(x - 5, y - 11, c1, 2, 2);
    px(x - 1, y - 11, c1, 3, 2);
    px(x + 4, y - 11, c1, 2, 2);
    px(x - 1, y - 7, c2, 3, 4);
  };
  seat(5, '#9aa3b5', '#3a3f4f');
  seat(11, '#6f7f6a', '#26302a');
  seat(17, '#e8c776', '#7a5a2a');
  seat(23, '#ffffff', '#6b7c93');
  seat(29, '#2a1a19', '#e5532d');
}
