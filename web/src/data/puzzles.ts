/**
 * Puzzles use the Lichess puzzle format:
 * - `fen` is the position BEFORE the opponent's last move.
 * - `moves` are UCI moves. moves[0] is the opponent's move (played automatically),
 *   then the player and the opponent alternate. The player always makes the last move.
 *
 * These 3 puzzles are hand-made and were checked with Stockfish 19 (depth 20).
 */

/** Text in both app languages. */
export type Localized = { en: string; ja: string }

export type Arrow = [from: string, to: string]

export type Explanation = {
  /** One clue for hint level 1. Levels 2 and 3 (key piece, the move) come from `moves`. */
  hint: Localized
  /** What a strong player notices in the starting position (after moves[0]). */
  observations: { text: Localized; highlight?: string[] }[]
  /** One entry per move in `moves`, in the same order (steps[0] explains the opponent's move). */
  steps: { why: Localized; arrows?: Arrow[]; highlight?: string[] }[]
  /** Tempting moves that are worse. `atMove` is the index in `moves` of the move it replaces. */
  alternatives: { atMove: number; move: string; refutation?: string[]; why: Localized }[]
}

export type Puzzle = {
  id: string
  fen: string
  moves: string[]
  rating: number
  motifs: string[]
  explanation: Explanation
}

export const puzzles: Puzzle[] = [
  {
    id: 'hand-001',
    fen: '2r3k1/pp3ppp/8/8/8/2N5/PP3PPP/3R2K1 b - - 0 1',
    moves: ['c8c3', 'd1d8'],
    rating: 600,
    motifs: ['backRankMate', 'mateIn1'],
    explanation: {
      hint: {
        en: 'Look at the black king. Does it have any escape squares?',
        ja: '黒キングを見てください。逃げ場はありますか？',
      },
      observations: [
        {
          text: {
            en: 'The black king on g8 is boxed in by its own pawns on f7, g7 and h7. It has no escape squares.',
            ja: 'g8の黒キングは、f7・g7・h7の自分のポーンに囲まれていて、逃げ場がありません。',
          },
          highlight: ['g8', 'f7', 'g7', 'h7'],
        },
        {
          text: {
            en: 'No black rook or queen guards the 8th rank anymore, and the d-file is open for your rook on d1.',
            ja: '8段目を守る黒のルークやクイーンはもういません。d1のルークの前のdファイルも開いています。',
          },
          highlight: ['d1', 'd8'],
        },
      ],
      steps: [
        {
          why: {
            en: "Black's rook captures your knight on c3. It wins a piece, but the rook leaves the 8th rank, where it was guarding the back rank.",
            ja: '黒のルークがc3のナイトを取りました。駒得ですが、ルークが8段目を離れたため、バックランク（最後の段）を守る駒がいなくなりました。',
          },
        },
        {
          why: {
            en: "Rd8 is checkmate. The rook checks the king along the 8th rank. The king can't go to f8 or h8 because the rook covers the whole rank, and f7, g7 and h7 are blocked by Black's own pawns. No black piece can capture the rook or block on e8 or f8.",
            ja: 'Rd8でチェックメイト。ルークが8段目に沿ってキングにチェックします。f8とh8にはルークの利きがあるので逃げられず、f7・g7・h7は自分のポーンでふさがっています。ルークを取る駒も、e8やf8で間に入る駒もありません。',
          },
          arrows: [['d1', 'd8']],
          highlight: ['g8'],
        },
      ],
      alternatives: [
        {
          atMove: 1,
          move: 'b2c3',
          why: {
            en: 'Taking the rook back with bxc3 wins material, but it misses mate in one. Always look for checks first!',
            ja: 'bxc3でルークを取り返すのも悪くありませんが、1手メイトを見逃しています。まずはチェックを探しましょう！',
          },
        },
      ],
    },
  },
  {
    id: 'hand-002',
    fen: 'r2qkb1r/pp3ppp/4p3/1N6/8/8/PPP2PPP/R2Q1RK1 b - - 0 1',
    moves: ['d8g5', 'b5c7', 'e8e7', 'c7a8'],
    rating: 800,
    motifs: ['fork'],
    explanation: {
      hint: {
        en: 'Which squares can your knight jump to? Look for one that attacks two pieces at once.',
        ja: 'ナイトはどのマスに跳べますか？ 2つの駒を同時に攻撃できるマスを探しましょう。',
      },
      observations: [
        {
          text: {
            en: 'The black king on e8 and the rook on a8 can both be attacked by a knight on c7.',
            ja: 'e8の黒キングとa8のルークは、どちらもc7のナイトから攻撃できる位置にあります。',
          },
          highlight: ['e8', 'a8', 'c7'],
        },
        {
          text: {
            en: 'No black piece defends c7 now.',
            ja: '今、c7を守っている黒の駒はありません。',
          },
          highlight: ['c7'],
        },
      ],
      steps: [
        {
          why: {
            en: "Black's queen moves to g5 and attacks your knight on b5. But from d8 the queen was guarding c7, and now that square is undefended.",
            ja: '黒のクイーンがg5に移動し、b5のナイトを攻撃しています。しかしd8のクイーンはc7を守っていたので、c7が無防備になりました。',
          },
        },
        {
          why: {
            en: 'Nc7+ is a fork: the knight checks the king on e8 and attacks the rook on a8 at the same time. Black must answer the check first.',
            ja: 'Nc7+はフォーク（両取り）です。ナイトがe8のキングにチェックをかけながら、a8のルークも同時に攻撃します。黒はまずチェックに対応しなければなりません。',
          },
          arrows: [
            ['b5', 'c7'],
            ['c7', 'e8'],
            ['c7', 'a8'],
          ],
        },
        {
          why: {
            en: 'The black king steps out of check. No black piece can capture the knight on c7, so the rook on a8 is lost.',
            ja: '黒キングがチェックから逃げます。c7のナイトを取れる黒の駒はないので、a8のルークは助かりません。',
          },
        },
        {
          why: {
            en: 'Nxa8 captures the rook. You are now a whole rook ahead in material.',
            ja: 'Nxa8でルークを取ります。これでルーク1枚分の駒得です。',
          },
          arrows: [['c7', 'a8']],
        },
      ],
      alternatives: [
        {
          atMove: 1,
          move: 'c2c4',
          refutation: ['g5c5'],
          why: {
            en: 'c4 protects the knight, but it gives Black time: …Qc5 guards c7 again, and the fork is gone.',
            ja: 'c4でナイトを守れますが、黒に時間を与えます。…Qc5でc7が再び守られ、フォークは消えてしまいます。',
          },
        },
      ],
    },
  },
  {
    id: 'hand-003',
    fen: 'r3k2r/ppp2ppp/2np4/8/2B5/8/PPP2PPP/R3R1K1 b - - 0 1',
    moves: ['c6e5', 'f2f4'],
    rating: 900,
    motifs: ['pin'],
    explanation: {
      hint: {
        en: 'Look at the e-file. Which black piece is not allowed to move?',
        ja: 'eファイルを見てください。動くことができない黒の駒はどれですか？',
      },
      observations: [
        {
          text: {
            en: 'The knight on e5 is pinned: it stands between your rook on e1 and the black king on e8, so it is not allowed to move.',
            ja: 'e5のナイトはピンされています。e1のルークとe8の黒キングの間にいるので、動くことができません。',
          },
          highlight: ['e1', 'e5', 'e8'],
        },
        {
          text: {
            en: "A pinned piece can't run away when it is attacked.",
            ja: 'ピンされた駒は、攻撃されても逃げられません。',
          },
          highlight: ['e5'],
        },
      ],
      steps: [
        {
          why: {
            en: "Black's knight jumps to e5 and attacks your bishop on c4. But now the knight stands on the e-file, between your rook on e1 and the black king on e8.",
            ja: '黒のナイトがe5に跳び、c4のビショップを攻撃しています。しかしナイトは、e1のルークとe8の黒キングの間（eファイル上）に入ってしまいました。',
          },
        },
        {
          why: {
            en: "f4 attacks the pinned knight with a pawn. The knight can't move, so next you capture it with fxe5. Black can win back only a pawn, so you win a knight for a pawn.",
            ja: 'f4でピンされたナイトをポーンで攻撃します。ナイトは動けないので、次にfxe5で取れます。黒が取り返せるのはポーン1つだけなので、ポーンとナイトの交換で駒得になります。',
          },
          arrows: [
            ['f2', 'f4'],
            ['f4', 'e5'],
          ],
          highlight: ['e5'],
        },
      ],
      alternatives: [
        {
          atMove: 1,
          move: 'e1e5',
          refutation: ['d6e5'],
          why: {
            en: 'Rxe5+ takes the knight, but the pawn on d6 takes your rook back. You give a rook (5 points) for a knight (3 points).',
            ja: 'Rxe5+でナイトを取ると、d6のポーンにルークを取り返されます。ルーク（5点）とナイト（3点）の交換なので損です。',
          },
        },
      ],
    },
  },
]
