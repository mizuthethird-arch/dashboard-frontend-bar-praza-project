const DAY_MS = 86_400_000

/** The ISO week of a YYYY-MM-DD date: week 1 is the one with the first Thursday of the year. */
export function weekNumber(date: string): number {
  const thursday = new Date(`${date}T00:00:00Z`)
  thursday.setUTCDate(thursday.getUTCDate() - ((thursday.getUTCDay() + 6) % 7) + 3)
  const firstOfYear = Date.UTC(thursday.getUTCFullYear(), 0, 1)
  return Math.floor((thursday.getTime() - firstOfYear) / DAY_MS / 7) + 1
}
