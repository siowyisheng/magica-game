import type { Breakdown, Effect, Element } from '../rules';
import { MAX_HP } from '../rules';
import { ElementIcon, Icon } from './icons';

/** Font size of a Damage Number: grows with the amount (square root), capped so all stay readable. */
export function damageNumberSize(amount: number, lethal: boolean): number {
  return Math.round(18 + 10 * Math.sqrt(Math.min(amount, MAX_HP) / MAX_HP)) + (lethal ? 2 : 0);
}

/** What a hit leaves on a Unit: a Hex (the MDF it takes away) and/or Entangle. */
export interface StatusMarks {
  hex?: { amount: number };
  entangle?: boolean;
}

/** The Hex / Entangle chips under a Damage Number (or alone, for a standalone Hex or Entangle). */
export function StatusChips({ hex, entangle }: StatusMarks) {
  if (!hex && !entangle) return null;
  return (
    <div className="status-chips">
      {hex && (
        <span className="chip hex" title={`Hex: −${hex.amount} MDF`}>
          −{hex.amount}
          <Icon name="mdf" size={12} />
        </span>
      )}
      {entangle && (
        <span className="chip entangle" title="Entangled: no movement on its next turn">
          <Icon name="entangle" size={13} />
        </span>
      )}
    </div>
  );
}

/** The floating number shown in the Damage Preview and again at impact (Empower: the ATK it adds, with the ATK icon). */
export function DamageNumber({ kind, amount, lethal, hex, entangle }: { kind: 'damage' | 'heal' | 'empower' | 'hex' | 'entangle'; amount: number; lethal: boolean } & StatusMarks) {
  if (kind === 'hex' || kind === 'entangle') return <StatusChips hex={hex} entangle={entangle} />;
  if (kind === 'empower') {
    const size = damageNumberSize(amount, false);
    return (
      <div className="dmg-num empower" style={{ fontSize: size }}>
        <span>+{amount}</span>
        <span className="dmg-icon">
          <Icon name="atk" size={Math.round(size * 0.9)} />
          <Icon name="mp" size={Math.round(size * 0.9)} />
        </span>
      </div>
    );
  }
  const cls = kind === 'heal' ? 'heal' : amount === 0 ? 'zero' : lethal ? 'lethal' : '';
  return (
    <>
      <div className={`dmg-num ${cls}`} style={{ fontSize: damageNumberSize(amount, lethal && kind === 'damage') }}>
        {lethal && kind === 'damage' && <span className="ko">KO</span>}
        {amount}
      </div>
      {!lethal && <StatusChips hex={hex} entangle={entangle} />}
    </>
  );
}

/** What went into a hit beyond ATK − DEF: the Facing Bonus, the Element Bonus and cover. */
export type HitMods = Pick<Breakdown, 'facing' | 'element' | 'cover'>;

/** A small arrow, pointing the way a hit comes from behind or the side. */
function FacingArrow({ size = 12 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 12 12" aria-hidden>
      <path d="M1 6 H8 M5 2.5 L9 6 L5 9.5" stroke="currentColor" strokeWidth="2.2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/**
 * Chips under a Damage Number for the modifiers that aren't 0: a Flank (+1, orange) or
 * Back (+2, red) hit, the attacker's Element against the defender's (+4 green for a
 * Counter, −4 grey when Countered), and cover (−1 grey on Rough or a Stone).
 */
export function ModChips({ mods, element }: { mods?: HitMods; element: Element | null }) {
  if (!mods || (!mods.facing && !mods.element && !mods.cover)) return null;
  return (
    <div className="status-chips mod-chips">
      {mods.facing > 0 && (
        <span className={`chip facing f${mods.facing}`} title={mods.facing >= 2 ? 'From behind: +2' : 'From the flank: +1'}>
          <FacingArrow />+{mods.facing}
        </span>
      )}
      {mods.element !== 0 && (
        <span className={`chip element ${mods.element > 0 ? 'good' : 'weak'}`} title={mods.element > 0 ? `Counter: +${mods.element}` : `Countered: ${mods.element}`}>
          {element && <ElementIcon element={element} size={12} />}
          {mods.element > 0 ? '+' : '−'}
          {Math.abs(mods.element)}
        </span>
      )}
      {mods.cover > 0 && (
        <span className="chip cover" title={`Cover: −${mods.cover}`}>
          <Icon name="def" size={12} />−{mods.cover}
        </span>
      )}
    </div>
  );
}

/** Damage Preview: the Damage Number, with its modifiers, which Command it is when two are shown, and why it can't be cast. */
export function DamageTag({ effect, label, note, element = null }: { effect: Effect; label?: string; note?: string; element?: Element | null }) {
  return (
    <div className="dmg-tag">
      {label && <div className="lbl">{label}</div>}
      <DamageNumber kind={effect.kind} amount={effect.amount} lethal={effect.lethal && !effect.obstacle} hex={effect.hex} entangle={effect.entangle} />
      {effect.kind === 'damage' && <ModChips mods={effect.breakdown} element={element} />}
      {note && <div className="note">{note}</div>}
    </div>
  );
}
