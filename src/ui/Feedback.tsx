// The Feedback window: a message to the game's maker, sent through the game server
// (which keeps it and emails it; the address is never in the game).

import { useState } from 'react';
import { sendFeedback, type FeedbackKind } from '../online/api';
import { rulesFingerprint } from '../online/fingerprint';
import { exportReplayJson } from '../replay/replay';
import { useGame } from '../store';

const MAX = 4000;

export function FeedbackDialog({ onClose }: { onClose: () => void }) {
  const [kind, setKind] = useState<FeedbackKind>('bug');
  const [message, setMessage] = useState('');
  const [replyTo, setReplyTo] = useState('');
  // a Bug comes with this match's Replay unless unticked
  const [attach, setAttach] = useState<boolean | null>(null);
  const [state, setState] = useState<{ kind: 'idle' | 'sending' | 'waking' | 'sent' } | { kind: 'error'; text: string }>({ kind: 'idle' });
  const recording = useGame((s) => s.recording);
  const withReplay = (attach ?? kind === 'bug') && !!recording && recording.actions.length > 0;

  const send = async () => {
    setState({ kind: 'sending' });
    const g = useGame.getState();
    const meta = {
      version: await rulesFingerprint().catch(() => '?'),
      browser: navigator.userAgent,
      screen: `${window.innerWidth}×${window.innerHeight} @${window.devicePixelRatio}x`,
      map: g.match.map.name,
      turn: g.match.turnNumber,
    };
    let replay: string | undefined;
    if (withReplay && recording) {
      const { head: _head, ...r } = recording;
      replay = exportReplayJson(r);
    }
    try {
      await sendFeedback({ kind, message, ...(replyTo.trim() ? { replyTo: replyTo.trim() } : {}), meta, ...(replay ? { replay } : {}) }, () => setState({ kind: 'waking' }));
      setState({ kind: 'sent' });
    } catch (e) {
      setState({ kind: 'error', text: e instanceof Error ? e.message : 'couldn’t send' });
    }
  };

  const busy = state.kind === 'sending' || state.kind === 'waking';
  return (
    <div className="modal-back" onPointerDown={(e) => e.target === e.currentTarget && !busy && onClose()}>
      <div className="window feedback">
        <div className="title">Feedback</div>
        {state.kind === 'sent' ? (
          <>
            <div>Thanks! It’s on its way.</div>
            <div className="btn-row end">
              <button onClick={onClose} data-escape>
                Close
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="btn-row">
              {(['bug', 'idea', 'other'] as const).map((k) => (
                <button key={k} className={`tool ${kind === k ? 'on' : ''}`} onClick={() => setKind(k)} disabled={busy}>
                  {k === 'bug' ? 'Bug' : k === 'idea' ? 'Idea' : 'Other'}
                </button>
              ))}
            </div>
            <textarea
              autoFocus
              rows={7}
              maxLength={MAX}
              value={message}
              disabled={busy}
              placeholder={kind === 'bug' ? 'What happened, and what did you expect?' : kind === 'idea' ? 'What would make the game better?' : 'Anything at all'}
              onChange={(e) => setMessage(e.target.value)}
              onKeyDown={(e) => e.stopPropagation()}
            />
            <div className="muted small right">
              {message.length}/{MAX}
            </div>
            <label className="small">
              Your email, if you’d like a reply{' '}
              <input type="email" value={replyTo} disabled={busy} onChange={(e) => setReplyTo(e.target.value)} onKeyDown={(e) => e.stopPropagation()} />
            </label>
            <label className="small" title={recording?.actions.length ? undefined : 'Nothing has been played yet'}>
              <input type="checkbox" checked={withReplay} disabled={busy || !recording?.actions.length} onChange={(e) => setAttach(e.target.checked)} /> Attach this match’s Replay
            </label>
            <div className="muted small">The game’s version, your browser and screen size are sent with it.</div>
            {state.kind === 'waking' && <div className="small">Sending… (the server is waking up)</div>}
            {state.kind === 'error' && <div className="bad small">{state.text}</div>}
            <div className="btn-row end">
              <button onClick={onClose} disabled={busy} data-escape>
                Cancel
              </button>
              <button className="primary" onClick={send} disabled={busy || !message.trim()}>
                {busy ? 'Sending…' : 'Send'}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
