// Left Over, draws and balances (0022 §4). Pure: plain data in, plain data out; nothing here reads the database.
// Money is a plain number of dollars (the shared money rules, validate.ts); every sum is worked in whole cents so it never drifts.
import { isoDate, parseIso } from './tree'

/** What an item is for the reconcile: Pay and Incidental Income are `income`, Taxes items `tax`; Expenses items are `expense`, or `debt` under Expenses › Debt. */
export type ItemKind = 'income' | 'tax' | 'savings' | 'debt' | 'expense'

/** `openingBalance` and `balanceAsOf` (YYYY-MM-DD) are set together, on savings and debt items. For a debt the balance is what is owed. */
export interface ReconcileItem {
  id: number; name: string; kind: ItemKind; openingBalance?: number; balanceAsOf?: string
  /** When the balance was saved (ms). A record made after that, on the day the balance is dated, counts: "I set 5,000 today, then spent 40 today" gives 4,960. Without it, the balance date's own records are in the balance. */
  balanceSetAt?: number
}

/** One recorded amount. `paidFrom` is a savings item id; only Expenses (and Debt) items take it. A return is a negative amount. */
export interface ReconcilePurchase { id?: number; itemId: number; date: string; createdAt: number; amount: number; paidFrom?: number }

/** A month as the tables show it: the Month boundaries setting decides `from` and `to` (both included). `label` is the title, e.g. "June 2026". */
export interface ReconcileMonth { from: string; to: string; label: string }

/** The month containing a date, built by the caller from `periodsFor('month', ...)` so the tables and this module agree. */
export type MonthOf = (date: string) => ReconcileMonth

export interface ReconcileInput {
  items: ReconcileItem[]
  purchases: ReconcilePurchase[]
  /** Ids of the savings items the automatic draw may use, in order. */
  drawOrder: number[]
  /** Today, YYYY-MM-DD. Months after the one containing it are not worked out. */
  today: string
  monthOf: MonthOf
}

/** A computed record on a savings item. `createdAt` is absent on an automatic draw (it has a date only). */
export interface DrawRecord {
  /** The savings item it sits on. */
  accountId: number
  date: string
  createdAt?: number
  /** Negative when it draws money out; positive for a return. */
  amount: number
  name: string
  description: string
  /** The purchase that caused it; absent on an automatic draw. */
  purchaseId?: number
  automatic: boolean
}

export interface MonthResult {
  month: ReconcileMonth
  netIncome: number
  /** The Savings row: savings added, less the purchase draws and the automatic draws. */
  savings: number
  /** The Expenses row; includes purchases paid from savings. */
  expenses: number
  /** Net Income − Savings − Expenses. Empty (undefined) when the month has no records. */
  leftOver?: number
  /** The part of a shortfall no account could cover (0 when covered). */
  unfunded: number
  /** The automatic draw records for this month. */
  autoDraws: DrawRecord[]
  /** Account balances at the end of the month. An account with no balance yet, and every account in a month with no records, is missing. */
  balances: Map<number, number>
}

export interface Reconcile {
  /** Every month from the first record (or balance date) to the month containing today, keyed by `month.from`. A month not in the map has an empty cell. */
  months: Map<string, MonthResult>
  /** Every draw record, oldest first: purchase draws (including future-dated ones) and automatic draws. */
  records: DrawRecord[]
  /** Balances now: the end of the month containing today. A savings account or debt with no balance set is missing. */
  balances: Map<number, number>
}

export const DRAWN_FROM = 'Drawn from'
export const PAID_PREFIX = 'Paid:'
export const AUTO_DRAW_DESCRIPTION = 'Spent more than income in'
const CENTS = 100

const toCents = (n: number) => Math.round(n * CENTS)
const fromCents = (c: number) => c / CENTS
const nextDay = (iso: string) => { const d = parseIso(iso); d.setDate(d.getDate() + 1); return isoDate(d) }
/** An automatic draw has a date but no time, so it sorts after the day's timed records. */
const NO_TIME = Number.MAX_SAFE_INTEGER
const byDateThenTime = (a: { date: string; createdAt?: number }, b: { date: string; createdAt?: number }) =>
  a.date.localeCompare(b.date) || (a.createdAt ?? NO_TIME) - (b.createdAt ?? NO_TIME)

/**
 * A record counts toward a balance when it is dated after the balance date, or made after the balance was saved on that date
 * (0022 §4 and §8; a record made earlier that day is already in the amount the person typed).
 */
const countsFor = (item: ReconcileItem, date: string, createdAt: number) =>
  date > item.balanceAsOf! || (date === item.balanceAsOf && item.balanceSetAt !== undefined && createdAt > item.balanceSetAt)
const hasBalance = (i: ReconcileItem) => (i.kind === 'savings' || i.kind === 'debt')
  && typeof i.openingBalance === 'number' && Number.isFinite(i.openingBalance) && typeof i.balanceAsOf === 'string'

export function reconcile({ items, purchases, drawOrder, today, monthOf }: ReconcileInput): Reconcile {
  const byId = new Map(items.map(i => [i.id, i]))
  const withBalance = items.filter(hasBalance)
  const sorted = [...purchases].sort(byDateThenTime)

  /** The account a purchase draws from, when it draws from one (Expenses items only; an unknown or non-savings id is ignored). */
  const drawAccount = (p: ReconcilePurchase) => {
    const item = byId.get(p.itemId)
    const account = p.paidFrom === undefined ? undefined : byId.get(p.paidFrom)
    return account?.kind === 'savings' && (item?.kind === 'expense' || item?.kind === 'debt') ? account : undefined
  }
  const purchaseDraw = (p: ReconcilePurchase, account: ReconcileItem): DrawRecord => ({
    accountId: account.id, date: p.date, createdAt: p.createdAt, amount: fromCents(-toCents(p.amount)),
    name: `${DRAWN_FROM} ${account.name}`, description: `${PAID_PREFIX} ${byId.get(p.itemId)!.name}`, purchaseId: p.id, automatic: false,
  })
  const records: DrawRecord[] = []
  for (const p of sorted) { const a = drawAccount(p); if (a) records.push(purchaseDraw(p, a)) }

  const months = new Map<string, MonthResult>()
  /** End-of-month balance in cents, per account; carried from month to month. */
  const state = new Map<number, number>()
  const first = [sorted[0]?.date, ...withBalance.map(i => i.balanceAsOf!), today].filter((d): d is string => !!d).sort()[0]
  const order = [...new Set(drawOrder)]
  let next = 0
  for (let month = monthOf(first); month.from <= today;) {
    // This month's purchases (any older stragglers are taken with the first month).
    const bucket: ReconcilePurchase[] = []
    while (next < sorted.length && sorted[next].date <= month.to) bucket.push(sorted[next++])

    let netIncome = 0, savingsBefore = 0, expenses = 0
    const added = new Map<number, number>() // per account: savings added, or debt paid, after its balance date
    const move = (id: number, p: ReconcilePurchase, cents: number) => {
      const account = byId.get(id)!
      if (hasBalance(account) && countsFor(account, p.date, p.createdAt)) added.set(id, (added.get(id) ?? 0) + cents)
    }
    /** What each record does to Left Over before the automatic draw: an account may only be charged for spending that counts toward its balance. */
    const effects: { p: ReconcilePurchase; cents: number }[] = []
    for (const p of bucket) {
      const item = byId.get(p.itemId)
      if (!item) continue
      const cents = toCents(p.amount)
      if (item.kind === 'income') { netIncome += cents; effects.push({ p, cents }) }
      else if (item.kind === 'tax') { netIncome -= cents; effects.push({ p, cents: -cents }) }
      else if (item.kind === 'savings') { savingsBefore += cents; move(item.id, p, cents); effects.push({ p, cents: -cents }) }
      else {
        expenses += cents
        if (item.kind === 'debt') move(item.id, p, -cents) // a payment lowers what is owed
        const account = drawAccount(p)
        if (account) { savingsBefore -= cents; move(account.id, p, -cents) }
        else effects.push({ p, cents: -cents }) // paid from savings: Expenses up and Savings down, no change
      }
    }
    /** The shortfall the records after `account`'s balance date leave: the most the automatic draw may take from it this month. */
    const chargeable = (account: ReconcileItem) =>
      Math.max(0, -effects.filter(e => countsFor(account, e.p.date, e.p.createdAt)).reduce((sum, e) => sum + e.cents, 0))

    // Balances before the automatic draw (never below 0); an account starts the month its balance date falls in.
    const before = new Map<number, number>()
    for (const a of withBalance) {
      const base = state.get(a.id) ?? (a.balanceAsOf! <= month.to ? toCents(a.openingBalance!) : undefined)
      if (base !== undefined) before.set(a.id, Math.max(0, base + (added.get(a.id) ?? 0)))
    }

    // The automatic draw: the shortfall, taken in draw order, each account up to its balance at that point and
    // to the shortfall made by spending dated after its balance date (setting a balance never pulls in earlier spending).
    const leftOver0 = netIncome - savingsBefore - expenses
    let shortfall = Math.max(0, -leftOver0)
    /** Drawn so far this month: spending after a balance date can be charged once, so a later account gets only what is left of its share. */
    let used = 0
    const autoDraws: DrawRecord[] = []
    /** The last day of the month, or today while the month is still running: a draw that has happened is not dated in the future. */
    const drawDate = month.to < today ? month.to : today
    for (const id of order) {
      const account = byId.get(id)
      const balance = before.get(id)
      if (account?.kind !== 'savings' || balance === undefined || shortfall === 0) continue
      const take = Math.min(shortfall, balance, Math.max(0, chargeable(account) - used))
      used += take
      if (take === 0) continue
      shortfall -= take
      before.set(id, balance - take)
      autoDraws.push({
        accountId: id, date: drawDate, amount: fromCents(-take), name: `${DRAWN_FROM} ${account.name}`,
        description: `${AUTO_DRAW_DESCRIPTION} ${month.label}`, automatic: true,
      })
    }
    records.push(...autoDraws)
    for (const [id, c] of before) state.set(id, c)

    const hasRecords = bucket.length > 0
    const drawn = Math.max(0, -leftOver0) - shortfall
    months.set(month.from, {
      month, netIncome: fromCents(netIncome), savings: fromCents(savingsBefore - drawn), expenses: fromCents(expenses),
      leftOver: hasRecords ? fromCents(leftOver0 + drawn) : undefined, unfunded: fromCents(shortfall), autoDraws,
      balances: new Map(hasRecords ? [...before].map(([id, c]) => [id, fromCents(c)]) : []),
    })

    const following = monthOf(nextDay(month.to))
    if (following.from <= month.from) break // a boundary that does not move on would loop for ever
    month = following
  }
  records.sort(byDateThenTime)
  return { months, records, balances: new Map([...state].map(([id, c]) => [id, fromCents(c)])) }
}
