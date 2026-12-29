import { Chess } from 'chess.js'
import type { Puzzle } from '../data/puzzles'

export type MoveResult = 'correct' | 'solved' | 'wrong' | 'illegal'

/** Split a UCI move like "e7e8q" into chess.js move input. */
export function parseUci(uci: string) {
  return {
    from: uci.slice(0, 2),
    to: uci.slice(2, 4),
    promotion: uci.length > 4 ? uci[4] : undefined,
  }
}

/** Play a UCI move on the game. Returns false if it is illegal. */
export function playUci(game: Chess, uci: string): boolean {
  try {
    game.move(parseUci(uci))
    return true
  } catch {
    return false
  }
}

/** The color the player solves for: the side NOT to move in the starting FEN. */
export function playerColor(puzzle: Puzzle): 'white' | 'black' {
  return puzzle.fen.split(' ')[1] === 'w' ? 'black' : 'white'
}

/**
 * Check the player's move at `index` in puzzle.moves.
 * The move is played on `game` only if it is accepted.
 * A different move that gives checkmate is also accepted, as on Lichess.
 */
export function checkPlayerMove(game: Chess, puzzle: Puzzle, index: number, uci: string): MoveResult {
  const expected = puzzle.moves[index]
  // Auto-promote to a queen when the player didn't choose a piece.
  const attempt = uci.length === 4 && expected.length === 5 && expected.startsWith(uci) ? expected : uci

  const trial = new Chess(game.fen())
  if (!playUci(trial, attempt)) return 'illegal'

  const isLast = index === puzzle.moves.length - 1
  if (attempt === expected || trial.isCheckmate()) {
    playUci(game, attempt)
    return isLast || trial.isCheckmate() ? 'solved' : 'correct'
  }
  return 'wrong'
}
