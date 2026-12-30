import { describe, expect, it } from 'vitest'
import { coursePuzzles } from '../data/loadPuzzles'
import { addDays } from './dates'
import { dayStatus, emptyProgress, recordResult } from './progress'
import type { Progress } from './progress'
import {
  buildPlaceholderCourse,
  extraPracticeItems,
  isFinished,
  solveCurrent,
  splitEvenly,
  summarize,
  todaySession,
} from './sessionBuilder'
import type { Card } from './srs'

const clean = { hintsUsed: 0, mistakes: 0 }
const hinted = { hintsUsed: 2, mistakes: 0 }
const today = '2026-12-30'
const exists = () => true

/** Play every item of today's session with the given outcome. */
function playDay(progress: Progress, date: string, course: string[][], outcome = clean): Progress {
  const session = todaySession(progress, date, course, exists)!
  let p: Progress = { ...progress, session }
  for (let i = 0; i < session.items.length; i++) p = solveCurrent(p, p.session!, outcome, date)
  return p
}

describe('splitEvenly', () => {
  it('uses the fewest days and keeps them even', () => {
    const ids = Array.from({ length: 90 }, (_, i) => i)
    expect(splitEvenly(ids, 12).map((d) => d.length)).toEqual([12, 12, 11, 11, 11, 11, 11, 11])
    expect(splitEvenly(ids, 12).flat()).toEqual(ids)
    expect(splitEvenly([1, 2, 3], 12)).toEqual([[1, 2, 3]])
    expect(splitEvenly([], 12)).toEqual([])
  })
})

describe('placeholder course', () => {
  const course = buildPlaceholderCourse(coursePuzzles)

  it('has 16 days: 8 of hanging pieces, then 8 of mate in 1, each puzzle once', () => {
    expect(course).toHaveLength(16)
    expect(course.flat()).toHaveLength(180)
    expect(new Set(course.flat()).size).toBe(180)
    const motifOf = (id: string) => coursePuzzles.find((p) => p.id === id)!.motifs[0]
    expect(course.slice(0, 8).flat().every((id) => motifOf(id) === 'hangingPiece')).toBe(true)
    expect(course.slice(8).flat().every((id) => motifOf(id) === 'mateIn1')).toBe(true)
  })

  it('gets harder within each motif', () => {
    const ratings = course.slice(0, 8).flat().map((id) => coursePuzzles.find((p) => p.id === id)!.rating)
    expect([...ratings].sort((a, b) => a - b)).toEqual(ratings)
  })
})

describe('todaySession', () => {
  const course = [['a', 'b', 'c'], ['d', 'e'], ['f']]

  it('day 1 has only new puzzles', () => {
    expect(todaySession(emptyProgress(), today, course, exists)).toEqual({
      date: today,
      day: 1,
      items: [
        { id: 'a', kind: 'new' },
        { id: 'b', kind: 'new' },
        { id: 'c', kind: 'new' },
      ],
      results: [],
    })
  })

  it('puts due reviews before new puzzles', () => {
    const p1 = playDay(emptyProgress(), today, course, hinted) // a, b, c all due tomorrow
    const s = todaySession(p1, addDays(today, 1), course, exists)!
    expect(s.day).toBe(2)
    expect(s.items.map((i) => `${i.kind}:${i.id}`)).toEqual(['review:a', 'review:b', 'review:c', 'new:d', 'new:e'])
  })

  it('is null once the day is done, until tomorrow', () => {
    const p1 = playDay(emptyProgress(), today, course)
    expect(dayStatus(p1, today)).toEqual({ kind: 'doneToday', day: 1 })
    expect(todaySession(p1, today, course, exists)).toBeNull()
    expect(todaySession(p1, addDays(today, 1), course, exists)?.day).toBe(2)
  })

  it('resumes a saved session for today', () => {
    const s = todaySession(emptyProgress(), today, course, exists)!
    const p1 = solveCurrent(emptyProgress(), s, clean, today)
    expect(todaySession(p1, today, course, exists)).toEqual({ ...s, results: [clean] })
  })

  it("rebuilds an unfinished session on a later date, without the new puzzles already played", () => {
    const s = todaySession(emptyProgress(), today, course, exists)!
    const p1 = solveCurrent(emptyProgress(), s, clean, today) // only "a" played (due in 3 days)
    const s2 = todaySession(p1, addDays(today, 1), course, exists)!
    expect(s2.day).toBe(1)
    expect(s2.items.map((i) => i.id)).toEqual(['b', 'c'])
  })

  it('caps reviews at 20', () => {
    const cards: Record<string, Card> = {}
    for (let i = 0; i < 30; i++) cards[`r${i}`] = { box: 1, due: today, lastSeen: '2026-12-29', lapses: 0 }
    const s = todaySession({ ...emptyProgress(), cards }, today, course, exists)!
    expect(s.items.filter((i) => i.kind === 'review')).toHaveLength(20)
    expect(s.items.filter((i) => i.kind === 'new')).toHaveLength(3)
  })

  it('leaves out puzzles that no longer exist', () => {
    const s = todaySession(emptyProgress(), today, course, (id) => id !== 'b')!
    expect(s.items.map((i) => i.id)).toEqual(['a', 'c'])
  })

  it('after the last course day, has only reviews', () => {
    let p = emptyProgress()
    let date = today
    for (let d = 0; d < 3; d++) {
      p = playDay(p, date, course, hinted)
      date = addDays(date, 1)
    }
    const s = todaySession(p, date, course, exists)!
    expect(s.day).toBe(4)
    expect(s.items.every((i) => i.kind === 'review')).toBe(true)
    expect(s.items.length).toBeGreaterThan(0)
  })
})

describe('solveCurrent', () => {
  const course = [['a', 'b']]

  it('records each result and finishes the day after the last puzzle', () => {
    const s = todaySession(emptyProgress(), today, course, exists)!
    const p1 = solveCurrent(emptyProgress(), s, clean, today)
    expect(p1.session!.results).toHaveLength(1)
    expect(p1.lastCompleted).toBeNull()
    expect(p1.cards.a).toBeDefined()

    const p2 = solveCurrent(p1, p1.session!, hinted, today)
    expect(isFinished(p2.session!)).toBe(true)
    expect(p2.lastCompleted).toEqual({ day: 1, date: today })
    expect(p2.cards.b.box).toBe(1)
    expect(p2.log.map((e) => e.kind)).toEqual(['new', 'new'])
  })

  it('does nothing once the session is finished', () => {
    const p = playDay(emptyProgress(), today, course)
    expect(solveCurrent(p, p.session!, clean, today)).toBe(p)
  })
})

describe('extraPracticeItems', () => {
  it('picks up to 10 different seen puzzles', () => {
    const seen = Array.from({ length: 30 }, (_, i) => `p${i}`)
    const items = extraPracticeItems(seen)
    expect(items).toHaveLength(10)
    expect(new Set(items.map((i) => i.id)).size).toBe(10)
    expect(items.every((i) => i.kind === 'extra' && seen.includes(i.id))).toBe(true)
    expect(extraPracticeItems(['x', 'y'])).toHaveLength(2)
  })
})

describe('summarize', () => {
  it('counts clean solves, hints and wrong moves per kind', () => {
    const items = [
      { id: 'a', kind: 'review' as const },
      { id: 'b', kind: 'new' as const },
      { id: 'c', kind: 'new' as const },
    ]
    const s = summarize(items, [clean, { hintsUsed: 1, mistakes: 2 }, clean])
    expect(s).toMatchObject({ total: 3, clean: 2, hintsUsed: 1, mistakes: 2 })
    expect(s.byKind.review).toEqual({ total: 1, clean: 1, hintsUsed: 0, mistakes: 0 })
    expect(s.byKind.new).toEqual({ total: 2, clean: 1, hintsUsed: 1, mistakes: 2 })
  })
})

it('a reviewed card from the session is not due again today', () => {
  const p = recordResult(emptyProgress(), 'a', 'new', hinted, today)
  const s = todaySession(p, addDays(today, 1), [[], []], exists)!
  const p2 = solveCurrent(p, s, clean, addDays(today, 1))
  expect(p2.cards.a.due).toBe(addDays(today, 4))
})
