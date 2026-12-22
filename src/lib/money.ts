export const CURRENCIES = ['LKR', 'USD'] as const
export type Currency = (typeof CURRENCIES)[number]

const formatters = new Map<string, Intl.NumberFormat>()

/**
 * Formats an amount for display. Amounts arrive from Postgres `numeric(14,2)` as strings
 * (or numbers); this is display-only — arithmetic is done in integer cents (see toCents).
 */
export function formatMoney(amount: number | string, currency: Currency = 'LKR'): string {
  let fmt = formatters.get(currency)
  if (!fmt) {
    fmt = new Intl.NumberFormat(currency === 'LKR' ? 'en-LK' : 'en-US', {
      style: 'currency',
      currency,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })
    formatters.set(currency, fmt)
  }
  return fmt.format(typeof amount === 'string' ? Number(amount) : amount)
}

/** "1234.5" -> 123450. Parses decimal strings without floating-point rounding errors. */
export function toCents(value: string | number): number {
  const s = String(value).trim().replace(/,/g, '')
  const m = /^(-)?(\d*)(?:\.(\d{0,2})\d*)?$/.exec(s)
  if (!m) throw new Error(`Invalid amount: ${value}`)
  const [, neg, whole = '', frac = ''] = m
  const cents = Number(whole || '0') * 100 + Number(frac.padEnd(2, '0'))
  return neg ? -cents : cents
}

/**
 * Cents -> value for a numeric(14,2) column. Safe as a JS number: any value with
 * ≤ 15 significant digits serialises to JSON as exactly its decimal string.
 */
export function centsToAmount(cents: number): number {
  return Number(fromCents(cents))
}

/** 123450 -> "1234.50" */
export function fromCents(cents: number): string {
  const neg = cents < 0
  const abs = Math.abs(Math.round(cents))
  return `${neg ? '-' : ''}${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, '0')}`
}
