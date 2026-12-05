// The menu at the bottom right: the match and screen buttons, a Code entry (DEV
// unlocks the Map Editor and Dev Tools), and the gear that opens the settings.

import { useEffect, useRef, useState } from 'react';
import { create } from 'zustand';
import { type AiThink, type HpBarsMode, useGame } from '../store';
import { useOnline } from '../online/session';
import { useAudio } from '../audio';
import { listMaps } from '../maps/library';
import { fromMapDef, useEditor } from '../editor/editorStore';
import { FeedbackDialog } from './Feedback';
import { TransportIcon } from './Transport';
import { confirmAsk } from './Confirm';
import { useTutorial } from '../tutorial/tutorial';
import { activeBattle, useCampaign } from '../campaign/campaign';

const DEV_KEY = 'magica.dev';

/** Codes unlocked in this browser (only DEV so far: the Map Editor and Dev Tools). */
export const useCodes = create<{ dev: boolean }>(() => {
  try {
    return { dev: localStorage.getItem(DEV_KEY) === '1' };
  } catch {
    return { dev: false };
  }
});

/** Enter a Code; true when it is a known one. DEV turns the dev items on, or off again. */
export function enterCode(raw: string): boolean {
  const code = raw.trim().toUpperCase();
  if (code !== 'DEV') return false;
  const dev = !useCodes.getState().dev;
  useCodes.setState({ dev });
  try {
    localStorage.setItem(DEV_KEY, dev ? '1' : '0');
  } catch {
    /* storage unavailable */
  }
  return true;
}

/** Open the editor on the map the current match is played on. */
/** The Lesson list, on the Landing Screen (leaving a match being played asks first). */
async function openTutorial() {
  const s = useGame.getState();
  const playing = s.match.winner === null && !s.replay && !s.match.sides.every((x) => x.ai);
  if (playing && useTutorial.getState().lesson === null && !(await confirmAsk('Leave this match for the Tutorial?', 'Leave'))) return;
  useTutorial.getState().leave();
}

/** The same match again; in the Campaign, the same Battle (with its own start: Stones, Mana, guards). */
function rematch() {
  const c = useCampaign.getState();
  const battle = activeBattle() ?? c.result?.battle ?? null;
  if (battle !== null) return c.play(battle);
  useGame.getState().newMatch();
}

/** The Campaign's World Map (leaving a match or Battle being played asks first). */
async function openCampaign() {
  const s = useGame.getState();
  const playing = s.match.winner === null && !s.replay && !s.match.sides.every((x) => x.ai);
  const battle = activeBattle();
  if (playing && useTutorial.getState().lesson === null) {
    const ask = battle !== null ? 'Leave this Battle for the World Map? You can fight it again from there.' : 'Leave this match for the Campaign?';
    if (!(await confirmAsk(ask, 'Leave'))) return;
  }
  useCampaign.getState().toMap();
}

function openEditor() {
  const g = useGame.getState();
  const m = listMaps().find((x) => x.id === g.mapId);
  const ed = useEditor.getState();
  if (!ed.dirty) ed.load(m ? fromMapDef(m.map, m.id, m.builtin) : fromMapDef(g.match.map, null, false));
  g.setScreen('editor');
}

/** Close a popover on Esc or a click outside it (and outside its button). */
function useDismiss(open: boolean, close: () => void, ...refs: React.RefObject<HTMLElement | null>[]) {
  useEffect(() => {
    if (!open) return;
    const down = (e: PointerEvent) => {
      if (refs.some((r) => r.current?.contains(e.target as Node))) return;
      close();
    };
    const key = (e: KeyboardEvent) => e.key === 'Escape' && close();
    window.addEventListener('pointerdown', down);
    window.addEventListener('keydown', key);
    return () => {
      window.removeEventListener('pointerdown', down);
      window.removeEventListener('keydown', key);
    };
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
}

export function BottomMenu() {
  const online = useOnline((s) => s.stage !== null);
  const dev = useCodes((s) => s.dev);
  const g = useGame.getState;
  const [open, setOpen] = useState<'settings' | 'code' | null>(null);
  const [feedback, setFeedback] = useState(false);
  const settingsRef = useRef<HTMLDivElement>(null);
  const gearRef = useRef<HTMLButtonElement>(null);
  const codeRef = useRef<HTMLDivElement>(null);
  const codeBtnRef = useRef<HTMLButtonElement>(null);
  useDismiss(open === 'settings', () => setOpen(null), settingsRef, gearRef);
  useDismiss(open === 'code', () => setOpen(null), codeRef, codeBtnRef);
  // during a match the buttons fold into one Menu button, so they don't crowd the board
  const live = useGame((s) => s.match.winner === null || s.replay !== null);
  const [menuOpen, setMenuOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  useDismiss(live && menuOpen, () => setMenuOpen(false), rootRef);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (e.code !== 'KeyM' || e.repeat || (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT'))) return;
      if (useGame.getState().screen === 'game' && !document.querySelector('.modal-back')) setMenuOpen((o) => !o);
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, []);
  const folded = live && !menuOpen;
  // choosing an item closes the menu (Code and Settings open their own popover instead)
  const pick = (e: React.MouseEvent) => {
    const b = (e.target as HTMLElement).closest('.menu-btn');
    if (b && !b.classList.contains('keep')) setMenuOpen(false);
  };
  return (
    <div className={`bottom-menu ${live ? 'foldable' : ''}`} ref={rootRef} data-menu-open={live && menuOpen ? '' : undefined}>
      {feedback && <FeedbackDialog onClose={() => setFeedback(false)} />}
      {open === 'settings' && (
        <div className="menu-pop window" ref={settingsRef}>
          <Settings />
        </div>
      )}
      {open === 'code' && (
        <div className="menu-pop window" ref={codeRef}>
          <CodeEntry onDone={() => setOpen(null)} />
        </div>
      )}
      <div className="menu-col">
        {!folded && (
          <div className="menu-buttons" onClick={pick}>
            {!online && (
              <div className="menu-group">
                <button className="menu-btn" onClick={() => g().newRandom()} title="You against a Normal AI on a Random Map, the AI's Master and Loadout random">
                  New Random
                </button>
                <button className="menu-btn" onClick={() => g().setSetupOpen(true)}>
                  New Match
                </button>
                <button className="menu-btn" onClick={rematch} title="The same map, Masters and Loadouts again">
                  Rematch
                </button>
              </div>
            )}
            <div className="menu-group">
              <button className="menu-btn" onClick={() => g().setScreen('online')} title="Play someone on another computer">
                Play Online
              </button>
              <button className="menu-btn" onClick={() => g().setScreen('loadouts')}>
                Loadouts
              </button>
              <button className="menu-btn" onClick={() => g().setScreen('replays')}>
                Watch Replay
              </button>
              {!online && (
                <div className="menu-row">
                  <button className="menu-btn" onClick={openCampaign} title="30 Battles against the AI, on the World Map">
                    Campaign
                  </button>
                  <button className="menu-btn" onClick={openTutorial} title="Short Lessons that teach the game">
                    Tutorial
                  </button>
                </div>
              )}
            </div>
            {dev && (
              <div className="menu-group">
                <button className="menu-btn" onClick={openEditor}>
                  Map Editor
                </button>
                <button className="menu-btn" onClick={() => g().setScreen('dev')}>
                  Dev Tools
                </button>
              </div>
            )}
            <div className="menu-group">
              <button className="menu-btn" onClick={() => setFeedback(true)} title="Tell the game's maker about a bug or an idea">
                Feedback
              </button>
              <div className="menu-row">
                <button className={`menu-btn keep ${open === 'code' ? 'on' : ''}`} ref={codeBtnRef} onClick={() => setOpen(open === 'code' ? null : 'code')} title="Enter a code">
                  Code
                </button>
                <button className={`menu-btn gear keep ${open === 'settings' ? 'on' : ''}`} ref={gearRef} onClick={() => setOpen(open === 'settings' ? null : 'settings')} title="Settings" aria-label="Settings">
                  ⚙
                </button>
              </div>
            </div>
          </div>
        )}
        {live && (
          <button className={`menu-btn menu-toggle ${menuOpen ? 'on' : ''}`} onClick={() => setMenuOpen((o) => !o)} aria-expanded={menuOpen} title="Menu (M)">
            <span className="burger" aria-hidden="true" /> Menu
          </button>
        )}
      </div>
    </div>
  );
}

function CodeEntry({ onDone }: { onDone: () => void }) {
  const [code, setCode] = useState('');
  const [wrong, setWrong] = useState(0);
  return (
    <form
      className="code-entry"
      onSubmit={(e) => {
        e.preventDefault();
        if (enterCode(code)) onDone();
        else setWrong(Date.now());
      }}
    >
      <div className="title">Code</div>
      <input
        key={wrong}
        className={wrong ? 'wrong' : ''}
        autoFocus
        placeholder="Type a code"
        aria-label="Code"
        value={code}
        maxLength={5}
        spellCheck={false}
        onChange={(e) => setCode(e.target.value.replace(/[^a-z]/gi, '').toUpperCase())}
      />
      {wrong > 0 && <div className="bad small">Unknown code</div>}
    </form>
  );
}

export function Settings() {
  const match = useGame((s) => s.match);
  const hpBars = useGame((s) => s.hpBars);
  const showPlans = useGame((s) => s.showPlans);
  const setShowPlans = useGame((s) => s.setShowPlans);
  const showGrades = useGame((s) => s.showGrades);
  const setShowGrades = useGame((s) => s.setShowGrades);
  const setHpBars = useGame((s) => s.setHpBars);
  const setAi = useGame((s) => s.setAi);
  const aiThink = useGame((s) => s.aiThink);
  const setAiThink = useGame((s) => s.setAiThink);
  const watching = useGame((s) => s.replay !== null);
  const online = useOnline((s) => s.stage !== null);
  return (
    <div className="settings">
      <div className="title">Settings</div>
      <div className="set-head">Display</div>
      <label title="A badge by each Familiar with its Grade (1–10), in its Element's colour">
        <input type="checkbox" checked={showGrades} onChange={(e) => setShowGrades(e.target.checked)} /> Show Grade on Units
      </label>
      <label title="Show what each AI Side is trying to do: its Posture, Front, summon Needs and Reserve">
        <input type="checkbox" checked={showPlans} onChange={(e) => setShowPlans(e.target.checked)} /> Show AI plans
      </label>
      <label className="set-row">
        <span>Floating HP bars</span>
        <select value={hpBars} onChange={(e) => setHpBars(e.target.value as HpBarsMode)}>
          <option value="damaged">When damaged</option>
          <option value="always">Always</option>
          <option value="off">Off (no AV bars either)</option>
        </select>
      </label>
      <div className="set-head">Players</div>
      {!watching && !online && (
        <>
          <label>
            <input type="checkbox" checked={match.sides[1].ai} onChange={(e) => setAi(1, e.target.checked)} /> Red is AI (off = hotseat)
          </label>
          <label>
            <input type="checkbox" checked={match.sides[0].ai} onChange={(e) => setAi(0, e.target.checked)} /> Green is AI
          </label>
        </>
      )}
      <label className="set-row" title="How long the AI pauses before each move and Command">
        <span>AI thinking time</span>
        <select value={aiThink} onChange={(e) => setAiThink(Number(e.target.value) as AiThink)}>
          <option value={0}>Off</option>
          <option value={2000}>2 s</option>
          <option value={4000}>4 s</option>
        </select>
      </label>
      <div className="set-head">Sound</div>
      <SoundOptions />
      <div className="set-head">Campaign</div>
      <ResetCampaign />
      <div className="set-head">Controls</div>
      <dl className="keys">
        {CONTROLS.map(([k, what]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{what}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

/** The controls, listed in Settings (the match screen itself carries no instructions). */
const CONTROLS: [string, string][] = [
  ['Wheel', 'Zoom'],
  ['Right-drag / WASD', 'Pan'],
  ['Q / E', 'Turn the view'],
  ['Click a hex', 'Move, Act, or face it'],
  ['Right-click / Esc', 'Undo the move'],
  ['Tab / Enter', 'Pick a Familiar'],
  ['Space', 'End Turn'],
  ['P', 'Pause'],
  ['M', 'Menu'],
];

function ResetCampaign() {
  const won = useCampaign((s) => s.progress.won.length);
  return (
    <div className="set-row">
      <span className="muted">{won} of 30 Battles won</span>
      <button
        disabled={won === 0 && !useCampaign.getState().progress.picks}
        onClick={async () => {
          if (await confirmAsk('Reset the Campaign? Every Battle will be locked again, and your Collection goes back to its first 10 Familiars.', 'Reset', true)) useCampaign.getState().reset();
        }}
      >
        Reset Campaign
      </button>
    </div>
  );
}

function SoundOptions() {
  const { music, sfx, muted, track, setMusic, setSfx, toggleMute, skipTrack } = useAudio();
  return (
    <div className="sound-options">
      <label className="slider">
        <span>Music</span>
        <input type="range" min={0} max={1} step={0.05} value={music} onChange={(e) => setMusic(Number(e.target.value))} />
      </label>
      <label className="slider">
        <span>Sound</span>
        <input type="range" min={0} max={1} step={0.05} value={sfx} onChange={(e) => setSfx(Number(e.target.value))} />
      </label>
      <div className="now-playing">
        <label>
          <input type="checkbox" checked={muted} onChange={toggleMute} /> Mute
        </label>
        <span className="muted small track-name" title="Now playing">
          {track && !muted && music > 0 ? `♪ ${track}` : ''}
        </span>
        <button className="small-btn" onClick={skipTrack} disabled={!track || muted || music === 0} title="Next track" aria-label="Next track">
          <TransportIcon name="next" size={10} />
        </button>
      </div>
    </div>
  );
}
