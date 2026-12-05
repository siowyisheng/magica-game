import { atkHidden, statusesOf, type Ability, type Stats, type UnitKind } from '../rules';
import { Icon } from './icons';

type StatKey = keyof Stats;

/**
 * Stats in the order they are always shown: ATK (or MP), DEF, MDF, SPD, MOV, then a
 * Master's MANA. Each has its own colour: ATK and DEF share a warm hue (vivid, muted),
 * MP and MDF a violet one; ATK and MP are the vivid pair, DEF and MDF the muted pair;
 * SPD and MOV are two greens of one family; MANA is gold.
 */
const ORDER: { key: StatKey; icon?: 'atk' | 'def' | 'mp' | 'mdf' | 'spd' | 'mov'; aligned: boolean }[] = [
  { key: 'atk', icon: 'atk', aligned: true },
  { key: 'mp', icon: 'mp', aligned: true },
  { key: 'def', icon: 'def', aligned: true },
  { key: 'mdf', icon: 'mdf', aligned: true },
  { key: 'spd', icon: 'spd', aligned: false },
  { key: 'mov', icon: 'mov', aligned: false },
  { key: 'mana', aligned: true },
];

export const STAT_COLOR: Record<StatKey, string> = {
  atk: '#ff5a2e',
  def: '#c98b62',
  mp: '#bc7dff',
  mdf: '#a39be0',
  spd: '#3fe0b0',
  mov: '#3fbf80',
  mana: '#ffd23f',
};

/** Short stat names, for text. */
export const STAT_NAME: Record<StatKey, string> = { atk: 'ATK', def: 'DEF', mp: 'MAG', mdf: 'MDF', spd: 'SPD', mov: 'MOV', mana: 'MANA' };

/** Slots a stat bar shows at least (so bars compare at a glance). */
const BAR_SLOTS = 10;

/**
 * One stat as a segmented bar, one segment per point, with its number beside it. Points
 * above `base` show as bright outlined segments, points below it as hollow ones; a value
 * below 0 shows no segments and a red number.
 */
export function StatBar({ stat, base, value, size = 14 }: { stat: StatKey; base: number; value: number; size?: number }) {
  const color = STAT_COLOR[stat];
  const filled = Math.max(0, Math.min(base, value));
  const bonus = Math.max(0, value - Math.max(0, base));
  const lost = Math.max(0, Math.max(0, base) - Math.max(0, value));
  const slots = Math.max(BAR_SLOTS, filled + bonus + lost);
  const cls = value < 0 ? 'neg' : value > base ? 'good' : value < base ? 'bad' : '';
  const icon = ORDER.find((o) => o.key === stat)?.icon;
  return (
    <div className="stat-row" title={`${STAT_NAME[stat]} ${value}${value !== base ? ` (base ${base})` : ''}`}>
      <span className="stat-ico">{icon ? <Icon name={icon} size={size} /> : <span className="mana-ico" style={{ fontSize: size - 2 }}>◆</span>}</span>
      <span className="stat-lbl" style={{ color }}>{STAT_NAME[stat]}</span>
      <span className="stat-bar" style={{ ['--c' as string]: color }}>
        {Array.from({ length: slots }, (_, i) => (
          <i key={i} className={i < filled ? 'on' : i < filled + bonus ? 'on bonus' : i < filled + bonus + lost ? 'lost' : ''} />
        ))}
      </span>
      <b className={`stat-num ${cls}`}>{value}</b>
    </div>
  );
}

/**
 * A Unit's stats as segmented bars, in the standard order. `stats`: its kind's stats
 * (Signature Bonus included, marked by `boosted`); `base`: what they are before any
 * Hex or Entangle (default `stats`); `align` the Alignment adjustment now; `atkBonus`
 * an Empower (on ATK and MAG). `hide` leaves one out (the ATK or MAG its Ability doesn't use).
 */
export function StatGrid({ stats, base, align = 0, size = 14, powerBonus = 0, hide, boosted }: { stats: Stats; base?: Stats; align?: number; size?: number; powerBonus?: number; hide?: StatKey; boosted?: StatKey }) {
  const b0 = base ?? stats;
  return (
    <div className="stat-bars">
      {ORDER.filter(({ key }) => key !== hide && (key !== 'mana' || stats.mana !== undefined) && !(key === 'mp' && hide === undefined && stats.mp === 0 && stats.atk > 0) && !(key === 'atk' && hide === undefined && stats.atk === 0 && stats.mp > 0)).map(({ key, aligned }) => {
        const v = stats[key] ?? 0;
        const bonus = key === 'atk' || key === 'mp' ? powerBonus : 0;
        const shown = (aligned ? v + align : v) + bonus;
        const plain = (b0[key] ?? 0) - (key === boosted ? 1 : 0);
        return <StatBar key={key} stat={key} base={plain} value={shown} size={size} />;
      })}
    </div>
  );
}

/** The stat a grid leaves out: the one of ATK and MP its Ability doesn't use. */
export function hiddenStat(k: UnitKind): StatKey | undefined {
  return atkHidden(k) ? 'atk' : 'mp';
}

/** Short rules text for an Ability (no power: that comes from the user's ATK or MAG). */
export function abilityText(m: Ability): string {
  if (m.kind === 'water') return `${m.delta > 0 ? 'raise' : 'lower'} the Water Level`;
  const st = statusesOf(m);
  const hexText = st.hex ? `Hex (−${st.hex.amount} MDF for ${st.hex.minutes / 60} h)` : '';
  const riders = m.kind === 'damage' ? [hexText, st.entangle ? 'Entangle' : ''].filter(Boolean).join(' + ') : '';
  const plus = riders ? ` + ${riders} on enemies hit` : '';
  if (m.kind === 'damage' && m.burst) return `${m.power === 'atk' ? 'physical ' : ''}Burst: hits everything within ${m.radius} (allies too)${plus}`;
  const traj = m.range > 1 ? ` · ${m.trajectory === 'direct' ? 'Direct' : 'High'}` : '';
  const where = `range ${m.range}${m.radius ? `, area ${m.radius}` : ''}${traj}`;
  if (m.kind === 'empower') return `+${m.amount ?? 3} ATK and MAG to an ally until its next hit or Heal, range ${m.range}`;
  if (m.kind === 'hex') return `${hexText} on enemies, ${where}`;
  if (m.kind === 'entangle') return `Entangle enemies (no movement on their next turn), ${where}`;
  const what = m.kind === 'heal' ? 'heal' : m.power === 'atk' ? 'physical damage' : 'magic damage';
  return `${what}, ${where}${plus}`;
}
