// The top HUD, laid out like a fighting game's: each Side's Master HP and Mana run
// out from the centre to the screen edges (and deplete back toward it), with Income
// and Upkeep as thin bars below. The Game Clock sits between them; each Master's
// portrait and Army Value sit at the outer corners.

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  alignmentBonus,
  ELEMENTS,
  FAMILIARS,
  formatClock,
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
import { onlineSide, useGame } from '../store';
import { useOnline } from '../online/session';
import { loadIdentity } from '../online/api';
import { animElapsed } from '../anim';
import { ELEMENT_COLORS, SIDE_COLORS, unitIconUrl } from '../render/sprites';
import { ClassIcon, Icon } from './icons';
import { SignatureStar } from './LoadoutView';
import { useLoadoutHover } from './HoverCard';
import { makePlan } from '../ai/plan';

/** Subtle markers every 5 HP on a Master's bar, so its HP reads at a glance. */
const HP_MARKS = Array.from({ length: MASTER_HP / 5 - 1 }, (_, i) => ((i + 1) * 5) / MASTER_HP);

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
function Bar({ className, fill, chunks, kind, title, marks = [], markClass = '' }: { className: string; fill: number; chunks?: Chunk[]; kind?: ChunkKind; title?: string; marks?: number[]; markClass?: string }) {
  const lap1 = Math.min(1, Math.max(0, fill));
  const lap2 = Math.min(1, Math.max(0, fill - 1));
  const laps = Math.floor(Math.max(0, fill - 1e-9));
  return (
    <div className={`hud-bar ${className}`} title={title}>
      <div className="hud-fill" style={{ ['--f' as string]: lap1 }} />
      {lap2 > 0 && <div className="hud-fill lap2" style={{ ['--f' as string]: lap2 }} />}
      {laps >= 2 && <span className="hud-laps">×{laps + 1}</span>}
      {chunks?.map((c) => <ChunkView key={c.key} c={c} kind={c.kind ?? kind!} />)}
      {marks.map((m) => (
        <div key={m} className={`hud-mark ${markClass}`} style={{ ['--at' as string]: m }} />
      ))}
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
  const mana = match.sides[side].mana;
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
    <div className={`hud-side s${side}`} style={{ ['--side' as string]: SIDE_COLORS[side] }}>
      <div className="hud-portrait">
        <div
          className={`hud-face ${loadoutOpen ? 'open' : ''}`}
          title="Show or hide this Master's Loadout"
          onClick={() => setLoadoutOpen((o) => !o)}
          onContextMenu={(e) => {
            e.preventDefault();
            setLoadoutOpen((o) => !o);
          }}
        >
          {portraitKind && <img src={unitIconUrl(portraitKind, side)} alt="" />}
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
            marks={HP_MARKS}
            markClass="five"
          />
          <span className="hud-num hp">{hp}</span>
        </div>
        <div className="hud-mana-wrap">
          <Bar className="mana" fill={mana / MANA_MAX} chunks={manaChunks} kind="mana" title={`Mana ${mana}/${MANA_MAX}`} />
          <span className="hud-num mana">{mana}</span>
        </div>
        <div className={`hud-econ ${upkeepOn ? '' : 'no-upkeep'}`}>
          <Bar className="income" fill={gross / MANA_MAX} marks={stoneMarks} chunks={[...incomeGain.map((c) => ({ ...c, kind: 'gain' as const })), ...incomeLoss.map((c) => ({ ...c, kind: 'loss' as const }))]} kind="gain" />
          {upkeepOn && <Bar className="upkeep" fill={up / MANA_MAX} />}
          <span className="hud-num econ">{Math.abs(net)}</span>
          <div className="hud-tip">
            Income +{gross} (base {base} + {stones} stone{stones === 1 ? '' : 's'} × {mp}){upkeepOn ? ` · Upkeep −${up}` : ''} · Net {net >= 0 ? '+' : ''}
            {net}/h
          </div>
        </div>
        <div className="hud-names">
          <b>{shownName}</b> <span>{playerName(match, side, online)}</span>
        </div>
        {showPlans && match.sides[side].ai && match.winner === null && <AiPlanLine side={side} />}
      </div>
      {loadoutOpen && <PortraitLoadout side={side} />}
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
function PortraitLoadout({ side }: { side: SideId }) {
  return (
    <div className="portrait-loadout window">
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
              return (
                <div
                  key={k.id}
                  role={onPick ? 'button' : undefined}
                  aria-disabled={onPick ? !pickable : undefined}
                  className={`summon-tile ${full || poor ? 'disabled' : ''} ${full ? 'full' : ''} ${poor ? 'poor' : ''} ${pickable ? 'pickable' : ''} ${picked === k.id ? 'picked' : ''}`}
                  style={{ background: `${ELEMENT_COLORS[e]}2e`, borderColor: `${ELEMENT_COLORS[e]}66` }}
                  onClick={pickable ? () => onPick!(k.id) : undefined}
                  onMouseEnter={() => {
                    useLoadoutHover.setState({ kind: { id: k.id, side, signature: sig } });
                    if (onPick) useGame.getState().setHoverSummon(k.id);
                  }}
                  onMouseLeave={() => {
                    useLoadoutHover.setState({ kind: null });
                    if (onPick) useGame.getState().setHoverSummon(null);
                  }}
                >
                  <img src={unitIconUrl(k.id, side)} alt="" />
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

export function Hud() {
  const match = useGame((s) => s.match);
  const tod = timeOfDay(match.clock);
  return (
    <div className="hud">
      <SideHud side={0} />
      <div className="hud-clock" title={`Game Clock · ${tod}`}>
        <Icon name={tod} size={22} />
        <span>{formatClock(match.clock)}</span>
      </div>
      <SideHud side={1} />
    </div>
  );
}
