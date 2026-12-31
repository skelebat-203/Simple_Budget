// Left Over, draw records and balances (0022 §4): src/budget/reconcile.ts.
import { reconcile, type MonthOf, type ReconcileInput, type ReconcileItem, type ReconcilePurchase } from '../../src/budget/reconcile'
import { DEFAULT_CALENDAR, parseIso, periodsFor } from '../../src/budget/tree'
import { plainNumber } from '../../src/budget/validate'

type Check = (ok: boolean, msg: string) => void

// Item ids.
const PAY = 1, TAX = 2, EMERGENCY = 10, MAINTENANCE = 11, BROKERAGE = 12, GROCERIES = 20, MORTGAGE = 21
const OPENING_DATE = '2026-01-01'
const TODAY = '2026-06-20'
const JUNE = '2026-06-01'
const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

const ITEMS: ReconcileItem[] = [
  { id: PAY, name: 'Pay', kind: 'income' },
  { id: TAX, name: 'Federal', kind: 'tax' },
  { id: EMERGENCY, name: 'Emergency', kind: 'savings', openingBalance: 1000, balanceAsOf: OPENING_DATE },
  { id: MAINTENANCE, name: 'General Maintenance', kind: 'savings', openingBalance: 500, balanceAsOf: OPENING_DATE },
  { id: BROKERAGE, name: 'Brokerage', kind: 'savings' },
  { id: GROCERIES, name: 'Groceries', kind: 'expense' },
  { id: MORTGAGE, name: 'Mortgage', kind: 'debt', openingBalance: 5000, balanceAsOf: '2026-05-31' },
]
const DRAW_ORDER = [MAINTENANCE, EMERGENCY, BROKERAGE]

/** Calendar months, labelled like the table title. */
const calendarMonth: MonthOf = date => {
  const [y, m] = date.split('-').map(Number)
  const last = new Date(y, m, 0).getDate()
  const mm = String(m).padStart(2, '0')
  return { from: `${y}-${mm}-01`, to: `${y}-${mm}-${last}`, label: `${MONTH_NAMES[m - 1]} ${y}` }
}

let clock = 0
const buy = (itemId: number, date: string, amount: number, paidFrom?: number): ReconcilePurchase => ({ id: ++clock, itemId, date, createdAt: clock, amount, paidFrom })
const calc = (purchases: ReconcilePurchase[], over: Partial<ReconcileInput> = {}) =>
  reconcile({ items: ITEMS, purchases, drawOrder: DRAW_ORDER, today: TODAY, monthOf: calendarMonth, ...over })
const june = (r: ReturnType<typeof calc>) => r.months.get(JUNE)!

export function run(check: Check) {
  // ---- Left Over ----
  {
    const j = june(calc([buy(PAY, '2026-06-05', 3000), buy(TAX, '2026-06-05', 500), buy(EMERGENCY, '2026-06-06', 200), buy(GROCERIES, '2026-06-10', 1000)]))
    check(j.netIncome === 2500 && j.savings === 200 && j.expenses === 1000, 'rows: Net Income = Pay − Taxes, Savings, Expenses')
    check(j.leftOver === 1300 && j.unfunded === 0 && j.autoDraws.length === 0, 'Left Over = Net Income − Savings − Expenses; no draw when positive')
  }
  {
    const j = june(calc([buy(GROCERIES, '2026-06-10', 0.1), buy(GROCERIES, '2026-06-11', 0.2), buy(PAY, '2026-06-01', 1)]))
    check(j.expenses === 0.3 && j.leftOver === 0.7, 'sums are worked in cents, so 0.10 + 0.20 is 0.30')
  }
  {
    const j = june(calc([buy(PAY, '2026-06-05', 3000), buy(GROCERIES, '2026-06-10', 100, MAINTENANCE)]))
    const k = june(calc([buy(PAY, '2026-06-05', 3000), buy(GROCERIES, '2026-06-10', 100)]))
    check(j.leftOver === 3000 && j.savings === -100 && j.expenses === 100, 'paid from savings: Expenses up, Savings down by the same amount, Left Over unchanged')
    check(k.leftOver === 2900 && k.savings === 0, 'paid from income: Left Over falls the same way (Savings 0)')
  }
  {
    // Spending 200 more than income: paid from savings there is no shortfall left; paid from income the automatic draw covers it.
    const income = june(calc([buy(PAY, '2026-06-05', 100), buy(GROCERIES, '2026-06-10', 300)]))
    const savings = june(calc([buy(PAY, '2026-06-05', 100), buy(GROCERIES, '2026-06-10', 300, MAINTENANCE)]))
    check(income.leftOver === 0 && income.autoDraws[0].amount === -200, 'paid from income: the shortfall is drawn automatically, Left Over 0.00')
    check(savings.leftOver === 100 && savings.autoDraws.length === 0, 'paid from savings: Left Over is just Net Income, no automatic draw')
  }

  // ---- Draw records for purchases ----
  {
    const p = buy(GROCERIES, '2026-06-10', 85, EMERGENCY)
    const [rec] = calc([p]).records
    check(rec.accountId === EMERGENCY && rec.amount === -85 && rec.date === p.date && rec.createdAt === p.createdAt, 'purchase draw: negative amount, same date and time, on the account')
    check(rec.name === 'Drawn from Emergency' && rec.description === 'Paid: Groceries' && rec.purchaseId === p.id && !rec.automatic, 'purchase draw: name and description')
    const [ret] = calc([buy(GROCERIES, '2026-06-10', -30, EMERGENCY)]).records
    check(ret.amount === 30, 'a return paid from an account gives a positive record')
    const none = calc([buy(PAY, '2026-06-10', 500, EMERGENCY), buy(GROCERIES, '2026-06-10', 5, 999), buy(GROCERIES, '2026-06-10', 5, GROCERIES), buy(GROCERIES, '2026-06-11', 5)])
    check(none.records.length === 0, 'paidFrom is ignored on a non-Expenses item, an unknown id and a non-savings id')
    const future = calc([buy(GROCERIES, '2026-08-01', 40, EMERGENCY)])
    check(future.records.length === 1 && future.months.size > 0 && !future.months.has('2026-08-01'), 'a future-dated purchase still has its record; its month is not worked out')
  }

  // ---- Automatic draw ----
  {
    const r = calc([buy(PAY, '2026-06-05', 1000), buy(GROCERIES, '2026-06-10', 1500)])
    const j = june(r)
    check(j.autoDraws.length === 1 && j.autoDraws[0].accountId === MAINTENANCE && j.autoDraws[0].amount === -500, 'shortfall 500 comes from General Maintenance first (its whole balance)')
    check(j.leftOver === 0 && j.unfunded === 0 && j.savings === -500, 'covered shortfall: Left Over 0.00, Savings negative')
    const rec = j.autoDraws[0]
    check(rec.date === TODAY && rec.automatic && rec.createdAt === undefined, 'automatic draw: dated today while the month is running (never in the future), with no time')
    const past = calc([buy(PAY, '2026-05-05', 100), buy(GROCERIES, '2026-05-10', 300)])
    check(past.months.get('2026-05-01')!.autoDraws[0].date === '2026-05-31', 'automatic draw: dated the last day of a month that is over')
    check(rec.name === 'Drawn from General Maintenance' && rec.description === 'Spent more than income in June 2026', 'automatic draw: name and description')
    check(r.records.includes(rec), 'automatic draw is in the records')
  }
  {
    const j = june(calc([buy(PAY, '2026-06-05', 1000), buy(GROCERIES, '2026-06-10', 1800)]))
    check(j.autoDraws.map(d => [d.accountId, d.amount]).join() === `${MAINTENANCE},-500,${EMERGENCY},-300`, 'shortfall 800: General Maintenance 500, then Emergency 300')
  }
  {
    const j = june(calc([buy(PAY, '2026-06-05', 1000), buy(GROCERIES, '2026-06-10', 2700)]))
    check(j.autoDraws.length === 2 && j.unfunded === 200 && j.leftOver === -200, 'more than every account holds: Unfunded remainder, Left Over negative')
    check(j.autoDraws.every(d => d.accountId !== BROKERAGE), 'an account with no starting balance is never drawn')
  }
  {
    // Draw order is the user's order; an account left out of it is not drawn.
    const j = june(calc([buy(PAY, '2026-06-05', 1000), buy(GROCERIES, '2026-06-10', 1200)], { drawOrder: [EMERGENCY] }))
    check(j.autoDraws.length === 1 && j.autoDraws[0].accountId === EMERGENCY && j.autoDraws[0].amount === -200, 'draw order is followed; accounts not in it are skipped')
    const dup = june(calc([buy(PAY, '2026-06-05', 1000), buy(GROCERIES, '2026-06-10', 1700)], { drawOrder: [MAINTENANCE, MAINTENANCE, GROCERIES, 999, EMERGENCY] }))
    check(dup.autoDraws.map(d => d.accountId).join() === `${MAINTENANCE},${EMERGENCY}` && dup.leftOver === 0, 'repeats, non-savings and unknown ids in the draw order are ignored')
  }
  {
    // Each account is drawn up to its balance after purchases paid from it.
    const j = june(calc([buy(PAY, '2026-06-05', 1000), buy(GROCERIES, '2026-06-06', 200, MAINTENANCE), buy(GROCERIES, '2026-06-10', 1300)]))
    // Net 1000, Savings −200, Expenses 1500: shortfall 300; General Maintenance holds 300 after the purchase.
    check(j.autoDraws.length === 1 && j.autoDraws[0].amount === -300 && j.leftOver === 0, 'purchases paid from an account lower what the automatic draw can take from it')
    const more = june(calc([buy(PAY, '2026-06-05', 1000), buy(GROCERIES, '2026-06-06', 200, MAINTENANCE), buy(GROCERIES, '2026-06-10', 1600)]))
    check(more.autoDraws.map(d => d.amount).join() === '-300,-300', 'shortfall 600: General Maintenance 300 left, Emergency 300')
  }
  {
    // A balance set mid-month (Emergency, 5,000 on June 15) is charged only for spending dated after that day.
    const setOn = (date: string) => ITEMS.map(i => (i.id === EMERGENCY ? { ...i, openingBalance: 5000, balanceAsOf: date } : i))
    const only = { items: setOn('2026-06-15'), drawOrder: [EMERGENCY] }
    const before = calc([buy(PAY, '2026-06-05', 100), buy(GROCERIES, '2026-06-10', 300)], only)
    check(june(before).autoDraws.length === 0 && before.balances.get(EMERGENCY) === 5000, 'a balance set after the month’s spending is not drawn for it (stays 5,000.00)')
    check(june(before).leftOver === -200 && june(before).unfunded === 200, 'the earlier spending stays unfunded: Left Over negative')
    const onDay = calc([buy(PAY, '2026-06-05', 100), buy(GROCERIES, '2026-06-15', 300)], only)
    check(june(onDay).autoDraws.length === 0 && onDay.balances.get(EMERGENCY) === 5000, 'spending on the balance date itself is already in the balance')
    const split = calc([buy(PAY, '2026-06-05', 100), buy(GROCERIES, '2026-06-10', 300), buy(GROCERIES, '2026-06-20', 150)], only)
    check(june(split).autoDraws.map(d => d.amount).join() === '-150' && split.balances.get(EMERGENCY) === 4850, 'a month that straddles the date: only the spending after it is drawn (150, not the 350 shortfall)')
    check(june(split).leftOver === -200 && june(split).unfunded === 200, 'straddling month: Left Over keeps the part that cannot be charged')
    const covered = calc([buy(PAY, '2026-06-05', 100), buy(GROCERIES, '2026-06-10', 300), buy(GROCERIES, '2026-06-20', 150)], { items: setOn('2026-06-15'), drawOrder: [EMERGENCY, MAINTENANCE] })
    check(june(covered).autoDraws.map(d => `${d.accountId}:${d.amount}`).join() === `${EMERGENCY}:-150,${MAINTENANCE}:-200` && june(covered).leftOver === 0, 'an account set earlier covers the rest: Left Over reaches 0.00')
    const both = calc([buy(PAY, '2026-06-05', 100), buy(GROCERIES, '2026-06-10', 300), buy(GROCERIES, '2026-06-20', 150)],
      { items: ITEMS.map(i => (i.id === EMERGENCY || i.id === MAINTENANCE ? { ...i, openingBalance: 5000, balanceAsOf: '2026-06-15' } : i)), drawOrder: [EMERGENCY, MAINTENANCE] })
    check(june(both).autoDraws.map(d => `${d.accountId}:${d.amount}`).join() === `${EMERGENCY}:-150`, 'spending after a balance date is charged once: a second account with the same date takes none of it')
    // The balance date's own records: made before the balance was saved they are in the typed amount; made after, they move it.
    const stamped = (set: number) => ({ items: ITEMS.map(i => (i.id === EMERGENCY ? { ...i, openingBalance: 5000, balanceAsOf: '2026-06-15', balanceSetAt: set } : i)), drawOrder: [EMERGENCY] })
    const later = calc([buy(GROCERIES, '2026-06-15', 40, EMERGENCY), buy(GROCERIES, '2026-06-15', 60)], stamped(0))
    check(later.balances.get(EMERGENCY) === 4900 && june(later).autoDraws.map(d => d.amount).join() === '-60', 'made after the balance was saved, on its date: a paid-from purchase and a shortfall both draw (5,000 − 40 − 60)')
    const earlier = calc([buy(GROCERIES, '2026-06-15', 40, EMERGENCY), buy(GROCERIES, '2026-06-15', 60)], stamped(1e9))
    check(earlier.balances.get(EMERGENCY) === 5000 && june(earlier).autoDraws.length === 0, 'made before the balance was saved, on its date: already in the amount')
    const unstamped = calc([buy(GROCERIES, '2026-06-15', 40, EMERGENCY), buy(GROCERIES, '2026-06-15', 60)], { items: setOn('2026-06-15'), drawOrder: [EMERGENCY] })
    check(unstamped.balances.get(EMERGENCY) === 5000 && june(unstamped).autoDraws.length === 0, 'no balance time (an older save): the records on the balance date are inside the balance')
    const early = calc([buy(PAY, '2026-06-05', 100), buy(GROCERIES, '2026-06-10', 300)], { items: setOn('2026-05-31'), drawOrder: [EMERGENCY] })
    check(june(early).autoDraws.map(d => d.amount).join() === '-200' && june(early).leftOver === 0, 'a balance dated before the month draws for the whole shortfall, as before')
  }
  {
    const j = june(calc([buy(PAY, '2026-06-05', 1000), buy(GROCERIES, '2026-06-10', 100)]))
    check(j.leftOver === 900 && j.autoDraws.length === 0, 'a positive Left Over is not moved anywhere')
  }

  // ---- Balances ----
  {
    const r = calc([buy(EMERGENCY, '2026-06-06', 200), buy(PAY, '2026-06-05', 3000)])
    check(r.balances.get(EMERGENCY) === 1200 && r.balances.get(MAINTENANCE) === 500, 'savings balance = starting balance + savings added')
    check(!r.balances.has(BROKERAGE), 'an account with no starting balance has no balance')
  }
  {
    const r = calc([buy(EMERGENCY, '2025-12-31', 700), buy(EMERGENCY, OPENING_DATE, 300), buy(EMERGENCY, '2026-01-02', 50)])
    check(r.balances.get(EMERGENCY) === 1050, 'records on or before the balance date are ignored')
  }
  {
    const r = calc([buy(PAY, '2026-06-05', 3000), buy(GROCERIES, '2026-06-06', 400, EMERGENCY), buy(GROCERIES, '2026-06-07', -50, EMERGENCY)])
    check(r.balances.get(EMERGENCY) === 650, 'purchases paid from an account lower it; a return puts the money back')
    const over = calc([buy(GROCERIES, '2026-06-06', 5000, EMERGENCY)])
    check(over.balances.get(EMERGENCY) === 0, 'a savings balance never goes below 0')
  }
  {
    // The automatic draw carries into later months: June empties General Maintenance, so July's shortfall comes from Emergency.
    const r = calc([buy(PAY, '2026-06-05', 1000), buy(GROCERIES, '2026-06-10', 1800), buy(PAY, '2026-07-05', 1000), buy(GROCERIES, '2026-07-10', 1300)], { today: '2026-07-10' })
    const jul = r.months.get('2026-07-01')!
    check(jul.autoDraws.length === 1 && jul.autoDraws[0].accountId === EMERGENCY && jul.autoDraws[0].amount === -300, 'a later month draws from what earlier draws left')
    check(r.balances.get(MAINTENANCE) === 0 && r.balances.get(EMERGENCY) === 400, 'balances now reflect every automatic draw')
    check(r.months.get(JUNE)!.balances.get(EMERGENCY) === 700 && jul.balances.get(EMERGENCY) === 400, 'each month keeps its end-of-month balances')
  }
  // ---- Debts ----
  {
    const r = calc([buy(MORTGAGE, '2026-05-20', 900), buy(MORTGAGE, '2026-05-31', 100), buy(MORTGAGE, '2026-06-03', 1200)])
    check(r.balances.get(MORTGAGE) === 3800, 'debt owed = starting amount − payments after the balance date')
    const refund = calc([buy(MORTGAGE, '2026-06-03', 1000), buy(MORTGAGE, '2026-06-04', -200)])
    check(refund.balances.get(MORTGAGE) === 4200, 'a refunded payment raises what is owed again')
    const clear = calc([buy(MORTGAGE, '2026-06-03', 9000)])
    check(clear.balances.get(MORTGAGE) === 0, 'what is owed never shows below 0')
    const j = june(calc([buy(PAY, '2026-06-01', 2000), buy(MORTGAGE, '2026-06-03', 1200)]))
    check(j.expenses === 1200 && j.leftOver === 800, 'debt payments are Expenses')
  }

  // ---- Empty and future months ----
  {
    const r = calc([buy(PAY, '2026-06-05', 100)])
    const may = r.months.get('2026-05-01')!
    check(may.leftOver === undefined && may.balances.size === 0, 'a month with no records has an empty Left Over and empty balances')
    check(june(r).leftOver === 100 && june(r).balances.size > 0, 'a month with records has both')
    check(!r.months.has('2026-07-01') && !r.months.has('2026-12-01'), 'months after today are not worked out')
    check(r.balances.get(EMERGENCY) === 1000, 'balances now show even when the current month has no records of its own')
    const none = calc([])
    check(none.records.length === 0 && none.months.has(JUNE) && june(none).leftOver === undefined, 'no records at all: nothing drawn, empty cells')
    const late = calc([], { items: ITEMS.map(i => (i.id === EMERGENCY ? { ...i, balanceAsOf: '2026-09-01' } : i)) })
    check(!late.balances.has(EMERGENCY), 'a balance dated after today is not in the balances yet')
  }

  // ---- Month boundaries as the tables pass them ----
  {
    // Whole weeks, weeks start on Sunday: the May period is May 3 to June 6, so June 3 and 5 belong to May.
    const cal = { ...DEFAULT_CALENDAR, monthBoundary: 'weeks' as const }
    const weeks: MonthOf = date => { const { total, title } = periodsFor('month', parseIso(date), cal); return { from: total!.from, to: total!.to, label: title } }
    const r = calc([buy(PAY, '2026-06-03', 1000), buy(GROCERIES, '2026-06-05', 1500)], { monthOf: weeks })
    const may = r.months.get('2026-05-03')!
    check(may.netIncome === 1000 && may.expenses === 1500 && may.leftOver === 0, 'whole-week months: the days before the first week start belong to the earlier month')
    check(may.autoDraws[0].date === '2026-06-06', 'the automatic draw is dated the last day of the period the tables show')
    check(r.months.get('2026-06-07')!.leftOver === undefined, 'the next period has no records, so an empty cell')
  }

  // Typed numbers on a phone that writes decimals with a comma (translations).
  check(plainNumber('12,50', ',') === '12.50' && plainNumber('1.200,50', ',') === '1200.50' && plainNumber('1 200,5', ',') === '1200.5' && plainNumber('12.50', ',') === '12.50' && plainNumber('1,200.50', '.') === '1200.50', 'typed amounts read right with a comma or a dot decimal')
}
