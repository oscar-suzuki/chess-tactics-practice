export const en = {
  appTitle: 'Chess Tactics Practice',
  puzzleOf: 'Puzzle {n} of {total}',
  youPlay: 'You play {color}',
  white: 'White',
  black: 'Black',
  rating: 'rating {n}',

  statusOpponent: 'Opponent is moving…',
  statusYourTurn: 'Your turn — find the best move.',
  statusWrong: 'Not the best move. Try again.',
  statusSolved: 'Solved!',
  solvedNoHints: 'Solved without hints.',
  solvedWithHints: 'Solved with {n} hint(s).',

  restart: 'Restart',
  next: 'Next puzzle →',
  hint: 'Hint',
  hintMore: 'More help',
  hintKeyPiece: 'The highlighted piece makes the move.',
  hintShowMove: 'The arrow shows the move.',
  theme: 'Theme',

  showExplanation: 'Step-by-step explanation',
  backToPuzzle: '← Back to puzzle',
  prev: '← Prev',
  nextStep: 'Next →',
  stepOf: 'Step {n} of {total}',
  startPosition: 'The position',
  opponentMove: "Opponent's move",
  yourMove: 'Your move',
  whatToNotice: 'What to notice',
  whyNot: 'Why not…?',
  showOnBoard: 'Show on board',
  keyboardTip: 'Tip: use the ← → keys.',

  motif_backRankMate: 'Back-rank mate',
  motif_mateIn1: 'Mate in 1',
  motif_fork: 'Fork',
  motif_pin: 'Pin',
} as const

export type MessageKey = keyof typeof en
