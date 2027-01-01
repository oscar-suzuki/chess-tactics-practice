import { describe, expect, it } from 'vitest'
import { checkCurriculum, curriculum } from './curriculum'
import type { Curriculum } from './curriculum'
import { coursePuzzles, getPuzzle } from './loadPuzzles'

const exists = (id: string) => getPuzzle(id) !== undefined
const motifOf = (id: string) => getPuzzle(id)!.motifs[0]
const ratingOf = (id: string) => getPuzzle(id)!.rating

describe('curriculum (weeks 1–2)', () => {
  const { days, reserve } = curriculum

  it('passes the check against the puzzle data', () => {
    expect(() => checkCurriculum(curriculum, exists)).not.toThrow()
  })

  it('has 14 days: 6 puzzle days and a checkpoint each week', () => {
    expect(days.map((d) => d.type)).toEqual([
      ...Array(6).fill('puzzles'),
      'checkpoint',
      ...Array(6).fill('puzzles'),
      'checkpoint',
    ])
    expect(days.map((d) => d.week)).toEqual([...Array(7).fill(1), ...Array(7).fill(2)])
  })

  it('uses every course puzzle exactly once, in a day or the reserve', () => {
    const ids = [...days.flatMap((d) => d.puzzles), ...Object.values(reserve).flat()]
    expect(new Set(ids).size).toBe(coursePuzzles.length)
    expect(ids).toHaveLength(coursePuzzles.length)
  })

  it('week 1 is hanging pieces (10 a day), week 2 is mate in 1 (11 a day)', () => {
    for (const d of days.slice(0, 6)) {
      expect(d.puzzles).toHaveLength(10)
      expect(d.puzzles.every((id) => motifOf(id) === 'hangingPiece')).toBe(true)
    }
    for (const d of days.slice(7, 13)) {
      expect(d.puzzles).toHaveLength(11)
      expect(d.puzzles.every((id) => motifOf(id) === 'mateIn1')).toBe(true)
    }
  })

  it('new puzzles get harder through each week', () => {
    for (const week of [days.slice(0, 6), days.slice(7, 13)]) {
      const ratings = week.flatMap((d) => d.puzzles.map(ratingOf))
      expect([...ratings].sort((a, b) => a - b)).toEqual(ratings)
    }
  })

  it('checkpoints: day 7 has 15 hanging pieces, day 14 has 5 hanging pieces + 10 mate in 1', () => {
    const count = (ids: string[], motif: string) => ids.filter((id) => motifOf(id) === motif).length
    const [d7, d14] = [days[6], days[13]]
    expect(d7.puzzles).toHaveLength(15)
    expect(count(d7.puzzles, 'hangingPiece')).toBe(15)
    expect(d14.puzzles).toHaveLength(15)
    expect(count(d14.puzzles, 'hangingPiece')).toBe(5)
    expect(count(d14.puzzles, 'mateIn1')).toBe(10)
  })

  it('checkpoints cover easy and hard puzzles, in a mixed order', () => {
    const d7 = days[6].puzzles.map(ratingOf)
    expect(Math.min(...d7)).toBeLessThan(900)
    expect(Math.max(...d7)).toBeGreaterThan(1000)
    expect([...d7].sort((a, b) => a - b)).not.toEqual(d7)
  })

  it('keeps 10 hanging-piece and 14 mate-in-1 puzzles in reserve', () => {
    expect(reserve.hangingPiece).toHaveLength(10)
    expect(reserve.mateIn1).toHaveLength(14)
    expect(reserve.hangingPiece.every((id) => motifOf(id) === 'hangingPiece')).toBe(true)
    expect(reserve.mateIn1.every((id) => motifOf(id) === 'mateIn1')).toBe(true)
  })
})

describe('checkCurriculum', () => {
  const day = (n: number, puzzles: string[]) =>
    ({ day: n, week: 1, stage: 1, type: 'puzzles', motif: 'fork', puzzles }) as const
  const make = (days: Curriculum['days'], reserve: Curriculum['reserve'] = {}): Curriculum => ({ version: 1, days, reserve })
  const all = () => true

  it('throws on an unknown puzzle', () => {
    expect(() => checkCurriculum(make([day(1, ['a'])]), (id) => id !== 'a')).toThrow(/a not found/)
  })

  it('throws on a puzzle used twice', () => {
    expect(() => checkCurriculum(make([day(1, ['a'])], { fork: ['a'] }), all)).toThrow(/used twice/)
  })

  it('throws when days are out of order', () => {
    expect(() => checkCurriculum(make([day(2, ['a'])]), all)).toThrow(/position 1/)
  })
})
