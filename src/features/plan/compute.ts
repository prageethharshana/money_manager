import { nextPeriodStart, parseISODate, periodRange, type DateRange } from '@/lib/dates'
import { toCents } from '@/lib/money'
import type { Tables } from '@/types/database'

export type MonthlyPlan = Tables<'monthly_plans'>
export type BucketMove = Tables<'bucket_moves'>
export type Bucket = BucketMove['from_bucket']

/** Net money moved into each part of the split during a period (cents; negative = moved out). */
export interface MoveTotals {
  investment: number
  epfEtf: number
  budget: number
}
const NO_MOVES: MoveTotals = { investment: 0, epfEtf: 0, budget: 0 }
const FIELD: Record<Bucket, keyof MoveTotals> = { investment: 'investment', epf_etf: 'epfEtf', budget: 'budget' }

export interface PeriodSummary {
  period_start: string
  income: number
  expense: number
}

/** One budget period with every figure in cents. */
export interface PeriodRow {
  range: DateRange
  plan: MonthlyPlan | undefined
  recordedIncome: number
  income: number
  incomeOverridden: boolean
  investment: number
  epfEtf: number
  /** spending budget allocated this period */
  budget: number
  budgetIsRemainder: boolean
  /** net moves between Investment / EPF-ETF / budget dated in this period */
  moves: MoveTotals
  moveList: BucketMove[]
  carryIn: number
  carryInOverridden: boolean
  /** carryIn + budget + moves.budget */
  available: number
  spent: number
  /** available − spent → becomes next period's carryIn (can be negative) */
  left: number
}

const cents = (v: number | string | null | undefined) => (v == null ? 0 : toCents(v))

/**
 * Builds the chain of periods from the earliest plan/transaction up to the current
 * period (or the latest planned one), carrying each period's leftover — or deficit —
 * into the next. Returned oldest → newest.
 */
export function buildTimeline(
  plans: MonthlyPlan[],
  summaries: PeriodSummary[],
  moves: BucketMove[],
  startDay: number,
  today = new Date(),
): PeriodRow[] {
  // Normalise keys to the current month-start-day (a plan saved under an older
  // start day still lands in the period that contains it).
  const keyOf = (iso: string) => periodRange(parseISODate(iso), startDay).from
  const planBy = new Map(plans.map((p) => [keyOf(p.period_start), p]))
  const sumBy = new Map<string, { income: number; expense: number }>()
  for (const s of summaries) {
    const k = keyOf(s.period_start)
    const prev = sumBy.get(k) ?? { income: 0, expense: 0 }
    sumBy.set(k, { income: prev.income + cents(s.income), expense: prev.expense + cents(s.expense) })
  }

  const movesBy = new Map<string, BucketMove[]>()
  for (const m of moves) {
    const k = keyOf(m.date)
    movesBy.set(k, [...(movesBy.get(k) ?? []), m])
  }

  const current = periodRange(today, startDay).from
  const keys = [...planBy.keys(), ...sumBy.keys(), ...movesBy.keys(), current].sort()
  const first = keys[0]
  const last = keys[keys.length - 1]

  const rows: PeriodRow[] = []
  let carry = 0
  for (let start = first; start <= last; start = nextPeriodStart(start, startDay)) {
    const plan = planBy.get(start)
    const sum = sumBy.get(start) ?? { income: 0, expense: 0 }

    const incomeOverridden = plan?.income_override != null
    const income = incomeOverridden ? cents(plan!.income_override) : sum.income
    const investment = cents(plan?.investment_amount)
    const epfEtf = cents(plan?.epf_etf_amount)
    const budgetIsRemainder = plan?.budget_override == null
    const budget = budgetIsRemainder ? income - investment - epfEtf : cents(plan!.budget_override)
    const carryInOverridden = plan?.carry_in_override != null
    const carryIn = carryInOverridden ? cents(plan!.carry_in_override) : carry
    const moveList = movesBy.get(start) ?? []
    const net = { ...NO_MOVES }
    for (const m of moveList) {
      const c = cents(m.amount)
      net[FIELD[m.from_bucket]] -= c
      net[FIELD[m.to_bucket]] += c
    }
    const available = carryIn + budget + net.budget
    const left = available - sum.expense

    rows.push({
      range: periodRange(parseISODate(start), startDay),
      plan,
      recordedIncome: sum.income,
      income,
      incomeOverridden,
      investment,
      epfEtf,
      budget,
      budgetIsRemainder,
      moves: net,
      moveList,
      carryIn,
      carryInOverridden,
      available,
      spent: sum.expense,
      left,
    })
    carry = left
  }
  return rows
}

/** The row for a period, or an empty one (e.g. next month, before anything is planned). */
export function rowFor(rows: PeriodRow[], range: DateRange): PeriodRow {
  const found = rows.find((r) => r.range.from === range.from)
  if (found) return found
  const prev = [...rows].reverse().find((r) => r.range.from < range.from)
  const carryIn = prev?.left ?? 0
  return {
    range,
    plan: undefined,
    recordedIncome: 0,
    income: 0,
    incomeOverridden: false,
    investment: 0,
    epfEtf: 0,
    budget: 0,
    budgetIsRemainder: true,
    moves: { ...NO_MOVES },
    moveList: [],
    carryIn,
    carryInOverridden: false,
    available: carryIn,
    spent: 0,
    left: carryIn,
  }
}

/** Investment / EPF-ETF set aside so far: plan amounts plus net moves. */
export function totals(rows: PeriodRow[]) {
  return rows.reduce(
    (t, r) => ({
      investment: t.investment + r.investment + r.moves.investment,
      epfEtf: t.epfEtf + r.epfEtf + r.moves.epfEtf,
    }),
    { investment: 0, epfEtf: 0 },
  )
}
