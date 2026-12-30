import { describe, expect, it } from 'vitest'
import { addDays, daysBetween, localDateKey } from './dates'

describe('dates', () => {
  it('formats local dates with zero padding', () => {
    expect(localDateKey(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05')
    expect(localDateKey(new Date(2026, 0, 6, 0, 0))).toBe('2026-01-06')
  })

  it('adds days across months, years and leap days', () => {
    expect(addDays('2026-12-30', 1)).toBe('2026-12-31')
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29')
    expect(addDays('2027-02-28', 1)).toBe('2027-03-01')
    expect(addDays('2027-01-01', -1)).toBe('2026-12-31')
    expect(addDays('2026-12-30', 30)).toBe('2027-01-29')
  })

  it('adds days across daylight-saving changes', () => {
    // Whatever the test machine's time zone, adding one day must give the next calendar date.
    let key = '2026-01-01'
    for (let i = 0; i < 400; i++) {
      const next = addDays(key, 1)
      expect(daysBetween(key, next)).toBe(1)
      key = next
    }
    expect(key).toBe('2027-02-05')
  })

  it('counts days between dates', () => {
    expect(daysBetween('2026-12-30', '2027-01-02')).toBe(3)
    expect(daysBetween('2027-01-02', '2026-12-30')).toBe(-3)
    expect(daysBetween('2026-12-30', '2026-12-30')).toBe(0)
  })

  it('keys sort in date order', () => {
    expect(addDays('2026-12-31', 0) < addDays('2026-12-31', 1)).toBe(true)
    expect(addDays('2026-09-30', 0) < addDays('2026-09-30', 1)).toBe(true)
  })
})
