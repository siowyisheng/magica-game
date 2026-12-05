import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import {
  previewEffects,
  type Hex,
  type MapHex,
  type MatchState,
  type Element,
  gradeOf,
  type SideId,
  type Unit,
  activeUnit,
  hexDistance,
  hexEq,
  hexKey,
  kindOf,
  mapHexAt,
  neighbor,
  surfaceHeight,
  alignmentBonus,
  surfaceOf,
  unitAt,
  unitReach,
} from '../rules';
import { actTargets, blockedShotView, hoverPlan, moveHighlights, summonDirToward, validSummonDirs, useGame } from '../store';
import { classColor, classIconName, iconPixels, type IconName } from '../ui/icons';
import { GRADE_FONT_FAMILY, GRADE_STYLE, GRADE_TILE, gradeFont } from '../ui/Grade';
import { FENCE_HEIGHT, cornerPosts, fenceGeometry, regionSegments, ribbonGeometry, type LineStyle } from './outlines';
import {
  ELEMENT_COLORS,
  SIDE_COLORS,
  facingForHeading,
  idleFrameAt,
  projectileTexture,
  spriteFeetOffset,
  spriteTopHeight,
  spriteWorldSize,
  unitFrameTexture,
  unitOutlineTexture,
  unitTexture,
} from './sprites';
import { CAPTURE_PEAK, FLIP_PEAK, FLY_LAND_MS, FLY_RISE_MS, KO_FADE_MS, SUMMON_PHASES, SUMMON_SHAKE_GRADE, animElapsed, fliesKind, moveDurationMs, type AnimStep } from '../anim';
import { Overlay } from '../ui/Overlay';
import { EMPOWER_COLOR, EmpowerFx, EntangleRoots, StatusAura, StoneHealFx } from './effects';
import { anchorPositions, anchorSources } from './anchors';
import { STEP, columnGeo, hexToWorld, HeightEdges, ObstacleView, PitTile, ThemedTile, Water, worldToHex } from './Terrain';
import { themeOf, type Theme } from './themes';
import { attackStyle, lungePose } from './attackStyles';
import { missileLook, missileTexture } from './missiles';
import { MarkLayer, spawnMark } from './marks';
import { focusHexes, useTutorial } from '../tutorial/tutorial';

export { STEP, hexToWorld };

function topY(match: MatchState, h: Hex): number {
  const mh = mapHexAt(match.map, h);
  if (!mh) return 0;
  return surfaceHeight(mh, match.waterLevel) * STEP;
}

// ---------- camera controls: wheel zoom, right-drag pan, right-click cancel ----------

export function CameraControls({ onRightClick }: { onRightClick?: () => void } = {}) {
  const { camera, gl } = useThree();
  const gameRightClick = useGame((s) => s.rightClick);
  const rightClick = onRightClick ?? gameRightClick;
  useEffect(() => {
    const el = gl.domElement;
    const cam = camera as THREE.OrthographicCamera;
    let down: { x: number; y: number } | null = null;
    let panning = false;
    let last = { x: 0, y: 0 };
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      cam.zoom = THREE.MathUtils.clamp(cam.zoom * (e.deltaY < 0 ? 1.12 : 1 / 1.12), 12, 160);
      cam.updateProjectionMatrix();
    };
    const onDown = (e: PointerEvent) => {
      if (e.button !== 2) return;
      down = { x: e.clientX, y: e.clientY };
      last = { ...down };
      panning = false;
      el.setPointerCapture(e.pointerId);
    };
    const onMove = (e: PointerEvent) => {
      if (!down) return;
      if (!panning && Math.hypot(e.clientX - down.x, e.clientY - down.y) > 5) panning = true;
      if (panning) {
        const dx = e.clientX - last.x;
        const dy = e.clientY - last.y;
        last = { x: e.clientX, y: e.clientY };
        const right = new THREE.Vector3().setFromMatrixColumn(cam.matrix, 0);
        const up = new THREE.Vector3().setFromMatrixColumn(cam.matrix, 1);
        cam.position.addScaledVector(right, -dx / cam.zoom).addScaledVector(up, dy / cam.zoom);
      }
    };
    const onUp = (e: PointerEvent) => {
      if (e.button !== 2 || !down) return;
      if (!panning) rightClick();
      down = null;
      panning = false;
    };
    const noMenu = (e: Event) => e.preventDefault();
    el.addEventListener('wheel', onWheel, { passive: false });
    el.addEventListener('pointerdown', onDown);
    el.addEventListener('pointermove', onMove);
    el.addEventListener('pointerup', onUp);
    el.addEventListener('contextmenu', noMenu);
    return () => {
      el.removeEventListener('wheel', onWheel);
      el.removeEventListener('pointerdown', onDown);
      el.removeEventListener('pointermove', onMove);
      el.removeEventListener('pointerup', onUp);
      el.removeEventListener('contextmenu', noMenu);
    };
  }, [camera, gl, rightClick]);
  // WASD: pan the camera while held
  const held = useRef(new Set<string>());
  useEffect(() => {
    const typing = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      return !!t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable);
    };
    const down = (e: KeyboardEvent) => {
      if (PAN_KEYS.has(e.code) && !typing(e) && !e.ctrlKey && !e.metaKey && !e.altKey) held.current.add(e.code);
    };
    const up = (e: KeyboardEvent) => held.current.delete(e.code);
    const clear = () => held.current.clear();
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', clear);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', clear);
    };
  }, []);
  useFrame((_, dt) => {
    const k = held.current;
    if (!k.size) return;
    const cam = camera as THREE.OrthographicCamera;
    const x = (k.has('KeyD') ? 1 : 0) - (k.has('KeyA') ? 1 : 0);
    const y = (k.has('KeyW') ? 1 : 0) - (k.has('KeyS') ? 1 : 0);
    if (!x && !y) return;
    // screen-space speed, the same at every zoom
    const step = (PAN_SPEED * Math.min(dt, 0.05)) / cam.zoom;
    const right = new THREE.Vector3().setFromMatrixColumn(cam.matrix, 0);
    const upV = new THREE.Vector3().setFromMatrixColumn(cam.matrix, 1);
    cam.position.addScaledVector(right, x * step).addScaledVector(upV, y * step);
  });
  return null;
}

const PAN_KEYS = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD']);
/** WASD pan speed, in screen pixels per second. */
const PAN_SPEED = 800;

// ---------- terrain ----------

// Flat hexagons aligned with the (pointy-top) tile columns.
const ringGeo = new THREE.RingGeometry(0.74, 0.92, 6).rotateX(-Math.PI / 2).rotateY(Math.PI / 6);

const STONE_NEUTRAL = '#9a84d8'; // soft violet: unlike any Theme's ground (glow brightens it)

/**
 * The top of a Magic Stone: a carved rune (a hex ring around a centre mark, six dots),
 * light on a mid-grey face. The owner's colour tints it; the light lines glow most.
 * The centre mark also shows the owner without colour: a diamond while neutral, Green's
 * square or Red's pointed shield (the shapes of the Sides' Class badges).
 */
function makeRuneTex(owner: SideId | null) {
  const n = 32;
  const cv = document.createElement('canvas');
  cv.width = cv.height = n;
  const ctx = cv.getContext('2d')!;
  const c = (n - 1) / 2;
  // how far a point is outside the centre mark (<= 0 inside), in pixels
  const mark = (dx: number, dy: number, sx: number) => {
    if (owner === 0) return Math.max(dx, dy) - 3.6;
    if (owner === 1) return sx < 1 ? Math.max(dy - 3.8, -sx - 3.8) : dy - 3.8 * (1 - (sx - 1) / 4);
    return dx + dy - 4.6;
  };
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const dx = Math.abs(x - c);
      const dy = Math.abs(y - c);
      const ring = Math.max(dx, dx * 0.5 + dy * 0.866); // hexagonal distance
      const m = mark(dx, dy, x - c); // the texture lies turned on the top: +x is the screen's down
      const ang = Math.atan2(y - c, x - c);
      const dot = Math.hypot(x - c, y - c);
      const nearDot = Math.abs(dot - 7) < 1.3 && Math.abs(((ang / (Math.PI / 3) + 6.5) % 1) - 0.5) < 0.12;
      let col = (x * 7 + y * 13) % 11 === 0 ? '#9c9c9c' : '#a8a8a8';
      if ((ring >= 12 && ring < 13.2) || (m > 0 && m <= 1.4)) col = '#5c5c5c';
      if ((ring >= 10.6 && ring < 12) || m <= 0 || nearDot) col = '#ffffff';
      ctx.fillStyle = col;
      ctx.fillRect(x, y, 1, 1);
    }
  }
  const t = new THREE.CanvasTexture(cv);
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.NearestFilter;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const RUNE_TEX = { neutral: makeRuneTex(null), 0: makeRuneTex(0), 1: makeRuneTex(1) } as const;

const lightTex = (() => {
  const n = 64;
  const cv = document.createElement('canvas');
  cv.width = cv.height = n;
  const ctx = cv.getContext('2d')!;
  const g = ctx.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
  g.addColorStop(0, 'rgba(255,255,240,1)');
  g.addColorStop(0.35, 'rgba(255,240,170,0.75)');
  g.addColorStop(1, 'rgba(255,220,120,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, n, n);
  return new THREE.CanvasTexture(cv);
})();

const shardGeo = new THREE.TetrahedronGeometry(0.11);
/** Directions the shards of a flipped Stone fly off in (unit vectors on the ground, a little up). */
const SHARD_DIRS = Array.from({ length: 8 }, (_, i) => {
  const a = (i / 8) * Math.PI * 2 + 0.3;
  return new THREE.Vector3(Math.cos(a), 0.9 + (i % 3) * 0.35, Math.sin(a));
});
const shockGeo = new THREE.RingGeometry(0.78, 0.92, 6).rotateX(-Math.PI / 2).rotateY(Math.PI / 6);

/**
 * A Magic Stone hex: the whole column takes its controller's colour and glows softly.
 * Captured: a column of light in the new colour rises, the Stone takes the colour with a
 * ring shockwave. Flipped from the other Side: the old colour flickers and cracks,
 * shatters off in shards, then the new colour surges in with a double shockwave.
 */
export function StoneColumn({ hex: h, height, owner }: { hex: Hex; height: number; owner: SideId | null }) {
  // sides plain, top carved with the rune
  const mats = useMemo(() => {
    const side = new THREE.MeshLambertMaterial({ flatShading: true });
    const top = new THREE.MeshLambertMaterial({ map: RUNE_TEX.neutral, emissiveMap: RUNE_TEX.neutral, flatShading: true });
    return [side, top, side];
  }, []);
  useEffect(() => () => mats.forEach((m) => m.dispose()), [mats]);
  const body = useRef<THREE.Mesh>(null);
  const light = useRef<THREE.Sprite>(null);
  const lightMat = useRef<THREE.SpriteMaterial>(null);
  const column = useRef<THREE.Sprite>(null);
  const columnMat = useRef<THREE.SpriteMaterial>(null);
  const rings = [useRef<THREE.Mesh>(null), useRef<THREE.Mesh>(null)];
  const ringMats = [useRef<THREE.MeshBasicMaterial>(null), useRef<THREE.MeshBasicMaterial>(null)];
  const shards = useRef<THREE.Group>(null);
  const shardMat = useRef<THREE.MeshBasicMaterial>(new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false }));
  useEffect(() => () => shardMat.current.dispose(), []);
  const topY0 = height * STEP;
  useFrame(({ clock }) => {
    const pulse = 0.5 + 0.5 * Math.sin(clock.elapsedTime * 2.2);
    let shown = owner;
    let glow = 0;
    let col = 0; // column of light: 0..1 strength
    let colH = 0;
    let flicker = 0;
    let shard = -1; // shard flight progress, or -1
    let shardFrom: SideId | null = null;
    const ringP = [-1, -1];
    let newSide: SideId | null = null;
    const anim = useGame.getState().anim;
    if (anim) {
      const t = animElapsed(anim);
      for (const st of anim.steps) {
        if (st.kind !== 'capture' || !hexEq(st.hex, h) || t < st.t0) continue;
        const p = Math.min(1, (t - st.t0) / (st.t1 - st.t0));
        const flip = st.from !== null;
        const peak = flip ? FLIP_PEAK : CAPTURE_PEAK;
        newSide = st.side;
        if (p >= peak) shown = st.side;
        else if (flip) shown = st.from;
        const surgeStart = flip ? 0.3 : 0;
        // the column rises toward the peak and lingers a little after it
        if (p >= surgeStart) {
          const q = (p - surgeStart) / (peak - surgeStart);
          col = p < peak ? easeInOut(Math.min(1, q)) : 1 - easeInOut((p - peak) / (1 - peak));
          colH = easeInOut(Math.min(1, q));
        }
        glow = p < peak ? easeInOut(p / peak) : 1 - easeInOut((p - peak) / (1 - peak));
        if (flip) {
          glow *= 1.5;
          // the old colour cracks: a nervous white flicker, faster as it nears breaking
          if (p < 0.32) flicker = (Math.sin(p * 120 + p * p * 400) > 0.2 ? 1 : 0) * (p / 0.32);
          if (p >= 0.3 && p < 0.75) {
            shard = (p - 0.3) / 0.45;
            shardFrom = st.from;
          }
        }
        ringP[0] = p >= peak ? (p - peak) / (1 - peak) : -1;
        const second = peak + 0.14;
        ringP[1] = flip && p >= second ? (p - second) / (1 - second) : -1;
      }
    }
    const c = shown === null ? STONE_NEUTRAL : SIDE_COLORS[shown];
    const rune = shown === null ? RUNE_TEX.neutral : RUNE_TEX[shown];
    if (mats[1].map !== rune) {
      mats[1].map = mats[1].emissiveMap = rune;
      mats[1].needsUpdate = true;
    }
    for (const m of mats) {
      m.color.set(c);
      if (flicker > 0) m.color.lerp(new THREE.Color('#ffffff'), 0.6 * flicker);
      m.emissive.set(c);
      m.emissiveIntensity = (m === mats[1] ? 0.5 : 0.24) + 0.18 * pulse + 1.2 * glow + 0.8 * flicker;
    }
    if (body.current) {
      // a shudder while it cracks
      body.current.position.x = flicker > 0 ? (Math.random() - 0.5) * 0.06 : 0;
      body.current.position.z = flicker > 0 ? (Math.random() - 0.5) * 0.06 : 0;
    }
    if (light.current && lightMat.current) {
      light.current.visible = glow > 0.001;
      const sc = 1 + 2.2 * Math.min(1.3, glow);
      light.current.scale.set(sc, sc * 1.5, 1);
      lightMat.current.opacity = Math.min(1, glow);
    }
    if (column.current && columnMat.current) {
      column.current.visible = col > 0.001;
      const tall = 0.4 + 4.2 * colH;
      column.current.scale.set(0.9 + 0.5 * col, tall, 1);
      column.current.position.y = topY0 + tall / 2;
      columnMat.current.opacity = 0.85 * col;
      if (newSide !== null) columnMat.current.color.set(SIDE_COLORS[newSide]).lerp(new THREE.Color('#ffffff'), 0.35);
    }
    rings.forEach((r, i) => {
      const m = ringMats[i].current;
      if (!r.current || !m) return;
      const q = ringP[i];
      r.current.visible = q >= 0 && q <= 1;
      if (!r.current.visible) return;
      const sc = 1 + 3.2 * easeOut(q) * (i === 1 ? 1.35 : 1);
      r.current.scale.set(sc, 1, sc);
      m.opacity = 0.9 * (1 - q);
      if (newSide !== null) m.color.set(SIDE_COLORS[newSide]).lerp(new THREE.Color('#ffffff'), 0.3);
    });
    if (shards.current) {
      shards.current.visible = shard >= 0;
      if (shard >= 0) {
        shards.current.children.forEach((o, i) => {
          const d = SHARD_DIRS[i];
          const k = easeOut(shard);
          o.position.set(d.x * 1.3 * k, topY0 + 0.1 + d.y * k - 1.6 * shard * shard, d.z * 1.3 * k);
          o.rotation.set(shard * 9 + i, shard * 7, 0);
        });
        shardMat.current.opacity = 1 - shard;
        if (shardFrom !== null) shardMat.current.color.set(SIDE_COLORS[shardFrom]);
      }
    }
  });
  return (
    <>
      <mesh ref={body} geometry={columnGeo(height)} material={mats} />
      <sprite ref={light} visible={false} position={[0, topY0 + 0.6, 0]} raycast={() => null} renderOrder={12}>
        <spriteMaterial ref={lightMat} map={lightTex} transparent opacity={0} blending={THREE.AdditiveBlending} depthWrite={false} />
      </sprite>
      <sprite ref={column} visible={false} position={[0, topY0 + 1, 0]} raycast={() => null} renderOrder={12}>
        <spriteMaterial ref={columnMat} map={lightTex} transparent opacity={0} blending={THREE.AdditiveBlending} depthWrite={false} />
      </sprite>
      {rings.map((r, i) => (
        <mesh key={i} ref={r} geometry={shockGeo} visible={false} position={[0, topY0 + 0.04, 0]} raycast={() => null} renderOrder={11}>
          <meshBasicMaterial ref={ringMats[i]} transparent opacity={0} blending={THREE.AdditiveBlending} depthWrite={false} side={THREE.DoubleSide} />
        </mesh>
      ))}
      <group ref={shards} visible={false}>
        {SHARD_DIRS.map((_, i) => (
          <mesh key={i} geometry={shardGeo} material={shardMat.current} raycast={() => null} renderOrder={11} />
        ))}
      </group>
    </>
  );
}

function Tile({ mh, theme, owner, depth }: { mh: MapHex; theme: Theme; owner?: SideId | null; depth: number }) {
  const h = mh.hex;
  const [x, z] = hexToWorld(h);
  const setHoverHex = useGame((s) => s.setHoverHex);
  const clickHex = useGame((s) => s.clickHex);
  const onMove = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    setHoverHex(h);
  };
  const onClick = (e: ThreeEvent<MouseEvent>) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    clickHex(h);
  };
  return (
    <group position={[x, 0, z]} onPointerMove={onMove} onClick={onClick}>
      {mh.terrain === 'stone' ? (
        <StoneColumn hex={h} height={mh.height} owner={owner ?? null} />
      ) : mh.terrain === 'pit' ? (
        <PitTile mh={mh} />
      ) : (
        <ThemedTile mh={mh} theme={theme} depth={depth} />
      )}
    </group>
  );
}

// ---------- highlights ----------

// ---------- range outlines & target markers ----------

export const LINE_COLORS = {
  move: '#fff1a0',
  attack: '#ff4a3a',
  magic: '#4aa8ff',
  /** Heals and Empower. */
  support: '#4ade6a',
  source: '#ffe066',
  /** Hexes to hit the hovered target from: Front (+0), Flank (+1), Back (+2). */
  front: '#ffe066',
  flank: '#ff9a2e',
  back: '#ff3a2a',
  summon: '#ffd23f',
} as const;

const PALE_SIDE = { 0: '#b8f0bf', 1: '#f5b8b8' } as const;

/** Reach colour: red for an Ability aimed at enemies (physical or magical damage, a Debuff), green for a Heal or Empower. */
function reachColor(k: ReturnType<typeof kindOf>): string {
  const a = k.ability;
  return a.kind === 'heal' || a.kind === 'empower' ? LINE_COLORS.support : LINE_COLORS.attack;
}

/** How a target is marked for the active Unit's Ability. */
function markFor(k: ReturnType<typeof kindOf>): TargetMark {
  const a = k.ability;
  if (a.kind === 'heal') return 'heal';
  if (a.kind === 'empower') return 'empower';
  return 'attack';
}

interface OutlineLayer {
  key: string;
  region: Map<string, Hex>;
  style: LineStyle;
  /** A faint hatched fill over the tiles (`region` by default): Move Range and Reach. */
  fill?: { color: string; opacity: number; flip?: boolean; region?: Map<string, Hex> };
}

/** How strongly the Move Range and Reach tiles are tinted. */
const MOVE_FILL = 0.42;
const REACH_FILL = 0.34;

/** `a` without the hexes of `b`. */
function minus(a: Map<string, Hex>, b: Map<string, Hex>): Map<string, Hex> {
  return new Map([...a].filter(([k]) => !b.has(k)));
}

const dashed = (color: string, phase: number): LineStyle => ({ color, width: 0.07, dash: { period: 0.3, phase } });

function toMap(hexes: Hex[]): Map<string, Hex> {
  return new Map(hexes.map((h) => [hexKey(h), h] as const));
}

/** What to outline this frame. */
function useOutlines(): OutlineLayer[] {
  const match = useGame((s) => s.match);
  const phase = useGame((s) => s.phase);
  const hoverHex = useGame((s) => s.hoverHex);
  const hoverUnitId = useGame((s) => s.hoverUnitId);
  const inspected = useGame((s) => s.inspected);
  return useMemo(() => {
    const u = activeUnit(match);
    const layers: OutlineLayer[] = [];
    if (!u || phase.kind === 'idle') return layers;

    // Toggled units: move (pale Side colour), Reach (dashed: red for a physical Ability, blue for Magic).
    for (const id of inspected) {
      const o = match.units.find((x) => x.id === id);
      if (!o) continue;
      const r = unitReach(match, o);
      layers.push({ key: `i${id}m`, region: r.move, style: { color: PALE_SIDE[o.side], width: 0.05, opacity: 0.9 }, fill: { color: LINE_COLORS.move, opacity: MOVE_FILL } });
      if (r.act.size)
        layers.push({
          key: `i${id}a`,
          region: r.act,
          style: dashed(reachColor(kindOf(o)), 0),
          fill: { color: reachColor(kindOf(o)), opacity: REACH_FILL, flip: true, region: minus(r.act, r.move) },
        });
    }

    if (phase.kind === 'turn') {
      // where it can move (not its own hex), until it has moved
      const all = toMap(moveHighlights(match).move);
      if (all.size) layers.push({ key: 'move', region: all, style: { color: LINE_COLORS.move, width: 0.08 }, fill: { color: LINE_COLORS.move, opacity: MOVE_FILL } });
      // what it can Act on from here: red to hurt, green to help
      const targets = [...actTargets(match).values()];
      const red = toMap(targets.filter((t) => t.kind === 'attack').map((t) => t.aim));
      const green = toMap(targets.filter((t) => t.kind === 'support').map((t) => t.aim));
      if (red.size) layers.push({ key: 'red', region: red, style: { color: LINE_COLORS.attack, width: 0.08 }, fill: { color: LINE_COLORS.attack, opacity: 0.5, flip: true } });
      if (green.size) layers.push({ key: 'green', region: green, style: { color: LINE_COLORS.support, width: 0.08 }, fill: { color: LINE_COLORS.support, opacity: 0.5, flip: true } });
      // hovering a target it could reach this turn: where it could Act from, by Facing Bonus
      const t = (hoverUnitId !== null ? match.units.find((x) => x.id === hoverUnitId) ?? match.obstacles.find((o) => o.id === hoverUnitId) : undefined) ?? (hoverHex ? unitAt(match, hoverHex) ?? match.obstacles.find((o) => hexEq(o.pos, hoverHex)) : undefined);
      const hp = t ? hoverPlan(match, t) : null;
      if (hp) {
        const tier = (x: { bonus: number; amount: number }) => (hp.kind === 'support' ? 'support' : x.amount < 1 || x.bonus === 0 ? 'front' : x.bonus === 1 ? 'flank' : 'back');
        for (const name of ['front', 'flank', 'back', 'support'] as const) {
          const hexes = hp.sources.filter((x) => tier(x) === name).map((x) => x.hex);
          if (!hexes.length) continue;
          const color = LINE_COLORS[name];
          layers.push({ key: `src-${name}`, region: toMap(hexes), style: { color, width: 0.06 }, fill: { color, opacity: 0.55 } });
        }
      }
    } else if (phase.kind === 'summon') {
      const hexes = validSummonDirs(match, u.id, u.pos, phase.summonKind).map((d) => neighbor(u.pos, d));
      layers.push({ key: 'sum', region: toMap(hexes), style: { color: LINE_COLORS.summon, width: 0.08 }, fill: { color: LINE_COLORS.summon, opacity: 0.4 } });
    }
    return layers;
  }, [match, phase, hoverHex, hoverUnitId, inspected]);
}

/** A small diagonal-stripe tile, repeated over highlighted hexes (pixel-crisp). */
let hatch: THREE.Texture | null = null;
function hatchTexture(): THREE.Texture {
  if (hatch) return hatch;
  const n = 16;
  const c = document.createElement('canvas');
  c.width = c.height = n;
  const g = c.getContext('2d')!;
  g.fillStyle = 'rgba(255,255,255,0.3)';
  g.fillRect(0, 0, n, n);
  g.fillStyle = '#ffffff';
  // two-pixel stripes every 8 pixels, running corner to corner (seamless when tiled)
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if ((x + y) % 8 < 2) g.fillRect(x, y, 1, 1);
  hatch = new THREE.CanvasTexture(c);
  hatch.wrapS = hatch.wrapT = THREE.RepeatWrapping;
  hatch.magFilter = THREE.NearestFilter;
  hatch.minFilter = THREE.NearestFilter;
  hatch.colorSpace = THREE.SRGBColorSpace;
  return hatch;
}

/** The faint hatched tint over a region's tiles (each hex's top, just above it). */
function FillMesh({ region, color, opacity, flip }: { region: Map<string, Hex>; color: string; opacity: number; flip?: boolean }) {
  const match = useGame((s) => s.match);
  const geo = useMemo(() => {
    const pos: number[] = [];
    const uv: number[] = [];
    const r = 0.97;
    const corners = [0, 1, 2, 3, 4, 5].map((k) => [Math.sin((Math.PI / 3) * k) * r, Math.cos((Math.PI / 3) * k) * r]);
    // stripes about a third of a hex apart, the same way across every tile (UVs from world x/z)
    const scale = 0.7;
    const push = (x: number, y: number, z: number) => {
      pos.push(x, y, z);
      uv.push((flip ? -x : x) * scale, z * scale);
    };
    for (const h of region.values()) {
      const mh = mapHexAt(match.map, h);
      if (!mh || mh.terrain === 'pit') continue;
      const [cx, cz] = hexToWorld(h);
      const y = topY(match, h) + 0.025;
      for (let k = 0; k < 6; k++) {
        const [ax, az] = corners[k];
        const [bx, bz] = corners[(k + 1) % 6];
        push(cx, y, cz);
        push(cx + bx, y, cz + bz);
        push(cx + ax, y, cz + az);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    return g;
  }, [match, region, flip]);
  useEffect(() => () => geo.dispose(), [geo]);
  return (
    <mesh geometry={geo} raycast={() => null} renderOrder={4}>
      <meshBasicMaterial map={hatchTexture()} color={color} transparent opacity={opacity} depthWrite={false} side={THREE.DoubleSide} />
    </mesh>
  );
}

/** A translucent fence along the region boundary with a bright band on top. */
function OutlineMesh({ layer }: { layer: OutlineLayer }) {
  const match = useGame((s) => s.match);
  const { body, top, cap, posts } = useMemo(() => {
    const segs = regionSegments(match, layer.region);
    const band = Math.min(0.09, layer.style.width * 1.3);
    // Edges running up/down the screen face the camera edge-on, so a vertical band vanishes there;
    // a flat band lying on the fence top is visible at every edge angle.
    const lifted = segs.map((sg) => ({ ...sg, a: sg.a.clone().setY(sg.a.y + FENCE_HEIGHT), b: sg.b.clone().setY(sg.b.y + FENCE_HEIGHT) }));
    return {
      body: fenceGeometry(segs, layer.style, 0, FENCE_HEIGHT - band),
      top: fenceGeometry(segs, layer.style, FENCE_HEIGHT - band, FENCE_HEIGHT),
      cap: ribbonGeometry(lifted, { ...layer.style, width: Math.max(0.06, layer.style.width) }),
      // where the outline steps up or down between hexes, join it with an upright post
      posts: cornerPosts(segs, FENCE_HEIGHT - band, FENCE_HEIGHT, Math.max(0.03, layer.style.width * 0.5)),
    };
  }, [match, layer]);
  useEffect(
    () => () => {
      body.dispose();
      top.dispose();
      cap.dispose();
      posts.dispose();
    },
    [body, top, cap, posts],
  );
  const o = layer.style.opacity ?? 1;
  return (
    <>
      <mesh geometry={body} raycast={() => null} renderOrder={5}>
        <meshBasicMaterial color={layer.style.color} transparent opacity={0.22 * o} side={THREE.DoubleSide} depthWrite={false} />
      </mesh>
      <mesh geometry={top} raycast={() => null} renderOrder={6}>
        <meshBasicMaterial color={layer.style.color} transparent opacity={o} side={THREE.DoubleSide} depthWrite={false} />
      </mesh>
      <mesh geometry={cap} raycast={() => null} renderOrder={6}>
        <meshBasicMaterial color={layer.style.color} transparent opacity={o} side={THREE.DoubleSide} depthWrite={false} />
      </mesh>
      <mesh geometry={posts} raycast={() => null} renderOrder={6}>
        <meshBasicMaterial color={layer.style.color} transparent opacity={o} side={THREE.DoubleSide} depthWrite={false} />
      </mesh>
    </>
  );
}

/** A beam between two points (a thin box), for the blocked-shot line. */
function Beam({ a, b, color, opacity, width = 0.05 }: { a: THREE.Vector3; b: THREE.Vector3; color: string; opacity: number; width?: number }) {
  const len = a.distanceTo(b);
  const mid = a.clone().add(b).multiplyScalar(0.5);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), b.clone().sub(a).normalize());
  return (
    <mesh position={mid} quaternion={q} raycast={() => null} renderOrder={12}>
      <boxGeometry args={[width, width, len]} />
      <meshBasicMaterial color={color} transparent opacity={opacity} depthTest={false} depthWrite={false} />
    </mesh>
  );
}

/** A pointed-at Direct shot with no Clear Angle: a red line to what's in the way, which is ringed and crossed. */
function BlockedShotLine() {
  const match = useGame((s) => s.match);
  const phase = useGame((s) => s.phase);
  const hoverHex = useGame((s) => s.hoverHex);
  const hoverUnitId = useGame((s) => s.hoverUnitId);
  const anim = useGame((s) => s.anim);
  const b = useMemo(() => (anim ? null : blockedShotView({ match, phase, hoverHex, hoverUnitId })), [match, phase, hoverHex, hoverUnitId, anim]);
  if (!b) return null;
  const at = (h: Hex, dy: number) => {
    const [x, z] = hexToWorld(h);
    return new THREE.Vector3(x, topY(match, h) + dy, z);
  };
  const from = at(b.from, 0.55);
  const to = at(b.target.pos, 0.55);
  const stop = b.blocker ? at(b.blocker.hex, b.blocker.kind === 'terrain' ? 0.15 : 0.55) : to;
  const blockHex = b.blocker?.hex;
  const [bx, bz] = blockHex ? hexToWorld(blockHex) : [0, 0];
  const by = blockHex ? topY(match, blockHex) + 0.05 : 0;
  return (
    <>
      <Beam a={from} b={stop} color={LINE_COLORS.attack} opacity={0.95} />
      {b.blocker && <Beam a={stop} b={to} color={LINE_COLORS.attack} opacity={0.25} width={0.03} />}
      {blockHex && (
        <group position={[bx, by, bz]}>
          <mesh geometry={ringGeo} raycast={() => null} renderOrder={12}>
            <meshBasicMaterial color={LINE_COLORS.attack} transparent opacity={0.95} depthTest={false} depthWrite={false} />
          </mesh>
          {[Math.PI / 4, -Math.PI / 4].map((r) => (
            <mesh key={r} rotation={[0, r, 0]} position={[0, 0.02, 0]} raycast={() => null} renderOrder={12}>
              <boxGeometry args={[1.0, 0.03, 0.12]} />
              <meshBasicMaterial color={LINE_COLORS.attack} transparent opacity={0.9} depthTest={false} depthWrite={false} />
            </mesh>
          ))}
        </group>
      )}
    </>
  );
}

function Highlights() {
  const match = useGame((s) => s.match);
  const rawHover = useGame((s) => s.hoverHex);
  const phase = useGame((s) => s.phase);
  const layers = useOutlines();
  // While choosing the hex to summon onto, ring the hex the cursor direction selects.
  const active = activeUnit(match);
  let hoverHex = rawHover;
  if (phase.kind === 'summon' && active) {
    const d = summonDirToward(match, active.id, active.pos, phase.summonKind, rawHover);
    hoverHex = d === null ? null : neighbor(active.pos, d);
  }
  return (
    <>
      {layers.map((l) =>
        l.fill ? <FillMesh key={`${l.key}f`} region={l.fill.region ?? l.region} color={l.fill.color} opacity={l.fill.opacity} flip={l.fill.flip} /> : null,
      )}
      {layers.map((l) => (
        <OutlineMesh key={l.key} layer={l} />
      ))}
      <BlockedShotLine />
      {hoverHex && mapHexAt(match.map, hoverHex) && (
        <mesh
          geometry={ringGeo}
          position={[hexToWorld(hoverHex)[0], topY(match, hoverHex) + 0.03, hexToWorld(hoverHex)[1]]}
          raycast={() => null}
        >
          <meshBasicMaterial color="#ffe066" transparent opacity={0.6} depthWrite={false} />
        </mesh>
      )}
    </>
  );
}

export type TargetMark = 'attack' | 'magic' | 'both' | 'heal' | 'empower';

/** Units the acting unit can act on right now, and how. */
function useTargetMarks(): Map<number, TargetMark> {
  const match = useGame((s) => s.match);
  const phase = useGame((s) => s.phase);
  return useMemo(() => {
    const out = new Map<number, TargetMark>();
    const u = activeUnit(match);
    if (!u) return out;
    if (phase.kind !== 'turn') return out;
    // a sprite outline on every Unit an Act on a red or green hex would reach
    const mark = markFor(kindOf(u));
    for (const t of actTargets(match).values()) {
      for (const e of previewEffects(match, { unitId: u.id, to: u.pos, command: { type: 'act', target: t.aim } })) if (!e.obstacle && e.unitId !== u.id) out.set(e.unitId, mark);
    }
    return out;
  }, [match, phase]);
}

// ---------- units ----------

const gradeCache = new Map<string, THREE.Texture>();
/** A Grade badge (the digit on its Element's tile, as in the UI) drawn for a sprite. */
function gradeTexture(grade: number, element: Element | null): THREE.Texture {
  const key = `${grade}|${element}`;
  let t = gradeCache.get(key);
  if (t) return t;
  const n = 128;
  const cv = document.createElement('canvas');
  cv.width = cv.height = n;
  const ctx = cv.getContext('2d')!;
  const s = GRADE_STYLE[element ?? 'none'];
  const tile = GRADE_TILE;
  ctx.scale(n / 24, n / 24);
  const g = ctx.createLinearGradient(0, 0, 0, 24);
  g.addColorStop(0, s.top);
  g.addColorStop(1, s.bottom);
  ctx.beginPath();
  ctx.roundRect(tile.x, tile.y, tile.size, tile.size, tile.radius);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.lineWidth = tile.border;
  ctx.strokeStyle = s.edge;
  ctx.stroke();
  const f = gradeFont(grade);
  ctx.font = `900 ${f.size}px ${GRADE_FONT_FAMILY}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = s.ink;
  ctx.fillText(String(grade), 12, 12.9, f.wide ?? 21);
  t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  gradeCache.set(key, t);
  return t;
}

const badgeCache = new Map<string, THREE.Texture>();
/** The Class badge's height in pixels (13 wide): Red's has a pointed foot. */
const BADGE_H: Record<SideId, number> = { 0: 13, 1: 17 };
/** A Class icon on a small badge in the Side's colour (11×11 pixels, drawn crisp). */
function classBadgeTexture(name: IconName, side: SideId, fill: string): THREE.Texture {
  const key = `${name}|${side}|${fill}`;
  let t = badgeCache.get(key);
  if (t) return t;
  // Green's badge is a rounded square, Red's a shield with a pointed foot: the shape
  // tells the Sides apart where their colours don't (red-green colour blindness)
  const n = 13;
  const h = BADGE_H[side];
  const cv = document.createElement('canvas');
  cv.width = n;
  cv.height = h;
  const ctx = cv.getContext('2d')!;
  const inside = (x: number, y: number, i: number) => {
    if (x < i || x > n - 1 - i || y < i) return false;
    if (y === i && (x === i || x === n - 1 - i)) return false; // rounded top corners
    if (side === 0) return y <= h - 1 - i && !(y === h - 1 - i && (x === i || x === n - 1 - i));
    return y <= 10 || Math.abs(x - 6) <= 6 - i - (y - 10);
  };
  const layer = (i: number, color: string) => {
    ctx.fillStyle = color;
    for (let y = 0; y < h; y++) for (let x = 0; x < n; x++) if (inside(x, y, i)) ctx.fillRect(x, y, 1, 1);
  };
  layer(0, '#10121a');
  layer(1, SIDE_COLORS[side]);
  layer(2, fill);
  // the icon's shape, drawn dark on the Class colour
  const { grid, palette } = iconPixels(name);
  grid.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const c = palette[row[x]];
      if (!c || row[x] === 'o') continue;
      ctx.fillStyle = '#1a1420';
      ctx.fillRect(x + 2, y + 2, 1, 1);
    }
  });
  t = new THREE.CanvasTexture(cv);
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.NearestFilter;
  t.colorSpace = THREE.SRGBColorSpace;
  badgeCache.set(key, t);
  return t;
}

function dirAngle(d: number): number {
  // world angle (radians, around Y) of a hex direction vector
  const v = [
    [1, 0],
    [1, -1],
    [0, -1],
    [-1, 0],
    [-1, 1],
    [0, 1],
  ][d];
  const [x, z] = hexToWorld({ q: v[0], r: v[1] });
  return Math.atan2(x, z);
}

const arrowGeo = (() => {
  const s = new THREE.Shape();
  s.moveTo(0, 0.95);
  s.lineTo(-0.28, 0.6);
  s.lineTo(0.28, 0.6);
  s.closePath();
  return new THREE.ShapeGeometry(s).rotateX(Math.PI / 2);
})();

/** World position of a hex's standing surface. */
function worldAt(match: MatchState, h: Hex): THREE.Vector3 {
  const [x, z] = hexToWorld(h);
  return new THREE.Vector3(x, topY(match, h), z);
}

/** Sample a hex path at progress p ∈ [0,1]; also returns the segment's heading. */
/**
 * Where a unit of `kindId` stands on `h`: swimmers float at the water
 * surface; everyone else in water (wading, or Stranded) stands on the floor
 * beneath it, with the water drawn over their legs.
 */
function standY(match: MatchState, kindId: string, h: Hex): number {
  const mh = mapHexAt(match.map, h);
  if (!mh) return 0;
  if (mh.terrain !== 'pit' && surfaceOf(mh, match.waterLevel) !== 'land' && !kindOf(kindId).moveTypes.includes('swim')) return mh.height * STEP;
  return topY(match, h);
}

function standAt(match: MatchState, kindId: string, h: Hex): THREE.Vector3 {
  const [x, z] = hexToWorld(h);
  return new THREE.Vector3(x, standY(match, kindId, h), z);
}

function samplePath(match: MatchState, path: Hex[], p: number, kindId: string): { pos: THREE.Vector3; heading: number | null } {
  if (path.length < 2) return { pos: standAt(match, kindId, path[0]), heading: null };
  const f = Math.min(Math.max(p, 0), 1) * (path.length - 1);
  const i = Math.min(Math.floor(f), path.length - 2);
  const a = standAt(match, kindId, path[i]);
  const b = standAt(match, kindId, path[i + 1]);
  const k = f - i;
  const pos = a.clone().lerp(b, k);
  // small hop per step so slides read as footsteps
  pos.y += Math.sin(k * Math.PI) * 0.12 + Math.max(0, b.y - a.y) * Math.sin(k * Math.PI) * 0.5;
  return { pos, heading: Math.atan2(b.x - a.x, b.z - a.z) };
}

const easeOut = (t: number) => 1 - (1 - t) * (1 - t);
const easeIn = (t: number) => t * t;

/** Cruising world height for a flight from `a` to `b`: clear of the ground, Obstacles and units below. */
function cruiseHeight(match: MatchState, a: THREE.Vector3, b: THREE.Vector3): number {
  let top = Math.max(a.y, b.y);
  for (let i = 0; i <= 12; i++) {
    const x = a.x + ((b.x - a.x) * i) / 12;
    const z = a.z + ((b.z - a.z) * i) / 12;
    const h = worldToHex(x, z);
    top = Math.max(top, topY(match, h) + (match.obstacles.some((o) => hexEq(o.pos, h)) ? 0.9 : 0));
  }
  const hop = hexDistance(worldToHex(a.x, a.z), worldToHex(b.x, b.z)) <= 1;
  return top + (hop ? 0.75 : 1.4);
}

/**
 * A Fly move at `elapsed` ms of `total`: rise straight up, glide in a straight
 * line at cruising height, descend onto the destination. Also returns how
 * high above the ground the unit is (for its shadow).
 */
function sampleFlight(match: MatchState, path: Hex[], elapsed: number, total: number): { pos: THREE.Vector3; heading: number | null } {
  const a = worldAt(match, path[0]);
  const b = worldAt(match, path[path.length - 1]);
  const cruise = cruiseHeight(match, a, b);
  const glide = Math.max(1, total - FLY_RISE_MS - FLY_LAND_MS);
  const heading = Math.atan2(b.x - a.x, b.z - a.z);
  if (elapsed <= FLY_RISE_MS) {
    const k = easeOut(Math.max(0, elapsed) / FLY_RISE_MS);
    return { pos: a.clone().setY(a.y + (cruise - a.y) * k), heading };
  }
  if (elapsed <= FLY_RISE_MS + glide) {
    const k = easeInOut((elapsed - FLY_RISE_MS) / glide);
    const pos = a.clone().lerp(b, k).setY(cruise + Math.sin(k * Math.PI * 3) * 0.04);
    return { pos, heading };
  }
  const k = easeIn(Math.min(1, (elapsed - FLY_RISE_MS - glide) / FLY_LAND_MS));
  return { pos: b.clone().setY(cruise + (b.y - cruise) * k), heading };
}

const shadowGeo = new THREE.CircleGeometry(0.42, 16).rotateX(-Math.PI / 2);

/** The glow of a Master summoning. */
const GLOW_SUMMON = new THREE.Color('#fff3b0');
const HEAL_LIGHT = '#7dffa0';
const MAGIC_LIGHT = '#c9b8f0';
/** The colour a windup gathers: green for a heal or Empower, else the caster's Element (a soft violet without one). */
function windupColor(st: { element: keyof typeof ELEMENT_COLORS | null; heal: boolean }): THREE.Color {
  const key = st.heal ? HEAL_LIGHT : st.element ? ELEMENT_COLORS[st.element] : MAGIC_LIGHT;
  let c = windupColors.get(key);
  if (!c) windupColors.set(key, (c = new THREE.Color(key).lerp(new THREE.Color('#ffffff'), 0.3)));
  return c;
}
const windupColors = new Map<string, THREE.Color>();
const camRight = new THREE.Vector3();

/** Sprite tints for Alignment: aligned by Day, aligned by Night, and at the opposite Time of Day (dull, dark). */
const ALIGN_DAY = new THREE.Color('#ffe08a');
const ALIGN_NIGHT = new THREE.Color('#b8d0ff');
const ALIGN_OFF = new THREE.Color('#8a8a96');

const easeInOut = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);

/** Sprite raycast that ignores transparent texels, so empty sprite corners don't steal clicks. */
function alphaRaycast(this: THREE.Sprite, raycaster: THREE.Raycaster, intersects: THREE.Intersection[]) {
  const hits: THREE.Intersection[] = [];
  THREE.Sprite.prototype.raycast.call(this, raycaster, hits);
  const map = (this.material as THREE.SpriteMaterial).map;
  const img = map?.image as HTMLCanvasElement | undefined;
  for (const h of hits) {
    if (!img || !h.uv) {
      intersects.push(h);
      continue;
    }
    const x = Math.floor(h.uv.x * img.width);
    const y = Math.floor((1 - h.uv.y) * img.height);
    let data = alphaData.get(img);
    if (!data) alphaData.set(img, (data = img.getContext('2d')!.getImageData(0, 0, img.width, img.height).data));
    // a 1-texel margin makes thin parts easier to hit
    let solid = false;
    for (let dy = -1; dy <= 1 && !solid; dy++)
      for (let dx = -1; dx <= 1 && !solid; dx++) {
        const xx = x + dx;
        const yy = y + dy;
        if (xx >= 0 && yy >= 0 && xx < img.width && yy < img.height && data[(yy * img.width + xx) * 4 + 3] > 0) solid = true;
      }
    if (solid) intersects.push(h);
  }
}
const alphaData = new WeakMap<HTMLCanvasElement, Uint8ClampedArray>();

function UnitView({
  unit,
  displayPos,
  facing,
  previewPath,
  inspected = false,
  ghost = false,
  mark,
  clickThrough = false,
  showFacing = false,
}: {
  unit: Unit;
  displayPos: Hex;
  facing: number;
  isActive: boolean;
  previewPath?: Hex[];
  /** Its ranges are toggled on. */
  inspected?: boolean;
  /** A translucent stand-in (e.g. a quick-action destination); not interactive. */
  ghost?: boolean;
  /** Valid quick-action / command target: draws a coloured sprite outline. */
  mark?: TargetMark;
  /** Let clicks pass through to the tiles (e.g. while choosing the hex to summon onto). */
  clickThrough?: boolean;
  /** Draw its facing arrow (only while its player chooses a Wait facing). */
  showFacing?: boolean;
}) {
  const outline = useRef<THREE.Sprite>(null);
  const outlineMat = useRef<THREE.SpriteMaterial>(null);
  const shadow = useRef<THREE.Mesh>(null);
  const ring = useRef<THREE.Mesh>(null);
  const shadowMat = useRef<THREE.MeshBasicMaterial>(null);
  const match = useGame((s) => s.match);
  const hoverUnitId = useGame((s) => s.hoverUnitId);
  const showGrades = useGame((s) => s.showGrades);
  const setHoverUnit = useGame((s) => s.setHoverUnit);
  const setHoverHex = useGame((s) => s.setHoverHex);
  const clickHex = useGame((s) => s.clickHex);
  const group = useRef<THREE.Group>(null);
  const arrow = useRef<THREE.Mesh>(null);
  const body = useRef<THREE.Sprite>(null);
  const aura = useRef<THREE.Group>(null);
  /** Entangled: roots wrap its lower half (from the moment the Entangle lands). */
  const rooted = useRef(false);
  const bodyMat = useRef<THREE.SpriteMaterial>(null);
  const [tx, tz] = hexToWorld(displayPos);
  const ty = standY(match, unit.kind, displayPos);
  const tex = useMemo(() => unitTexture(unit.kind, unit.side), [unit.kind, unit.side]);
  const size = spriteWorldSize(unit.kind);
  const lift = size / 2 - spriteFeetOffset(unit.kind) + 0.05;
  const scale = spriteTopHeight(unit.kind) - 0.2; // top of the figure, for anchors above it
  const hovered = hoverUnitId === unit.id;
  const baseColor = hovered ? '#ffffcc' : '#ffffff';

  // Local slide for the player's (uncommitted) move preview.
  const previewKey = previewPath ? previewPath.map(hexKey).join('>') : '';
  const preview = useRef<{ key: string; start: number }>({ key: '', start: 0 });
  if (preview.current.key !== previewKey) preview.current = { key: previewKey, start: performance.now() };

  useEffect(() => {
    if (ghost) return;
    const v = new THREE.Vector3();
    const mk = (dy: number) => () => (group.current ? group.current.getWorldPosition(v).add(new THREE.Vector3(0, dy, 0)) : null);
    anchorSources.set(`unit:${unit.id}`, mk(scale + 0.3));
    anchorSources.set(`tag:${unit.id}`, mk(scale + 0.55));
    anchorSources.set(`mark:${unit.id}`, mk(scale + 0.6));
    anchorSources.set(`body:${unit.id}`, mk(lift));
    return () => {
      anchorSources.delete(`body:${unit.id}`);
      anchorSources.delete(`unit:${unit.id}`);
      anchorSources.delete(`tag:${unit.id}`);
      anchorSources.delete(`mark:${unit.id}`);
    };
  }, [unit.id, scale, lift, ghost]);

  useFrame((state, dt) => {
    const g = group.current;
    if (!g) return;
    const now = performance.now();
    const anim = useGame.getState().anim;
    // squash and stretch, and a lean, from a melee lunge
    let sx = 1;
    let sy = 1;
    let lean = 0;
    let pos: THREE.Vector3 | null = null;
    let heading: number | null = null;
    const offset = new THREE.Vector3();
    let flash = 0;
    let glow = 0;
    let glowColor = GLOW_SUMMON;
    let fade = 0; // KO: fades out from the lethal impact
    // Empowered: from the moment an Empower lands until the unit's Attack hits
    let empowered = !!unit.empowered;
    let entangled = !!unit.entangled;

    if (anim) {
      const t = animElapsed(anim, now);
      for (const imp of anim.impacts) if (imp.kind === 'empower' && imp.unitId === unit.id && t >= imp.t) empowered = true;
      for (const imp of anim.impacts) if (imp.unitId === unit.id && (imp.kind === 'entangle' || imp.entangle) && t >= imp.t) entangled = true;
      // its own damaging hit or Heal uses up its Empower, at the moment it lands
      if (anim.actorId === unit.id && !!unit.empowered && anim.impacts.some((imp) => imp.kind === 'damage' || imp.kind === 'heal')) {
        const hit = anim.impacts.find((imp) => imp.kind === 'damage' || imp.kind === 'heal');
        if (!hit || t >= hit.t) empowered = false;
      }
      for (const imp of anim.impacts) if (imp.lethal && imp.unitId === unit.id && t >= imp.t) fade = Math.min(1, (t - imp.t) / KO_FADE_MS);
      for (const st of anim.steps) {
        if (st.kind === 'move' && st.unitId === unit.id) {
          const p = (t - st.t0) / (st.t1 - st.t0);
          if (p <= 1) ({ pos, heading } = st.fly ? sampleFlight(match, st.path, t - st.t0, st.t1 - st.t0) : samplePath(match, st.path, p, unit.kind));
        } else if (st.kind === 'melee' && st.unitId === unit.id && t >= st.t0 && t <= st.t1) {
          const a = worldAt(match, st.from);
          const b = worldAt(match, st.target);
          const dir = b.sub(a).setY(0).normalize();
          const p = (t - st.t0) / (st.t1 - st.t0);
          // this kind's own lunge: windup, the blow at IMPACT, follow-through (attackStyles.ts)
          const pose = lungePose(attackStyle(unit.kind).lunge, p, t);
          offset.addScaledVector(dir, pose.d);
          offset.y += pose.y;
          offset.x += pose.shake;
          sx = pose.sx;
          sy = pose.sy;
          // lean toward the target as it shows on screen
          const right = camRight.set(1, 0, 0).applyQuaternion(state.camera.quaternion);
          lean = -pose.lean * (dir.dot(right) >= 0 ? 1 : -1);
        } else if (st.kind === 'summon' && st.unitId === unit.id && t >= st.t0 && t <= st.t1) {
          const p = (t - st.t0) / (st.t1 - st.t0);
          const { approachEnd, backStart } = SUMMON_PHASES;
          const a = worldAt(match, st.from);
          const dir = worldAt(match, st.target).sub(a).setY(0).normalize();
          const reach = 0.38;
          const d =
            p < approachEnd ? reach * easeInOut(p / approachEnd) : p < backStart ? reach : reach * (1 - easeInOut((p - backStart) / (1 - backStart)));
          offset.addScaledVector(dir, d);
          glow = p < approachEnd ? p / approachEnd : p < backStart ? 1 : 1 - (p - backStart) / (1 - backStart);
        } else if (st.kind === 'windup' && st.unitId === unit.id && t >= st.t0 && t <= st.t1) {
          const p = (t - st.t0) / (st.t1 - st.t0);
          if (st.style === 'draw') {
            // pull back from the target and hold at full draw, a slight tremble before loosing
            const a = worldAt(match, st.from);
            const dir = worldAt(match, st.target).sub(a).setY(0).normalize();
            const k = easeInOut(Math.min(1, p / 0.75));
            offset.addScaledVector(dir, -0.22 * k);
            offset.y += 0.05 * k;
            if (p > 0.75) offset.x += Math.sin(t * 0.9) * 0.012;
          } else if (st.style === 'cast') {
            // rise a little as the light gathers
            offset.y += 0.14 * easeInOut(p);
            glow = 0.85 * p * p;
            glowColor = windupColor(st);
          } else {
            // crouch, gathering, before the Burst goes off
            offset.y -= 0.1 * easeInOut(p);
            offset.x += p > 0.6 ? Math.sin(t * 0.8) * 0.015 : 0;
            glow = 0.9 * p;
            glowColor = windupColor(st);
          }
        } else if (st.kind === 'nudge' && st.unitId === unit.id && t >= st.t0 && t <= st.t1) {
          // a friend walked through: slide aside, then back
          const p = (t - st.t0) / (st.t1 - st.t0);
          const d = 0.42 * Math.sin(Math.PI * easeInOut(p));
          offset.x += st.side[0] * d;
          offset.z += st.side[1] * d;
        } else if (st.kind === 'hit' && st.unitIds.includes(unit.id) && t >= st.t0 && t <= st.t1) {
          const p = (t - st.t0) / (st.t1 - st.t0);
          offset.x += Math.sin(p * Math.PI * 8) * 0.07 * (1 - p);
          flash = 1 - p;
        }
      }
    } else if (previewPath && previewPath.length > 1) {
      const total = moveDurationMs(unit.kind, previewPath);
      const el = now - preview.current.start;
      if (el <= total) ({ pos, heading } = fliesKind(unit.kind) ? sampleFlight(match, previewPath, el, total) : samplePath(match, previewPath, el / total, unit.kind));
    }

    if (pos) {
      g.position.copy(pos);
    } else {
      const s = Math.min(1, dt * 12);
      g.position.x += (tx - g.position.x) * s;
      g.position.y += (ty - g.position.y) * s;
      g.position.z += (tz - g.position.z) * s;
    }
    if (body.current) {
      // scale about the feet, so a squash stays on the ground
      body.current.position.set(offset.x, lift + offset.y + (sy - 1) * (lift - 0.05), offset.z);
      body.current.scale.set(size * sx, size * sy, 1);
    }
    if (bodyMat.current) bodyMat.current.rotation = lean;
    if (outline.current && outlineMat.current) {
      outline.current.scale.set(size * sx, size * sy, 1);
      outlineMat.current.rotation = lean;
    }
    // ground shadow: stays on the ground, shrinks with height
    const groundY = topY(match, worldToHex(g.position.x, g.position.z));
    // the selection ring and facing arrow stay on the ground under a flyer
    const down = Math.min(0, groundY - g.position.y);
    if (arrow.current) arrow.current.position.y = 0.03 + down;
    if (ring.current) ring.current.position.y = 0.04 + down;
    if (shadow.current && shadowMat.current) {
      // the shadow follows the body: under it as it lunges, leaps or shakes, on whatever
      // ground is below that point (a neighbouring hex can be higher or lower)
      const ground = topY(match, worldToHex(g.position.x + offset.x, g.position.z + offset.z));
      const alt = g.position.y + offset.y - ground;
      // a soft shadow under every Unit, on the ground; smaller and fainter the higher it is
      shadow.current.visible = !ghost;
      if (shadow.current.visible) {
        const up = Math.max(0, alt);
        shadow.current.position.set(offset.x, ground - g.position.y + 0.04, offset.z);
        const sc = Math.max(0.45, 1 - up * 0.25);
        // spreads with a squash, narrows with a stretch
        shadow.current.scale.set(sc * sx, 1, sc * 0.8 * Math.min(1.2, sx));
        shadowMat.current.opacity = Math.max(0.12, 0.38 - up * 0.12) * (1 - fade);
      }
    }
    if (arrow.current) arrow.current.rotation.y = heading ?? dirAngle(facing);
    if (bodyMat.current) {
      bodyMat.current.color.set(baseColor).lerp(new THREE.Color('#ff4040'), flash * 0.8);
      // Alignment: a slow gold (Day) or silver-blue (Night) shimmer at its aligned Time of Day,
      // dull and dark at the opposite one
      const al = kindOf(unit).alignment;
      if (al !== 'none' && !ghost) {
        const bonus = alignmentBonus(al, match.clock);
        if (bonus > 0) {
          const pulse = 0.5 + 0.5 * Math.sin(now / 520 + unit.id);
          bodyMat.current.color.lerp(al === 'day' ? ALIGN_DAY : ALIGN_NIGHT, 0.22 + 0.18 * pulse).multiplyScalar(1 + 0.18 * pulse);
        } else if (bonus < 0) bodyMat.current.color.multiply(ALIGN_OFF);
      }
      if (glow > 0) bodyMat.current.color.lerp(glowColor, 0.5 * glow).multiplyScalar(1 + 0.9 * glow);
      const frame = idleFrameAt(now, (unit.id * 1.37) % 4);
      let shown = facing;
      if (heading !== null) shown = facingForHeading(heading);
      else if (anim && anim.actorId === unit.id) shown = anim.facing;
      const tex = unitFrameTexture(unit.kind, unit.side, frame, shown);
      if (bodyMat.current.map !== tex) bodyMat.current.map = tex;
      if (outlineMat.current && mark) {
        const ot = unitOutlineTexture(unit.kind, unit.side, frame, shown);
        if (outlineMat.current.map !== ot) {
          outlineMat.current.map = ot;
          outlineMat.current.needsUpdate = true;
        }
        const both = mark === 'both' && Math.floor(now / 400) % 2 === 1;
        outlineMat.current.color.set(mark === 'heal' ? '#5fe07a' : mark === 'empower' ? EMPOWER_COLOR : mark === 'magic' || both ? LINE_COLORS.magic : LINE_COLORS.attack);
        outlineMat.current.opacity = 0.75 + 0.25 * Math.sin(now / 160);
      }
    }
    if (outline.current && body.current) outline.current.position.copy(body.current.position);
    if (aura.current) aura.current.visible = empowered && fade === 0;
    rooted.current = !ghost && entangled && fade === 0;
    if (bodyMat.current && !ghost) {
      const a = 1 - fade;
      // sprites cut out at alphaTest 0.5: lower it while fading so the fade is smooth
      const test = fade > 0 ? 0.02 : 0.5;
      if (bodyMat.current.alphaTest !== test) {
        bodyMat.current.alphaTest = test;
        bodyMat.current.needsUpdate = true;
      }
      bodyMat.current.opacity = a;
      if (outlineMat.current) outlineMat.current.opacity *= a;
      if (arrow.current) arrow.current.visible = fade === 0;
    }
  });

  return (
    <group ref={group} position={[tx, ty, tz]}>
      <mesh ref={shadow} geometry={shadowGeo} visible={false} raycast={() => null} renderOrder={4}>
        <meshBasicMaterial ref={shadowMat} color="#000000" transparent opacity={0.4} depthWrite={false} />
      </mesh>
      {showFacing && (
        <mesh ref={arrow} geometry={arrowGeo} rotation={[0, dirAngle(facing), 0]} position={[0, 0.03, 0]} raycast={() => null}>
          <meshBasicMaterial color={SIDE_COLORS[unit.side]} side={THREE.DoubleSide} />
        </mesh>
      )}
      {!ghost && (hovered || inspected) && (
        <mesh ref={ring} geometry={ringGeo} position={[0, 0.04, 0]} raycast={() => null}>
          <meshBasicMaterial color={hovered ? '#ffe066' : inspected ? '#9fd0ff' : '#ffffff'} transparent opacity={0.9} />
        </mesh>
      )}
      {!ghost && (
        <group ref={aura} visible={false}>
          <StatusAura color={EMPOWER_COLOR} height={scale} seed={unit.id} />
        </group>
      )}
      {!ghost && <EntangleRoots width={size} height={size} seed={unit.id} on={rooted} />}
      {mark && !ghost && (
        <sprite ref={outline} scale={[size, size, 1]} position={[0, lift, 0]} raycast={() => null} renderOrder={9}>
          <spriteMaterial ref={outlineMat} transparent alphaTest={0.3} depthTest={false} />
        </sprite>
      )}
      <sprite
        ref={body}
        renderOrder={10}
        scale={[size, size, 1]}
        position={[0, lift, 0]}
        raycast={ghost || clickThrough ? () => null : alphaRaycast}
        onPointerOver={(e) => {
          e.stopPropagation();
          setHoverUnit(unit.id);
        }}
        onPointerOut={() => setHoverUnit(null)}
        onPointerMove={(e) => {
          e.stopPropagation();
          setHoverHex(displayPos);
        }}
        onClick={(e) => {
          if (e.button !== 0) return;
          e.stopPropagation();
          clickHex(displayPos);
        }}
      >
        <spriteMaterial ref={bodyMat} map={tex} transparent alphaTest={ghost ? 0.2 : 0.5} color={baseColor} opacity={ghost ? 0.45 : 1} depthWrite={!ghost} />
      </sprite>
      {!ghost && (
        // the Unit's Class (a Master's gold star), always shown by its feet
        <sprite scale={[0.34, (0.34 * BADGE_H[unit.side]) / 13, 1]} position={[0.36, 0.2 - (0.34 * (BADGE_H[unit.side] - 13)) / 26, 0.2]} renderOrder={11} raycast={() => null}>
          <spriteMaterial map={classBadgeTexture(classIconName(kindOf(unit)), unit.side, classColor(kindOf(unit)))} transparent depthTest={false} />
        </sprite>
      )}
      {!ghost && showGrades && gradeOf(kindOf(unit)) !== null && (
        // a Familiar's Grade, in its Element's style, by its other foot
        <sprite scale={[0.54, 0.54, 1]} position={[-0.44, 0.27, 0.2]} renderOrder={11} raycast={() => null}>
          <spriteMaterial map={gradeTexture(gradeOf(kindOf(unit))!, kindOf(unit).element)} transparent depthTest={false} />
        </sprite>
      )}
    </group>
  );
}

function Units() {
  const match = useGame((s) => s.match);
  const phase = useGame((s) => s.phase);
  const hoverHex = useGame((s) => s.hoverHex);
  const inspected = useGame((s) => s.inspected);
  const anim = useGame((s) => s.anim);
  const active = activeUnit(match);
  const marks = useTargetMarks();
  const summonDir = active && phase.kind === 'summon' ? summonDirToward(match, active.id, active.pos, phase.summonKind, hoverHex) : null;
  return (
    <>
      {match.units.map((u) => {
        let pos = u.pos;
        let facing: number = u.facing;
        if (anim && u.id === anim.actorId) {
          pos = anim.to;
          facing = anim.facing;
        } else if (active && u.id === active.id && phase.kind === 'summon' && summonDir !== null) facing = summonDir;
        return (
          <UnitView
            key={u.id}
            unit={u}
            displayPos={pos}
            facing={facing}
            isActive={active?.id === u.id}
            inspected={inspected.includes(u.id)}
            mark={marks.get(u.id)}
            clickThrough={phase.kind === 'summon'}
            showFacing={!anim && active?.id === u.id && phase.kind === 'turn'}
          />
        );
      })}
      {active && phase.kind === 'summon' && summonDir !== null && (
        <UnitView
          key={`summonGhost${summonDir}`}
          unit={{ id: -1, kind: phase.summonKind, side: active.side, pos: neighbor(active.pos, summonDir), facing: summonDir, hp: 10, av: 0, stranded: false }}
          displayPos={neighbor(active.pos, summonDir)}
          facing={summonDir}
          isActive={false}
          ghost
        />
      )}
    </>
  );
}

// ---------- projectiles ----------

function Projectile({ step }: { step: Extract<AnimStep, { kind: 'projectile' }> }) {
  const missile = attackStyle(step.by).missile;
  return missile ? <MissileShot step={step} missile={missile} /> : <PlainProjectile step={step} />;
}

/** Afterimages trailing a missile, each this far behind it (fraction of the flight). */
const TRAIL = [0.035, 0.07, 0.105];

/** A kind's own missile: its picture flies the arc, turning, spinning or wobbling, with a glow and a fading trail. */
function MissileShot({ step, missile }: { step: Extract<AnimStep, { kind: 'projectile' }>; missile: NonNullable<ReturnType<typeof attackStyle>['missile']> }) {
  const match = useGame((s) => s.match);
  const ref = useRef<THREE.Sprite>(null);
  const mat = useRef<THREE.SpriteMaterial>(null);
  const glow = useRef<THREE.Sprite>(null);
  const trail = useRef<(THREE.Sprite | null)[]>([]);
  const look = useMemo(() => missileLook(missile), [missile]);
  const tex = useMemo(() => missileTexture(missile), [missile]);
  const trailMats = useMemo(
    () => TRAIL.map(() => new THREE.SpriteMaterial({ map: tex, color: look.trail ?? '#ffffff', transparent: true, opacity: 0, depthTest: false, blending: THREE.AdditiveBlending, depthWrite: false })),
    [tex, look.trail],
  );
  const a = useMemo(() => worldAt(match, step.from).add(new THREE.Vector3(0, 0.7, 0)), [match, step.from]);
  const b = useMemo(() => worldAt(match, step.to).add(new THREE.Vector3(0, 0.7, 0)), [match, step.to]);
  useFrame(({ camera }) => {
    const anim = useGame.getState().anim;
    const sp = ref.current;
    if (!sp || !anim) return;
    const t = animElapsed(anim);
    const p = (t - step.t0) / (step.t1 - step.t0);
    const on = p >= 0 && p <= 1;
    sp.visible = on;
    if (glow.current) glow.current.visible = on && !!look.glow;
    if (!on) {
      for (const tr of trail.current) if (tr) tr.visible = false;
      return;
    }
    const arc = step.high ? 1.2 + 0.35 * a.distanceTo(b) : 0;
    const at = (q: number, out: THREE.Vector3) => {
      out.copy(a).lerp(b, q).setY(a.y + (b.y - a.y) * q + 4 * q * (1 - q) * arc);
      if (look.wobble) out.y += Math.sin(q * 18 + step.t0) * look.wobble * Math.sin(Math.PI * q);
      return out;
    };
    const cur = at(p, new THREE.Vector3());
    // the on-screen heading, for missiles that turn along their flight
    const s0 = cur.clone().project(camera);
    const s1 = at(Math.min(1, p + 0.02), new THREE.Vector3()).project(camera);
    const heading = Math.atan2(s1.y - s0.y, s1.x - s0.x);
    // it pops out at full size at launch, and swells a little as it lands
    const grow = Math.min(1, p / 0.12) * (1 + 0.15 * Math.max(0, (p - 0.85) / 0.15));
    const size = look.size * grow;
    const rot = look.orient ? heading : look.spin ? t * look.spin : 0;
    sp.position.copy(cur);
    sp.scale.set(size, size, 1);
    if (mat.current) mat.current.rotation = rot;
    if (glow.current) {
      glow.current.position.copy(cur);
      const g = size * 1.6 * (1 + 0.1 * Math.sin(t * 0.04));
      glow.current.scale.set(g, g, 1);
    }
    TRAIL.forEach((lag, i) => {
      const tr = trail.current[i];
      if (!tr) return;
      const q = p - lag;
      tr.visible = !!look.trail && q > 0;
      if (!tr.visible) return;
      at(q, tr.position);
      const k = 1 - (i + 1) / (TRAIL.length + 1);
      tr.scale.set(size * (0.6 + 0.35 * k), size * (0.6 + 0.35 * k), 1);
      trailMats[i].rotation = look.orient ? heading : look.spin ? (t - lag * (step.t1 - step.t0)) * look.spin : 0;
      trailMats[i].opacity = 0.5 * k;
    });
  });
  return (
    <>
      {look.glow && (
        <sprite ref={glow} visible={false} raycast={() => null} renderOrder={19}>
          <spriteMaterial map={lightTex} color={look.glow} transparent opacity={0.55} blending={THREE.AdditiveBlending} depthTest={false} depthWrite={false} />
        </sprite>
      )}
      {TRAIL.map((_, i) => (
        <sprite key={i} ref={(el) => (trail.current[i] = el)} visible={false} material={trailMats[i]} raycast={() => null} renderOrder={19} />
      ))}
      <sprite ref={ref} visible={false} raycast={() => null} renderOrder={20}>
        <spriteMaterial ref={mat} map={tex} transparent depthTest={false} />
      </sprite>
    </>
  );
}

function PlainProjectile({ step }: { step: Extract<AnimStep, { kind: 'projectile' }> }) {
  const match = useGame((s) => s.match);
  const ref = useRef<THREE.Sprite>(null);
  const mat = useRef<THREE.SpriteMaterial>(null);
  const tex = useMemo(() => projectileTexture(step.style, step.element, step.heal), [step.style, step.element, step.heal]);
  const a = useMemo(() => worldAt(match, step.from).add(new THREE.Vector3(0, 0.7, 0)), [match, step.from]);
  const b = useMemo(() => worldAt(match, step.to).add(new THREE.Vector3(0, 0.7, 0)), [match, step.to]);
  const tmp = useMemo(() => new THREE.Vector3(), []);
  useFrame(({ camera }) => {
    const anim = useGame.getState().anim;
    const sp = ref.current;
    if (!sp || !anim) return;
    const t = animElapsed(anim);
    const p = (t - step.t0) / (step.t1 - step.t0);
    sp.visible = p >= 0 && p <= 1;
    if (!sp.visible) return;
    // High: a tall lob that grows with distance. Direct: a straight line.
    const arc = step.high ? 1.2 + 0.35 * a.distanceTo(b) : 0;
    const at = (q: number) => tmp.copy(a).lerp(b, q).setY(a.y + (b.y - a.y) * q + 4 * q * (1 - q) * arc);
    const cur = at(p).clone();
    sp.position.copy(cur);
    if (mat.current) {
      if (step.style === 'arrow') {
        // point along the on-screen velocity
        const next = at(Math.min(1, p + 0.02)).clone();
        const s0 = cur.clone().project(camera);
        const s1 = next.project(camera);
        mat.current.rotation = Math.atan2(s1.y - s0.y, s1.x - s0.x);
      } else {
        mat.current.rotation += 0.2;
        const pulse = 1 + Math.sin(t * 0.03) * 0.15;
        sp.scale.set(0.6 * pulse, 0.6 * pulse, 1);
      }
    }
  });
  return (
    <sprite ref={ref} visible={false} scale={step.style === "arrow" ? [0.8, 0.4, 1] : [0.6, 0.6, 1]} raycast={() => null}>
      <spriteMaterial ref={mat} map={tex} transparent depthTest={false} />
    </sprite>
  );
}


/** The bright light on the summoned hex and the familiar fading in inside it. */
/** A summoning circle: two rings, a six-pointed star and a ring of rune ticks (white; tinted by its material). */
const runeCircleTex = (() => {
  const n = 256;
  const cv = document.createElement('canvas');
  cv.width = cv.height = n;
  const ctx = cv.getContext('2d')!;
  const c = n / 2;
  ctx.strokeStyle = '#ffffff';
  ctx.fillStyle = '#ffffff';
  ctx.lineCap = 'round';
  const ring = (r: number, w: number) => {
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.arc(c, c, r, 0, Math.PI * 2);
    ctx.stroke();
  };
  ring(122, 5);
  ring(104, 3);
  ring(58, 3);
  // runes between the outer rings: short marks of a few kinds
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    ctx.save();
    ctx.translate(c + Math.cos(a) * 113, c + Math.sin(a) * 113);
    ctx.rotate(a + Math.PI / 2);
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    const k = i % 4;
    if (k === 0) (ctx.moveTo(-4, -5), ctx.lineTo(0, 5), ctx.lineTo(4, -5));
    else if (k === 1) (ctx.moveTo(0, -5), ctx.lineTo(0, 5), ctx.moveTo(-4, 0), ctx.lineTo(4, 0));
    else if (k === 2) ctx.arc(0, 0, 4, 0, Math.PI * 1.5);
    else (ctx.moveTo(-4, 5), ctx.lineTo(0, -5), ctx.lineTo(4, 5), ctx.moveTo(-2, 1), ctx.lineTo(2, 1));
    ctx.stroke();
    ctx.restore();
  }
  // a six-pointed star inside
  ctx.lineWidth = 3;
  for (const off of [0, Math.PI / 3]) {
    ctx.beginPath();
    for (let i = 0; i <= 3; i++) {
      const a = off + (i / 3) * Math.PI * 2 - Math.PI / 2;
      const x = c + Math.cos(a) * 100;
      const y = c + Math.sin(a) * 100;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
})();
const runeCircleGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);

const MOTES = 12;
const SPARKS = 16;

/**
 * A Summon (see the 'summon' animation step): a rune circle draws itself on the hex, a
 * column of light rises with motes spiralling up into it, the Familiar forms in the light
 * above and drops onto the hex, then a shockwave and a burst of sparks; from Grade 7 the
 * board shakes as it lands. Everything grows with its Grade.
 */
function SummonFx({ step }: { step: Extract<AnimStep, { kind: 'summon' }> }) {
  const match = useGame((s) => s.match);
  const { camera } = useThree();
  const circle = useRef<THREE.Mesh>(null);
  const circleMat = useRef<THREE.MeshBasicMaterial>(null);
  const column = useRef<THREE.Sprite>(null);
  const columnMat = useRef<THREE.SpriteMaterial>(null);
  const motes = useRef<THREE.Group>(null);
  const sparks = useRef<THREE.Group>(null);
  const shock = useRef<THREE.Mesh>(null);
  const shockMat = useRef<THREE.MeshBasicMaterial>(null);
  const body = useRef<THREE.SpriteMaterial>(null);
  const bodySprite = useRef<THREE.Sprite>(null);
  const shaken = useRef(new THREE.Vector3());
  const base = useMemo(() => standAt(match, step.summonKind, step.target), [match, step.summonKind, step.target]);
  const size = spriteWorldSize(step.summonKind);
  const lift = size / 2 - spriteFeetOffset(step.summonKind) + 0.05;
  const color = useMemo(() => new THREE.Color(step.element ? ELEMENT_COLORS[step.element] : '#c9b8f0').lerp(new THREE.Color('#ffffff'), 0.25), [step.element]);
  /** How much bigger everything is for a higher Grade. */
  const big = 0.85 + 0.05 * step.grade;
  const moteMats = useMemo(() => Array.from({ length: MOTES }, () => new THREE.SpriteMaterial({ map: lightTex, color, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false })), [color]);
  const sparkMats = useMemo(() => Array.from({ length: SPARKS }, () => new THREE.SpriteMaterial({ map: lightTex, color, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false })), [color]);
  useEffect(
    () => () => {
      moteMats.forEach((m) => m.dispose());
      sparkMats.forEach((m) => m.dispose());
      // never leave the camera shaken
      camera.position.sub(shaken.current);
      shaken.current.set(0, 0, 0);
    },
    [moteMats, sparkMats, camera],
  );
  useFrame(() => {
    const anim = useGame.getState().anim;
    // undo last frame's shake before anything else
    camera.position.sub(shaken.current);
    shaken.current.set(0, 0, 0);
    if (!anim) return;
    const t = animElapsed(anim);
    const p = (t - step.t0) / (step.t1 - step.t0);
    const { circleStart, circleFull, columnStart, formStart, land } = SUMMON_PHASES;
    const span = (a: number, b: number) => Math.max(0, Math.min(1, (p - a) / (b - a)));
    // the circle draws itself (grows and turns), flares on landing, then fades
    if (circle.current && circleMat.current) {
      const draw = span(circleStart, circleFull);
      const after = span(land, 1);
      circle.current.visible = p >= circleStart && p <= 1;
      const sc = (0.5 + 0.6 * easeOut(draw)) * 1.7 * big;
      circle.current.scale.set(sc, 1, sc);
      circle.current.rotation.y = p * 2.2;
      circleMat.current.opacity = draw * (1 - after) * 0.9 + (p >= land && p < land + 0.06 ? 0.4 : 0);
    }
    // the column of light rises, at its brightest as the Familiar forms, gone soon after it lands
    if (column.current && columnMat.current) {
      const up = span(columnStart, formStart + 0.08);
      const out = span(land, land + 0.15);
      column.current.visible = up > 0 && out < 1;
      const tall = (0.5 + 3.2 * easeOut(up)) * big;
      column.current.scale.set((0.9 + 0.4 * up) * big * (1 - 0.6 * out), tall, 1);
      column.current.position.y = tall / 2;
      columnMat.current.opacity = 0.85 * up * (1 - out);
    }
    // motes spiral up from the circle into the light
    if (motes.current) {
      const k = span(columnStart, land);
      motes.current.visible = k > 0 && k < 1;
      motes.current.children.forEach((o, i) => {
        const ph = (i / MOTES + k * 1.4) % 1;
        const a = (i / MOTES) * Math.PI * 2 + k * 9;
        const r = (0.95 - 0.75 * ph) * big;
        o.position.set(Math.cos(a) * r, 0.1 + ph * 1.6 * big, Math.sin(a) * r);
        o.scale.setScalar(0.18 + 0.1 * Math.sin(i + t * 0.01));
        moteMats[i].opacity = Math.sin(ph * Math.PI) * (1 - k * 0.3);
      });
    }
    // the Familiar forms in the light above the hex, then drops onto it with a little squash
    const form = span(formStart, land);
    if (body.current && bodySprite.current) {
      bodySprite.current.visible = p >= formStart;
      const fall = easeIn(form);
      const hover = 1.1 * big * (1 - fall);
      const squash = p >= land ? Math.sin(span(land, land + 0.1) * Math.PI) * 0.14 : 0;
      bodySprite.current.position.set(0, lift + hover - (size * squash) / 2, 0);
      bodySprite.current.scale.set(size * (1 + squash * 0.6), size * (1 - squash), 1);
      body.current.opacity = Math.min(1, form * 1.4);
      body.current.color.copy(color).lerp(new THREE.Color('#ffffff'), 0.5).multiplyScalar(1 + (1 - form) * 1.6).lerp(new THREE.Color('#ffffff'), form);
      const tex = unitFrameTexture(step.summonKind, step.side, idleFrameAt(performance.now(), 0), step.facing);
      if (body.current.map !== tex) body.current.map = tex;
    }
    // landing: a shockwave over the ground and a burst of sparks
    const boom = span(land, land + 0.24);
    if (shock.current && shockMat.current) {
      shock.current.visible = p >= land && boom < 1;
      const sc = (1 + 3 * easeOut(boom)) * big;
      shock.current.scale.set(sc, 1, sc);
      shockMat.current.opacity = 0.95 * (1 - boom);
    }
    if (sparks.current) {
      sparks.current.visible = p >= land && boom < 1;
      sparks.current.children.forEach((o, i) => {
        const a = (i / SPARKS) * Math.PI * 2 + i * 0.37;
        const r = 1.5 * big * easeOut(boom) * (0.7 + (i % 3) * 0.2);
        o.position.set(Math.cos(a) * r, 0.3 + (1.2 + (i % 4) * 0.2) * boom - 1.6 * boom * boom, Math.sin(a) * r);
        o.scale.setScalar(0.22 * (1 - boom * 0.5));
        sparkMats[i].opacity = 1 - boom;
      });
    }
    // a heavy one shakes the board as it lands
    if (step.grade >= SUMMON_SHAKE_GRADE && p >= land && p < land + 0.12) {
      const k = 1 - span(land, land + 0.12);
      const amt = 0.07 * k * (step.grade / 10);
      shaken.current.set(Math.sin(t * 0.21) * amt, Math.cos(t * 0.17) * amt, 0);
      camera.position.add(shaken.current);
    }
  });
  return (
    <group position={base}>
      <mesh ref={circle} geometry={runeCircleGeo} position={[0, 0.06, 0]} visible={false} raycast={() => null} renderOrder={9}>
        <meshBasicMaterial ref={circleMat} map={runeCircleTex} color={color} transparent opacity={0} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
      </mesh>
      <sprite ref={column} visible={false} raycast={() => null} renderOrder={12}>
        <spriteMaterial ref={columnMat} map={lightTex} color={color} transparent opacity={0} blending={THREE.AdditiveBlending} depthWrite={false} />
      </sprite>
      <group ref={motes} visible={false}>
        {moteMats.map((m, i) => (
          <sprite key={i} material={m} raycast={() => null} renderOrder={13} />
        ))}
      </group>
      <sprite ref={bodySprite} visible={false} scale={[size, size, 1]} position={[0, lift, 0]} raycast={() => null} renderOrder={11}>
        <spriteMaterial ref={body} map={unitTexture(step.summonKind, step.side)} transparent opacity={0} alphaTest={0.05} depthWrite={false} />
      </sprite>
      <mesh ref={shock} geometry={shockGeo} visible={false} position={[0, 0.07, 0]} raycast={() => null} renderOrder={11}>
        <meshBasicMaterial ref={shockMat} color={color} transparent opacity={0} depthWrite={false} side={THREE.DoubleSide} toneMapped={false} />
      </mesh>
      <group ref={sparks} visible={false}>
        {sparkMats.map((m, i) => (
          <sprite key={i} material={m} raycast={() => null} renderOrder={13} />
        ))}
      </group>
    </group>
  );
}

/** A Burst: a glowing ring sweeping out over the ground, with a flash at the caster. */
function BurstFx({ step }: { step: Extract<AnimStep, { kind: 'burst' }> }) {
  const match = useGame((s) => s.match);
  const ring = useRef<THREE.Mesh>(null);
  const flash = useRef<THREE.Mesh>(null);
  const centre = useMemo(() => worldAt(match, step.at), [match, step.at]);
  const color = useMemo(() => new THREE.Color(step.element ? ELEMENT_COLORS[step.element] : '#c9b8f0').lerp(new THREE.Color('#ffffff'), 0.25), [step.element]);
  // hex centres are √3 apart: the wave reaches the far edge of the outer ring
  const maxR = (step.radius + 0.5) * Math.sqrt(3);
  const marked = useRef(false);
  useFrame(() => {
    const anim = useGame.getState().anim;
    if (!anim || !ring.current || !flash.current) return;
    const p = (animElapsed(anim) - step.t0) / (step.t1 - step.t0);
    // the caster's own mark, flung out around the wave (flames, bolts, cracks)
    if (step.by && !marked.current && p >= 0.3) {
      marked.current = true;
      const mark = attackStyle(step.by).mark;
      const n = 4 + 2 * step.radius;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        const r = maxR * 0.55;
        spawnMark(mark, new THREE.Vector3(centre.x + Math.cos(a) * r, centre.y + (mark === 'quake' ? 0.5 : 0.35), centre.z + Math.sin(a) * r), step.element);
      }
    }
    const on = p >= 0 && p <= 1;
    ring.current.visible = flash.current.visible = on;
    if (!on) return;
    const e = 1 - (1 - p) * (1 - p); // ease out
    const r = Math.max(0.05, e * maxR);
    ring.current.scale.set(r, r, r);
    (ring.current.material as THREE.MeshBasicMaterial).opacity = 0.85 * (1 - p);
    const f = Math.max(0, 1 - p * 3);
    flash.current.scale.set(0.3 + f * 0.6, 0.3 + f * 0.6, 0.3 + f * 0.6);
    (flash.current.material as THREE.MeshBasicMaterial).opacity = f;
  });
  return (
    <group position={[centre.x, centre.y + 0.08, centre.z]}>
      <mesh ref={ring} rotation={[-Math.PI / 2, 0, 0]} visible={false} raycast={() => null} renderOrder={20}>
        <ringGeometry args={[0.82, 1, 48]} />
        <meshBasicMaterial color={color} transparent depthTest={false} side={THREE.DoubleSide} toneMapped={false} />
      </mesh>
      <mesh ref={flash} position={[0, 0.5, 0]} visible={false} raycast={() => null} renderOrder={20}>
        <sphereGeometry args={[1, 16, 12]} />
        <meshBasicMaterial color={color} transparent depthTest={false} toneMapped={false} />
      </mesh>
    </group>
  );
}

/**
 * A spell's windup: a ball of light gathering in front of the caster (toward its target);
 * a Burst's: a ring of light closing in on it from beyond its reach.
 */
function WindupFx({ step }: { step: Extract<AnimStep, { kind: 'windup' }> }) {
  const match = useGame((s) => s.match);
  const orb = useRef<THREE.Sprite>(null);
  const orbMat = useRef<THREE.SpriteMaterial>(null);
  const ring = useRef<THREE.Mesh>(null);
  const ringMat = useRef<THREE.MeshBasicMaterial>(null);
  const at = useMemo(() => {
    const a = worldAt(match, step.from);
    const toward = worldAt(match, step.target).sub(a).setY(0);
    if (toward.lengthSq() > 1e-6) a.addScaledVector(toward.normalize(), 0.3);
    return a;
  }, [match, step.from, step.target]);
  const centre = useMemo(() => worldAt(match, step.from), [match, step.from]);
  const color = useMemo(() => windupColor(step), [step]);
  useFrame(() => {
    const anim = useGame.getState().anim;
    if (!anim) return;
    const t = animElapsed(anim);
    const p = (t - step.t0) / (step.t1 - step.t0);
    const on = p >= 0 && p <= 1;
    if (orb.current && orbMat.current) {
      orb.current.visible = on && step.style === 'cast';
      if (orb.current.visible) {
        const sc = 0.15 + 0.75 * easeOut(p) + 0.06 * Math.sin(t * 0.06);
        orb.current.scale.set(sc, sc, 1);
        orbMat.current.opacity = Math.min(1, p * 1.6);
      }
    }
    if (ring.current && ringMat.current) {
      ring.current.visible = on && step.style === 'gather';
      if (ring.current.visible) {
        const r = 2.4 - 1.9 * easeIn(p);
        ring.current.scale.set(r, r, r);
        ringMat.current.opacity = 0.25 + 0.7 * p;
      }
    }
  });
  const missile = step.style !== 'gather' && !!attackStyle(step.by).missile;
  if (step.style === 'draw') return missile ? <WindupMissile step={step} at={at} /> : null;
  return (
    <>
      {missile && <WindupMissile step={step} at={at} />}
      <sprite ref={orb} visible={false} position={[at.x, at.y + 0.75, at.z]} raycast={() => null} renderOrder={21}>
        <spriteMaterial ref={orbMat} map={lightTex} color={color} transparent opacity={0} blending={THREE.AdditiveBlending} depthTest={false} depthWrite={false} />
      </sprite>
      <mesh ref={ring} visible={false} position={[centre.x, centre.y + 0.08, centre.z]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null} renderOrder={20}>
        <ringGeometry args={[0.86, 1, 48]} />
        <meshBasicMaterial ref={ringMat} color={color} transparent opacity={0} depthTest={false} side={THREE.DoubleSide} toneMapped={false} />
      </mesh>
    </>
  );
}

/** As a blow lands: the attacker's mark on each unit hit (drawn by MarkLayer). */
function HitMarks({ step }: { step: Extract<AnimStep, { kind: 'hit' }> }) {
  const fired = useRef(false);
  useFrame(() => {
    const anim = useGame.getState().anim;
    if (!anim || fired.current || animElapsed(anim) < step.t0) return;
    fired.current = true;
    const mark = attackStyle(step.by).mark;
    const element = step.by ? kindOf(step.by).element : null;
    for (const id of step.unitIds) {
      const at = anchorSources.get(`body:${id}`)?.();
      if (at) spawnMark(mark, at, element);
    }
  });
  return null;
}

/** The missile forming at the launch point during the windup: it grows, shimmering, aimed at the target. */
function WindupMissile({ step, at }: { step: Extract<AnimStep, { kind: 'windup' }>; at: THREE.Vector3 }) {
  const match = useGame((s) => s.match);
  const missile = attackStyle(step.by).missile!;
  const look = useMemo(() => missileLook(missile), [missile]);
  const tex = useMemo(() => missileTexture(missile), [missile]);
  const ref = useRef<THREE.Sprite>(null);
  const mat = useRef<THREE.SpriteMaterial>(null);
  const target = useMemo(() => worldAt(match, step.target).add(new THREE.Vector3(0, 0.7, 0)), [match, step.target]);
  useFrame(({ camera }) => {
    const anim = useGame.getState().anim;
    const sp = ref.current;
    if (!anim || !sp || !mat.current) return;
    const t = animElapsed(anim);
    const p = (t - step.t0) / (step.t1 - step.t0);
    // it appears a little into the windup, and is whole as the shot leaves
    sp.visible = p >= 0.2 && p <= 1;
    if (!sp.visible) return;
    const k = easeOut((p - 0.2) / 0.8);
    const s = look.size * (0.3 + 0.7 * k) * (1 + 0.05 * Math.sin(t * 0.08));
    sp.scale.set(s, s, 1);
    sp.position.set(at.x, at.y + 0.75 + 0.05 * k, at.z);
    if (look.orient) {
      const s0 = sp.position.clone().project(camera);
      const s1 = target.clone().project(camera);
      mat.current.rotation = Math.atan2(s1.y - s0.y, s1.x - s0.x);
    } else mat.current.rotation = look.spin ? t * look.spin * 2 : 0;
    mat.current.opacity = Math.min(1, (p - 0.2) * 4);
  });
  return (
    <sprite ref={ref} visible={false} raycast={() => null} renderOrder={22}>
      <spriteMaterial ref={mat} map={tex} transparent opacity={0} depthTest={false} />
    </sprite>
  );
}

function EmpowerStep({ step }: { step: Extract<AnimStep, { kind: 'empower' }> }) {
  const match = useGame((s) => s.match);
  const from = useMemo(() => worldAt(match, step.from), [match, step.from]);
  const to = useMemo(() => worldAt(match, step.to), [match, step.to]);
  return <EmpowerFx step={step} from={from} to={to} />;
}

function StoneHealStep({ step }: { step: Extract<AnimStep, { kind: 'stoneHeal' }> }) {
  const match = useGame((s) => s.match);
  const at = useMemo(() => worldAt(match, step.hex), [match, step.hex]);
  return <StoneHealFx step={step} at={at} />;
}

function Projectiles() {
  const anim = useGame((s) => s.anim);
  if (!anim) return null;
  return (
    <>
      {anim.steps.map((st, i) =>
        st.kind === 'projectile' ? (
          <Projectile key={`${anim.start}:${i}`} step={st} />
        ) : st.kind === 'summon' ? (
          <SummonFx key={`${anim.start}:${i}`} step={st} />
        ) : st.kind === 'burst' ? (
          <BurstFx key={`${anim.start}:${i}`} step={st} />
        ) : st.kind === 'hit' ? (
          <HitMarks key={`${anim.start}:${i}`} step={st} />
        ) : st.kind === 'windup' ? (
          <WindupFx key={`${anim.start}:${i}`} step={st} />
        ) : st.kind === 'empower' ? (
          <EmpowerStep key={`${anim.start}:${i}`} step={st} />
        ) : st.kind === 'stoneHeal' ? (
          <StoneHealStep key={`${anim.start}:${i}`} step={st} />
        ) : null,
      )}
    </>
  );
}

// ---------- the Tutorial's pointers ----------

const FOCUS_MAX = 6;
const focusGeo = new THREE.RingGeometry(0.6, 0.92, 6).rotateX(-Math.PI / 2).rotateY(Math.PI / 6);

/** Gold rings pulsing on the hexes the Coach points at. */
function TutorialFocus() {
  const match = useGame((s) => s.match);
  const step = useTutorial((s) => `${s.lesson}:${s.step}:${s.complete}`);
  const hexes = useMemo(() => (useTutorial.getState().complete ? [] : focusHexes().slice(0, FOCUS_MAX)), [match, step]); // eslint-disable-line react-hooks/exhaustive-deps
  const refs = useRef<(THREE.Mesh | null)[]>([]);
  const mats = useMemo(() => Array.from({ length: FOCUS_MAX }, () => new THREE.MeshBasicMaterial({ color: '#ffd23f', transparent: true, depthTest: false, toneMapped: false })), []);
  useFrame(() => {
    const t = performance.now() / 1000;
    for (let i = 0; i < FOCUS_MAX; i++) {
      const m = refs.current[i];
      if (!m) continue;
      const k = 0.5 + 0.5 * Math.sin(t * 5);
      m.scale.setScalar(1 + 0.08 * k);
      mats[i].opacity = 0.45 + 0.5 * k;
    }
  });
  return (
    <>
      {hexes.map((h, i) => {
        const p = worldAt(match, h);
        return <mesh key={i} ref={(el) => (refs.current[i] = el)} geometry={focusGeo} material={mats[i]} position={[p.x, p.y + 0.06, p.z]} renderOrder={13} raycast={() => null} />;
      })}
    </>
  );
}

// ---------- projection of overlay anchors ----------

function Projector() {
  const v = useMemo(() => new THREE.Vector3(), []);
  useFrame(({ camera, size }) => {
    for (const [id, src] of anchorSources) {
      const w = src();
      if (!w) continue;
      v.copy(w).project(camera);
      anchorPositions.set(id, { x: ((v.x + 1) / 2) * size.width, y: ((1 - v.y) / 2) * size.height });
    }
  });
  return null;
}

// ---------- scene ----------

function Scene() {
  const match = useGame((s) => s.match);
  const theme = themeOf(match.map.theme);
  const setHoverHex = useGame((s) => s.setHoverHex);
  const center = useMemo(() => {
    const xs = match.map.hexes.map((h) => hexToWorld(h.hex));
    const cx = xs.reduce((a, p) => a + p[0], 0) / xs.length;
    const cz = xs.reduce((a, p) => a + p[1], 0) / xs.length;
    return [cx, cz] as const;
  }, [match.map]);
  const { camera } = useThree();
  useEffect(() => {
    // straight-on: rows run across the screen, flat hex sides vertical
    camera.position.set(center[0], 24, center[1] + 26);
    camera.lookAt(center[0], 0, center[1]);
    camera.updateProjectionMatrix();
  }, [camera, center]);

  return (
    <>
      <color attach="background" args={[theme.background]} />
      <hemisphereLight args={['#dfe8ff', '#3a3320', 0.9]} />
      <directionalLight position={[10, 20, 8]} intensity={1.6} />
      <CameraControls />
      <group onPointerLeave={() => setHoverHex(null)}>
        {match.map.hexes.map((mh) => (
          <Tile
            key={hexKey(mh.hex)}
            mh={mh}
            theme={theme}
            owner={mh.terrain === 'stone' ? (match.stones.find((s) => hexEq(s.hex, mh.hex))?.owner ?? null) : undefined}
            depth={mh.terrain === 'pit' ? 0 : Math.max(0, match.waterLevel - mh.height)}
          />
        ))}
        {match.obstacles.map((o) => (
          <ObstacleView key={o.id} o={o} theme={theme} match={match} />
        ))}
      </group>
      <HeightEdges map={match.map} waterLevel={match.waterLevel} />
      <Water match={match} />
      <Highlights />
      <Units />
      <Projectiles />
      <TutorialFocus />
      <MarkLayer />
      <Projector />
    </>
  );
}

export function Board() {
  return (
    <>
    <Canvas orthographic camera={{ zoom: 38, near: -200, far: 400 }} dpr={1} gl={{ antialias: false }}>
      <Scene />
    </Canvas>
    <Overlay />
    </>
  );
}
