import { abilityDisplayName, alignmentBonus, classOf, CLASS_NAME, gradeOf, kindOf, SIGNATURE_LIMIT, signatureStatOf, type SideId } from '../rules';
import { GradeBadge, GradeText } from './Grade';
import { useGame } from '../store';
import { SIDE_TEXT_COLORS, unitIconUrl } from '../render/sprites';
import { AnimatedSprite } from './AnimatedSprite';
import { AlignmentIcon, ClassIcon, ElementIcon } from './icons';
import { StatGrid, STAT_NAME, abilityText, hiddenStat } from './Stats';
import { SignatureStar } from './LoadoutView';
import { AbilityLine, CostTag } from './HoverCard';

/** Detailed stats for one familiar kind (as its Side's Signature: with its Signature Bonus). */
export function FamiliarDetail({ kindId, side, signature = false, compact = false }: { kindId: string; side: SideId; signature?: boolean; compact?: boolean }) {
  const match = useGame((s) => s.match);
  const k = kindOf({ kind: kindId, signature });
  const align = alignmentBonus(k.alignment, match.clock);
  if (compact)
    return (
      <div className="window summon-card compact">
        <div className="title" style={{ color: SIDE_TEXT_COLORS[side] }}>
          <GradeBadge grade={gradeOf(k)!} element={k.element} size={20} /> {k.element && <ElementIcon element={k.element} />} {k.name}{' '}
          {k.alignment !== 'none' && <AlignmentIcon alignment={k.alignment} />}
          {align !== 0 && <span className={`small ${align > 0 ? 'good' : 'bad'}`}> {align > 0 ? '+' : '−'}{Math.abs(align)}</span>}
          {signature && (
            <span className="small" title={`Signature: +1 ${STAT_NAME[signatureStatOf(k)]}, up to ${SIGNATURE_LIMIT} at once`}>
              {' '}
              <SignatureStar size={12} />
            </span>
          )}
          <CostTag cost={k.cost} upkeep={!!match.upkeep} />
        </div>
        <div className="unit-card">
          <span className="portrait">
            <img src={unitIconUrl(k.id, side)} alt="" />
          </span>
          <div className="muted small">{k.moveTypes.join(' + ')}</div>
        </div>
        <StatGrid stats={k.stats} align={align} hide={hiddenStat(k)} boosted={signature ? signatureStatOf(k) : undefined} />
        <AbilityLine kind={k} />
      </div>
    );
  return (
    <div className="window summon-card">
      <div className="sc-head">
        <AnimatedSprite kind={k.id} side={side} className="sc-sprite" />
        <div>
          <div className="sc-name" style={{ color: SIDE_TEXT_COLORS[side] }}>
            <GradeBadge grade={gradeOf(k)!} element={k.element} size={22} /> {k.name}
          </div>
          <div className="sc-tags">
            {k.element && <ElementIcon element={k.element} size={18} />}
            {k.alignment !== 'none' && <AlignmentIcon alignment={k.alignment} size={18} />}
            {align !== 0 && <span className={align > 0 ? 'good' : 'bad'}>{align > 0 ? '+' : '−'}{Math.abs(align)}</span>}
          </div>
          <div className="sc-class">
            <ClassIcon kind={k} size={16} /> {CLASS_NAME[classOf(k)]}
          </div>
          <div>
            <GradeText grade={gradeOf(k)!} element={k.element} /> <span className="muted">· Cost {k.cost}◆{match.upkeep ? ` · Upkeep ${k.cost / 8}` : ''}</span>
          </div>
          {signature && (
            <div className="sc-sig">
              <SignatureStar size={14} /> Signature: +1 {STAT_NAME[signatureStatOf(k)]}, up to {SIGNATURE_LIMIT} at once
            </div>
          )}
        </div>
      </div>
      <StatGrid stats={k.stats} align={align} size={16} hide={hiddenStat(k)} boosted={signature ? signatureStatOf(k) : undefined} />
      <div className="sc-row">Move Type: {k.moveTypes.join(' + ')}</div>
      <div className="sc-row">
        {abilityDisplayName(k)}: {abilityText(k.ability)}
      </div>
    </div>
  );
}
