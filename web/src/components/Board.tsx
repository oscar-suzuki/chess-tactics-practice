import type { CSSProperties } from 'react'
import { Chessboard } from 'react-chessboard'
import type { PieceDropHandlerArgs, PieceHandlerArgs, SquareHandlerArgs } from 'react-chessboard'
import type { BoardArrow } from './boardStyles'

type Props = {
  id: string
  fen: string
  orientation: 'white' | 'black'
  arrows?: BoardArrow[]
  squareStyles?: Record<string, CSSProperties>
  /** Leave these out for a read-only board. */
  allowDragging?: boolean
  canDragPiece?: (args: PieceHandlerArgs) => boolean
  onPieceDrop?: (args: PieceDropHandlerArgs) => boolean
  onSquareClick?: (args: SquareHandlerArgs) => void
}

export function Board({ id, fen, orientation, arrows = [], squareStyles = {}, ...handlers }: Props) {
  return (
    <div className="board">
      <Chessboard
        options={{
          id,
          position: fen,
          boardOrientation: orientation,
          arrows: arrows.map((a) => ({ startSquare: a.from, endSquare: a.to, color: a.color })),
          squareStyles,
          allowDragging: handlers.allowDragging ?? false,
          canDragPiece: handlers.canDragPiece,
          onPieceDrop: handlers.onPieceDrop,
          onSquareClick: handlers.onSquareClick,
        }}
      />
    </div>
  )
}
