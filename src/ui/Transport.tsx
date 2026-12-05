// Flat media-control glyphs (start, back, play, forward, end, pause), drawn in the
// text colour so they match the UI on every system (the Unicode ones render as
// colour emoji on some).

export type TransportName = 'start' | 'back' | 'play' | 'forward' | 'end' | 'pause' | 'next';

const PATHS: Record<TransportName, string> = {
  start: 'M2 2h2v12H2z M14 2v12L5 8z',
  back: 'M8 2v12L1 8z M15 2v12L8 8z',
  play: 'M4 2v12l10-6z',
  forward: 'M1 2v12l7-6z M8 2v12l7-6z',
  end: 'M2 2v12l9-6z M12 2h2v12h-2z',
  next: 'M2 2v12l9-6z M12 2h2v12h-2z',
  pause: 'M3 2h4v12H3z M9 2h4v12H9z',
};

export function TransportIcon({ name, size = 11 }: { name: TransportName; size?: number }) {
  return (
    <svg className="transport-icon" width={size} height={size} viewBox="0 0 16 16" aria-hidden="true">
      <path d={PATHS[name]} fill="currentColor" />
    </svg>
  );
}
