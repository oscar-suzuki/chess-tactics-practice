import { useLang } from '../i18n/lang'
import type { MotifScore, Summary as SummaryData } from '../lib/sessionBuilder'

type Props = {
  summary: SummaryData
  /** The course day, or null for extra practice. */
  day: number | null
  courseDays: number
  /**
   * Set on a checkpoint day: the week, the score per motif, and for each weak motif
   * how many reserve puzzles it adds to next week.
   */
  checkpoint?: { week: number; scores: MotifScore[]; reserveAdded: Record<string, number> } | null
  onHome: () => void
}

const pct = (part: number, total: number) => (total === 0 ? 0 : Math.round((100 * part) / total))

export function Summary({ summary, day, courseDays, checkpoint, onHome }: Props) {
  const { t, motif } = useLang()
  const { review, new: fresh, checkpoint: tested, reserve } = summary.byKind
  const failed = summary.total - summary.clean

  return (
    <section className="summary">
      <h2>
        {day === null
          ? t('summary_extraTitle')
          : checkpoint
            ? t('summary_checkpointTitle', { week: checkpoint.week })
            : t('summary_title', { n: day })}
      </h2>
      <p className="summary-big">
        {t('summary_accuracy', { clean: summary.clean, total: summary.total, pct: pct(summary.clean, summary.total) })}
      </p>
      <ul>
        {review && <li>{t('summary_reviews', { clean: review.clean, total: review.total })}</li>}
        {fresh && <li>{t('summary_new', { clean: fresh.clean, total: fresh.total })}</li>}
        {reserve && <li>{t('summary_reserveDone', { clean: reserve.clean, total: reserve.total })}</li>}
        {tested && <li>{t('summary_checkpoint', { clean: tested.clean, total: tested.total })}</li>}
        <li>{t('summary_mistakes', { n: summary.mistakes, h: summary.hintsUsed })}</li>
      </ul>
      {checkpoint && checkpoint.scores.length > 0 && (
        <>
          <h3>{t('summary_byMotif')}</h3>
          <ul className="motif-scores">
            {checkpoint.scores.map((s) => (
              <li key={s.motif} className={s.weak ? 'weak' : 'passed'}>
                {t(s.weak ? 'summary_motifWeak' : 'summary_motifPassed', {
                  motif: motif(s.motif),
                  clean: s.clean,
                  total: s.total,
                  pct: pct(s.clean, s.total),
                })}
              </li>
            ))}
          </ul>
          {checkpoint.scores
            .filter((s) => s.weak)
            .map((s) => {
              const n = checkpoint.reserveAdded[s.motif] ?? 0
              return (
                <p key={s.motif}>
                  {n > 0
                    ? t('summary_weakAdded', { n, motif: motif(s.motif) })
                    : t('summary_weakNoReserve', { motif: motif(s.motif) })}
                </p>
              )
            })}
        </>
      )}
      {day !== null && failed > 0 && <p>{t('summary_failedNote')}</p>}
      {day !== null && (
        <>
          <div className="course-bar" aria-hidden>
            <div style={{ width: `${pct(Math.min(day, courseDays), courseDays)}%` }} />
          </div>
          <p className="progress">{t('home_dayOf', { n: Math.min(day, courseDays), total: courseDays })}</p>
          <p className="tip">{t('summary_games')}</p>
        </>
      )}
      <div className="buttons">
        <button className="primary" onClick={onHome}>
          {t('backHome')}
        </button>
      </div>
    </section>
  )
}
