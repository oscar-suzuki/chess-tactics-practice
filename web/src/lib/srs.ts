/**
 * Spaced repetition with boxes (Leitner system).
 *
 * Each seen puzzle has a card in a box. Box 1 is reviewed after 1 day, box 2 after 3 days,
 * then 7, 14 and 30 days. Box 5 stays at 30 days.
 * - Pass (no hints and no wrong moves): the card moves up one box.
 *   A new puzzle counts as starting in box 1, so a clean first solve comes back in 3 days.
 * - Fail (any hint or wrong move): the card goes back to box 1 (tomorrow).
 */
import { addDays } from './dates'
import type { DateKey } from './dates'

export const INTERVALS = [1, 3, 7, 14, 30] as const
export const MAX_BOX = INTERVALS.length
/** At most this many reviews a day. The rest stay due and come on later days. */
export const REVIEW_CAP = 20

export type Card = {
  box: number
  /** First date the card is due for review. */
  due: DateKey
  /** Date it was last played for the schedule (new or review). */
  lastSeen: DateKey
  /** How many times it was failed after the first time. */
  lapses: number
}

export type Outcome = { hintsUsed: number; mistakes: number }

export function passed(outcome: Outcome): boolean {
  return outcome.hintsUsed === 0 && outcome.mistakes === 0
}

/** The card after playing a puzzle today. `card` is undefined for a new puzzle. */
export function schedule(card: Card | undefined, outcome: Outcome, today: DateKey): Card {
  const box = passed(outcome) ? Math.min((card?.box ?? 1) + 1, MAX_BOX) : 1
  const lapse = card !== undefined && !passed(outcome) ? 1 : 0
  return {
    box,
    due: addDays(today, INTERVALS[box - 1]),
    lastSeen: today,
    lapses: (card?.lapses ?? 0) + lapse,
  }
}

/**
 * Puzzles due for review today, most overdue first, at most `cap`.
 * Cards already played today are left out. Ties go to the lower box (the weaker puzzle), then by id.
 */
export function dueReviews(cards: Record<string, Card>, today: DateKey, cap: number = REVIEW_CAP): string[] {
  return Object.entries(cards)
    .filter(([, c]) => c.due <= today && c.lastSeen < today)
    .sort(([idA, a], [idB, b]) => a.due.localeCompare(b.due) || a.box - b.box || idA.localeCompare(idB))
    .slice(0, cap)
    .map(([id]) => id)
}
