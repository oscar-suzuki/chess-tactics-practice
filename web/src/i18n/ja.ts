import type { MessageKey } from './en'

export const ja: Record<MessageKey, string> = {
  appTitle: 'チェス戦術トレーニング',
  puzzleOf: '問題 {n} / {total}',
  youPlay: 'あなたは{color}です',
  white: '白番',
  black: '黒番',
  rating: 'レーティング {n}',

  statusOpponent: '相手が指しています…',
  statusYourTurn: 'あなたの番です。最善手を探しましょう。',
  statusWrong: '最善手ではありません。もう一度考えましょう。',
  statusSolved: '正解！',
  solvedNoHints: 'ヒントなしで解けました。',
  solvedWithHints: 'ヒントを{n}回使って解きました。',

  restart: 'やり直す',
  next: '次の問題 →',
  hint: 'ヒント',
  hintMore: 'もっとヒント',
  hintKeyPiece: '光っている駒を動かします。',
  hintShowMove: '矢印が正解の手です。',
  theme: 'テーマ',

  showExplanation: 'ステップ解説を見る',
  backToPuzzle: '← 問題に戻る',
  prev: '← 前へ',
  nextStep: '次へ →',
  stepOf: 'ステップ {n} / {total}',
  startPosition: '局面',
  opponentMove: '相手の手',
  yourMove: 'あなたの手',
  whatToNotice: '注目ポイント',
  whyNot: 'なぜこの手ではダメ？',
  showOnBoard: '盤面で見る',
  keyboardTip: 'ヒント：← → キーでも操作できます。',

  motif_backRankMate: 'バックランクメイト',
  motif_mateIn1: '1手メイト',
  motif_fork: 'フォーク（両取り）',
  motif_pin: 'ピン',
}
