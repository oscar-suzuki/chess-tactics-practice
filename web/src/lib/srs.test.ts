import { describe, expect, it } from 'vitest'
import { addDays, daysBetween } from './dates'
import { dueReviews, MAX_BOX, REVIEW_CAP, schedule } from './srs'
import type { Card } from './srs'

const clean = { hintsUsed: 0, mistakes: 0 }
const withHint = { hintsUsed: 1, mistakes: 0 }
const withMistake = { hintsUsed: 0, mistakes: 1 }
const today = '2026-12-30'

describe('schedule', () => {
  it('a clean first solve comes back in 3 days', () => {
    expect(schedule(undefined, clean, today)).toEqual({ box: 2, due: '2027-01-02', lastSeen: today, lapses: 0 })
  })

  it('a first solve with a hint or a wrong move comes back tomorrow, without a lapse', () => {
    expect(schedule(undefined, withHint, today)).toEqual({ box: 1, due: '2026-12-31', lastSeen: today, lapses: 0 })
    expect(schedule(undefined, withMistake, today).box).toBe(1)
  })

  it('clean reviews move up through 1, 3, 7, 14, 30 days and stay at 30', () => {
    let card: Card | undefined
    let date = today
    const gaps: number[] = []
    for (let i = 0; i < 6; i++) {
      card = schedule(card, clean, date)
      gaps.push(daysBetween(date, card.due))
      date = card.due
    }
    expect(gaps).toEqual([3, 7, 14, 30, 30, 30])
    expect(card!.box).toBe(MAX_BOX)
  })

  it('a failed review goes back to box 1 and counts a lapse', () => {
    const card: Card = { box: 4, due: today, lastSeen: '2026-12-16', lapses: 0 }
    expect(schedule(card, withMistake, today)).toEqual({ box: 1, due: '2026-12-31', lastSeen: today, lapses: 1 })
  })
})

describe('dueReviews', () => {
  const card = (due: string, box = 1, lastSeen = '2026-12-01'): Card => ({ box, due, lastSeen, lapses: 0 })

  it('returns only cards due today or earlier', () => {
    const cards = { a: card(today), b: card('2026-12-31'), c: card('2026-12-29') }
    expect(dueReviews(cards, today)).toEqual(['c', 'a'])
  })

  it('puts the most overdue first, then the lower box, then id', () => {
    const cards = { z: card(today, 3), y: card(today, 1), x: card('2026-12-20', 5), w: card(today, 1) }
    expect(dueReviews(cards, today)).toEqual(['x', 'w', 'y', 'z'])
  })

  it('leaves out cards already played today', () => {
    const cards = { a: card(today, 1, today), b: card(today) }
    expect(dueReviews(cards, today)).toEqual(['b'])
  })

  it(`caps at ${REVIEW_CAP}, and the overdue rest come on the next days`, () => {
    const cards: Record<string, Card> = {}
    for (let i = 0; i < 50; i++) cards[`p${String(i).padStart(2, '0')}`] = card('2026-12-01')
    let date = today
    const perDay: number[] = []
    for (let d = 0; d < 3; d++) {
      const due = dueReviews(cards, date)
      perDay.push(due.length)
      for (const id of due) cards[id] = schedule(cards[id], clean, date) // all due again in 3+ days
      date = addDays(date, 1)
    }
    expect(perDay).toEqual([20, 20, 10])
  })
})
