import { Chess } from 'chess.js'
import type { Explanation, Localized, Puzzle } from '../data/puzzles'
import type { EngineScore } from './engine'
import { parseUci } from './puzzle'

export type PieceType = 'p' | 'n' | 'b' | 'r' | 'q' | 'k'

/** What happened after a wrong move: the opponent's reply and how bad it is. */
export type Refutation = {
  /** The player's wrong move, in SAN. */
  moveSan: string
  /** The opponent's reply (UCI and SAN), or null when the wrong move ended the game (stalemate). */
  reply: { uci: string; san: string; from: string; to: string } | null
  /** The player's piece the reply captures, if any. */
  captured: PieceType | null
  /** The reply is checkmate. */
  mated: boolean
  /** The engine score after the wrong move, from the PLAYER's point of view. null if unknown. */
  score: EngineScore | null
  /** The stored explanation for this wrong move, if the puzzle has one. */
  why: Localized | null
}

/** The stored alternative for `uci` at move `index`, if the explanation lists it. */
export function storedAlternative(explanation: Explanation, index: number, uci: string) {
  return explanation.alternatives.find((alt) => alt.atMove === index && alt.move === uci)
}

/**
 * The reply to play after a wrong move: the stored refutation if there is one,
 * otherwise null (ask the engine).
 */
export function storedReply(puzzle: Puzzle, index: number, uci: string): string | null {
  return storedAlternative(puzzle.explanation, index, uci)?.refutation?.[0] ?? null
}

/** Flip an engine score (side to move = opponent) to the player's point of view. */
export function playerScore(score: EngineScore | null): EngineScore | null {
  return score && { type: score.type, value: -score.value }
}

/**
 * Describe a wrong move and its reply.
 * `fenAfterWrong` is the position after the wrong move (opponent to move).
 */
export function describeRefutation(
  puzzle: Puzzle,
  index: number,
  fenBefore: string,
  wrongUci: string,
  replyUci: string | null,
  engineScore: EngineScore | null,
): Refutation {
  const game = new Chess(fenBefore)
  const moveSan = game.move(parseUci(wrongUci)).san
  let reply: Refutation['reply'] = null
  let captured: PieceType | null = null
  let mated = false
  if (replyUci) {
    const move = game.move(parseUci(replyUci))
    reply = { uci: replyUci, san: move.san, from: move.from, to: move.to }
    captured = (move.captured as PieceType | undefined) ?? null
    mated = game.isCheckmate()
  }
  const why = storedAlternative(puzzle.explanation, index, wrongUci)?.why ?? null
  return { moveSan, reply, captured, mated, score: playerScore(engineScore), why }
}

/** Format a player-view score like "+1.2", "−3.5" or "0.0". */
export function formatPawns(centipawns: number): string {
  const pawns = Math.round(centipawns / 10) / 10
  if (pawns === 0) return '0.0'
  return (pawns > 0 ? '+' : '−') + Math.abs(pawns).toFixed(1)
}
