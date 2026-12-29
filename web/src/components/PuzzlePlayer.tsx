import { useCallback, useEffect, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import { Chess } from 'chess.js'
import type { Square } from 'chess.js'
import { Chessboard } from 'react-chessboard'
import type { Puzzle } from '../data/puzzles'
import { checkPlayerMove, parseUci, playerColor, playUci } from '../lib/puzzle'

type Status = 'opponent' | 'yourTurn' | 'wrong' | 'solved'

const OPPONENT_DELAY_MS = 600

const statusText: Record<Status, string> = {
  opponent: 'Opponent is moving…',
  yourTurn: 'Your turn — find the best move.',
  wrong: 'Not the best move. Try again.',
  solved: 'Solved!',
}

type Props = {
  puzzle: Puzzle
  onNext: () => void
  hasNext: boolean
}

export function PuzzlePlayer({ puzzle, onNext, hasNext }: Props) {
  const gameRef = useRef(new Chess(puzzle.fen))
  const timerRef = useRef<number | undefined>(undefined)
  const [fen, setFen] = useState(puzzle.fen)
  const [moveIndex, setMoveIndex] = useState(0)
  const [status, setStatus] = useState<Status>('opponent')
  const [lastMove, setLastMove] = useState<[string, string] | null>(null)
  const [selected, setSelected] = useState<string | null>(null)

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

  // Highlights: last move (yellow), selected piece (green), its legal targets (dots).
  const squareStyles: Record<string, CSSProperties> = {}
  if (lastMove) {
    for (const sq of lastMove) squareStyles[sq] = { background: 'rgba(255, 214, 0, 0.45)' }
  }
  if (selected) {
    squareStyles[selected] = { background: 'rgba(80, 180, 80, 0.55)' }
    for (const m of new Chess(fen).moves({ square: selected as Square, verbose: true })) {
      squareStyles[m.to] = {
        background: 'radial-gradient(circle, rgba(0,0,0,0.25) 22%, transparent 24%)',
      }
    }
  }

  return (
    <div className="player">
      <div className="board">
        <Chessboard
          options={{
            id: 'puzzle-board',
            position: fen,
            boardOrientation: color,
            allowDragging: myTurn,
            canDragPiece: ({ piece }) => piece.pieceType[0] === color[0],
            onPieceDrop: ({ sourceSquare, targetSquare }) =>
              targetSquare ? tryMove(sourceSquare, targetSquare) : false,
            onSquareClick,
            squareStyles,
          }}
        />
      </div>

      <div className="panel">
        <p className="to-move">
          You play <strong>{color === 'white' ? 'White' : 'Black'}</strong> · rating {puzzle.rating}
        </p>
        <p className={`status status-${status}`}>{statusText[status]}</p>
        {status === 'solved' && <p className="motif">Theme: {puzzle.title}</p>}
        <div className="buttons">
          <button onClick={restart}>Restart</button>
          {status === 'solved' && hasNext && <button onClick={onNext}>Next puzzle →</button>}
        </div>
      </div>
    </div>
  )
}
