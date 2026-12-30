/**
 * Calendar dates as local "YYYY-MM-DD" strings. The course runs on the player's
 * local calendar: a new day starts at local midnight. Strings in this format
 * sort in date order, so they can be compared with < and >.
 */
export type DateKey = string

/** Today's date (or the given time's date) in local time. */
export function localDateKey(date: Date = new Date()): DateKey {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function parts(key: DateKey): [number, number, number] {
  const [y, m, d] = key.split('-').map(Number)
  return [y, m, d]
}

/** The date `n` days after `key` (n may be negative). Works across months, years and DST changes. */
export function addDays(key: DateKey, n: number): DateKey {
  const [y, m, d] = parts(key)
  return localDateKey(new Date(y, m - 1, d + n))
}

/** Whole days from `from` to `to` (negative if `to` is earlier). */
export function daysBetween(from: DateKey, to: DateKey): number {
  const [y1, m1, d1] = parts(from)
  const [y2, m2, d2] = parts(to)
  return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86_400_000)
}
