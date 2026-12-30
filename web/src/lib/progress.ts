/**
 * Course progress, kept in the browser's localStorage (no backend).
 *
 * Calendar unlock: one course day per calendar day. After finishing day N, day N+1
 * opens at the next local midnight. Missed calendar days don't pile up: the course
 * waits at the day where you stopped.
 *
 * All functions are pure and take `today`, so they can be tested without a clock.
 */
import type { DateKey } from './dates'
import { schedule } from './srs'
import type { Card, Outcome } from './srs'

/**
 * new        = first time, from today's lesson (starts a card)
 * checkpoint = first time, on a weekly checkpoint day (starts a card, like new)
 * reserve    = first time, extra puzzle for a motif that was weak at a checkpoint (starts a card, like new)
 * review     = a due review (moves the card)
 * extra      = extra practice (logged only; the schedule doesn't change)
 */
export type PlayKind = 'new' | 'checkpoint' | 'reserve' | 'review' | 'extra'

export type LogEntry = Outcome & { id: string; date: DateKey; day: number; kind: PlayKind }

export type Progress = {
  version: 1
  /** The last finished course day and the date it was finished; null before day 1 is finished. */
  lastCompleted: { day: number; date: DateKey } | null
  /** Review schedule, by puzzle id. */
  cards: Record<string, Card>
  /** Every puzzle played, oldest first. */
  log: LogEntry[]
  /** Today's course session (in progress or finished), so a reload resumes it. See sessionBuilder.ts. */
  session?: SavedSession | null
  /**
   * Motifs that scored under 70% at a checkpoint, oldest first. Each one adds reserve
   * puzzles to the week after `day` (see reservePlan in sessionBuilder.ts).
   */
  weakMotifs?: { day: number; motif: string }[]
}

export type SessionItem = { id: string; kind: PlayKind }

export type SavedSession = {
  date: DateKey
  day: number
  items: SessionItem[]
  /** One per solved item, in order; items.length results means the session is finished. */
  results: Outcome[]
}

export const STORAGE_KEY = 'progress'

export function emptyProgress(): Progress {
  return { version: 1, lastCompleted: null, cards: {}, log: [] }
}

export type DayStatus =
  /** `day` can be played today. */
  | { kind: 'available'; day: number }
  /** `day` was finished today; the next day opens tomorrow. */
  | { kind: 'doneToday'; day: number }

export function dayStatus(progress: Progress, today: DateKey): DayStatus {
  const last = progress.lastCompleted
  // `>=` also keeps the course locked if the clock was moved back.
  if (last && last.date >= today) return { kind: 'doneToday', day: last.day }
  return { kind: 'available', day: (last?.day ?? 0) + 1 }
}

/** Mark today's course day as finished. Does nothing if no day is available today. */
export function completeDay(progress: Progress, today: DateKey): Progress {
  const status = dayStatus(progress, today)
  if (status.kind !== 'available') return progress
  return { ...progress, lastCompleted: { day: status.day, date: today } }
}

/**
 * Record one played puzzle. New puzzles and reviews update the schedule; a puzzle
 * already played for the schedule today is only logged, so it can't move twice in a day.
 */
export function recordResult(
  progress: Progress,
  id: string,
  kind: PlayKind,
  outcome: Outcome,
  today: DateKey,
): Progress {
  const entry: LogEntry = {
    id,
    date: today,
    day: dayStatus(progress, today).day,
    kind,
    hintsUsed: outcome.hintsUsed,
    mistakes: outcome.mistakes,
  }
  const log = [...progress.log, entry]
  const card = progress.cards[id]
  if (kind === 'extra' || card?.lastSeen === today) return { ...progress, log }
  return { ...progress, log, cards: { ...progress.cards, [id]: schedule(card, outcome, today) } }
}

/** Puzzle ids that were played at least once (for extra practice). */
export function seenPuzzles(progress: Progress): string[] {
  return Object.keys(progress.cards)
}

// --- Storage ---

type KeyValueStore = Pick<Storage, 'getItem' | 'setItem'>

function isProgress(value: unknown): value is Progress {
  if (typeof value !== 'object' || value === null) return false
  const p = value as Partial<Progress>
  return (
    p.version === 1 &&
    (p.lastCompleted === null || typeof p.lastCompleted === 'object') &&
    typeof p.cards === 'object' &&
    p.cards !== null &&
    Array.isArray(p.log)
  )
}

/**
 * Load saved progress. If the saved data can't be read, it is copied to
 * "<key>-broken-<time>" so nothing is lost, and an empty progress is returned.
 */
export function loadProgress(store: KeyValueStore = localStorage, now: () => number = Date.now): Progress {
  const raw = store.getItem(STORAGE_KEY)
  if (raw === null) return emptyProgress()
  try {
    const parsed: unknown = JSON.parse(raw)
    if (isProgress(parsed)) return parsed
  } catch {
    // fall through
  }
  store.setItem(`${STORAGE_KEY}-broken-${now()}`, raw)
  return emptyProgress()
}

export function saveProgress(progress: Progress, store: KeyValueStore = localStorage) {
  store.setItem(STORAGE_KEY, JSON.stringify(progress))
}
