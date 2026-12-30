import { useLang } from '../i18n/lang'
import type { Summary as SummaryData } from '../lib/sessionBuilder'

type Props = {
  summary: SummaryData
  /** The course day, or null for extra practice. */
  day: number | null
  courseDays: number
  onHome: () => void
}

const pct = (part: number, total: number) => (total === 0 ? 0 : Math.round((100 * part) / total))

export function Summary({ summary, day, courseDays, onHome }: Props) {
  const { t } = useLang()
  const { review, new: fresh } = summary.byKind
  const failed = summary.total - summary.clean

  return (
    <section className="summary">
      <h2>{day === null ? t('summary_extraTitle') : t('summary_title', { n: day })}</h2>
      <p className="summary-big">
        {t('summary_accuracy', { clean: summary.clean, total: summary.total, pct: pct(summary.clean, summary.total) })}
      </p>
      <ul>
        {review && <li>{t('summary_reviews', { clean: review.clean, total: review.total })}</li>}
        {fresh && <li>{t('summary_new', { clean: fresh.clean, total: fresh.total })}</li>}
        <li>{t('summary_mistakes', { n: summary.mistakes, h: summary.hintsUsed })}</li>
      </ul>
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
