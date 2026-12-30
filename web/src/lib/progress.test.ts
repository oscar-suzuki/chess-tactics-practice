import { describe, expect, it } from 'vitest'
import {
  completeDay,
  dayStatus,
  emptyProgress,
  loadProgress,
  recordResult,
  saveProgress,
  seenPuzzles,
  STORAGE_KEY,
} from './progress'

const clean = { hintsUsed: 0, mistakes: 0 }
const failed = { hintsUsed: 0, mistakes: 2 }

function memoryStore(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial))
  return {
    data,
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
  }
}

describe('calendar unlock', () => {
  it('starts at day 1', () => {
    expect(dayStatus(emptyProgress(), '2026-12-30')).toEqual({ kind: 'available', day: 1 })
  })

  it('locks the next day until the next calendar day', () => {
    const p = completeDay(emptyProgress(), '2026-12-30')
    expect(dayStatus(p, '2026-12-30')).toEqual({ kind: 'doneToday', day: 1 })
    expect(dayStatus(p, '2026-12-31')).toEqual({ kind: 'available', day: 2 })
  })

  it('allows only one day per calendar day', () => {
    const p = completeDay(emptyProgress(), '2026-12-30')
    expect(completeDay(p, '2026-12-30')).toBe(p)
  })

  it("doesn't pile up missed days: the course waits where you stopped", () => {
    const p = completeDay(emptyProgress(), '2026-12-30')
    expect(dayStatus(p, '2027-01-10')).toEqual({ kind: 'available', day: 2 })
  })

  it('stays locked if the clock goes back', () => {
    const p = completeDay(emptyProgress(), '2026-12-30')
    expect(dayStatus(p, '2026-12-29').kind).toBe('doneToday')
  })
})

describe('recordResult', () => {
  const today = '2026-12-30'

  it('starts a card for a new puzzle and logs it', () => {
    const p = recordResult(emptyProgress(), 'a', 'new', clean, today)
    expect(p.cards.a).toMatchObject({ box: 2, due: '2027-01-02' })
    expect(p.log).toEqual([{ id: 'a', date: today, day: 1, kind: 'new', ...clean }])
    expect(seenPuzzles(p)).toEqual(['a'])
  })

  it("logs extra practice without changing the schedule", () => {
    const p1 = recordResult(emptyProgress(), 'a', 'new', clean, today)
    const p2 = recordResult(p1, 'a', 'extra', failed, '2026-12-31')
    expect(p2.cards).toBe(p1.cards)
    expect(p2.log.at(-1)).toMatchObject({ kind: 'extra', mistakes: 2 })
  })

  it('moves a card at most once a day', () => {
    const p1 = recordResult(emptyProgress(), 'a', 'new', failed, today)
    const p2 = recordResult(p1, 'a', 'review', clean, today)
    expect(p2.cards.a).toEqual(p1.cards.a)
    expect(p2.log).toHaveLength(2)
  })

  it('a due review moves the card', () => {
    const p1 = recordResult(emptyProgress(), 'a', 'new', failed, today) // due tomorrow, box 1
    const p2 = recordResult(p1, 'a', 'review', clean, '2026-12-31')
    expect(p2.cards.a).toMatchObject({ box: 2, due: '2027-01-03', lastSeen: '2026-12-31' })
  })

  it('logs plays after the day is finished under that day', () => {
    const p = completeDay(emptyProgress(), today)
    expect(recordResult(p, 'a', 'extra', clean, today).log[0].day).toBe(1)
  })
})

describe('storage', () => {
  it('returns empty progress when nothing is saved', () => {
    expect(loadProgress(memoryStore())).toEqual(emptyProgress())
  })

  it('saves and loads', () => {
    const store = memoryStore()
    const p = completeDay(recordResult(emptyProgress(), 'a', 'new', clean, '2026-12-30'), '2026-12-30')
    saveProgress(p, store)
    expect(loadProgress(store)).toEqual(p)
  })

  it.each([['not json'], ['{"version":2}'], ['null'], ['[]']])('keeps unreadable data (%s) as a backup', (raw) => {
    const store = memoryStore({ [STORAGE_KEY]: raw })
    expect(loadProgress(store, () => 123)).toEqual(emptyProgress())
    expect(store.data.get(`${STORAGE_KEY}-broken-123`)).toBe(raw)
  })
})
