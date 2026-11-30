// A Familiar's Grade as a badge in its Element's style: a flame for Fire, a droplet for
// Water, a cut stone for Earth, a round gust for Air (grey without an Element). The same
// shapes are drawn onto the board's sprites (gradeTexture), so both read alike.

import type { Element } from '../rules';

/** Each Element's badge: its outline (24×24 SVG path), fill (top, bottom) and edge. */
export const GRADE_STYLE: Record<Element | 'none', { path: string; top: string; bottom: string; edge: string; ink: string }> = {
  fire: { path: 'M12 1 C14 6 20 8 20 15 A8 8 0 0 1 4 15 C4 10 7 8 8 4 C10 7 11 8 12 9 C12 6 11 4 12 1 Z', top: '#ffd08a', bottom: '#d8341c', edge: '#4a0c00', ink: '#fff' },
  water: { path: 'M12 1 C16 7 20 11 20 15 A8 8 0 0 1 4 15 C4 11 8 7 12 1 Z', top: '#aee0ff', bottom: '#1e5ac8', edge: '#06204a', ink: '#fff' },
  earth: { path: 'M7 3 H17 L22 9 L19 21 H5 L2 9 Z', top: '#d4b070', bottom: '#5f7a2e', edge: '#2a2008', ink: '#fff' },
  air: { path: 'M12 2 A10 10 0 1 1 11.99 2 Z', top: '#f0feff', bottom: '#5fbcd0', edge: '#0d3a44', ink: '#08303a' },
  none: { path: 'M12 2 A10 10 0 1 1 11.99 2 Z', top: '#e0e0e0', bottom: '#808080', edge: '#202020', ink: '#fff' },
};

/** The Grade badge (the digit in its Element's shape). */
export function GradeBadge({ grade, element, size = 20, title }: { grade: number; element: Element | null; size?: number; title?: string }) {
  const s = GRADE_STYLE[element ?? 'none'];
  const id = `g-${element ?? 'none'}`;
  return (
    <svg className="grade-badge" width={size} height={size} viewBox="0 0 24 24" role="img" aria-label={`Grade ${grade}`}>
      <title>{title ?? `Grade ${grade}`}</title>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={s.top} />
          <stop offset="1" stopColor={s.bottom} />
        </linearGradient>
      </defs>
      <path d={s.path} fill={`url(#${id})`} stroke={s.edge} strokeWidth="1.6" strokeLinejoin="round" />
      <text
        x="12"
        y={element === 'fire' || element === 'water' ? 17.5 : 16.5}
        textAnchor="middle"
        fontFamily="'Trebuchet MS', sans-serif"
        fontWeight="900"
        fontSize={grade >= 10 ? 10 : 12}
        fill={s.ink}
        stroke={s.ink === '#fff' ? '#000a' : '#fff8'}
        strokeWidth="2.2"
        paintOrder="stroke"
      >
        {grade}
      </text>
    </svg>
  );
}

/** "Grade 8", in the Element's colour, for where there is room for words. */
export function GradeText({ grade, element }: { grade: number; element: Element | null }) {
  const s = GRADE_STYLE[element ?? 'none'];
  return (
    <span className="grade-text" style={{ color: s.top === '#f0feff' ? '#9fe8f5' : s.top }}>
      Grade {grade}
    </span>
  );
}
