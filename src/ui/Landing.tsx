// The Landing Screen: the screen the site opens on, over a dimmed AI-against-AI match.

import { useEffect, useRef, useState } from 'react';
import { useGame } from '../store';
import { LessonList } from '../tutorial/Coach';
import { useTutorial } from '../tutorial/tutorial';
import { campaignCount, useCampaign } from '../campaign/campaign';
import { AnimatedSprite } from './AnimatedSprite';
import { Settings as SettingsBody } from './BottomMenu';

/** How long a finished match behind the Landing Screen lingers before the next one. */
const NEXT_MATCH_MS = 4000;

export function LandingScreen() {
  const g = useGame.getState;
  const listOpen = useTutorial((s) => s.listOpen);
  const setListOpen = useTutorial((s) => s.setListOpen);
  const done = useTutorial((s) => s.progress.done.length);
  const won = useCampaign((s) => s.progress.won);
  const winner = useGame((s) => s.match.winner);
  const [settings, setSettings] = useState(false);
  const playRef = useRef<HTMLButtonElement>(null);
  // the match behind ends: another one starts
  useEffect(() => {
    if (winner === null) return;
    const t = setTimeout(() => g().screen === 'landing' && g().openLanding(), NEXT_MATCH_MS);
    return () => clearTimeout(t);
  }, [winner]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => playRef.current?.focus(), []);
  return (
    <div className="landing" onContextMenu={(e) => e.preventDefault()}>
      <div className="landing-col">
        <div className="landing-title">
          <AnimatedSprite kind="regent" side={0} className="landing-hero left" />
          <h1>Magica</h1>
          <AnimatedSprite kind="warlock" side={1} className="landing-hero right" />
        </div>
        <div className="landing-tag">Summon elemental Familiars. Take the Magic Stones. Bring down the enemy Master.</div>
        {listOpen ? (
          <div className="window landing-panel">
            <LessonList onClose={() => setListOpen(false)} />
          </div>
        ) : (
          <div className="landing-buttons">
            <button ref={playRef} className="primary landing-play" onClick={() => g().newRandom()} title="You against the AI on a Random Map">
              Play
            </button>
            <button onClick={() => useCampaign.getState().open()} title="30 Battles against the AI, on the World Map">
              Campaign{won.length > 0 ? <span className="muted"> · {campaignCount(won)}</span> : null}
            </button>
            <button onClick={() => setListOpen(true)}>
              Tutorial{done > 0 ? <span className="muted"> · {done} done</span> : null}
            </button>
            <button onClick={() => g().setSetupOpen(true)}>New Match…</button>
            <button onClick={() => g().setScreen('online')}>Play Online</button>
            <button onClick={() => g().setScreen('loadouts')}>Loadouts</button>
            <button onClick={() => g().setScreen('replays')}>Replays</button>
          </div>
        )}
      </div>
      <button className="landing-gear" onClick={() => setSettings((o) => !o)} title="Settings" aria-label="Settings">
        ⚙
      </button>
      {settings && <LandingSettings onClose={() => setSettings(false)} />}
    </div>
  );
}

/** The Menu's Settings, reachable from the Landing Screen too. */
function LandingSettings({ onClose }: { onClose: () => void }) {
  return (
    <div className="modal-back" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="window landing-settings">
        <SettingsBody />
        <div className="btn-row end">
          <button onClick={onClose} data-escape>
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
