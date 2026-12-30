import { useCallback, useEffect, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import { Chess } from 'chess.js'
import type { Square } from 'chess.js'
import type { Puzzle } from '../data/puzzles'
import { useLang } from '../i18n/lang'
import type { MessageKey } from '../i18n/en'
import { analyse, prepareEngine } from '../lib/engine'
import type { EngineScore } from '../lib/engine'
import { describeRefutation, storedReply } from '../lib/feedback'
import type { Refutation } from '../lib/feedback'
import { checkPlayerMove, parseUci, playerColor, playUci } from '../lib/puzzle'
import { Board } from './Board'
import { ARROW_COLORS, SQUARE_STYLES } from './boardStyles'
import type { BoardArrow } from './boardStyles'
import { Walkthrough } from './Walkthrough'
import { WrongMoveFeedback } from './WrongMoveFeedback'

/** refuting = a wrong move is on the board and the opponent's reply is coming; wrong = the reply is shown. */
type Status = 'opponent' | 'yourTurn' | 'refuting' | 'wrong' | 'solved'

const OPPONENT_DELAY_MS = 600
const MAX_HINT_LEVEL = 3

const statusKey: Record<Status, MessageKey> = {
  opponent: 'statusOpponent',
  yourTurn: 'statusYourTurn',
  refuting: 'statusThinking',
  wrong: 'statusWrong',
  solved: 'statusSolved',
}

/** What to restore when the player presses "Try again". */
type Mistake = {
  fenBefore: string
  lastMoveBefore: [string, string] | null
  refutation: Refutation | null
}

/** How the first solve of a puzzle went. Hints and wrong moves before a restart still count. */
export type SolveResult = { hintsUsed: number; mistakes: number }

type Props = {
  puzzle: Puzzle
  onNext: () => void
  hasNext: boolean
  /** Called once, the first time the puzzle is solved. */
  onSolved?: (result: SolveResult) => void
  /** Text for the next button (default: "Next puzzle →"). */
  nextLabel?: string
}

export function PuzzlePlayer({ puzzle, onNext, hasNext, onSolved, nextLabel }: Props) {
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
  const [mistake, setMistake] = useState<Mistake | null>(null)
  const [mistakes, setMistakes] = useState(0)
  /** Bumped on restart and unmount, so a late engine answer for an old attempt is ignored. */
  const attemptRef = useRef(0)
  /** Totals since this puzzle was opened; unlike the counters above, restart doesn't clear them. */
  const totalRef = useRef<SolveResult>({ hintsUsed: 0, mistakes: 0 })
  const reportedRef = useRef(false)

  const color = playerColor(puzzle)
  const myTurn = status === 'yourTurn'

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
    attemptRef.current++
    gameRef.current = new Chess(puzzle.fen)
    setFen(puzzle.fen)
    setLastMove(null)
    setSelected(null)
    setMoveIndex(0)
    setHintLevel(0)
    setHintsUsed(0)
    setShowWalkthrough(false)
    setMistake(null)
    setMistakes(0)
    setStatus('opponent')
    scheduleOpponent(0)
  }, [puzzle, scheduleOpponent])

  // On mount the state already matches the start position: just play the opponent's first move.
  // (App gives each puzzle its own `key`, so a new puzzle mounts a fresh player.)
  useEffect(() => {
    scheduleOpponent(0)
    prepareEngine()
    const attempts = attemptRef
    return () => {
      window.clearTimeout(timerRef.current)
      attempts.current++
    }
  }, [scheduleOpponent])

  /**
   * A wrong move: leave it on the board, then play the opponent's best reply.
   * The reply comes from the stored explanation if it has one, otherwise from Stockfish.
   */
  async function refute(uci: string) {
    const attempt = ++attemptRef.current
    const fenBefore = gameRef.current.fen()
    const lastMoveBefore = lastMove
    const index = moveIndex
    playUci(gameRef.current, uci)
    const fenAfter = gameRef.current.fen()
    const { from, to } = parseUci(uci)
    setLastMove([from, to])
    setFen(fenAfter)
    setMistakes((n) => n + 1)
    totalRef.current.mistakes++
    setStatus('refuting')

    // A stored refutation was found by Stockfish in the pipeline and comes with its own explanation;
    // only moves without one need the browser engine.
    let replyUci = storedReply(puzzle, index, uci)
    let score: EngineScore | null = null
    let engineFailed = false
    const minDelay = new Promise((resolve) => window.setTimeout(resolve, OPPONENT_DELAY_MS))
    if (!replyUci) {
      try {
        const analysis = await analyse(fenAfter)
        score = analysis.score
        replyUci = analysis.bestMove
      } catch {
        engineFailed = true
      }
    }
    await minDelay
    if (attempt !== attemptRef.current) return // restarted or left meanwhile

    if (replyUci) playUci(gameRef.current, replyUci)
    const refutation = engineFailed ? null : describeRefutation(puzzle, index, fenBefore, uci, replyUci, score)
    if (refutation?.reply) {
      setLastMove([refutation.reply.from, refutation.reply.to])
      setFen(gameRef.current.fen())
    }
    setMistake({ fenBefore, lastMoveBefore, refutation })
    setStatus('wrong')
  }

  /** Take back the wrong move and its reply. */
  function tryAgain() {
    if (!mistake) return
    attemptRef.current++
    gameRef.current = new Chess(mistake.fenBefore)
    setFen(mistake.fenBefore)
    setLastMove(mistake.lastMoveBefore)
    setMistake(null)
    setStatus('yourTurn')
  }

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
      void refute(uci)
      return true
    }

    setLastMove([from, to])
    setFen(gameRef.current.fen())
    setHintLevel(0)
    if (result === 'solved') {
      setStatus('solved')
      if (!reportedRef.current) {
        reportedRef.current = true
        onSolved?.({ ...totalRef.current })
      }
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
    totalRef.current.hintsUsed++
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
  const reply = status === 'wrong' ? mistake?.refutation?.reply : null
  if (reply) arrows.push({ from: reply.from, to: reply.to, color: ARROW_COLORS.alternative })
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

        {status === 'wrong' && mistake && <WrongMoveFeedback refutation={mistake.refutation} />}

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
            {mistakes > 0 && <p className="motif">{t('solvedMistakes', { n: mistakes })}</p>}
          </>
        )}

        <div className="buttons">
          {status === 'wrong' && (
            <button className="primary" onClick={tryAgain}>
              {t('tryAgain')}
            </button>
          )}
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
          {status === 'solved' && hasNext && <button onClick={onNext}>{nextLabel ?? t('next')}</button>}
        </div>
      </div>
    </div>
  )
}
