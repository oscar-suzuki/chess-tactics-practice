import type { CSSProperties } from 'react'

export const ARROW_COLORS = {
  solution: 'rgba(21, 120, 27, 0.85)',
  hint: 'rgba(0, 100, 200, 0.85)',
  alternative: 'rgba(200, 30, 30, 0.85)',
  refutation: 'rgba(230, 120, 0, 0.9)',
}

export const SQUARE_STYLES = {
  lastMove: { background: 'rgba(255, 214, 0, 0.45)' },
  focus: { background: 'rgba(0, 120, 255, 0.35)' },
  selected: { background: 'rgba(80, 180, 80, 0.55)' },
  target: { background: 'radial-gradient(circle, rgba(0,0,0,0.25) 22%, transparent 24%)' },
} satisfies Record<string, CSSProperties>

export type BoardArrow = { from: string; to: string; color: string }
