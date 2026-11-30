import { useEffect } from 'react';
import { Board } from './render/Board';
import { Timeline } from './ui/Timeline';
import { EndTurnButton, InfoPanel, SummonPanel } from './ui/Panels';
import { BottomMenu } from './ui/BottomMenu';
import { Hud } from './ui/Hud';
import { useGame } from './store';
import { activeUnit, kindOf } from './rules';
import { MapEditor } from './editor/MapEditor';
import { DevTool } from './dev/DevTool';
import { MatchSetupDialog } from './ui/MatchSetup';
import { LoadoutEditor } from './ui/LoadoutEditor';
import { PauseButton, PausedBanner, ReplayBar, TakeoverDialog } from './ui/ReplayControls';
import { ReplaysScreen } from './ui/ReplaysScreen';
import { OnlineScreen, joinCodeFromUrl } from './ui/OnlineScreen';
import { OnlinePanel } from './ui/OnlinePanel';
import { useOnline } from './online/session';

function PhaseHint() {
  const phase = useGame((s) => s.phase);
  const match = useGame((s) => s.match);
  const u = activeUnit(match);
  const watching = useGame((s) => s.replay !== null);
  if (match.winner !== null || watching) return null;
  if (!u) return null;
  const who = `${u.side === 0 ? 'Green' : 'Red'} ${kindOf(u).name}`;
  const text: Record<string, string> = {
    idle: `${who} is acting…`,
    turn: `${who}${u.stranded && !match.turn?.moved ? ' (Stranded: move to act)' : ''}: click a yellow hex to move, a red hex to attack, a green one to help · any other hex: face it · right-click: undo the move · Space: End Turn`,
    summon: `${who}: click a highlighted hex next to the Master to summon (right-click: cancel)`,
  };
  return <div className="phase-hint">{text[phase.kind]}</div>;
}

function GameOver() {
  const match = useGame((s) => s.match);
  const newMatch = useGame((s) => s.newMatch);
  const watching = useGame((s) => s.replay !== null);
  const recordingId = useGame((s) => s.recording?.id);
  const online = useOnline((s) => s.stage !== null);
  // an Online Match shows its result with its clocks
  if (match.winner === null || watching || online) return null;
  return (
    <div className="game-over" onContextMenu={(e) => e.preventDefault()}>
      <div className="window">
        <h2>{match.winner === 'draw' ? 'Draw' : `${match.winner === 0 ? 'Green' : 'Red'} wins`}</h2>
        {match.clock >= match.timeLimit && (
          <div className="muted">
            Time Limit reached: Magic Stones {match.stones.filter((s) => s.owner === 0).length}–{match.stones.filter((s) => s.owner === 1).length}
          </div>
        )}
        <button onClick={newMatch}>Rematch</button>
        {recordingId && <button onClick={() => useGame.getState().openReplay(recordingId)}>Watch Replay</button>}
        <button onClick={() => useGame.getState().setScreen('replays')}>Replays…</button>
        <button onClick={() => useGame.getState().setSetupOpen(true)}>New match…</button>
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
    if (screen !== 'game') return;
    tickAi();
    useGame.getState().tickReplay();
  }, [version, match, tickAi, screen, paused, replay?.playing, replay?.index, anim]);
  // a shared link (?join=ABC123) opens the Online screen with the Game ID filled in
  useEffect(() => {
    if (joinCodeFromUrl()) useGame.getState().setScreen('online');
  }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const g = useGame.getState();
      // arrow keys may repeat (holding one runs through a Replay); the rest act once
      if (g.screen !== 'game' || (e.repeat && !e.code.startsWith('Arrow'))) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return;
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
          <PhaseHint />
          <PauseButton />
          <PausedBanner />
          <ReplayBar />
          <GameOver />
          <OnlinePanel />
          <InfoPanel />
          <SummonPanel />
          <EndTurnButton />
          <BottomMenu />
        </div>
      </div>
      <MatchSetupDialog />
      <TakeoverDialog />
    </div>
  );
}
