// Maps the stored tree and purchases onto the pure reconcile module (0022 §4) and lists the Paid from accounts (0022 §5).
import type { BudgetItem } from '../storage/db'
import { ancestors, flatten, isHidden, isoDate, parseIso, periodsFor, type Calendar, type CatNode } from './tree'
import { reconcile, type DrawRecord, type ItemKind, type Reconcile, type ReconcileItem } from './reconcile'
import { DEFAULT_DRAW_KEYS, isNeverDrawn } from './balances'

const rootOf = (n: CatNode): CatNode => (n.parent ? rootOf(n.parent) : n)
const DEBT = 'Debt'
const MEDICAL = 'Medical'
const KIND_BY_ROOT: Record<string, ItemKind> = { Income: 'income', Taxes: 'tax', Savings: 'savings', Expenses: 'expense' }

/** The reconcile kind of a row, or null for the computed rows (Net Income, and the Income total). */
function kindOf(n: CatNode): ItemKind | null {
  const root = rootOf(n)
  if (root.cat.name === 'Net Income') return null
  const kind = KIND_BY_ROOT[root.cat.name]
  if (!kind) return null
  return kind === 'expense' && underExpenses(n, DEBT) ? 'debt' : kind
}

/** The row, or one above it, is the Expenses subcategory called `name`. */
const underExpenses = (n: CatNode, name: string) =>
  [n, ...ancestors(n)].some(a => a.parent === rootOf(n) && a.cat.name === name)

/** Under Expenses › Medical (HSA and FSA are offered for these items first, 0022 §2). */
export const isMedicalRow = (n: CatNode) => rootOf(n).cat.name === 'Expenses' && underExpenses(n, MEDICAL)

export const isExpenseRow = (n: CatNode) => rootOf(n).cat.name === 'Expenses'

/** Savings items that are not hidden: leaf rows under the Savings row. */
export const savingsRows = (roots: CatNode[]): CatNode[] =>
  flatten(roots).filter(n => kindOf(n) === 'savings' && n.parent && n.children.length === 0 && !isHidden(n))

/** The draw order as row ids: the user's order, or the defaults (General Maintenance, then Emergency); never the retirement, HSA or FSA accounts. */
export function drawOrderIds(roots: CatNode[], order: string[] | undefined): number[] {
  const rows = savingsRows(roots).filter(n => !isNeverDrawn(n.cat.seedKey))
  if (order) {
    const byUid = new Map(rows.map(n => [n.cat.uid, n.cat.id]))
    return order.flatMap(u => (byUid.has(u) ? [byUid.get(u)!] : []))
  }
  return DEFAULT_DRAW_KEYS.flatMap(k => rows.filter(n => n.cat.seedKey === k).map(n => n.cat.id))
}

/** Run the reconcile module over the stored rows. `today` is a local date, YYYY-MM-DD. */
export function reconcileBudget(roots: CatNode[], items: BudgetItem[], calendar: Calendar, today: string = isoDate(new Date())): Reconcile {
  const rows = flatten(roots)
  const uidToId = new Map(rows.filter(n => n.cat.uid).map(n => [n.cat.uid!, n.cat.id]))
  const kinds = new Map<number, ItemKind>()
  const reconcileItems: ReconcileItem[] = []
  for (const n of rows) {
    const kind = kindOf(n)
    if (!kind) continue
    kinds.set(n.cat.id, kind)
    reconcileItems.push({ id: n.cat.id, name: n.cat.name, kind, openingBalance: n.cat.openingBalance, balanceAsOf: n.cat.balanceAsOf, balanceSetAt: n.cat.balanceSetAt })
  }
  return reconcile({
    items: reconcileItems,
    purchases: items.filter(i => kinds.has(i.categoryId)).map(i => ({
      id: i.id, itemId: i.categoryId, date: i.date, createdAt: i.createdAt, amount: i.amount,
      paidFrom: i.paidFrom ? uidToId.get(i.paidFrom) : undefined,
    })),
    drawOrder: drawOrderIds(roots, calendar.drawOrder),
    today,
    monthOf: date => {
      const p = periodsFor('month', parseIso(date), calendar)
      return { from: p.total!.from, to: p.total!.to, label: p.title }
    },
  })
}

/** A savings account the Paid from drop-down offers (0022 §5). `balance` is null when it was never set. */
export interface PaidAccount { id: number; uid: string; name: string; balance: number | null; seedKey?: string }

export function paidAccounts(roots: CatNode[], items: BudgetItem[], calendar: Calendar): PaidAccount[] {
  const result = reconcileBudget(roots, items, calendar)
  return savingsRows(roots).filter(n => n.cat.uid).map(n => ({
    id: n.cat.id, uid: n.cat.uid!, name: n.cat.name, seedKey: n.cat.seedKey,
    balance: n.cat.openingBalance == null ? null : (result.balances.get(n.cat.id) ?? n.cat.openingBalance),
  }))
}

/** A draw record (0022 §4) made to look like a purchase on its savings item, so the tables list and add it with the real ones. It is never stored. */
export type DrawItem = BudgetItem & { draw: { name: string; timed: boolean } }
export const isDraw = (i: BudgetItem): i is DrawItem => 'draw' in i

const DAY_MS = 24 * 60 * 60 * 1000

/** The draw records as table items: negative, unique ids; an automatic draw has a date only, so it sorts last in its day. */
export function drawItems(records: DrawRecord[]): DrawItem[] {
  return records.map((r, k) => {
    const at = r.createdAt ?? parseIso(r.date).getTime() + DAY_MS - 1
    return { id: -(k + 1), categoryId: r.accountId, amount: r.amount, date: r.date, description: r.description, createdAt: at, updatedAt: at, draw: { name: r.name, timed: r.createdAt !== undefined } }
  })
}

/** Debt items that are not hidden: leaf rows under Expenses › Debt. */
export const debtRows = (roots: CatNode[]): CatNode[] =>
  flatten(roots).filter(n => kindOf(n) === 'debt' && n.parent && n.children.length === 0 && !isHidden(n))

/** A row of the Savings draw order list (0022 §7). */
export interface DrawChoice { id: number; uid: string; name: string; on: boolean }

/**
 * The accounts the automatic draw may use, as the Budget setup list shows them: the ones in the draw order first, in order, then the rest
 * as the tree lists them (off). The retirement, HSA and FSA accounts are never listed.
 */
export function drawChoices(roots: CatNode[], order: string[] | undefined): DrawChoice[] {
  const rows = savingsRows(roots).filter(n => n.cat.uid && !isNeverDrawn(n.cat.seedKey))
  const chosen = order ?? DEFAULT_DRAW_KEYS.flatMap(k => rows.filter(n => n.cat.seedKey === k).map(n => n.cat.uid!))
  const byUid = new Map(rows.map(n => [n.cat.uid!, n]))
  const first = chosen.flatMap(u => (byUid.has(u) ? [byUid.get(u)!] : []))
  return [...first.map(n => ({ n, on: true })), ...rows.filter(n => !first.includes(n)).map(n => ({ n, on: false }))]
    .map(({ n, on }) => ({ id: n.cat.id, uid: n.cat.uid!, name: n.cat.name, on }))
}
