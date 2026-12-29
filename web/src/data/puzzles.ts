/**
 * Puzzles use the Lichess puzzle format:
 * - `fen` is the position BEFORE the opponent's last move.
 * - `moves` are UCI moves. moves[0] is the opponent's move (played automatically),
 *   then the player and the opponent alternate. The player always makes the last move.
 *
 * These 3 puzzles are hand-made and were checked with Stockfish 19 (depth 20).
 */
export type Puzzle = {
  id: string
  fen: string
  moves: string[]
  rating: number
  motifs: string[]
  title: string
}

export const puzzles: Puzzle[] = [
  {
    id: 'hand-001',
    // Black's rook grabs the knight on c3 and leaves the back rank.
    fen: '2r3k1/pp3ppp/8/8/8/2N5/PP3PPP/3R2K1 b - - 0 1',
    moves: ['c8c3', 'd1d8'],
    rating: 600,
    motifs: ['backRankMate', 'mateIn1'],
    title: 'Back-rank mate',
  },
  {
    id: 'hand-002',
    // Black's queen attacks the knight on b5, but leaves c7 undefended.
    fen: 'r2qkb1r/pp3ppp/4p3/1N6/8/8/PPP2PPP/R2Q1RK1 b - - 0 1',
    moves: ['d8g5', 'b5c7', 'e8e7', 'c7a8'],
    rating: 800,
    motifs: ['fork'],
    title: 'Knight fork',
  },
  {
    id: 'hand-003',
    // Black's knight attacks the bishop on c4, but steps into a pin on the e-file.
    fen: 'r3k2r/ppp2ppp/2np4/8/2B5/8/PPP2PPP/R3R1K1 b - - 0 1',
    moves: ['c6e5', 'f2f4'],
    rating: 900,
    motifs: ['pin'],
    title: 'Attack the pinned piece',
  },
]
