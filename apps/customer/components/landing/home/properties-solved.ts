/** On START_DAY (an India date) the count was START_COUNT; it goes up by one every day at midnight India time. */
const START_COUNT = 714
const START_DAY = Date.UTC(2026, 11, 10) // 10 Dec 2026
const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000
const DAY_MS = 24 * 60 * 60 * 1000

export function propertiesSolved(now: number = Date.now()): number {
  const days = Math.floor((now + IST_OFFSET_MS - START_DAY) / DAY_MS)
  return START_COUNT + Math.max(0, days)
}
