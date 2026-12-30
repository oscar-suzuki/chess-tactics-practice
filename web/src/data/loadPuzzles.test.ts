import { Chess } from 'chess.js'
import { describe, expect, it } from 'vitest'
import { playUci } from '../lib/puzzle'
import { combine, coursePuzzles, getPuzzle } from './loadPuzzles'

describe('course puzzles', () => {
  it('loads all 180 puzzles with unique ids', () => {
    expect(coursePuzzles).toHaveLength(180)
    expect(new Set(coursePuzzles.map((p) => p.id)).size).toBe(180)
    expect(coursePuzzles.filter((p) => p.motifs[0] === 'hangingPiece')).toHaveLength(90)
    expect(coursePuzzles.filter((p) => p.motifs[0] === 'mateIn1')).toHaveLength(90)
  })

  it('finds a puzzle by id', () => {
    const first = coursePuzzles[0]
    expect(getPuzzle(first.id)).toBe(first)
    expect(getPuzzle('no-such-id')).toBeUndefined()
  })

  it.each(coursePuzzles.map((p) => [p.id, p] as const))('%s has a complete explanation and legal moves', (_, p) => {
    const ex = p.explanation
    expect(ex.hint.en).not.toBe('')
    expect(ex.hint.ja).not.toBe('')
    expect(ex.observations.length).toBeGreaterThan(0)
    // One step per move, each in both languages.
    expect(ex.steps).toHaveLength(p.moves.length)
    for (const step of ex.steps) {
      expect(step.why.en).not.toBe('')
      expect(step.why.ja).not.toBe('')
    }
    // Alternatives replace one of the player's moves (odd indexes; moves[0] is the opponent's).
    for (const alt of ex.alternatives) {
      expect(alt.atMove % 2).toBe(1)
      expect(alt.atMove).toBeLessThan(p.moves.length)
    }
    // The whole solution is legal from the starting position.
    const game = new Chess(p.fen)
    for (const move of p.moves) expect(playUci(game, move)).toBe(true)
  })
})

describe('combine', () => {
  it('throws when an explanation is missing', () => {
    const puzzles = { motif: 'fork', puzzles: [{ id: 'x1', fen: '8/8/8/8/8/8/8/8 w - - 0 1', moves: [], rating: 500 }] }
    expect(() => combine(puzzles, { motif: 'fork', explanations: {} })).toThrow(/x1/)
  })

  it('throws when the motifs differ', () => {
    expect(() => combine({ motif: 'fork', puzzles: [] }, { motif: 'pin', explanations: {} })).toThrow(/mismatch/)
  })
})
