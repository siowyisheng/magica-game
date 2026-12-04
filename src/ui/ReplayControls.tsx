// In-match controls: the Pause button, the Replay playback bar and the
// Play from here dialog.

import { useRef, useState } from 'react';
import { PACE_DELAYS, useGame } from '../store';
import { SIDE_TEXT_COLORS } from '../render/sprites';
import { replayTitle, metaOf } from '../replay/replay';
import { TransportIcon } from './Transport';

/** Pause / Resume for a live match (Space). */
export function PauseButton() {
  const paused = useGame((s) => s.paused);
  const replay = useGame((s) => s.replay);
  const winner = useGame((s) => s.match.winner);
  const toggle = useGame((s) => s.togglePause);
  if (replay || winner !== null) return null;
  return (
    <button className={`pause-btn ${paused ? 'on' : ''}`} onClick={toggle} title="Pause / Resume (P)">
      {paused ? (
        <>
          <TransportIcon name="play" /> Resume
        </>
      ) : (
        <>
          <TransportIcon name="pause" /> Pause
        </>
      )}
    </button>
  );
}

export function PausedBanner() {
  const paused = useGame((s) => s.paused);
  const replay = useGame((s) => s.replay);
  if (!paused || replay) return null;
  return <div className="paused-banner">Paused</div>;
}

const SPEEDS = [1, 2, 4] as const;

/** Wheel notches closer together than this count once (trackpads send many small ones). */
const WHEEL_GAP_MS = 90;

/**
 * The Replay bar. Stepping is the main way through a Replay: → and ← (or the wheel over
 * this bar) jump a turn; Watch Turn plays the next turn's animation. Watch ▸ (Space)
 * plays turns on their own at the chosen Pace.
 */
export function ReplayBar() {
  const r = useGame((s) => s.replay);
  const winner = useGame((s) => s.match.winner);
  const pace = useGame((s) => s.replayPace);
  const lastWheel = useRef(0);
  const g = useGame.getState;
  if (!r) return null;
  const total = r.replay.actions.length;
  const hasTimes = !!r.replay.times && r.replay.times.length === total;
  const onWheel = (e: React.WheelEvent) => {
    const now = performance.now();
    if (now - lastWheel.current < WHEEL_GAP_MS || e.deltaY === 0) return;
    lastWheel.current = now;
    g().replayJump(e.deltaY > 0 ? 1 : -1);
  };
  return (
    <div className="replay-bar window" onWheel={onWheel}>
      <div className="replay-row">
        <b className="replay-name">{replayTitle(metaOf(r.replay))}</b>
        <span className="muted small">
          Turn {r.index} / {total}
          {winner !== null && r.index === total ? ` · ${winner === 'draw' ? 'Draw' : `${winner === 0 ? 'Green' : 'Red'} wins`}` : ''}
        </span>
        <span className="spacer" />
        <button onClick={() => g().setTakeoverOpen(true)} title="Continue this position as a live match">
          Play from here…
        </button>
        <button onClick={() => g().exitReplay()}>Exit Replay</button>
      </div>
      <div className="replay-row">
        <button onClick={() => g().replaySeek(0)} title="Back to the start" aria-label="Back to the start">
          <TransportIcon name="start" />
        </button>
        <button onClick={() => g().replayJump(-1)} disabled={r.index === 0} title="One turn back (←, or wheel up)" aria-label="One turn back">
          <TransportIcon name="back" />
        </button>
        <button className="watch-turn primary" onClick={() => g().replayStep(1)} disabled={r.index >= r.cursor.playable} title="Watch the next turn (Shift+→)">
          <TransportIcon name="play" /> Turn
        </button>
        <button onClick={() => g().replayJump(1)} disabled={r.index >= r.cursor.playable} title="Jump to the next turn (→, or wheel down)" aria-label="Next turn">
          <TransportIcon name="forward" />
        </button>
        <button onClick={() => g().replaySeek(r.cursor.playable)} title="To the end" aria-label="To the end">
          <TransportIcon name="end" />
        </button>
        <input className="replay-scrub" type="range" min={0} max={total} value={r.index} onChange={(e) => g().replaySeek(Number(e.target.value))} />
      </div>
      <div className="replay-row watch-row">
        <button className={`tool ${r.playing ? 'on' : ''}`} onClick={() => g().replayTogglePlay()} title="Play turns on their own (Space)">
          {r.playing ? (
            <>
              <TransportIcon name="pause" /> Stop
            </>
          ) : (
            <>
              <TransportIcon name="play" /> Watch
            </>
          )}
        </button>
        <label className="small">
          Pace{' '}
          <select value={pace.pace} onChange={(e) => g().setReplayPace({ pace: e.target.value as typeof pace.pace })}>
            <option value="real">Real time{hasTimes ? '' : ' (no times: Fixed)'}</option>
            <option value="fixed">Fixed</option>
            <option value="none">No delay</option>
          </select>
        </label>
        {pace.pace === 'fixed' && (
          <label className="small" title="The pause before every turn">
            every{' '}
            <select value={pace.fixedMs} onChange={(e) => g().setReplayPace({ fixedMs: Number(e.target.value) })}>
              {PACE_DELAYS.map((ms) => (
                <option key={ms} value={ms}>
                  {ms / 1000} s
                </option>
              ))}
            </select>
          </label>
        )}
        {pace.pace === 'real' && (
          <label className="small" title="People's turns take as long as they did (up to 30 s); this is the pause before each AI turn">
            AI turns{' '}
            <select value={pace.aiMs} onChange={(e) => g().setReplayPace({ aiMs: Number(e.target.value) })}>
              {PACE_DELAYS.map((ms) => (
                <option key={ms} value={ms}>
                  {ms / 1000} s
                </option>
              ))}
            </select>
          </label>
        )}
        <span className="spacer" />
        {SPEEDS.map((sp) => (
          <button key={sp} className={`tool ${r.speed === sp ? 'on' : ''}`} onClick={() => g().replaySetSpeed(sp)} title="Speed of the animations and pauses">
            {sp}×
          </button>
        ))}
      </div>
      {r.error && <div className="bad small">{r.error}</div>}
    </div>
  );
}

/** Play from here: who plays each Side once the match goes live. */
export function TakeoverDialog() {
  const r = useGame((s) => s.replay);
  if (!r?.takeover) return null;
  return <TakeoverForm />;
}

function TakeoverForm() {
  const r = useGame((s) => s.replay)!;
  const [ai, setAi] = useState<[boolean, boolean]>(() => [r.replay.initial.sides[0].ai, r.replay.initial.sides[1].ai]);
  const g = useGame.getState;
  return (
    <div className="modal-back" onPointerDown={(e) => e.target === e.currentTarget && g().setTakeoverOpen(false)}>
      <div className="window takeover">
        <div className="title">Play from turn {r.index}</div>
        <div className="muted small">The match continues live from this position. The Replay itself is kept as it is.</div>
        {([0, 1] as const).map((side) => (
          <div key={side} className="btn-row">
            <span className="side-name" style={{ color: SIDE_TEXT_COLORS[side], width: 60 }}>
              {side === 0 ? 'Green' : 'Red'}
            </span>
            {(['Human', 'AI'] as const).map((who) => (
              <button
                key={who}
                className={`tool ${ai[side] === (who === 'AI') ? 'on' : ''}`}
                onClick={() => setAi((a) => (side === 0 ? [who === 'AI', a[1]] : [a[0], who === 'AI']))}
              >
                {who}
              </button>
            ))}
          </div>
        ))}
        <div className="btn-row end">
          <button onClick={() => g().setTakeoverOpen(false)} data-escape>
            Cancel
          </button>
          <button className="primary" onClick={() => g().playFromHere(ai)}>
            Start
          </button>
        </div>
      </div>
    </div>
  );
}
