// The Tutorial's screen parts: the Coach (Scamp) with its speech panel, the small Skip
// and Restart links, the Lesson complete card, and the Lesson list.

import { useEffect } from 'react';
import { AnimatedSprite } from '../ui/AnimatedSprite';
import { useGame } from '../store';
import { LESSONS } from './lessons';
import { useTutorial } from './tutorial';
import { useCampaign } from '../campaign/campaign';

/** The Coach's speech panel, shown while a Lesson runs. */
export function CoachPanel() {
  const lesson = useTutorial((s) => s.lesson);
  const stepIndex = useTutorial((s) => s.step);
  const complete = useTutorial((s) => s.complete);
  const anim = useGame((s) => s.anim);
  const busy = useGame((s) => s.busy);
  const phase = useGame((s) => s.phase);
  const { next, restart, skip, sequence } = useTutorial.getState();
  useTutorial((s) => s.sequence);
  // Enter (or the Next button) moves past a line of explanation
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.code !== 'Enter' || e.repeat) return;
      const t = useTutorial.getState();
      if (t.lesson !== null && !t.complete) t.next();
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, []);
  if (lesson === null) return null;
  const l = LESSONS[lesson];
  const step = l.steps[stepIndex];
  const kind = step?.expect.kind;
  // the Coach waits for the board to settle before its next line (a watch speaks at once)
  const ready = kind === 'watch' || (!anim && !busy && (kind === 'next' || phase.kind !== 'idle'));
  return (
    <>
      {!complete && step && (
        <div className={`coach ${ready ? '' : 'waiting'}`} role="status" aria-live="polite">
          <AnimatedSprite kind="imp" side={0} className="coach-face" />
          <div className="coach-bubble">
            <div className="coach-name">Scamp</div>
            <div className="coach-say">{step.say}</div>
            {kind === 'goal' && <div className="coach-goal">Your goal</div>}
            <div className="coach-foot">
              <span className="coach-lesson">
                {sequence ? `Lesson ${lesson + 1} of ${LESSONS.length}: ` : ''}
                {l.title}
              </span>
              <button className="link" onClick={restart}>
                Restart Lesson
              </button>
              <button className="link" onClick={skip}>
                Skip tutorial
              </button>
              {kind === 'next' && (
                <button className="primary coach-next" onClick={next} disabled={!ready} title="Next (Enter)">
                  Next ▸
                </button>
              )}
            </div>
          </div>
        </div>
      )}
      {complete && <LessonComplete />}
    </>
  );
}

function LessonComplete() {
  const lesson = useTutorial((s) => s.lesson)!;
  const sequence = useTutorial((s) => s.sequence);
  const { proceed, leave } = useTutorial.getState();
  const last = !sequence || lesson + 1 >= LESSONS.length;
  return (
    <div className="modal-back lesson-done-back">
      <div className="window lesson-done" role="dialog" aria-label="Lesson complete">
        <AnimatedSprite kind="imp" side={0} className="coach-face big" />
        <h2>Lesson complete!</h2>
        <div className="muted">{LESSONS[lesson].title}</div>
        {sequence && last && <p>That's everything you need. Go and win some matches!</p>}
        <div className="btn-row">
          <button className="primary" onClick={proceed} autoFocus>
            {sequence && !last ? `Next: ${LESSONS[lesson + 1].title}` : 'Done'}
          </button>
          {sequence && last && (
            <button
              onClick={() => {
                proceed();
                useCampaign.getState().open();
              }}
            >
              Start the Campaign
            </button>
          )}
          {!sequence && (
            <button onClick={leave} data-escape>
              Lessons
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

/** The Lessons, ticking off those finished; any can be played again. */
export function LessonList({ onClose }: { onClose: () => void }) {
  const done = useTutorial((s) => s.progress.done);
  const start = useTutorial((s) => s.start);
  return (
    <div className="lesson-list">
      <div className="lesson-list-head">
        <h3>Tutorial</h3>
        <button className="link" onClick={onClose} data-escape>
          Close
        </button>
      </div>
      {LESSONS.map((l, i) => (
        <button key={l.id} className="lesson-item" onClick={() => start(i, false)}>
          <span className={`lesson-tick ${done.includes(l.id) ? 'on' : ''}`} aria-label={done.includes(l.id) ? 'Finished' : 'Not finished'}>
            {done.includes(l.id) ? '✓' : i + 1}
          </span>
          <span className="lesson-text">
            <b>{l.title}</b>
            <span className="muted">{l.blurb}</span>
          </span>
        </button>
      ))}
      <button className="link lesson-all" onClick={() => start(0, true)}>
        Play them all in order
      </button>
    </div>
  );
}
