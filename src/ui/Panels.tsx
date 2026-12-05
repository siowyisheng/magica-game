// The persistent in-match panels: the Info panel (what is under the pointer), the
// Summon panel (the Master's Loadout, to Summon from on its turn) and the END TURN
// button. The two panels can be dragged by their title and resized by their corner
// (keeping their proportions), and collapsed to their title by its chevron (or a
// double-click on it); each remembers where it was, and whether collapsed, in this browser.

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { activeUnit, kindOf, type SideId } from '../rules';
import { onlineSide, summonOptions, useGame } from '../store';
import { useOnline } from '../online/session';
import { useUiFocus } from '../tutorial/tutorial';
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

function loadCollapsed(id: string): boolean {
  try {
    return localStorage.getItem(PANEL_KEY + id + '.collapsed') === '1';
  } catch {
    return false;
  }
}
function saveCollapsed(id: string, collapsed: boolean) {
  try {
    localStorage.setItem(PANEL_KEY + id + '.collapsed', collapsed ? '1' : '0');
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
 * `openFor`: each time it changes to a new non-null value, a collapsed panel opens (for
 * that occasion only: the remembered state changes only by the person's own clicks).
 */
function FloatPanel({
  id,
  title,
  width,
  start,
  active = true,
  className = '',
  openFor = null,
  children,
}: {
  id: string;
  title: React.ReactNode;
  /** Its unscaled width; without one, as wide as its content. */
  width?: number;
  start: { x: number; y: number; right?: boolean };
  active?: boolean;
  className?: string;
  openFor?: string | null;
  children: React.ReactNode;
}) {
  const [collapsed, setCollapsed] = useState(() => loadCollapsed(id));
  const toggle = () =>
    setCollapsed((c) => {
      saveCollapsed(id, !c);
      return !c;
    });
  const lastOpenFor = useRef<string | null>(null);
  useEffect(() => {
    if (openFor !== null && openFor !== lastOpenFor.current) setCollapsed(false);
    lastOpenFor.current = openFor;
  }, [openFor]);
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
    const H = board.clientHeight;
    if (!w0 || !height) return; // not measured yet
    // below the Pause button when it shares the corner
    const top = board.getBoundingClientRect().top;
    const pause = start.right ? document.querySelector('.pause-btn')?.getBoundingClientRect() : undefined;
    const y = Math.max(start.y * H, pause ? pause.bottom - top + 10 : 0);
    // a right-hand panel starts above the menu below it; if that would shrink it a lot,
    // beside the menu instead, at a readable size
    const menu = start.right ? document.querySelector('.bottom-menu')?.getBoundingClientRect() : undefined;
    const above = Math.min(1, (H - y - (menu ? menu.height + 12 : 8)) / height);
    const beside = menu && above < 0.75;
    const scale = Math.max(MIN_SCALE, beside ? Math.min(1, (H - y - 8) / height) : above);
    const x = start.right ? W - w0 * scale - start.x * W - (beside ? menu.width + 8 : 0) : start.x * W;
    setPlace({ x, y, scale });
  }, [place, start.right, start.x, start.y, w0, height]);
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
      className={`float-panel ${active ? 'active' : 'passive'} ${collapsed ? 'collapsed' : ''} ${className}`}
      style={{ left: p?.x ?? 0, top: p?.y ?? 0, width: w0 * scale, height: height * scale, visibility: p ? 'visible' : 'hidden' }}
      onPointerDown={(e) => e.stopPropagation()}
      onContextMenu={(e) => e.preventDefault()}
    >
      <div ref={inner} className="float-inner window" style={{ width: width ?? 'max-content', transform: `scale(${scale})` }}>
        <div className="float-title" onPointerDown={(e) => drag(e, 'move')} onDoubleClick={toggle}>
          <span className="float-name">{title}</span>
          <button
            className="float-toggle"
            onPointerDown={(e) => e.stopPropagation()}
            onDoubleClick={(e) => e.stopPropagation()}
            onClick={toggle}
            title={collapsed ? 'Expand' : 'Collapse'}
            aria-label={`${collapsed ? 'Expand' : 'Collapse'} ${title}`}
            aria-expanded={!collapsed}
          >
            {collapsed ? '▸' : '▾'}
          </button>
        </div>
        {!collapsed && <div className="float-body">{children}</div>}
      </div>
      {!collapsed && <div className="float-resize" onPointerDown={(e) => drag(e, 'size')} title="Drag to resize" />}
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
  // the Planning Phase shows both Masters and Loadouts in its own panel, in this place
  const planning = useOnline((s) => s.stage === 'planning');
  if (planning) return null;
  return (
    <FloatPanel id="info" title="Info" width={210} start={{ x: 0.01, y: 0.2 }} className="info-panel">
      <InfoContent />
    </FloatPanel>
  );
}

/**
 * Summon panel: the Master's Loadout. Active (on its Master's turn, while a Summon is
 * still possible, and then opened if collapsed): click a Familiar, then a hex beside the
 * Master. Passive otherwise.
 */
export function SummonPanel() {
  const match = useGame((s) => s.match);
  const phase = useGame((s) => s.phase);
  const pickSummon = useGame((s) => s.pickSummon);
  useGame((s) => s.replay);
  const focus = useUiFocus('summon');
  const planning = useOnline((s) => s.stage === 'planning');
  const paused = useGame((s) => s.paused);
  const side = viewerSide();
  if (side === null || planning) return null;
  const u = activeUnit(match);
  const myMaster = !!u && u.side === side && kindOf(u).isMaster && phase.kind !== 'idle';
  const options = myMaster ? summonOptions(match) : [];
  const ok = new Set(options.filter((o) => o.ok).map((o) => o.kind.id));
  const active = myMaster && ok.size > 0 && !paused;
  return (
    <FloatPanel id="summon" title="Summon" start={{ x: 0.01, y: 0.22, right: true }} active={active} openFor={active ? `${match.clock}|${match.activeUnitId}` : null} className={`summon-float ${focus ? 'tut-focus' : ''}`}>
      <LoadoutGrid side={side} onPick={active ? pickSummon : undefined} canPick={(id) => ok.has(id)} picked={phase.kind === 'summon' ? phase.summonKind : null} />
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
  const paused = useGame((s) => s.paused);
  useGame((s) => s.replay);
  useOnline((s) => s.stage);
  const focus = useUiFocus('endTurn');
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
      <button className={`end-turn active ${focus ? 'tut-focus' : ''}`} disabled={!!anim || busy || paused} onClick={() => endTurn()} title="End this Unit's turn (Space)">
        END TURN <span className="key">Space</span>
      </button>
    </div>
  );
}
