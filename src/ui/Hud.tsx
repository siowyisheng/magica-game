// The top HUD, laid out like a fighting game's: each Side's Master HP and Mana run
// out from the centre to the screen edges (and deplete back toward it), with Income
// and Upkeep as thin bars below. The Game Clock sits between them; each Master's
// portrait and Army Value sit at the outer corners.

import { useEffect, useMemo, useRef, useState } from 'react';
import { create } from 'zustand';
import {
  alignmentBonus,
  ELEMENTS,
  FAMILIARS,
  formatClock,
  gradeOf,
  inRoster,
  isSignature,
  onMap,
  SIGNATURE_LIMIT,
  summonLimit,
  INCOME_MULTIPLIER,
  kindOf,
  MANA_MAX,
  MASTER_HP,
  manaIncome,
  nextIncomeAt,
  STONE_BASE,
  stonesControlled,
  timeOfDay,
  upkeep,
  type MatchState,
  type SideId,
} from '../rules';
import { onlineSide, summonOptions, useGame } from '../store';
import { useOnline } from '../online/session';
import { useUiFocus } from '../tutorial/tutorial';
import { loadIdentity } from '../online/api';
import { animElapsed } from '../anim';
import { ELEMENT_COLORS, SIDE_COLORS, SIDE_TEXT_COLORS, unitIconUrl, unitPortraitUrl } from '../render/sprites';
import { ClassIcon, Icon } from './icons';
import { SignatureStar } from './LoadoutView';
import { useLoadoutHover } from './HoverCard';
import { makePlan } from '../ai/plan';
import { GradeBadge } from './Grade';
import { viewerSide } from './Panels';

/** A Master's HP dividers: one per HP, a coloured one every 5 (so its HP reads at a glance), none beyond the HP it has. */
function hpMarks(hp: number): { at: number; cls: string }[] {
  return Array.from({ length: MASTER_HP - 1 }, (_, i) => i + 1)
    .filter((n) => n < hp)
    .map((n) => ({ at: n / MASTER_HP, cls: n % 5 === 0 ? 'five' : '' }));
}

/** How long the chunk just lost lingers before draining, and the pop number stays. */
const CHUNK_HOLD_MS = 450;
const CHUNK_DRAIN_MS = 550;

/** The Army Value: the total Cost of a Side's Familiars on the map (each Signature copy in full). */
export function armyValue(match: MatchState, side: SideId): number {
  return match.units.filter((u) => u.side === side && u.hp > 0 && !kindOf(u).isMaster).reduce((a, u) => a + kindOf(u).cost, 0);
}

/** A Master's HP as the board shows it: from each hit's impact on, before the turn ends. */
function useShownMasterHp(side: SideId): number {
  const match = useGame((s) => s.match);
  const master = match.units.find((u) => u.side === side && kindOf(u).isMaster);
  const [struck, setStruck] = useState<number | null>(null);
  useEffect(() => {
    let raf = 0;
    const loop = () => {
      const a = useGame.getState().anim;
      let hp: number | null = null;
      if (a && master) {
        const t = animElapsed(a);
        for (const imp of a.impacts) if (imp.unitId === master.id && t >= imp.t) hp = imp.hpAfter;
      }
      setStruck((x) => (x === hp ? x : hp));
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [master?.id]);
  return struck ?? master?.hp ?? 0;
}

/** The chunk a bar just lost (as fractions of its full length), shown lingering then draining. */
interface Chunk {
  key: number;
  /** Its own look, if not the bar's. */
  kind?: ChunkKind;
  from: number;
  to: number;
  amount: number;
}

/**
 * Watch `value` and report each drop (`when` says whether a drop counts), or each rise
 * with `rises`. Each chunk is removed on its own timer, which a later change never
 * cancels (a chunk left behind would replay its animation when its bar re-renders).
 */
function useDrops(value: number, scale: number, when: (prev: number, next: number) => boolean = () => true, rises = false): Chunk[] {
  const prev = useRef(value);
  const [chunks, setChunks] = useState<Chunk[]>([]);
  const whenRef = useRef(when);
  whenRef.current = when;
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(() => {
    const before = prev.current;
    prev.current = value;
    const changed = rises ? value > before : value < before;
    if (!changed || !whenRef.current(before, value)) return;
    const hi = Math.max(before, value);
    const lo = Math.min(before, value);
    const c: Chunk = { key: performance.now() + Math.random(), from: Math.min(1, hi / scale), to: Math.min(1, lo / scale), amount: hi - lo };
    setChunks((cs) => [...cs, c]);
    timers.current.push(setTimeout(() => setChunks((cs) => cs.filter((x) => x.key !== c.key)), CHUNK_HOLD_MS + CHUNK_DRAIN_MS + 400));
  }, [value, scale, rises]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  return chunks;
}

/** Restart a one-shot CSS animation class on an element (without re-mounting what's inside it). */
function replayClass(el: HTMLElement | null, cls: string) {
  if (!el) return;
  el.classList.remove(cls);
  void el.offsetWidth; // reflow, so the animation starts again
  el.classList.add(cls);
}

type ChunkKind = 'hp' | 'mana' | 'gain' | 'loss';

function ChunkView({ c, kind }: { c: Chunk; kind: ChunkKind }) {
  // Income: a gain glows gold then fades in place; a loss flashes violet and drains away
  if (kind === 'gain' || kind === 'loss')
    return (
      <>
        <div className={`hud-chunk ${kind}`} style={{ ['--from' as string]: c.from, ['--to' as string]: c.to, animationDuration: '1400ms' }} />
        <div className={`hud-loss ${kind}`} style={{ ['--at' as string]: (c.from + c.to) / 2 }}>
          {kind === 'gain' ? '+' : '−'}
          {c.amount}/h
        </div>
      </>
    );
  return (
    <>
      <div
        className={`hud-chunk ${kind}`}
        style={{ ['--from' as string]: c.from, ['--to' as string]: c.to, animationDuration: `${CHUNK_DRAIN_MS}ms`, animationDelay: `${CHUNK_HOLD_MS}ms` }}
      />
      <div className={`hud-loss ${kind}`} style={{ ['--at' as string]: (c.from + c.to) / 2 }}>
        −{c.amount}
      </div>
    </>
  );
}

/**
 * One bar running out from the centre (`fill` as a fraction of its full length; above 1
 * wraps into laps). `marks`: divider positions, as fractions of the full length.
 */
function Bar({ className, fill, chunks, kind, title, marks = [], spend }: { className: string; fill: number; chunks?: Chunk[]; kind?: ChunkKind; title?: string; marks?: (number | { at: number; cls: string })[]; spend?: { from: number; to: number; amount: number } }) {
  const lap1 = Math.min(1, Math.max(0, fill));
  const lap2 = Math.min(1, Math.max(0, fill - 1));
  const laps = Math.floor(Math.max(0, fill - 1e-9));
  return (
    <div className={`hud-bar ${className}`} title={title}>
      <div className="hud-fill" style={{ ['--f' as string]: lap1 }} />
      {lap2 > 0 && <div className="hud-fill lap2" style={{ ['--f' as string]: lap2 }} />}
      {laps >= 2 && <span className="hud-laps">×{laps + 1}</span>}
      {chunks?.map((c) => <ChunkView key={c.key} c={c} kind={c.kind ?? kind!} />)}
      {spend && (
        <>
          <div className="hud-chunk spend" style={{ ['--from' as string]: spend.from, ['--to' as string]: spend.to }} />
          <div className="hud-loss spend" style={{ ['--at' as string]: (spend.from + spend.to) / 2 }}>
            −{spend.amount}
          </div>
        </>
      )}
      {marks.map((m) => {
        const { at, cls } = typeof m === 'number' ? { at: m, cls: '' } : m;
        return <div key={at} className={`hud-mark ${cls}`} style={{ ['--at' as string]: at }} />;
      })}
    </div>
  );
}

function playerName(match: MatchState, side: SideId, online: ReturnType<typeof useOnline.getState>): string {
  if (match.sides[side].ai) return 'AI';
  const mine = onlineSide();
  if (mine !== null) return side === mine ? (online.me?.name ?? 'You') : (online.opponent?.name ?? 'Opponent');
  return loadIdentity()?.name ?? `Player ${side + 1}`;
}

function SideHud({ side }: { side: SideId }) {
  const match = useGame((s) => s.match);
  const online = useOnline();
  const master = match.units.find((u) => u.side === side && kindOf(u).isMaster);
  const mk = master ? kindOf(master) : null;
  // a fallen Master leaves the map, but stays in its portrait: the last one seen, else the match's start
  const startKind = useGame((s) => (s.replay?.replay.initial ?? s.recording?.initial)?.units.find((u) => u.side === side && kindOf(u).isMaster)?.kind ?? null);
  const lastKind = useRef<string | null>(null);
  if (master) lastKind.current = master.kind;
  const portraitKind = master?.kind ?? lastKind.current ?? startKind;
  const shownName = portraitKind ? kindOf(portraitKind).name : '';
  const hp = useShownMasterHp(side);
  const showPlans = useGame((s) => s.showPlans);
  const [loadoutOpen, setLoadoutOpen] = useState(false);
  // the Side the Summon panel shows already has its Loadout on screen: its portrait opens nothing
  useGame((s) => s.replay);
  const own = viewerSide() === side;
  const manaFocus = useUiFocus('mana');
  // the Cost of the Familiar its Master is about to Summon (hovered in the Summon panel, or being placed)
  const phase = useGame((s) => s.phase);
  const hoverSummon = useGame((s) => s.hoverSummon);
  const spendCost = useMemo(() => {
    const kindId = phase.kind === 'summon' ? phase.summonKind : phase.kind === 'turn' ? hoverSummon : null;
    if (!kindId || match.units.find((u) => u.id === match.activeUnitId)?.side !== side) return null;
    const o = summonOptions(match).find((x) => x.kind.id === kindId);
    return o?.ok ? o.kind.cost : null;
  }, [phase, hoverSummon, match, side]);
  // Mana paid at an hour mark shows as the running clock passes it
  const realMana = match.sides[side].mana;
  const shownClock = useShownClock((c) => c.clock);
  const settled = useRef({ mana: realMana, clock: match.clock });
  const running = shownClock !== null && shownClock < match.clock;
  if (!running) settled.current = { mana: realMana, clock: match.clock };
  const firstMark = (Math.floor(settled.current.clock / 60) + 1) * 60;
  const mana = running && settled.current.clock < match.clock && shownClock! < firstMark && firstMark <= match.clock ? settled.current.mana : realMana;
  // Mana per Stone-hour: the Master's MANA, with its Alignment at the next hour mark
  const mp = mk ? INCOME_MULTIPLIER * Math.max(0, (mk.stats.mana ?? 0) + alignmentBonus(mk.alignment, nextIncomeAt(match.clock))) : 0;
  const stones = stonesControlled(match, side);
  const gross = (STONE_BASE + stones) * mp;
  const upkeepOn = !!match.upkeep;
  const up = upkeepOn ? upkeep(match, side) : 0;
  // a Stone taken or lost: the Income bar shows the change in its own colour for a moment
  const stonesNow = useRef(stones);
  const stoneChange = (_: number, __: number) => stonesNow.current !== stones;
  const incomeGain = useDrops(gross, MANA_MAX, stoneChange, true);
  const incomeLoss = useDrops(gross, MANA_MAX, stoneChange);
  useEffect(() => {
    stonesNow.current = stones;
  });
  const net = manaIncome(match, side);
  const familiars = match.units.filter((u) => u.side === side && !kindOf(u).isMaster).length;
  const lastFamiliars = useRef(familiars);
  // Mana spent: a drop that came with a new Familiar (a Summon), not an hour of negative Income
  const manaChunks = useDrops(mana, MANA_MAX, () => familiars > lastFamiliars.current);
  useEffect(() => {
    lastFamiliars.current = familiars;
  });
  const hpChunks = useDrops(hp, MASTER_HP);
  const hpWrap = useRef<HTMLDivElement>(null);
  const lastShake = useRef(0);
  useEffect(() => {
    const k = hpChunks[hpChunks.length - 1]?.key ?? 0;
    if (k && k !== lastShake.current) {
      lastShake.current = k;
      replayClass(hpWrap.current, 'shake');
    }
  }, [hpChunks]);
  const base = STONE_BASE * mp;
  // where the base Income ends and each controlled Stone's share ends (on its lap of the bar)
  const stoneMarks = Array.from({ length: stones }, (_, i) => ((base + i * mp) % MANA_MAX) / MANA_MAX).filter((m) => m > 0);
  return (
    <div className={`hud-side s${side}`} style={{ ['--side' as string]: SIDE_COLORS[side], ['--side-text' as string]: SIDE_TEXT_COLORS[side] }}>
      <div className="hud-portrait">
        <div
          className={`hud-face ${own ? 'own' : loadoutOpen ? 'open' : ''}`}
          title={own ? undefined : "Show or hide this Master's Loadout"}
          role={own ? undefined : 'button'}
          tabIndex={own ? undefined : 0}
          aria-label={own ? undefined : `${shownName}'s Loadout`}
          aria-expanded={own ? undefined : loadoutOpen}
          onClick={() => !own && setLoadoutOpen((o) => !o)}
          onKeyDown={(e) => {
            if (own || e.key !== 'Enter') return;
            e.preventDefault();
            setLoadoutOpen((o) => !o);
          }}
          onContextMenu={(e) => {
            e.preventDefault();
            if (!own) setLoadoutOpen((o) => !o);
          }}
        >
          {portraitKind && <img src={unitPortraitUrl(portraitKind, side)} alt="" />}
        </div>
        <div className="hud-army" title="Army Value: the total Cost of this Side's Familiars on the map">
          <span className="lbl">ARMY</span>
          <span>{armyValue(match, side)}</span>
        </div>
      </div>
      <div className="hud-bars">
        <div ref={hpWrap} className="hud-hp-wrap">
          <Bar
            className="hp"
            fill={hp / MASTER_HP}
            chunks={hpChunks}
            kind="hp"
            title={`${shownName || 'Master'}: ${hp}/${MASTER_HP} HP`}
            marks={hpMarks(hp)}
          />
          <span className="hud-num hp">{hp}</span>
        </div>
        <div className={`hud-mana-wrap ${manaFocus && own ? 'tut-focus' : ''}`}>
          <Bar
            className="mana"
            fill={mana / MANA_MAX}
            chunks={manaChunks}
            kind="mana"
            title={`Mana ${mana}/${MANA_MAX}`}
            spend={spendCost !== null ? { from: Math.min(1, mana / MANA_MAX), to: Math.max(0, (mana - spendCost) / MANA_MAX), amount: spendCost } : undefined}
          />
          <span className="hud-num mana">{mana}</span>
        </div>
        <div className={`hud-econ ${upkeepOn ? '' : 'no-upkeep'}`}>
          <Bar className="income" fill={gross / MANA_MAX} marks={stoneMarks} chunks={[...incomeGain.map((c) => ({ ...c, kind: 'gain' as const })), ...incomeLoss.map((c) => ({ ...c, kind: 'loss' as const }))]} kind="gain" />
          {upkeepOn && <Bar className="upkeep" fill={up / MANA_MAX} />}
          <span className="hud-num econ">{Math.abs(net)}</span>
          <div className="hud-tip">
            Income +{gross} ({base ? `base ${base} + ` : ''}{stones} Stone{stones === 1 ? '' : 's'} × {mp}{stones ? '' : ': take a Stone to earn Mana'}){upkeepOn ? ` · Upkeep −${up}` : ''} · Net {net >= 0 ? '+' : ''}
            {net}/h
          </div>
        </div>
        <div className="hud-names">
          <b>{shownName}</b> <span>{playerName(match, side, online)}</span>
        </div>
        {showPlans && match.sides[side].ai && match.winner === null && <AiPlanLine side={side} />}
      </div>
      {loadoutOpen && !own && <PortraitLoadout side={side} name={shownName} onClose={() => setLoadoutOpen(false)} />}
    </div>
  );
}

/** One line: what an AI Side is trying to do (docs/ai-plan.md). */
function AiPlanLine({ side }: { side: SideId }) {
  const match = useGame((s) => s.match);
  const text = useMemo(() => makePlan(match, side).text, [match, side]);
  return (
    <div className="hud-plan" title="The AI's Plan this turn">
      {text}
    </div>
  );
}

/**
 * A Master's Loadout, hanging below its portrait: its Familiars by Element, cheapest
 * first, the Signature starred, those already on the map and those it can't afford yet marked.
 */
function PortraitLoadout({ side, name, onClose }: { side: SideId; name: string; onClose: () => void }) {
  return (
    <div className="portrait-loadout window">
      <div className="pl-head">
        <span>{name ? `${name}’s Loadout` : 'Loadout'}</span>
        <button className="pl-close" onClick={onClose} title="Close (Esc)" aria-label="Close" data-escape>
          ✕
        </button>
      </div>
      <LoadoutGrid side={side} />
    </div>
  );
}

/**
 * A Side's Loadout as tiles in Element rows (the Master's portrait view and the Summon
 * panel). With `onPick`, the Familiars `canPick` allows are buttons; `picked` is highlighted.
 */
export function LoadoutGrid({ side, onPick, canPick, picked }: { side: SideId; onPick?: (id: string) => void; canPick?: (id: string) => boolean; picked?: string | null }) {
  const match = useGame((s) => s.match);
  const mana = match.sides[side].mana;
  useEffect(() => () => useLoadoutHover.setState({ kind: null }), []);
  return (
    <div className="loadout-grid">
      {ELEMENTS.map((e) => {
        const row = FAMILIARS.filter((k) => k.element === e && inRoster(match, side, k.id))
          .slice()
          .sort((a, b) => a.cost - b.cost);
        if (!row.length) return null;
        return (
          <div key={e} className="summon-row">
            {row.map((k) => {
              const sig = isSignature(match, side, k.id);
              const have = onMap(match, side, k.id);
              const full = have >= summonLimit(match, side, k.id);
              const poor = mana < k.cost;
              const pickable = !!onPick && (canPick?.(k.id) ?? true);
              const enter = () => {
                useLoadoutHover.setState({ kind: { id: k.id, side, signature: sig } });
                if (onPick) useGame.getState().setHoverSummon(k.id);
              };
              const leave = () => {
                useLoadoutHover.setState({ kind: null });
                if (onPick) useGame.getState().setHoverSummon(null);
              };
              return (
                <div
                  key={k.id}
                  role={onPick ? 'button' : undefined}
                  aria-disabled={onPick ? !pickable : undefined}
                  className={`summon-tile ${full || poor ? 'disabled' : ''} ${full ? 'full' : ''} ${poor ? 'poor' : ''} ${pickable ? 'pickable' : ''} ${picked === k.id ? 'picked' : ''}`}
                  style={{ background: `${ELEMENT_COLORS[e]}2e`, borderColor: `${ELEMENT_COLORS[e]}66` }}
                  tabIndex={onPick ? 0 : undefined}
                  aria-label={onPick ? `${k.name}, ${k.cost} Mana` : undefined}
                  onClick={pickable ? () => onPick!(k.id) : undefined}
                  onKeyDown={(ev) => {
                    if (ev.key !== 'Enter' || !pickable) return;
                    ev.preventDefault();
                    onPick!(k.id);
                  }}
                  onFocus={enter}
                  onBlur={leave}
                  onMouseEnter={enter}
                  onMouseLeave={leave}
                >
                  <img src={unitIconUrl(k.id, side)} alt="" />
                  <span className="grade">
                    <GradeBadge grade={gradeOf(k)!} element={k.element} size={18} />
                  </span>
                  <span className="cls">
                    <ClassIcon kind={k} size={12} />
                  </span>
                  <span className="nm">{k.name}</span>
                  <span className="cost">{k.cost}</span>
                  {sig && (
                    <span className="sig-star">
                      <SignatureStar size={11} />
                    </span>
                  )}
                  {sig && (
                    <span className="sig-count">
                      {have}/{SIGNATURE_LIMIT}
                    </span>
                  )}
                  {full && <span className="on-map">on map</span>}
                </div>
              );
            })}
          </div>
        );
      })}
    </div>
  );
}

/** How long the Game Clock takes to run from one turn's time to the next. */
const CLOCK_RUN_MS = 600;

/** The Game Clock as shown: it runs up to each new time between turns (a jump shows at once). */
export const useShownClock = create<{ clock: number | null }>(() => ({ clock: null }));

function useRunningClock(): number {
  const match = useGame((s) => s.match);
  const jumps = useGame((s) => s.jumps);
  const [shown, setShown] = useState(match.clock);
  const from = useRef(match.clock);
  const lastJumps = useRef(jumps);
  useEffect(() => {
    const target = match.clock;
    const start = from.current;
    // a jump (a new match, a Replay seek) or time running backwards: no run
    if (jumps !== lastJumps.current || target <= start) {
      lastJumps.current = jumps;
      from.current = target;
      setShown(target);
      useShownClock.setState({ clock: target });
      return;
    }
    const t0 = performance.now();
    let raf = 0;
    const tick = () => {
      const p = Math.min(1, (performance.now() - t0) / CLOCK_RUN_MS);
      const eased = 1 - (1 - p) * (1 - p);
      const now = Math.round(start + (target - start) * eased);
      from.current = now;
      setShown(now);
      useShownClock.setState({ clock: now });
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [match.clock, jumps]);
  return shown;
}

export function Hud() {
  const clock = useRunningClock();
  const tod = timeOfDay(clock);
  const running = useGame((s) => s.match.clock) !== clock;
  return (
    <div className="hud">
      <SideHud side={0} />
      <div className={`hud-clock ${running ? 'running' : ''}`} title={`Game Clock · ${tod}`}>
        <Icon name={tod} size={22} />
        <span>{formatClock(clock)}</span>
      </div>
      <SideHud side={1} />
    </div>
  );
}
