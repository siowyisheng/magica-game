import { useEffect, useState } from 'react';
import { Board } from './render/Board';
import { Timeline } from './ui/Timeline';
import { EndTurnButton, InfoPanel, SummonPanel } from './ui/Panels';
import { BottomMenu } from './ui/BottomMenu';
import { Hud } from './ui/Hud';
import { kindOf } from './rules';
import { SIDE_TEXT_COLORS } from './render/sprites';
import { useGame } from './store';
import { MapEditor } from './editor/MapEditor';
import { DevTool } from './dev/DevTool';
import { MatchSetupDialog } from './ui/MatchSetup';
import { LoadoutEditor } from './ui/LoadoutEditor';
import { PauseButton, PausedBanner, ReplayBar, TakeoverDialog } from './ui/ReplayControls';
import { ReplaysScreen } from './ui/ReplaysScreen';
import { OnlineScreen, joinCodeFromUrl } from './ui/OnlineScreen';
import { OnlinePanel } from './ui/OnlinePanel';
import { useOnline } from './online/session';
import { LandingScreen } from './ui/Landing';
import { CoachPanel } from './tutorial/Coach';
import { useTutorial } from './tutorial/tutorial';
import { CampaignScreen } from './campaign/CampaignScreen';
import { battleWon, resumeBattle, useCampaign } from './campaign/campaign';
import { BATTLES } from './campaign/battles';

function GameOver() {
  const match = useGame((s) => s.match);
  const newMatch = useGame((s) => s.newMatch);
  const watching = useGame((s) => s.replay !== null);
  const recordingId = useGame((s) => s.recording?.id);
  const online = useOnline((s) => s.stage !== null);
  const lesson = useTutorial((s) => s.lesson !== null);
  const battle = useCampaign((s) => s.result);
  // an Online Match shows its result with its clocks; a Lesson, its Lesson complete card
  if (match.winner === null || watching || online || lesson) return null;
  if (battle) return <BattleOver battle={battle.battle} won={battleWon(match)} recordingId={recordingId} />;
  const won = match.winner === 'draw' ? null : match.winner;
  const masterName = (side: 0 | 1) => {
    const live = match.units.find((u) => u.side === side && kindOf(u).isMaster);
    const start = useGame.getState().recording?.initial.units.find((u) => u.side === side && kindOf(u).isMaster);
    const u = live ?? start;
    return u ? kindOf(u).name : side === 0 ? 'Green' : 'Red';
  };
  const timeUp = match.clock >= match.timeLimit;
  return (
    <div className="game-over" onContextMenu={(e) => e.preventDefault()}>
      <div className="window">
        <h2 style={won !== null ? { color: SIDE_TEXT_COLORS[won] } : undefined}>{won === null ? 'Draw' : `${won === 0 ? 'Green' : 'Red'} wins`}</h2>
        <div className="muted">
          {timeUp
            ? `Time Limit reached · Magic Stones ${match.stones.filter((s) => s.owner === 0).length}–${match.stones.filter((s) => s.owner === 1).length}`
            : won !== null
              ? `${masterName(won === 0 ? 1 : 0)} has fallen`
              : ''}
        </div>
        <div className="btn-row">
          <button className="primary" onClick={newMatch}>
            Rematch
          </button>
          <button onClick={() => useGame.getState().setSetupOpen(true)}>New match…</button>
          {recordingId && <button onClick={() => useGame.getState().openReplay(recordingId)}>Watch Replay</button>}
          <button onClick={() => useGame.getState().setScreen('replays')}>Replays…</button>
        </div>
      </div>
    </div>
  );
}

/** A Campaign Battle's end: Continue to the World Map after a win, Retry after a loss. */
function BattleOver({ battle, won, recordingId }: { battle: number; won: boolean; recordingId?: string }) {
  const match = useGame((s) => s.match);
  const { retry, toMap } = useCampaign.getState();
  const timeUp = match.clock >= match.timeLimit;
  return (
    <div className="game-over" onContextMenu={(e) => e.preventDefault()}>
      <div className="window">
        <div className="muted">
          Battle {battle + 1}: {BATTLES[battle].name}
        </div>
        <h2 style={{ color: SIDE_TEXT_COLORS[won ? 0 : 1] }}>{won ? 'Victory!' : 'Defeat'}</h2>
        <div className="muted">{won ? 'The enemy Master has fallen.' : timeUp ? 'The Time Limit was reached before the enemy Master fell.' : 'Your Master has fallen.'}</div>
        <div className="btn-row">
          {won ? (
            <button className="primary" onClick={toMap} autoFocus>
              Continue
            </button>
          ) : (
            <>
              <button className="primary" onClick={retry} autoFocus>
                Retry
              </button>
              <button onClick={toMap}>World Map</button>
            </>
          )}
          {recordingId && <button onClick={() => useGame.getState().openReplay(recordingId)}>Watch Replay</button>}
        </div>
      </div>
    </div>
  );
}

export function App() {
  const version = useGame((s) => s.version);
  const tickAi = useGame((s) => s.tickAi);
  const match = useGame((s) => s.match);
  const screen = useGame((s) => s.screen);
  const paused = useGame((s) => s.paused);
  const replay = useGame((s) => s.replay);
  const anim = useGame((s) => s.anim);
  useEffect(() => {
    if (screen !== 'game' && screen !== 'landing') return;
    tickAi();
    useGame.getState().tickReplay();
  }, [version, match, tickAi, screen, paused, replay?.playing, replay?.index, anim]);
  // the first screen: a shared link (?join=ABC123) opens the Online screen with the Game ID
  // filled in; a first visit starts the Tutorial; otherwise the Landing Screen
  const [ready, setReady] = useState(false);
  useEffect(() => {
    setReady(true);
    if (joinCodeFromUrl()) return useGame.getState().setScreen('online');
    // a Campaign Battle being fought carries on
    if (resumeBattle()) return;
    const t = useTutorial.getState();
    if (!t.progress.seen) return t.start(0, true);
    useGame.getState().openLanding();
  }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const g = useGame.getState();
      // arrow keys may repeat (holding one runs through a Replay); the rest act once
      if (g.screen !== 'game' || (e.repeat && !e.code.startsWith('Arrow'))) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return;
      // Escape closes what is open on top (its [data-escape] button) before it means Undo;
      // while a dialog or menu is open, no game key reaches the match behind it
      if (e.code === 'Escape') {
        const close = document.querySelector<HTMLElement>('[data-escape]:not(:disabled)');
        if (close) return close.click();
      }
      if (document.querySelector('.modal-back, .menu-pop, [data-menu-open]')) return;
      if (e.code === 'Space') {
        e.preventDefault();
        // a Replay: Watch ▸ on or off; in a match, Space ends the person's turn
        if (g.replay) return g.replayTogglePlay();
        return g.endTurn();
      }
      if (g.replay && (e.code === 'ArrowRight' || e.code === 'ArrowLeft')) {
        e.preventDefault();
        if (e.code === 'ArrowLeft') return g.replayJump(-1);
        return e.shiftKey ? g.replayStep(1) : g.replayJump(1);
      }
      if (e.code === 'KeyP') return g.togglePause();
      if (e.code === 'KeyQ') return g.rotateFacing(1);
      if (e.code === 'KeyE') return g.rotateFacing(-1);
      if (e.code === 'Escape' || e.code === 'Backspace') return g.undo();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  if (!ready) return null;
  if (screen === 'landing')
    return (
      <div className="app">
        <div className="main">
          <div className="board landing-board">
            <Board />
          </div>
          <LandingScreen />
        </div>
        <MatchSetupDialog />
      </div>
    );
  if (screen === 'campaign') return <CampaignScreen />;
  if (screen === 'editor') return <MapEditor />;
  if (screen === 'replays') return <ReplaysScreen />;
  if (screen === 'online') return <OnlineScreen />;
  if (screen === 'loadouts')
    return (
      <>
        <LoadoutEditor />
        <MatchSetupDialog />
      </>
    );
  if (screen === 'dev')
    return (
      <>
        <DevTool />
        <MatchSetupDialog />
      </>
    );
  return (
    <div className="app">
      <div className="main">
        <div className="board">
          <Board />
          <Hud />
          <Timeline />
          <PauseButton />
          <PausedBanner />
          <ReplayBar />
          <GameOver />
          <OnlinePanel />
          <InfoPanel />
          <SummonPanel />
          <EndTurnButton />
          <BottomMenu />
          <CoachPanel />
        </div>
      </div>
      <MatchSetupDialog />
      <TakeoverDialog />
    </div>
  );
}
