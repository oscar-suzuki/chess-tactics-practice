import { describe, expect, it } from 'vitest'
import { addDays } from './dates'
import { dayStatus, emptyProgress, recordResult } from './progress'
import type { Progress } from './progress'
import {
  checkpointScores,
  extraPracticeItems,
  reserveAssignments,
  reservePlan,
  isFinished,
  solveCurrent,
  summarize,
  todaySession,
} from './sessionBuilder'
import type { DayPlan } from './sessionBuilder'
import type { Card } from './srs'
import { curriculum } from '../data/curriculum'

const clean = { hintsUsed: 0, mistakes: 0 }
const hinted = { hintsUsed: 2, mistakes: 0 }
const today = '2026-12-30'
const exists = () => true

/** Puzzle days with these ids. */
const puzzleDays = (...days: string[][]): DayPlan[] => days.map((puzzles) => ({ type: 'puzzles', puzzles }))

/** Play every item of today's session with the given outcome. */
function playDay(progress: Progress, date: string, course: DayPlan[], outcome = clean): Progress {
  const session = todaySession(progress, date, course, exists)!
  let p: Progress = { ...progress, session }
  for (let i = 0; i < session.items.length; i++) p = solveCurrent(p, p.session!, outcome, date)
  return p
}

describe('todaySession', () => {
  const course = puzzleDays(['a', 'b', 'c'], ['d', 'e'], ['f'])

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

  it('rebuilds a saved session when one of its puzzles no longer exists', () => {
    const s = todaySession(emptyProgress(), today, puzzleDays(['a', 'old', 'b']), exists)!
    const p1 = solveCurrent(emptyProgress(), s, clean, today) // "a" played, then "old" was replaced by "c"
    const s2 = todaySession(p1, today, course, (id) => id !== 'old')!
    expect(s2.items.map((i) => i.id)).toEqual(['b', 'c'])
    expect(s2.results).toEqual([])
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
  const course = puzzleDays(['a', 'b'])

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
  const s = todaySession(p, addDays(today, 1), puzzleDays([], []), exists)!
  const p2 = solveCurrent(p, s, clean, addDays(today, 1))
  expect(p2.cards.a.due).toBe(addDays(today, 4))
})

describe('checkpoint day', () => {
  const course: DayPlan[] = [...puzzleDays(['a', 'b']), { type: 'checkpoint', puzzles: ['c', 'd'] }]

  it('has due reviews first, then the checkpoint puzzles', () => {
    const p1 = playDay(emptyProgress(), today, course, hinted) // a, b due tomorrow
    const s = todaySession(p1, addDays(today, 1), course, exists)!
    expect(s.day).toBe(2)
    expect(s.items.map((i) => `${i.kind}:${i.id}`)).toEqual(['review:a', 'review:b', 'checkpoint:c', 'checkpoint:d'])
  })

  it('checkpoint puzzles start review cards, like new puzzles', () => {
    const p1 = playDay(emptyProgress(), today, course)
    const p2 = playDay(p1, addDays(today, 1), course, hinted)
    expect(p2.cards.c).toMatchObject({ box: 1, due: addDays(today, 2) })
    expect(p2.log.filter((e) => e.kind === 'checkpoint').map((e) => e.id)).toEqual(['c', 'd'])
    expect(dayStatus(p2, addDays(today, 1))).toEqual({ kind: 'doneToday', day: 2 })
  })
})

describe('checkpointScores', () => {
  const motifs: Record<string, string> = { a: 'fork', b: 'fork', c: 'fork', d: 'pin', e: 'pin', r: 'fork' }
  const motifOf = (id: string) => motifs[id]
  const cp = (id: string) => ({ id, kind: 'checkpoint' as const })

  it('scores each motif and marks under 70% as weak', () => {
    const items = [{ id: 'r', kind: 'review' as const }, cp('a'), cp('d'), cp('b'), cp('e'), cp('c')]
    const results = [hinted, clean, clean, clean, clean, hinted]
    expect(checkpointScores(items, results, motifOf)).toEqual([
      { motif: 'fork', clean: 2, total: 3, weak: true }, // 67%; the review doesn't count
      { motif: 'pin', clean: 2, total: 2, weak: false },
    ])
  })

  it('70% exactly passes', () => {
    const ids = Array.from({ length: 10 }, (_, i) => `x${i}`)
    const results = ids.map((_, i) => (i < 7 ? clean : hinted))
    expect(checkpointScores(ids.map(cp), results, () => 'fork')).toEqual([{ motif: 'fork', clean: 7, total: 10, weak: false }])
  })

  it('counts only solved items, and is empty on a normal day', () => {
    expect(checkpointScores([cp('a'), cp('b')], [clean], motifOf)).toEqual([{ motif: 'fork', clean: 1, total: 1, weak: false }])
    expect(checkpointScores([{ id: 'a', kind: 'new' }], [hinted], motifOf)).toEqual([])
  })
})

describe('weak motifs and the reserve', () => {
  // Day 1: puzzles, day 2: checkpoint, days 3–5: next week, day 6: next checkpoint.
  const course: DayPlan[] = [
    ...puzzleDays(['a1', 'a2']),
    { type: 'checkpoint', puzzles: ['c1', 'c2', 'c3'] },
    ...puzzleDays(['b1'], ['b2'], ['b3']),
    { type: 'checkpoint', puzzles: ['c4'] },
  ]
  const reserve = { fork: ['f1', 'f2', 'f3', 'f4', 'f5'], pin: ['p1'] }
  const motifs: Record<string, string> = { c1: 'fork', c2: 'fork', c3: 'pin' }
  const motifOf = (id: string) => motifs[id]

  /** Play a whole day, with the outcome chosen per puzzle id. */
  function play(progress: Progress, date: string, outcome: (id: string) => typeof clean): Progress {
    const session = todaySession(progress, date, course, exists, reserve)!
    let p: Progress = { ...progress, session }
    for (const item of session.items) p = solveCurrent(p, p.session!, outcome(item.id), date, motifOf)
    return p
  }

  it('saves the motifs under 70% when a checkpoint is finished', () => {
    const day1 = play(emptyProgress(), today, () => clean)
    expect(day1.weakMotifs).toBeUndefined()
    // fork: c1 clean, c2 hinted = 50% (weak); pin: 100%.
    const day2 = play(day1, addDays(today, 1), (id) => (id === 'c2' ? hinted : clean))
    expect(day2.weakMotifs).toEqual([{ day: 2, motif: 'fork' }])
  })

  it('spreads the reserve over the next week, after the new puzzles', () => {
    const day2 = play(play(emptyProgress(), today, () => clean), addDays(today, 1), (id) => (id === 'c2' ? hinted : clean))
    const s = todaySession(day2, addDays(today, 2), course, exists, reserve)!
    expect(s.day).toBe(3)
    // c2 (failed) is due for review; new b1; then reserve f1, f2 (5 over 3 days: 2, 2, 1).
    expect(s.items.map((i) => `${i.kind}:${i.id}`)).toEqual(['review:c2', 'new:b1', 'reserve:f1', 'reserve:f2'])
    expect(reservePlan(course, reserve, day2.weakMotifs)).toEqual({ 3: ['f1', 'f2'], 4: ['f3', 'f4'], 5: ['f5'] })
  })

  it('reserve puzzles start review cards, like new puzzles', () => {
    let p = play(emptyProgress(), today, () => clean)
    p = play(p, addDays(today, 1), (id) => (id === 'c2' ? hinted : clean))
    p = play(p, addDays(today, 2), () => clean)
    expect(p.cards.f1).toMatchObject({ box: 2, due: addDays(today, 5) })
    expect(p.log.filter((e) => e.kind === 'reserve').map((e) => e.id)).toEqual(['f1', 'f2'])
  })

  it('a later weak result for the same motif gets the next unused reserve puzzles, at most 12', () => {
    const many = { fork: Array.from({ length: 30 }, (_, i) => `f${i}`) }
    const weak = [
      { day: 2, motif: 'fork' },
      { day: 6, motif: 'fork' },
    ]
    const [first, second] = reserveAssignments(many, weak)
    expect(first.ids).toEqual(many.fork.slice(0, 12))
    expect(second.ids).toEqual(many.fork.slice(12, 24))
    // Day 6 is the last day: its puzzles wait for days that don't exist yet.
    expect(Object.keys(reservePlan(course, many, weak))).toEqual(['3', '4', '5'])
  })

  it('an unknown motif or an empty reserve adds nothing', () => {
    expect(reservePlan(course, reserve, [{ day: 2, motif: 'skewer' }])).toEqual({})
    expect(reserveAssignments({ pin: ['p1'] }, [{ day: 2, motif: 'pin' }, { day: 6, motif: 'pin' }]).map((a) => a.ids)).toEqual([['p1'], []])
  })

  it('does not save a weak motif twice for the same day', () => {
    const s = { date: today, day: 2, items: [{ id: 'c1', kind: 'checkpoint' as const }], results: [] }
    const p: Progress = { ...emptyProgress(), lastCompleted: { day: 1, date: '2026-12-29' }, weakMotifs: [{ day: 2, motif: 'fork' }] }
    expect(solveCurrent(p, s, hinted, today, motifOf).weakMotifs).toEqual([{ day: 2, motif: 'fork' }])
  })
})

describe('reserve with the real curriculum', () => {
  const { days, reserve } = curriculum

  it('weak hanging pieces on day 7 add all 10 reserve puzzles to days 8–13', () => {
    const plan = reservePlan(days, reserve, [{ day: 7, motif: 'hangingPiece' }])
    expect(Object.entries(plan).map(([d, ids]) => [Number(d), ids.length])).toEqual([
      [8, 2], [9, 2], [10, 2], [11, 2], [12, 1], [13, 1],
    ])
    expect(Object.values(plan).flat()).toEqual(reserve.hangingPiece)
  })

  it('weak motifs on day 14 wait for week 3, but keep their puzzles', () => {
    const weak = [{ day: 14, motif: 'mateIn1' }]
    expect(reservePlan(days, reserve, weak)).toEqual({})
    expect(reserveAssignments(reserve, weak)[0].ids).toHaveLength(12)
  })
})
