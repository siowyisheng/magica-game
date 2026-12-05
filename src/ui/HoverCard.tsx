// The hover card: the details of whatever the pointer is on (a Unit on the map, an
// Obstacle, or a Familiar in a Master's Loadout). It docks at the middle of the left
// or right edge, whichever is away from what it describes, like the summon card.

import { useRef } from 'react';
import { create } from 'zustand';
import {
  abilityDisplayName,
  alignmentBonus,
  classOf,
  CLASS_NAME,
  formatClock,
  gradeOf,
  isSignature,
  kindOf,
  maxHpOf,
  signatureStatOf,
  type SideId,
} from '../rules';
import { onlineSide, useGame } from '../store';
import { SIDE_TEXT_COLORS, unitIconUrl, unitPortraitUrl } from '../render/sprites';
import { AlignmentIcon, ClassIcon, ElementIcon, Icon } from './icons';
import { STAT_NAME, StatGrid, abilityText, hiddenStat } from './Stats';
import type { UnitKind } from '../rules';
import { SignatureStar } from './LoadoutView';
import { FamiliarDetail } from './FamiliarCard';
import { GradeBadge } from './Grade';

/** A Familiar hovered in a Master's Loadout (outside the map). */
export const useLoadoutHover = create<{ kind: { id: string; side: SideId; signature: boolean } | null }>(() => ({ kind: null }));

/**
 * What the Info panel shows: the Familiar hovered in a Loadout, else the Unit or Obstacle
 * under the pointer, else the last Unit hovered (at first, your own Master).
 */
export function InfoContent() {
  const match = useGame((s) => s.match);
  const hoverUnitId = useGame((s) => s.hoverUnitId);
  const hoverHex = useGame((s) => s.hoverHex);
  const fromLoadout = useLoadoutHover((s) => s.kind);
  const phase = useGame((s) => s.phase);
  const last = useRef<number | null>(null);

  const at = (h: { q: number; r: number } | null, p: { q: number; r: number }) => !!h && h.q === p.q && h.r === p.r;
  const unit = match.units.find((u) => u.id === hoverUnitId) ?? match.units.find((u) => at(hoverHex, u.pos));
  const obstacle = unit ? undefined : (match.obstacles.find((o) => o.id === hoverUnitId) ?? match.obstacles.find((o) => at(hoverHex, o.pos)));
  if (unit) last.current = unit.id;

  if (fromLoadout) return <FamiliarDetail kindId={fromLoadout.id} side={fromLoadout.side} signature={fromLoadout.signature} compact />;
  // choosing where to Summon: the Familiar being placed, unless something on the map is pointed at
  const placing = phase.kind === 'summon' ? match.units.find((u) => u.id === match.activeUnitId) : undefined;
  if (placing && !unit && !obstacle) return <FamiliarDetail kindId={(phase as { summonKind: string }).summonKind} side={placing.side} signature={isSignature(match, placing.side, (phase as { summonKind: string }).summonKind)} compact />;
  if (unit) return <UnitCard unitId={unit.id} />;
  if (obstacle) return <ObstacleCard id={obstacle.id} />;
  // nothing hovered: the last Unit hovered while it lives, else this player's Master (else the one standing)
  const fallback = match.units.find((u) => u.id === last.current) ?? masterOfViewer(match) ?? match.units.find((u) => kindOf(u).isMaster);
  return fallback ? <UnitCard unitId={fallback.id} /> : null;
}

/** The Master of the Side the person at this screen plays (Green when none or both). */
function masterOfViewer(match: ReturnType<typeof useGame.getState>['match']) {
  const mine = onlineSide();
  const humans = ([0, 1] as SideId[]).filter((s) => !match.sides[s].ai);
  const side: SideId = mine ?? (humans.length === 1 ? humans[0] : 0);
  return match.units.find((u) => u.side === side && kindOf(u).isMaster);
}

function ObstacleCard({ id }: { id: number }) {
  const match = useGame((s) => s.match);
  const obstacle = match.obstacles.find((o) => o.id === id);
  if (!obstacle) return null;
  return (
    <div className="window hover-obstacle">
      <div className="title">Obstacle</div>
      <div className="hp-bar big">
        {Array.from({ length: 10 }, (_, i) => (
          <span key={i} className={i < obstacle.hp ? 'on grey' : ''} />
        ))}
      </div>
      <div>
        <Icon name="def" /> {obstacle.def} · <Icon name="mdf" /> {obstacle.def}
      </div>
    </div>
  );
}

export function UnitCard({ unitId }: { unitId: number }) {
  const match = useGame((s) => s.match);
  const u = match.units.find((x) => x.id === unitId);
  if (!u) return null;
  const k = kindOf(u);
  const align = alignmentBonus(k.alignment, match.clock);
  return (
    <div className="window summon-card">
      <div className="title" style={{ color: SIDE_TEXT_COLORS[u.side] }}>
        {gradeOf(k) !== null && <GradeBadge grade={gradeOf(k)!} element={k.element} size={20} title={`Grade ${gradeOf(k)}`} />} {k.element && <ElementIcon element={k.element} />} {k.name}{' '}
        {k.alignment !== 'none' && <AlignmentIcon alignment={k.alignment} />}
        {align !== 0 && <span className={`small ${align > 0 ? 'good' : 'bad'}`}> {align > 0 ? '+' : '−'}{Math.abs(align)}</span>}
        {u.signature && (
          <span className="small" title={`Signature: +1 ${STAT_NAME[signatureStatOf(k)]}`}>
            {' '}
            <SignatureStar size={12} />
          </span>
        )}
        {!k.isMaster && <CostTag cost={k.cost} upkeep={!!match.upkeep} />}
      </div>
      <div className="unit-card">
        <span className={`portrait ${k.isMaster ? 'face' : ''}`}>
          <img src={k.isMaster ? unitPortraitUrl(u.kind, u.side) : unitIconUrl(u.kind, u.side)} alt="" />
        </span>
        <div>
          <div className={`hp-bar big ${maxHpOf(u) > 10 ? 'master' : ''}`} title={`HP ${u.hp} / ${maxHpOf(u)}`} role="img" aria-label={`HP ${u.hp} of ${maxHpOf(u)}`}>
            {Array.from({ length: maxHpOf(u) }, (_, i) => (
              <span key={i} className={i < u.hp ? (u.side === 0 ? 'on green' : 'on red') : ''} />
            ))}
          </div>
          <div className="muted small">
            <span title="Action Value: Game Clock minutes until it acts">AV {u.av}</span> · {k.moveTypes.join(' + ')}
            {u.stranded ? ' · STRANDED' : ''}
          </div>
        </div>
      </div>
      <StatGrid stats={k.stats} base={kindOf({ kind: u.kind, signature: u.signature }).stats} align={align} powerBonus={u.empowered ?? 0} hide={hiddenStat(k)} boosted={u.signature ? signatureStatOf(k) : undefined} />
      {!!u.empowered && <div className="good small">Empowered: +{u.empowered} ATK and MAG until its next hit or Heal</div>}
      {u.hex && (
        <div className="small hexed">
          <Icon name="hex" size={12} /> Hexed: −{u.hex.amount} MDF until {formatClock(u.hex.until)}
        </div>
      )}
      {u.entangled && (
        <div className="small entangled">
          <Icon name="entangle" size={12} /> Entangled: can’t move on its next turn
        </div>
      )}
      <AbilityLine kind={k} />
    </div>
  );
}

/** A Familiar's Cost (and Upkeep) at the end of its title row. */
export function CostTag({ cost, upkeep }: { cost: number; upkeep: boolean }) {
  return (
    <span className="cost-tag" title={`Cost ${cost}${upkeep ? ` · Upkeep ${cost / 8}/h` : ''}`}>
      {cost}◆
    </span>
  );
}

/** The Class and the Ability's name; the Ability's full description on hover. */
export function AbilityLine({ kind: k }: { kind: UnitKind }) {
  return (
    <div className="ability-line small" title={`${abilityDisplayName(k)}: ${abilityText(k.ability)}`}>
      <ClassIcon kind={k} size={12} /> {k.isMaster ? 'Master' : CLASS_NAME[classOf(k)]} · <span className="ability-name">{abilityDisplayName(k)}</span>
    </div>
  );
}
