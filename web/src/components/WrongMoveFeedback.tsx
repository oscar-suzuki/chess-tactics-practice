import { useLang } from '../i18n/lang'
import type { MessageKey } from '../i18n/en'
import { formatPawns } from '../lib/feedback'
import type { Refutation } from '../lib/feedback'

/** How far ahead (in centipawns) the player still is before we say "you are still better". */
const STILL_BETTER_CP = 150

/**
 * Explain a wrong move: the opponent's reply, then either the stored explanation
 * (checked offline) or a short message built from the engine's answer.
 * `refutation` is null when the engine could not be used.
 */
export function WrongMoveFeedback({ refutation }: { refutation: Refutation | null }) {
  const { t, L } = useLang()
  if (!refutation) {
    return (
      <div className="feedback">
        <p>{t('feedbackNoEngine')}</p>
      </div>
    )
  }

  const { moveSan, reply, captured, mated, score, why } = refutation
  const lines: string[] = []
  if (!reply) {
    lines.push(t('feedbackStalemate', { move: moveSan }))
  } else {
    lines.push(t('feedbackReply', { move: moveSan, reply: reply.san }))
    if (mated) {
      lines.push(t('feedbackMated'))
    } else if (why) {
      lines.push(L(why))
    } else {
      if (captured) lines.push(t('feedbackCaptures', { piece: t(`piece_${captured}` as MessageKey) }))
      if (score?.type === 'mate') {
        lines.push(score.value < 0 ? t('feedbackEngineMate', { n: -score.value }) : t('feedbackEngineOwnMate'))
      } else if (score) {
        lines.push(t('feedbackEngineScore', { score: formatPawns(score.value) }))
        if (score.value >= STILL_BETTER_CP) lines.push(t('feedbackStillBetter'))
      }
    }
  }

  return (
    <div className="feedback">
      {lines.map((line) => (
        <p key={line}>{line}</p>
      ))}
    </div>
  )
}
