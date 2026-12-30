/**
 * Builds and runs a day's session: warm-up reviews first, then the day's new puzzles.
 *
 * `course` is the puzzle ids of each course day (index 0 is day 1), from curriculum.json.
 */
import type { DateKey } from './dates'
import { completeDay, dayStatus, recordResult } from './progress'
import type { PlayKind, Progress, SavedSession, SessionItem } from './progress'
import { dueReviews, passed } from './srs'
import type { Outcome } from './srs'

export const EXTRA_PRACTICE_SIZE = 10

/**
 * Today's course session, or null if the day isn't available (already done today).
 * A saved session for today is resumed. New puzzles already played (for example in an
 * unfinished session yesterday) are left out, since they already have a review schedule.
 * After the last course day there are no new puzzles, only reviews.
 */
export function todaySession(
  progress: Progress,
  today: DateKey,
  course: string[][],
  exists: (id: string) => boolean,
): SavedSession | null {
  const status = dayStatus(progress, today)
  if (status.kind !== 'available') return null
  const saved = progress.session
  if (saved && saved.date === today && saved.day === status.day) return saved

  const reviews: SessionItem[] = dueReviews(progress.cards, today)
    .filter(exists)
    .map((id) => ({ id, kind: 'review' }))
  const fresh: SessionItem[] = (course[status.day - 1] ?? [])
    .filter((id) => exists(id) && !(id in progress.cards))
    .map((id) => ({ id, kind: 'new' }))
  return { date: today, day: status.day, items: [...reviews, ...fresh], results: [] }
}

export function isFinished(session: SavedSession): boolean {
  return session.results.length >= session.items.length
}

/**
 * Record the result of the session's current puzzle. When it was the last one,
 * the course day is marked done. The session stays saved so its summary can be shown.
 */
export function solveCurrent(progress: Progress, session: SavedSession, outcome: Outcome, today: DateKey): Progress {
  if (isFinished(session)) return progress
  const item = session.items[session.results.length]
  const next: SavedSession = { ...session, results: [...session.results, outcome] }
  let updated = recordResult({ ...progress, session: next }, item.id, item.kind, outcome, today)
  if (isFinished(next)) updated = completeDay(updated, today)
  return updated
}

/** Extra practice: up to `size` random puzzles already seen. Doesn't change the schedule. */
export function extraPracticeItems(
  seen: string[],
  size: number = EXTRA_PRACTICE_SIZE,
  random: () => number = Math.random,
): SessionItem[] {
  const ids = [...seen]
  for (let i = ids.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[ids[i], ids[j]] = [ids[j], ids[i]]
  }
  return ids.slice(0, size).map((id) => ({ id, kind: 'extra' }))
}

export type Tally = { total: number; clean: number; hintsUsed: number; mistakes: number }

export type Summary = Tally & { byKind: Partial<Record<PlayKind, Tally>> }

/** Totals for the solved items of a session. "clean" = solved without hints or wrong moves. */
export function summarize(items: SessionItem[], results: Outcome[]): Summary {
  const empty = (): Tally => ({ total: 0, clean: 0, hintsUsed: 0, mistakes: 0 })
  const all = empty()
  const byKind: Partial<Record<PlayKind, Tally>> = {}
  results.forEach((r, i) => {
    const kind = items[i].kind
    const tally = (byKind[kind] ??= empty())
    for (const t of [all, tally]) {
      t.total++
      if (passed(r)) t.clean++
      t.hintsUsed += r.hintsUsed
      t.mistakes += r.mistakes
    }
  })
  return { ...all, byKind }
}
