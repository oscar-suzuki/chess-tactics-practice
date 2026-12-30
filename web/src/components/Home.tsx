import { useLang } from '../i18n/lang'
import type { DayStatus, SavedSession } from '../lib/progress'

type Props = {
  status: DayStatus
  /** Today's session if a day is available (null when the day is done today). */
  session: SavedSession | null
  /** The motif of today's new puzzles, if any. */
  todayMotif: string | null
  /** Set when today is a checkpoint day. */
  checkpoint: { week: number; motifs: string[] } | null
  courseDays: number
  seenCount: number
  hasTodaySummary: boolean
  onStart: () => void
  onExtra: () => void
  onSummary: () => void
}

export function Home({ status, session, todayMotif, checkpoint, courseDays, seenCount, hasTodaySummary, onStart, onExtra, onSummary }: Props) {
  const { t, lang, motif } = useLang()
  const dayLabel = status.day <= courseDays ? t('home_dayOf', { n: status.day, total: courseDays }) : t('home_day', { n: status.day })

  const extra = seenCount > 0 && (
    <div className="home-extra">
      <button onClick={onExtra}>{t('extraPractice')}</button>
      <p className="tip">{t('extraPracticeNote')}</p>
    </div>
  )

  if (status.kind === 'doneToday') {
    return (
      <section className="home">
        <h2>{t('home_doneToday', { n: status.day })} ✓</h2>
        <p>{status.day < courseDays ? t('home_nextTomorrow', { n: status.day + 1 }) : t('home_courseDone', { total: courseDays })}</p>
        <div className="buttons">{hasTodaySummary && <button onClick={onSummary}>{t('viewSummary')}</button>}</div>
        {extra}
      </section>
    )
  }

  const items = session?.items ?? []
  const reviews = items.filter((i) => i.kind === 'review').length
  const fresh = items.filter((i) => i.kind === 'new').length
  const checkpointCount = items.filter((i) => i.kind === 'checkpoint').length
  const reserveCount = items.filter((i) => i.kind === 'reserve').length
  const done = session?.results.length ?? 0

  return (
    <section className="home">
      <h2>{dayLabel}</h2>
      {status.day > courseDays && <p>{t('home_courseDone', { total: courseDays })}</p>}
      {items.length === 0 ? (
        <p>{t('home_nothingToday')}</p>
      ) : (
        <>
          <p>
            {checkpointCount > 0
              ? t('home_countsCheckpoint', { reviews, n: checkpointCount })
              : t('home_counts', { reviews, fresh })}
          </p>
          {reserveCount > 0 && <p>{t('home_reserve', { n: reserveCount })}</p>}
          {todayMotif && <p>{t('home_todayMotif', { motif: motif(todayMotif) })}</p>}
          {checkpoint && checkpointCount > 0 && (
            <p>
              {t('home_checkpoint', {
                week: checkpoint.week,
                motifs: new Intl.ListFormat(lang).format(checkpoint.motifs.map(motif)),
              })}
            </p>
          )}
          <div className="buttons">
            <button className="primary" onClick={onStart}>
              {done > 0 ? t('home_continue', { done, total: items.length }) : t('home_start')}
            </button>
          </div>
        </>
      )}
      {extra}
    </section>
  )
}
