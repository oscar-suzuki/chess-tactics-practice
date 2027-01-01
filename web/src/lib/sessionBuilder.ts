/**
 * Builds and runs a day's session: warm-up reviews first, then the day's new puzzles.
 *
 * `course` is the course days from curriculum.json (index 0 is day 1). On a checkpoint
 * day the day's puzzles are checkpoint puzzles instead of new ones. In the week after
 * a checkpoint, reserve puzzles of each weak motif come after the day's new puzzles.
 */
import type { CourseDay } from '../data/curriculum'
import type { DateKey } from './dates'
import { completeDay, dayStatus, recordResult } from './progress'
import type { PlayKind, Progress, SavedSession, SessionItem } from './progress'
import { dueReviews, passed } from './srs'
import type { Outcome } from './srs'

export const EXTRA_PRACTICE_SIZE = 10
/** A checkpoint motif under this share solved without help counts as weak. */
export const CHECKPOINT_PASS = 0.7
/** At most this many reserve puzzles are added for a weak motif, spread over the next week. */
export const RESERVE_PER_WEEK = 12

/** What a session needs to know about a course day. */
export type DayPlan = Pick<CourseDay, 'type' | 'puzzles'>

export type ReserveAssignment = { day: number; motif: string; ids: string[] }

/** The reserve puzzles each weak motif gets: its next unused ones, at most RESERVE_PER_WEEK. */
export function reserveAssignments(
  reserve: Record<string, string[]>,
  weakMotifs: { day: number; motif: string }[] = [],
): ReserveAssignment[] {
  const used = new Set<string>()
  return weakMotifs.map(({ day, motif }) => {
    const ids = (reserve[motif] ?? []).filter((id) => !used.has(id)).slice(0, RESERVE_PER_WEEK)
    ids.forEach((id) => used.add(id))
    return { day, motif, ids }
  })
}

/**
 * Which reserve puzzles go to which course day, from the weak motifs in progress.
 * Each weak motif takes its next unused reserve puzzles (at most RESERVE_PER_WEEK,
 * easiest first) and spreads them in order over the puzzle days after its checkpoint,
 * up to the next checkpoint. If those days aren't in the course yet, the puzzles wait
 * for them (they are still kept for that week, not given to a later weak motif).
 */
export function reservePlan(
  course: DayPlan[],
  reserve: Record<string, string[]>,
  weakMotifs: { day: number; motif: string }[] = [],
): Record<number, string[]> {
  const plan: Record<number, string[]> = {}
  for (const { day: checkpointDay, ids } of reserveAssignments(reserve, weakMotifs)) {
    const days: number[] = []
    for (let d = checkpointDay + 1; d <= course.length && course[d - 1].type === 'puzzles'; d++) days.push(d)
    let start = 0
    days.forEach((day, i) => {
      const size = Math.floor(ids.length / days.length) + (i < ids.length % days.length ? 1 : 0)
      if (size > 0) plan[day] = [...(plan[day] ?? []), ...ids.slice(start, start + size)]
      start += size
    })
  }
  return plan
}

/**
 * Today's course session, or null if the day isn't available (already done today).
 * A saved session for today is resumed, unless one of its puzzles no longer exists
 * (the course data changed); then it is built again. New puzzles already played (for example in an
 * unfinished session yesterday) are left out, since they already have a review schedule.
 * After the last course day there are no new puzzles, only reviews.
 */
export function todaySession(
  progress: Progress,
  today: DateKey,
  course: DayPlan[],
  exists: (id: string) => boolean,
  reserve: Record<string, string[]> = {},
): SavedSession | null {
  const status = dayStatus(progress, today)
  if (status.kind !== 'available') return null
  const saved = progress.session
  if (saved && saved.date === today && saved.day === status.day && saved.items.every((i) => exists(i.id))) {
    return saved
  }

  const reviews: SessionItem[] = dueReviews(progress.cards, today)
    .filter(exists)
    .map((id) => ({ id, kind: 'review' }))
  const plan = course[status.day - 1]
  const kind = plan?.type === 'checkpoint' ? 'checkpoint' : 'new'
  const unplayed = (id: string) => exists(id) && !(id in progress.cards)
  const fresh: SessionItem[] = (plan?.puzzles ?? []).filter(unplayed).map((id) => ({ id, kind }))
  const extra: SessionItem[] = (reservePlan(course, reserve, progress.weakMotifs)[status.day] ?? [])
    .filter(unplayed)
    .map((id) => ({ id, kind: 'reserve' }))
  return { date: today, day: status.day, items: [...reviews, ...fresh, ...extra], results: [] }
}

export function isFinished(session: SavedSession): boolean {
  return session.results.length >= session.items.length
}

/**
 * Record the result of the session's current puzzle. When it was the last one,
 * the course day is marked done, and on a checkpoint day the motifs under 70% are
 * saved as weak (when `motifOf` is given). The session stays saved so its summary can be shown.
 */
export function solveCurrent(
  progress: Progress,
  session: SavedSession,
  outcome: Outcome,
  today: DateKey,
  motifOf?: (id: string) => string | undefined,
): Progress {
  if (isFinished(session)) return progress
  const item = session.items[session.results.length]
  const next: SavedSession = { ...session, results: [...session.results, outcome] }
  let updated = recordResult({ ...progress, session: next }, item.id, item.kind, outcome, today)
  if (isFinished(next)) {
    updated = completeDay(updated, today)
    const weak = motifOf ? checkpointScores(next.items, next.results, motifOf).filter((s) => s.weak) : []
    const known = updated.weakMotifs ?? []
    const added = weak
      .filter((s) => !known.some((k) => k.day === session.day && k.motif === s.motif))
      .map((s) => ({ day: session.day, motif: s.motif }))
    if (added.length > 0) updated = { ...updated, weakMotifs: [...known, ...added] }
  }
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

export type MotifScore = { motif: string; clean: number; total: number; weak: boolean }

/**
 * Checkpoint result per motif: how many checkpoint puzzles were solved without help.
 * A motif under CHECKPOINT_PASS is weak. Motifs are in the order they first appear.
 */
export function checkpointScores(
  items: SessionItem[],
  results: Outcome[],
  motifOf: (id: string) => string | undefined,
): MotifScore[] {
  const scores = new Map<string, MotifScore>()
  results.forEach((r, i) => {
    const item = items[i]
    const motif = item.kind === 'checkpoint' ? motifOf(item.id) : undefined
    if (motif === undefined) return
    const score = scores.get(motif) ?? { motif, clean: 0, total: 0, weak: false }
    score.total++
    if (passed(r)) score.clean++
    score.weak = score.clean < CHECKPOINT_PASS * score.total
    scores.set(motif, score)
  })
  return [...scores.values()]
}
