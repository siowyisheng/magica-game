// The Campaign's screens: the World Map with its Battles, the Battle card (briefing,
// enemy, map preview and the army to bring), the Collection, and the New Familiar card.

import { useEffect, useMemo, useRef, useState } from 'react';
import { abilityDisplayName, alignmentBonus, axialToOffset, gradeOf, INCOME_MULTIPLIER, kindOf, MASTERS } from '../rules';
import { unitIconUrl, unitPortraitUrl } from '../render/sprites';
import { useGame } from '../store';
import { AnimatedSprite } from '../ui/AnimatedSprite';
import { FamiliarDetail } from '../ui/FamiliarCard';
import { GradeBadge } from '../ui/Grade';
import { AlignmentIcon, ElementIcon } from '../ui/icons';
import { SignatureStar } from '../ui/LoadoutView';
import { abilityText, hiddenStat, StatGrid } from '../ui/Stats';
import { battleMap, isHard, REGIONS } from './battle';
import { BATTLES } from './battles';
import { armyPicks, campaignCount, isOpen, nextBattle, useCampaign } from './campaign';
import { campaignLoadoutProblems, campaignLoadoutSize, collectionOf, STARTING_COLLECTION, UNLOCKS } from './collection';
import { ART_H, ART_W, drawWorld, SPOTS } from './worldArt';

export function CampaignScreen() {
  const won = useCampaign((s) => s.progress.won);
  const selected = useCampaign((s) => s.selected);
  const select = useCampaign((s) => s.select);
  const collectionOpen = useCampaign((s) => s.collectionOpen);
  const setCollectionOpen = useCampaign((s) => s.setCollectionOpen);
  const unlocked = useCampaign((s) => s.unlocked);
  const justWon = useCampaign((s) => s.justWon);
  const next = nextBattle(won);
  const art = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (art.current) drawWorld(art.current);
  }, []);
  // a new road is drawn in once the New Familiar card is closed
  const [drawing, setDrawing] = useState<number | null>(null);
  useEffect(() => {
    if (justWon === null || unlocked) return;
    setDrawing(justWon);
    const t = setTimeout(() => {
      setDrawing(null);
      useCampaign.setState({ justWon: null });
    }, 1400);
    return () => clearTimeout(t);
  }, [justWon, unlocked]);
  const region = next === null ? REGIONS.length - 1 : Math.floor(next / 6);
  return (
    <div className="campaign" onContextMenu={(e) => e.preventDefault()}>
      <div className="campaign-head">
        <button onClick={() => useGame.getState().openLanding()} data-escape={selected === null && !collectionOpen && !unlocked ? true : undefined}>
          ◂ Back
        </button>
        <h2>
          Campaign <span className="muted">· {campaignCount(won)} won</span>
        </h2>
        <span className="campaign-region">{REGIONS[region].name}</span>
        <button onClick={() => setCollectionOpen(true)}>
          Collection <span className="muted">· {collectionOf(won).length}/40</span>
        </button>
      </div>
      <div className="world">
        <canvas ref={art} className="world-art" width={ART_W} height={ART_H} aria-hidden />
        <svg className="world-roads" viewBox={`0 0 ${ART_W} ${ART_H}`} aria-hidden>
          {SPOTS.slice(0, -1).map((a, i) => {
            const b = SPOTS[i + 1];
            const done = won.includes(i) && drawing !== i && !(unlocked && justWon === i);
            if (drawing === i) return <line key={i} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} pathLength={1} className="road drawing" />;
            return <line key={i} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} className={`road ${done ? 'done' : ''}`} />;
          })}
        </svg>
        {SPOTS.map(([x, y], i) => {
          const isWon = won.includes(i);
          const open = isOpen(won, i) && drawing !== i - 1 && !(unlocked && justWon === i - 1);
          const ruler = i % 6 === 5;
          return (
            <button
              key={i}
              className={`spot ${isWon ? 'won' : open ? 'next' : 'locked'} ${ruler ? 'ruler' : ''}`}
              style={{ left: `${(x / ART_W) * 100}%`, top: `${(y / ART_H) * 100}%` }}
              disabled={!open}
              onClick={() => select(i)}
              title={open ? `Battle ${i + 1}: ${BATTLES[i].name}` : `Battle ${i + 1}: locked`}
              aria-label={`Battle ${i + 1}: ${open ? BATTLES[i].name : 'locked'}${isWon ? ' (won)' : ''}`}
            >
              {isWon ? <FlagIcon /> : <span className="spot-num">{i + 1}</span>}
            </button>
          );
        })}
      </div>
      {selected !== null && <BattleCard index={selected} onClose={() => select(null)} />}
      {collectionOpen && <CollectionView onClose={() => setCollectionOpen(false)} />}
      {unlocked && <UnlockCard kind={unlocked} />}
    </div>
  );
}

function FlagIcon() {
  return (
    <svg width="16" height="18" viewBox="0 0 16 18" aria-hidden>
      <rect x="2" y="1" width="2" height="16" fill="#e8ecf8" />
      <path d="M4 2 H14 L11 5.5 L14 9 H4 Z" fill="#4bd06a" stroke="#0b2a12" strokeWidth="1" />
    </svg>
  );
}

/** A small top-down picture of a Battle's map: its ground, water, Stones and Masters. */
function MapPreview({ index }: { index: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const { map, garrison } = useMemo(() => battleMap(BATTLES[index], index), [index]);
  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    const cells = map.hexes.map((h) => ({ ...axialToOffset(h.hex), h }));
    const cols = Math.max(...cells.map((c) => c.col)) + 1.5;
    const rows = Math.max(...cells.map((c) => c.row)) + 1;
    const s = Math.min(cv.width / (cols * Math.sqrt(3)), cv.height / (rows * 1.5 + 0.5));
    const ctx = cv.getContext('2d')!;
    ctx.clearRect(0, 0, cv.width, cv.height);
    const w = Math.sqrt(3) * s;
    const ox = (cv.width - cols * w) / 2;
    const oy = (cv.height - (rows * 1.5 + 0.5) * s) / 2;
    const centre = (col: number, row: number) => [ox + w * (col + 0.5 + (row & 1 ? 0.5 : 0)), oy + s + row * 1.5 * s] as const;
    const hexPath = (x: number, y: number, r: number) => {
      ctx.beginPath();
      for (let k = 0; k < 6; k++) {
        const a = (Math.PI / 3) * k + Math.PI / 6;
        ctx[k ? 'lineTo' : 'moveTo'](x + r * Math.cos(a), y + r * Math.sin(a));
      }
      ctx.closePath();
    };
    const owner = (c: { h: (typeof map.hexes)[0] }) => map.stoneOwners?.find((o) => o.hex.q === c.h.hex.q && o.hex.r === c.h.hex.r)?.owner;
    for (const c of cells) {
      const [x, y] = centre(c.col, c.row);
      const h = c.h;
      if (h.terrain === 'pit') continue;
      const water = h.height < map.waterLevel;
      hexPath(x, y, s * 0.98);
      ctx.fillStyle = water ? '#2f6fb0' : h.terrain === 'rough' ? '#7a6a48' : h.height >= 4 ? '#b9b29a' : h.height === 3 ? '#8d9a6a' : '#6f8058';
      ctx.fill();
      if (h.terrain === 'stone') {
        const o = owner(c);
        hexPath(x, y, s * 0.55);
        ctx.fillStyle = o === 0 ? '#4bd06a' : o === 1 ? '#ff5a4a' : '#c58bff';
        ctx.fill();
      }
    }
    for (const o of map.obstacles ?? []) {
      const { col, row } = axialToOffset(o.hex);
      const [x, y] = centre(col, row);
      ctx.fillStyle = '#3a3530';
      ctx.fillRect(x - s * 0.45, y - s * 0.45, s * 0.9, s * 0.9);
    }
    const dot = (hex: (typeof map.spawns)[0], c: string, r: number) => {
      const { col, row } = axialToOffset(hex);
      const [x, y] = centre(col, row);
      ctx.beginPath();
      ctx.arc(x, y, s * r, 0, Math.PI * 2);
      ctx.fillStyle = c;
      ctx.fill();
      ctx.strokeStyle = '#000';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    };
    for (const g of garrison) dot(g.hex, '#ff9a8a', 0.4);
    dot(map.spawns[0], '#4bd06a', 0.6);
    dot(map.spawns[1], '#ff5a4a', 0.6);
  }, [map, garrison]);
  return <canvas ref={ref} className="map-preview" width={360} height={250} aria-label={`The map of ${BATTLES[index].name}`} />;
}

const clockText = (min: number) => {
  const h = Math.floor(min / 60) % 24;
  return `${String(h).padStart(2, '0')}:${String(min % 60).padStart(2, '0')} · ${h >= 6 && h < 18 ? 'Day' : 'Night'}`;
};

function BattleCard({ index, onClose }: { index: number; onClose: () => void }) {
  const b = BATTLES[index];
  const progress = useCampaign((s) => s.progress);
  const setArmy = useCampaign((s) => s.setArmy);
  const play = useCampaign((s) => s.play);
  const collection = collectionOf(progress.won);
  const { picks, signature } = armyPicks(progress);
  const size = campaignLoadoutSize(collection);
  const choosing = collection.length > size;
  const problems = campaignLoadoutProblems(collection, picks, signature);
  const featured = UNLOCKS[index];
  const won = progress.won.includes(index);
  const enemy = kindOf(b.master);
  const { map } = battleMap(b, index);
  const stones = map.hexes.filter((h) => h.terrain === 'stone').length;
  const theirs = map.stoneOwners?.filter((o) => o.owner === 1).length ?? 0;
  const mine = map.stoneOwners?.filter((o) => o.owner === 0).length ?? 0;
  const toggle = (k: string) => {
    if (!choosing) return setArmy({ picks, signature: k });
    if (picks.includes(k)) setArmy({ picks: picks.filter((x) => x !== k), signature: signature === k ? null : signature });
    else if (picks.length < size) setArmy({ picks: [...picks, k] });
  };
  const sorted = [...collection].sort((a, c) => kindOf(a).cost - kindOf(c).cost || (kindOf(a).element ?? '').localeCompare(kindOf(c).element ?? ''));
  return (
    <div className="modal-back" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="window battle-card" role="dialog" aria-label={`Battle ${index + 1}: ${b.name}`}>
        <div className="battle-head">
          <div>
            <div className="muted">
              Battle {index + 1} · {REGIONS[Math.floor(index / 6)].name}
              {index % 6 === 5 ? ' · Region ruler' : ''}
            </div>
            <h2>{b.name}</h2>
          </div>
          <button className="link" onClick={onClose} data-escape>
            Close
          </button>
        </div>
        <div className="battle-body">
          <div className="battle-left">
            <div className="coach brief">
              <AnimatedSprite kind="imp" side={0} className="coach-face" />
              <div className="coach-bubble">
                <div className="coach-name">Scamp</div>
                <div className="coach-say">{b.brief}</div>
              </div>
            </div>
            <MapPreview index={index} />
            <div className="battle-facts muted">
              {stones} Magic Stones · you start with {mine}, they start with {theirs} · {clockText(b.clock)}
              {b.playerMana ? ` · you start with ${b.playerMana} extra Mana` : ''}
              {b.enemyMana ? ` · they start with ${b.enemyMana} extra Mana` : ''}
              {b.garrison ? ` · ${Object.keys(b.garrison).length} enemy Familiar${Object.keys(b.garrison).length > 1 ? 's' : ''} already out` : ''}
            </div>
          </div>
          <div className="battle-right">
            <div className="battle-vs">
              <div className="vs-side">
                <div className="set-head">The enemy</div>
                <div className="vs-face red">
                  <img src={unitPortraitUrl(b.master, 1)} alt="" />
                </div>
                <b>{enemy.name}</b>
                <span className="muted">{isHard(index) ? 'Hard AI' : 'Normal AI'}</span>
              </div>
              <div className="vs-featured" title={won ? 'Already in your Collection' : 'Win this Battle to add it to your Collection'}>
                <div className="set-head">{won ? 'Featured' : 'New Familiar'}</div>
                <img src={unitIconUrl(featured, 1)} alt="" />
                <span>
                  <GradeBadge grade={gradeOf(kindOf(featured))!} element={kindOf(featured).element} size={14} /> {kindOf(featured).name}
                </span>
                <span className="muted small">{won ? 'In your Collection' : 'The enemy summons it first. Win to unlock it.'}</span>
              </div>
            </div>
            <div className="set-head">Your Master</div>
            <div className="army-master">
              <div className={`master-stage ${progress.master === 'random' ? 'random' : ''}`}>
                {progress.master !== 'random' ? <AnimatedSprite kind={progress.master} side={0} className="master-sprite" /> : <span className="random-q">?</span>}
              </div>
              <div className="master-side">
                <select value={progress.master} onChange={(e) => setArmy({ master: e.target.value })} aria-label="Your Master">
                  <option value="random">Random Master</option>
                  {[...MASTERS]
                    .sort((a, c) => a.name.localeCompare(c.name))
                    .map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                </select>
                <MasterStats id={progress.master} clock={b.clock} />
              </div>
            </div>
            <div className="set-head">
              Your Loadout{' '}
              <span className="muted">
                {choosing ? `· choose ${size} of ${collection.length} (${picks.length} chosen)` : `· your whole Collection (${collection.length})`} · click a chosen Familiar's star for your Signature
              </span>
            </div>
            <div className="army-tiles">
              {sorted.map((k) => {
                const on = picks.includes(k);
                const kk = kindOf(k);
                return (
                  <div key={k} className={`army-tile ${on ? 'on' : 'off'}`}>
                    <button className="army-pick" onClick={() => toggle(k)} title={choosing ? (on ? `Leave out ${kk.name}` : `Take ${kk.name}`) : kk.name} aria-pressed={on}>
                      <img src={unitIconUrl(k, 0)} alt="" />
                      <GradeBadge grade={gradeOf(kk)!} element={kk.element} size={13} />
                      <span className="army-name">{kk.name}</span>
                    </button>
                    {on && (
                      <button className={`army-star ${signature === k ? 'on' : ''}`} onClick={() => setArmy({ picks, signature: k })} title={`Make ${kk.name} your Signature`} aria-label={`Make ${kk.name} your Signature`} aria-pressed={signature === k}>
                        <SignatureStar size={11} />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
            <div className="btn-row end">
              {problems.length > 0 && <span className="muted small">{problems[0]}</span>}
              <button className="primary battle-go" onClick={() => play(index)} disabled={problems.length > 0} autoFocus>
                {won ? 'Play again' : 'Fight!'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/** The chosen Master's stats, as at the start of the Battle (Day or Night), and its Ability. */
function MasterStats({ id, clock }: { id: string; clock: number }) {
  const k = MASTERS.find((m) => m.id === id);
  if (!k) return <div className="muted small master-stats">A Master is picked at random when the Battle starts.</div>;
  const align = alignmentBonus(k.alignment, clock);
  return (
    <div className="master-stats">
      <div className="master-tags">
        <b>{k.name}</b> {k.element && <ElementIcon element={k.element} />} {k.alignment !== 'none' && <AlignmentIcon alignment={k.alignment} />}
        {align !== 0 && (
          <span className={`small ${align > 0 ? 'good' : 'bad'}`} title={`${align > 0 ? 'Stronger' : 'Weaker'} at the start of this Battle`}>
            {' '}
            {align > 0 ? '+' : '−'}
            {Math.abs(align)}
          </span>
        )}
        <span className="muted small"> · Mana Income {INCOME_MULTIPLIER * (k.stats.mana ?? 0)}/h per Stone</span>
      </div>
      <StatGrid stats={k.stats} align={align} size={12} hide={hiddenStat(k)} />
      <div className="small">
        <span className="ability-name">{abilityDisplayName(k)}</span>: <span className="muted">{abilityText(k.ability)}</span>
      </div>
    </div>
  );
}

function CollectionView({ onClose }: { onClose: () => void }) {
  const won = useCampaign((s) => s.progress.won);
  const collection = collectionOf(won);
  const [shown, setShown] = useState<string | null>(null);
  const all = [...STARTING_COLLECTION, ...UNLOCKS];
  return (
    <div className="modal-back" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="window collection" role="dialog" aria-label="Collection">
        <div className="battle-head">
          <h2>
            Collection <span className="muted">· {collection.length}/40</span>
          </h2>
          <button className="link" onClick={onClose} data-escape>
            Close
          </button>
        </div>
        <div className="collection-body">
          <div className="collection-grid">
            {all.map((k) => {
              const have = collection.includes(k);
              const battle = UNLOCKS.indexOf(k);
              const kk = kindOf(k);
              return (
                <button key={k} className={`coll-tile ${have ? 'have' : 'locked'} ${shown === k ? 'shown' : ''}`} onClick={() => have && setShown(k)} disabled={!have} title={have ? kk.name : `Unlocked by winning Battle ${battle + 1}`}>
                  <img src={unitIconUrl(k, 0)} alt="" />
                  {have ? (
                    <span className="coll-name">
                      <GradeBadge grade={gradeOf(kk)!} element={kk.element} size={12} /> {kk.name}
                    </span>
                  ) : (
                    <span className="coll-name muted">Battle {battle + 1}</span>
                  )}
                </button>
              );
            })}
          </div>
          <div className="collection-detail">{shown ? <FamiliarDetail kindId={shown} side={0} /> : <div className="muted">Choose a Familiar to see it in full. The dark ones are still to win: each is unlocked by the Battle shown.</div>}</div>
        </div>
      </div>
    </div>
  );
}

function UnlockCard({ kind }: { kind: string }) {
  const dismiss = useCampaign((s) => s.dismissUnlocked);
  return (
    <div className="modal-back">
      <div className="window unlock-card" role="dialog" aria-label="New Familiar">
        <h2>New Familiar!</h2>
        <div className="unlock-pop">
          <FamiliarDetail kindId={kind} side={0} />
        </div>
        <div className="btn-row">
          <button className="primary" onClick={dismiss} autoFocus data-escape>
            Add to my Collection
          </button>
        </div>
      </div>
    </div>
  );
}
