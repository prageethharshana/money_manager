/** Local-time date helpers. Dates are exchanged with Postgres as 'YYYY-MM-DD' strings. */

const pad = (n: number) => String(n).padStart(2, '0')

export function toISODate(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

export function todayISO(): string {
  return toISODate(new Date())
}

/** 'YYYY-MM-DD' -> local Date at midnight (avoids the UTC shift of new Date('YYYY-MM-DD')). */
export function parseISODate(s: string): Date {
  const [y, m, d] = s.split('-').map(Number)
  return new Date(y, m - 1, d)
}

export interface DateRange {
  from: string
  to: string
}

/**
 * The budget "month" containing `ref`, honouring the user's month start day
 * (e.g. start day 25 → 25 Jan – 24 Feb). `offset` moves whole periods (-1 = previous).
 */
export function periodRange(ref: Date, startDay: number, offset = 0): DateRange {
  let month = ref.getMonth()
  if (ref.getDate() < startDay) month -= 1
  month += offset
  const start = new Date(ref.getFullYear(), month, startDay)
  const end = new Date(start.getFullYear(), start.getMonth() + 1, startDay - 1)
  return { from: toISODate(start), to: toISODate(end) }
}

/** Start of the period after the one beginning at `start`. */
export function nextPeriodStart(start: string, startDay: number): string {
  return periodRange(parseISODate(start), startDay, 1).from
}

/** "December 2026", or "25 Nov – 24 Dec 2026" when months don't start on the 1st. */
export function periodLabel(range: DateRange, startDay: number, short = false): string {
  const from = parseISODate(range.from)
  if (startDay === 1) return from.toLocaleDateString('en-GB', { month: short ? 'short' : 'long', year: 'numeric' })
  const to = parseISODate(range.to)
  const f = from.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
  const t = to.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: short ? undefined : 'numeric' })
  return `${f} – ${t}`
}

/** Short x-axis label for a period: "Dec" / "Dec 26" (named after the month most of it falls in). */
export function periodAxisLabel(range: DateRange, startDay: number): string {
  const anchor = startDay > 15 ? parseISODate(range.to) : parseISODate(range.from)
  return anchor.toLocaleDateString('en-GB', { month: 'short' })
}

export function formatDayHeading(iso: string): string {
  const d = parseISODate(iso)
  const today = new Date()
  const yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1)
  if (iso === toISODate(today)) return 'Today'
  if (iso === toISODate(yesterday)) return 'Yesterday'
  return d.toLocaleDateString('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: d.getFullYear() === today.getFullYear() ? undefined : 'numeric',
  })
}

export function formatShortDate(iso: string): string {
  return parseISODate(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
}
