// A themed yes/no question, in place of the browser's confirm(): that one blocks the
// page (an Online Match's clocks and messages stop while it is open) and ignores the
// game's look.

import { useEffect } from 'react';
import { create } from 'zustand';

type Ask = { message: string; ok: string; danger: boolean; resolve: (yes: boolean) => void };

const useConfirm = create<{ ask: Ask | null }>(() => ({ ask: null }));

/** Ask a question; resolves true when the person confirms. `danger` marks a destructive answer. */
export function confirmAsk(message: string, ok = 'OK', danger = false): Promise<boolean> {
  useConfirm.getState().ask?.resolve(false);
  return new Promise((resolve) => useConfirm.setState({ ask: { message, ok, danger, resolve } }));
}

export function ConfirmDialog() {
  const ask = useConfirm((s) => s.ask);
  useEffect(() => {
    if (!ask) return;
    // Esc answers no; it is caught here first so it never reaches the match's keys
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopImmediatePropagation();
      done(false);
    };
    window.addEventListener('keydown', key, true);
    return () => window.removeEventListener('keydown', key, true);
  });
  if (!ask) return null;
  function done(yes: boolean) {
    useConfirm.setState({ ask: null });
    ask!.resolve(yes);
  }
  return (
    <div className="modal-back confirm-back" onPointerDown={(e) => e.target === e.currentTarget && done(false)}>
      <div className="window confirm" role="alertdialog" aria-modal="true" aria-label={ask.message}>
        <div className="confirm-msg">{ask.message}</div>
        <div className="btn-row end">
          {/* a destructive answer is never the one Enter picks */}
          <button onClick={() => done(false)} autoFocus={ask.danger}>
            Cancel
          </button>
          <button className={ask.danger ? 'danger' : 'primary'} onClick={() => done(true)} autoFocus={!ask.danger}>
            {ask.ok}
          </button>
        </div>
      </div>
    </div>
  );
}
