/**
 * The course puzzles made by the pipeline (step 3 → 5):
 * - data/puzzles/<motif>.json      — Lichess puzzles (fen, moves, rating, themes)
 * - data/explanations/<motif>.json — EN + JA explanations, keyed by puzzle id
 *
 * They are combined into the app's Puzzle type. The motif is the file's motif
 * (the theme the puzzle was selected for), not every Lichess theme tag.
 */
import hangingPuzzles from '../../../data/puzzles/hangingPiece.json'
import hangingExplanations from '../../../data/explanations/hangingPiece.json'
import mateIn1Puzzles from '../../../data/puzzles/mateIn1.json'
import mateIn1Explanations from '../../../data/explanations/mateIn1.json'
import type { Explanation, Puzzle } from './puzzles'

type PuzzleFile = {
  motif: string
  puzzles: { id: string; fen: string; moves: string[]; rating: number }[]
}

type ExplanationFile = {
  motif: string
  explanations: Record<string, Explanation>
}

/** Combine one motif's puzzles with their explanations. Throws if any explanation is missing. */
export function combine(puzzleFile: PuzzleFile, explanationFile: ExplanationFile): Puzzle[] {
  if (puzzleFile.motif !== explanationFile.motif) {
    throw new Error(`Motif mismatch: ${puzzleFile.motif} vs ${explanationFile.motif}`)
  }
  return puzzleFile.puzzles.map((p) => {
    const explanation = explanationFile.explanations[p.id]
    if (!explanation) throw new Error(`No explanation for puzzle ${p.id} (${puzzleFile.motif})`)
    return {
      id: p.id,
      fen: p.fen,
      moves: p.moves,
      rating: p.rating,
      motifs: [puzzleFile.motif],
      explanation,
    }
  })
}

/** All course puzzles, in file order: hanging pieces, then mate in 1. */
export const coursePuzzles: Puzzle[] = [
  ...combine(hangingPuzzles as PuzzleFile, hangingExplanations as ExplanationFile),
  ...combine(mateIn1Puzzles as PuzzleFile, mateIn1Explanations as ExplanationFile),
]

const byId = new Map(coursePuzzles.map((p) => [p.id, p]))

/** Look up a course puzzle by its Lichess id. */
export function getPuzzle(id: string): Puzzle | undefined {
  return byId.get(id)
}
