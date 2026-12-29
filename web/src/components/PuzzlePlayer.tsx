import { useCallback, useEffect, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import { Chess } from 'chess.js'
import type { Square } from 'chess.js'
import type { Puzzle } from '../data/puzzles'
import { useLang } from '../i18n/lang'
import type { MessageKey } from '../i18n/en'
import { checkPlayerMove, parseUci, playerColor, playUci } from '../lib/puzzle'
import { Board } from './Board'
import { ARROW_COLORS, SQUARE_STYLES } from './boardStyles'
import type { BoardArrow } from './boardStyles'
import { Walkthrough } from './Walkthrough'

type Status = 'opponent' | 'yourTurn' | 'wrong' | 'solved'

const OPPONENT_DELAY_MS = 600
const MAX_HINT_LEVEL = 3

const statusKey: Record<Status, MessageKey> = {
  opponent: 'statusOpponent',
  yourTurn: 'statusYourTurn',
  wrong: 'statusWrong',
  solved: 'statusSolved',
}

type Props = {
  puzzle: Puzzle
  onNext: () => void
  hasNext: boolean
}

export function PuzzlePlayer({ puzzle, onNext, hasNext }: Props) {
  const { t, L, motif } = useLang()
  const gameRef = useRef(new Chess(puzzle.fen))
  const timerRef = useRef<number | undefined>(undefined)
  const [fen, setFen] = useState(puzzle.fen)
  const [moveIndex, setMoveIndex] = useState(0)
  const [status, setStatus] = useState<Status>('opponent')
  const [lastMove, setLastMove] = useState<[string, string] | null>(null)
  const [selected, setSelected] = useState<string | null>(null)
  /** 0 = no hint, 1 = clue text, 2 = key piece, 3 = the move. Resets after each correct move. */
  const [hintLevel, setHintLevel] = useState(0)
  const [hintsUsed, setHintsUsed] = useState(0)
  const [showWalkthrough, setShowWalkthrough] = useState(false)

  const color = playerColor(puzzle)
  const myTurn = status === 'yourTurn' || status === 'wrong'

  /** Play the opponent's move at `index` after a short delay. */
  const scheduleOpponent = useCallback(
    (index: number) => {
      window.clearTimeout(timerRef.current)
      timerRef.current = window.setTimeout(() => {
        const uci = puzzle.moves[index]
        playUci(gameRef.current, uci)
        const { from, to } = parseUci(uci)
        setLastMove([from, to])
        setFen(gameRef.current.fen())
        setMoveIndex(index + 1)
        setStatus('yourTurn')
      }, OPPONENT_DELAY_MS)
    },
    [puzzle],
  )

  const restart = useCallback(() => {
    gameRef.current = new Chess(puzzle.fen)
    setFen(puzzle.fen)
    setLastMove(null)
    setSelected(null)
    setMoveIndex(0)
    setHintLevel(0)
    setHintsUsed(0)
    setShowWalkthrough(false)
    setStatus('opponent')
    scheduleOpponent(0)
  }, [puzzle, scheduleOpponent])

  // On mount the state already matches the start position: just play the opponent's first move.
  // (App gives each puzzle its own `key`, so a new puzzle mounts a fresh player.)
  useEffect(() => {
    scheduleOpponent(0)
    return () => window.clearTimeout(timerRef.current)
  }, [scheduleOpponent])

  /** Try the player's move. Returns true if the piece should stay on the target square. */
  function tryMove(from: string, to: string): boolean {
    if (!myTurn) return false
    const piece = gameRef.current.get(from as Square)
    const promotes = piece?.type === 'p' && (to[1] === '8' || to[1] === '1')
    const uci = from + to + (promotes ? 'q' : '')

    const result = checkPlayerMove(gameRef.current, puzzle, moveIndex, uci)
    setSelected(null)
    if (result === 'illegal') return false
    if (result === 'wrong') {
      setStatus('wrong')
      return false
    }

    setLastMove([from, to])
    setFen(gameRef.current.fen())
    setHintLevel(0)
    if (result === 'solved') {
      setStatus('solved')
    } else {
      setStatus('opponent')
      scheduleOpponent(moveIndex + 1)
    }
    return true
  }

  function onSquareClick({ square }: { square: string }) {
    if (!myTurn) return
    const piece = gameRef.current.get(square as Square)
    const isMine = piece && piece.color === color[0]
    if (selected && selected !== square && !isMine) {
      tryMove(selected, square)
    } else {
      setSelected(isMine && selected !== square ? square : null)
    }
  }

  function showHint() {
    setHintLevel((level) => Math.min(MAX_HINT_LEVEL, level + 1))
    setHintsUsed((n) => n + 1)
  }

  if (showWalkthrough) {
    return <Walkthrough puzzle={puzzle} orientation={color} onBack={() => setShowWalkthrough(false)} />
  }

  // Board highlights: last move (yellow), hints (blue), selected piece (green) and its targets (dots).
  const squareStyles: Record<string, CSSProperties> = {}
  const arrows: BoardArrow[] = []
  if (lastMove) {
    for (const sq of lastMove) squareStyles[sq] = SQUARE_STYLES.lastMove
  }
  const expected = myTurn ? parseUci(puzzle.moves[moveIndex]) : null
  if (expected && hintLevel >= 2) squareStyles[expected.from] = SQUARE_STYLES.focus
  if (expected && hintLevel >= 3) arrows.push({ from: expected.from, to: expected.to, color: ARROW_COLORS.hint })
  if (selected) {
    squareStyles[selected] = SQUARE_STYLES.selected
    for (const m of new Chess(fen).moves({ square: selected as Square, verbose: true })) {
      squareStyles[m.to] = SQUARE_STYLES.target
    }
  }

  return (
    <div className="player">
      <Board
        id="puzzle-board"
        fen={fen}
        orientation={color}
        arrows={arrows}
        squareStyles={squareStyles}
        allowDragging={myTurn}
        canDragPiece={({ piece }) => piece.pieceType[0] === color[0]}
        onPieceDrop={({ sourceSquare, targetSquare }) => (targetSquare ? tryMove(sourceSquare, targetSquare) : false)}
        onSquareClick={onSquareClick}
      />

      <div className="panel">
        <p className="to-move">
          {t('youPlay', { color: t(color) })} · {t('rating', { n: puzzle.rating })}
        </p>
        <p className={`status status-${status}`}>{t(statusKey[status])}</p>

        {myTurn && hintLevel > 0 && (
          <div className="hint">
            <p>💡 {L(puzzle.explanation.hint)}</p>
            {hintLevel >= 2 && <p>{t('hintKeyPiece')}</p>}
            {hintLevel >= 3 && <p>{t('hintShowMove')}</p>}
          </div>
        )}

        {status === 'solved' && (
          <>
            <p className="motif">
              {t('theme')}: {puzzle.motifs.map(motif).join(' · ')}
            </p>
            <p className="motif">{hintsUsed === 0 ? t('solvedNoHints') : t('solvedWithHints', { n: hintsUsed })}</p>
          </>
        )}

        <div className="buttons">
          {myTurn && (
            <button onClick={showHint} disabled={hintLevel >= MAX_HINT_LEVEL}>
              {hintLevel === 0 ? t('hint') : t('hintMore')}
            </button>
          )}
          {status === 'solved' && (
            <button className="primary" onClick={() => setShowWalkthrough(true)}>
              {t('showExplanation')}
            </button>
          )}
          <button onClick={restart}>{t('restart')}</button>
          {status === 'solved' && hasNext && <button onClick={onNext}>{t('next')}</button>}
        </div>
      </div>
    </div>
  )
}
