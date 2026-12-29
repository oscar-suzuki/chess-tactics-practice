import { useEffect, useMemo, useState } from 'react'
import type { CSSProperties } from 'react'
import { Chess } from 'chess.js'
import type { Puzzle } from '../data/puzzles'
import { useLang } from '../i18n/lang'
import { parseUci } from '../lib/puzzle'
import { Board } from './Board'
import { ARROW_COLORS, SQUARE_STYLES } from './boardStyles'
import type { BoardArrow } from './boardStyles'

type Props = {
  puzzle: Puzzle
  orientation: 'white' | 'black'
  onBack: () => void
}

/** Positions and SAN for every move: fens[i] is the position after moves[0..i]. */
function replay(puzzle: Puzzle) {
  const game = new Chess(puzzle.fen)
  const fens: string[] = []
  const sans: string[] = []
  for (const uci of puzzle.moves) {
    sans.push(game.move(parseUci(uci)).san)
    fens.push(game.fen())
  }
  return { fens, sans }
}

/** SAN for a line of UCI moves played from `fen`. */
function lineSan(fen: string, ucis: string[]) {
  const game = new Chess(fen)
  return ucis.map((u) => game.move(parseUci(u)).san)
}

export function Walkthrough({ puzzle, orientation, onBack }: Props) {
  const { t, L } = useLang()
  const { explanation: ex, moves } = puzzle
  const { fens, sans } = useMemo(() => replay(puzzle), [puzzle])
  const [frame, setFrame] = useState(0)
  const [alt, setAlt] = useState<number | null>(null)

  const last = moves.length - 1
  const goTo = (f: number) => {
    setAlt(null)
    setFrame(Math.max(0, Math.min(last, f)))
  }

  // ← → keys move through the steps.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'ArrowLeft') {
        setAlt(null)
        setFrame((f) => Math.max(0, f - 1))
      }
      if (e.key === 'ArrowRight') {
        setAlt(null)
        setFrame((f) => Math.min(last, f + 1))
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [last])

  // What the board shows: either the current step, or a selected "why not" line.
  let fen: string
  const arrows: BoardArrow[] = []
  const squareStyles: Record<string, CSSProperties> = {}
  const altItem = alt === null ? null : ex.alternatives[alt]

  if (altItem) {
    fen = fens[altItem.atMove - 1]
    const { from, to } = parseUci(altItem.move)
    arrows.push({ from, to, color: ARROW_COLORS.alternative })
    for (const r of altItem.refutation ?? []) {
      const m = parseUci(r)
      arrows.push({ from: m.from, to: m.to, color: ARROW_COLORS.refutation })
    }
  } else {
    fen = fens[frame]
    const { from, to } = parseUci(moves[frame])
    squareStyles[from] = SQUARE_STYLES.lastMove
    squareStyles[to] = SQUARE_STYLES.lastMove
    const step = ex.steps[frame]
    for (const [a, b] of step.arrows ?? []) arrows.push({ from: a, to: b, color: ARROW_COLORS.solution })
    const focus = frame === 0 ? ex.observations.flatMap((o) => o.highlight ?? []) : (step.highlight ?? [])
    for (const sq of focus) squareStyles[sq] = SQUARE_STYLES.focus
  }

  const isOpponent = frame % 2 === 0

  return (
    <div className="player">
      <Board id="walkthrough-board" fen={fen} orientation={orientation} arrows={arrows} squareStyles={squareStyles} />

      <div className="panel">
        <button className="link" onClick={onBack}>
          {t('backToPuzzle')}
        </button>

        <p className="step-count">{t('stepOf', { n: frame + 1, total: moves.length })}</p>
        <h2 className="step-move">
          <span className="step-who">{isOpponent ? t('opponentMove') : t('yourMove')}</span> {sans[frame]}
        </h2>
        <p>{L(ex.steps[frame].why)}</p>

        {frame === 0 && (
          <div className="notice">
            <h3>{t('whatToNotice')}</h3>
            <ul>
              {ex.observations.map((o, i) => (
                <li key={i}>{L(o.text)}</li>
              ))}
            </ul>
          </div>
        )}

        <div className="buttons">
          <button onClick={() => goTo(frame - 1)} disabled={frame === 0}>
            {t('prev')}
          </button>
          <button onClick={() => goTo(frame + 1)} disabled={frame === last}>
            {t('nextStep')}
          </button>
        </div>
        <p className="tip">{t('keyboardTip')}</p>

        {ex.alternatives.length > 0 && (
          <div className="why-not">
            <h3>{t('whyNot')}</h3>
            {ex.alternatives.map((a, i) => {
              const [altSan, ...refSans] = lineSan(fens[a.atMove - 1], [a.move, ...(a.refutation ?? [])])
              return (
                <div key={i} className={`alt ${alt === i ? 'alt-active' : ''}`}>
                  <p>
                    <strong>{altSan}</strong>
                    {refSans.length > 0 && <span className="refutation"> → {refSans.join(' ')}</span>}
                  </p>
                  {alt === i ? (
                    <p>{L(a.why)}</p>
                  ) : (
                    <button onClick={() => setAlt(i)}>{t('showOnBoard')}</button>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
