// The persistent in-match panels: the Info panel (what is under the pointer), the
// Summon panel (the Master's Loadout, to Summon from on its turn) and the END TURN
// button. The two panels can be dragged by their title and resized by their corner
// (keeping their proportions); each remembers where it was in this browser.

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { activeUnit, kindOf, type SideId } from '../rules';
import { onlineSide, summonOptions, useGame } from '../store';
import { useOnline } from '../online/session';
import { InfoContent } from './HoverCard';
import { LoadoutGrid } from './Hud';

interface PanelPlace {
  x: number;
  y: number;
  scale: number;
}

const PANEL_KEY = 'magica.panel.';
function loadPlace(id: string, fallback: PanelPlace): PanelPlace {
  try {
    const p = JSON.parse(localStorage.getItem(PANEL_KEY + id) ?? 'null');
    if (p && typeof p.x === 'number' && typeof p.y === 'number' && typeof p.scale === 'number') return p;
  } catch {
    /* storage unavailable */
  }
  return fallback;
}
function savePlace(id: string, p: PanelPlace) {
  try {
    localStorage.setItem(PANEL_KEY + id, JSON.stringify(p));
  } catch {
    /* storage unavailable */
  }
}

const MIN_SCALE = 0.6;
const MAX_SCALE = 1.8;

/**
 * A panel floating over the board. Its content is laid out at a fixed width and scaled
 * as a whole, so resizing keeps its proportions. `place`: where it starts, as a fraction
 * of the board from the left and top (`right`: anchored to the right edge instead).
 */
function FloatPanel({
  id,
  title,
  width,
  start,
  active = true,
  className = '',
  children,
}: {
  id: string;
  title: React.ReactNode;
  /** Its unscaled width; without one, as wide as its content. */
  width?: number;
  start: { x: number; y: number; right?: boolean };
  active?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  const outer = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const [place, setPlace] = useState<PanelPlace | null>(() => loadPlace(id, { x: NaN, y: NaN, scale: 1 }));
  const [size, setSize] = useState({ w: width ?? 0, h: 0 });
  const height = size.h;
  const w0 = width ?? size.w;
  // first visit: put it where `start` says, inside the board
  useLayoutEffect(() => {
    const board = outer.current?.parentElement;
    if (!board || !place || !Number.isNaN(place.x)) return;
    const W = board.clientWidth;
    if (!w0) return; // not measured yet
    const x = start.right ? W - w0 - start.x * W : start.x * W;
    setPlace({ x, y: start.y * board.clientHeight, scale: 1 });
  }, [place, start.right, start.x, start.y, w0]);
  // the content's natural height, for the scaled box
  useEffect(() => {
    const el = inner.current;
    if (!el) return;
    const measure = () => setSize((s) => (s.w === el.offsetWidth && s.h === el.offsetHeight ? s : { w: el.offsetWidth, h: el.offsetHeight }));
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    measure();
    return () => ro.disconnect();
  }, []);
  // keep it on the board when the window shrinks
  const clamp = (p: PanelPlace): PanelPlace => {
    const board = outer.current?.parentElement;
    if (!board) return p;
    // wholly on screen (a panel bigger than the board sits at its top-left)
    const w = w0 * p.scale;
    const h = height * p.scale;
    const x = Math.max(0, Math.min(p.x, board.clientWidth - w));
    const y = Math.max(0, Math.min(p.y, board.clientHeight - h));
    return { ...p, x, y };
  };
  // and stays so when the window (or the panel's content) changes size
  useEffect(() => {
    const fit = () => setPlace((p) => (p && !Number.isNaN(p.x) ? clamp(p) : p));
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, [w0, height]); // eslint-disable-line react-hooks/exhaustive-deps
  const drag = (e: React.PointerEvent, mode: 'move' | 'size') => {
    if (e.button !== 0 || !place) return;
    e.preventDefault();
    e.stopPropagation();
    const from = { x: e.clientX, y: e.clientY, place };
    const move = (ev: PointerEvent) => {
      const dx = ev.clientX - from.x;
      const dy = ev.clientY - from.y;
      if (mode === 'move') setPlace(clamp({ ...from.place, x: from.place.x + dx, y: from.place.y + dy }));
      else {
        // one scale for both directions: the corner follows the larger pull
        const wNow = (w0 || 1) * from.place.scale;
        const hNow = (height || 1) * from.place.scale;
        const k = Math.max((wNow + dx) / wNow, (hNow + dy) / hNow);
        setPlace(clamp({ ...from.place, scale: Math.max(MIN_SCALE, Math.min(MAX_SCALE, from.place.scale * k)) }));
      }
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      setPlace((p) => {
        if (p) savePlace(id, p);
        return p;
      });
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };
  const p = place && !Number.isNaN(place.x) ? place : null;
  const scale = p?.scale ?? 1;
  return (
    <div
      ref={outer}
      className={`float-panel ${active ? 'active' : 'passive'} ${className}`}
      style={{ left: p?.x ?? 0, top: p?.y ?? 0, width: w0 * scale, height: height * scale, visibility: p ? 'visible' : 'hidden' }}
      onPointerDown={(e) => e.stopPropagation()}
      onContextMenu={(e) => e.preventDefault()}
    >
      <div ref={inner} className="float-inner window" style={{ width: width ?? 'max-content', transform: `scale(${scale})` }}>
        <div className="float-title" onPointerDown={(e) => drag(e, 'move')}>
          {title}
        </div>
        <div className="float-body">{children}</div>
      </div>
      <div className="float-resize" onPointerDown={(e) => drag(e, 'size')} title="Drag to resize" />
    </div>
  );
}

/** The Side the person at this screen plays now (the active one in a hotseat match), or null when no Side is played here. */
export function viewerSide(): SideId | null {
  const g = useGame.getState();
  if (g.replay) return null;
  const mine = onlineSide();
  if (mine !== null) return mine;
  const m = g.match;
  const humans = ([0, 1] as SideId[]).filter((s) => !m.sides[s].ai);
  if (humans.length === 0) return null;
  if (humans.length === 1) return humans[0];
  const u = activeUnit(m);
  return u ? u.side : 0;
}

/** Info panel: the info card of the Unit or Obstacle under the pointer (else the last Unit hovered). */
export function InfoPanel() {
  return (
    <FloatPanel id="info" title="Info" width={250} start={{ x: 0.01, y: 0.2 }} className="info-panel">
      <InfoContent />
    </FloatPanel>
  );
}

/**
 * Summon panel: the Master's Loadout. Active (on its Master's turn, while a Summon is
 * still possible): click a Familiar, then a hex beside the Master. Passive otherwise.
 */
export function SummonPanel() {
  const match = useGame((s) => s.match);
  const phase = useGame((s) => s.phase);
  const pickSummon = useGame((s) => s.pickSummon);
  useGame((s) => s.replay);
  useOnline((s) => s.stage);
  const side = viewerSide();
  if (side === null) return null;
  const u = activeUnit(match);
  const myMaster = !!u && u.side === side && kindOf(u).isMaster && phase.kind !== 'idle';
  const options = myMaster ? summonOptions(match) : [];
  const ok = new Set(options.filter((o) => o.ok).map((o) => o.kind.id));
  const active = myMaster && ok.size > 0;
  return (
    <FloatPanel id="summon" title="Summon" start={{ x: 0.01, y: 0.18, right: true }} active={active} className="summon-float">
      <LoadoutGrid side={side} onPick={active ? pickSummon : undefined} canPick={(id) => ok.has(id)} picked={phase.kind === 'summon' ? phase.summonKind : null} />
      <div className="muted small float-hint">{active ? 'Click a Familiar, then a hex next to your Master.' : 'On your Master’s turn: click a Familiar to Summon it.'}</div>
    </FloatPanel>
  );
}

/**
 * END TURN (Space) while a person here plays the active Unit; ENEMY TURN, passive,
 * while the other Side plays. Hidden when no Side is played here.
 */
export function EndTurnButton() {
  const match = useGame((s) => s.match);
  const phase = useGame((s) => s.phase);
  const anim = useGame((s) => s.anim);
  const busy = useGame((s) => s.busy);
  const endTurn = useGame((s) => s.endTurn);
  useGame((s) => s.replay);
  useOnline((s) => s.stage);
  const side = viewerSide();
  if (side === null || match.winner !== null) return null;
  const mine = phase.kind !== 'idle' || (!!anim && activeUnit(match)?.side === side && !match.sides[side].ai && !busy);
  if (!mine)
    return (
      <div className="end-turn-wrap">
        <button className="end-turn passive" disabled>
          ENEMY TURN
        </button>
      </div>
    );
  return (
    <div className="end-turn-wrap">
      <button className="end-turn active" disabled={!!anim || busy} onClick={() => endTurn()} title="End this Unit's turn (Space)">
        END TURN <span className="key">Space</span>
      </button>
    </div>
  );
}
