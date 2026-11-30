// A Familiar's Grade as a digit tile: a rounded square in its Element's colour (red Fire,
// blue Water, olive Earth, pale cyan Air; grey without an Element), the digit filling it so
// it stays readable down to ~12px. The board's sprites draw the same tile (gradeTexture).

import type { Element } from '../rules';

/** Each Element's tile: its fill (top, bottom), border and digit colour. */
export const GRADE_STYLE: Record<Element | 'none', { top: string; bottom: string; edge: string; ink: string; text: string }> = {
  fire: { top: '#e8502e', bottom: '#b8260f', edge: '#2a0600', ink: '#fff', text: '#ffb08a' },
  water: { top: '#3a7ee0', bottom: '#1a4cb0', edge: '#03153a', ink: '#fff', text: '#9fd0ff' },
  earth: { top: '#86a03a', bottom: '#5a7420', edge: '#1a2204', ink: '#fff', text: '#cfe08a' },
  air: { top: '#b8f0fa', bottom: '#78cfe0', edge: '#0d3a44', ink: '#06262e', text: '#9fe8f5' },
  none: { top: '#9a9a9a', bottom: '#6a6a6a', edge: '#151515', ink: '#fff', text: '#d0d0d0' },
};

/** The tile's geometry in a 24×24 box, shared by the SVG badge and the board texture. */
export const GRADE_TILE = { x: 1.25, y: 1.25, size: 21.5, radius: 5, border: 2.5 };
/** The digit's font size in the 24×24 box (two digits are squeezed to `wide` width). */
export const gradeFont = (grade: number) => ({ size: grade >= 10 ? 17 : 19, wide: grade >= 10 ? 19 : undefined });
export const GRADE_FONT_FAMILY = "'Arial Black', 'Trebuchet MS', sans-serif";

/** The Grade badge (the digit on its Element's tile). */
export function GradeBadge({ grade, element, size = 20, title }: { grade: number; element: Element | null; size?: number; title?: string }) {
  const s = GRADE_STYLE[element ?? 'none'];
  const id = `g-${element ?? 'none'}`;
  const t = GRADE_TILE;
  const f = gradeFont(grade);
  return (
    <svg className="grade-badge" width={size} height={size} viewBox="0 0 24 24" role="img" aria-label={`Grade ${grade}`}>
      <title>{title ?? `Grade ${grade}`}</title>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={s.top} />
          <stop offset="1" stopColor={s.bottom} />
        </linearGradient>
      </defs>
      <rect x={t.x} y={t.y} width={t.size} height={t.size} rx={t.radius} fill={`url(#${id})`} stroke={s.edge} strokeWidth={t.border} />
      <text
        x="12"
        y="12.6"
        textAnchor="middle"
        dominantBaseline="central"
        fontFamily={GRADE_FONT_FAMILY}
        fontWeight="900"
        fontSize={f.size}
        textLength={f.wide}
        lengthAdjust={f.wide ? 'spacingAndGlyphs' : undefined}
        fill={s.ink}
      >
        {grade}
      </text>
    </svg>
  );
}

/** "Grade 8", in the Element's colour, for where there is room for words. */
export function GradeText({ grade, element }: { grade: number; element: Element | null }) {
  return (
    <span className="grade-text" style={{ color: GRADE_STYLE[element ?? 'none'].text }}>
      Grade {grade}
    </span>
  );
}
