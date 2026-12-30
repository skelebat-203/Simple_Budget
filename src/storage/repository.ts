import { db, markTx, UID_RE, type AnnualColumns, type BudgetItem, type Category, type Frequency, type DefaultRange, type MonthBoundary, type PastEstimate, type Settings } from './db'
import { cleanDescription, cleanName, DESCRIPTION_MAX, MISC_MONTHS_DEFAULT, MISC_MONTHS_MAX, MONEY_MAX, PAST_ESTIMATES_MAX, slug } from '../budget/validate'
import { toV7Structure } from './structure'
import { holdsEstimate } from '../budget/tree'
import { DRAW_ORDER_MAX, isSeedKey, keepKnownUids, savingsItemUids } from '../budget/balances'
import { ImportError } from '../import/grid'
import type { ImportPlan } from '../import/plan'

const MINUTES_PER_DAY = 1440

const FREQS = new Set<Frequency>(['day', 'week', 'biweek', 'bimonthly', 'month', 'quarter', 'annual'])
/** A stored 'day' (offered before v0.7 step 15d) falls back to Week: Day is not a default range (0019 §6). */
const RANGES = new Set<DefaultRange>(['week', 'month'])
const validWeekStart = (n: unknown): n is number => Number.isInteger(n) && (n as number) >= 0 && (n as number) <= 6
const validBoundary = (b: unknown): b is MonthBoundary => b === 'weeks' || b === 'calendar'
const validAnnualColumns = (a: unknown): a is AnnualColumns => a === 'calendar' || a === 'rolling'
const validMiscMonths = (n: unknown): n is number => Number.isInteger(n) && (n as number) >= 0 && (n as number) <= MISC_MONTHS_MAX

/** Stored settings with every value checked and defaults filled in (0007 §1). */
export function cleanSettings(s: Partial<Settings>): Settings {
  return {
    id: s.id,
    rewardsEnabled: s.rewardsEnabled ?? true,
    notificationsEnabled: !!s.notificationsEnabled,
    onboarded: s.onboarded === true ? true : undefined,
    defaultRange: s.defaultRange && RANGES.has(s.defaultRange) ? s.defaultRange : 'week',
    weekStart: validWeekStart(s.weekStart) ? s.weekStart : 0,
    monthBoundary: validBoundary(s.monthBoundary) ? s.monthBoundary : 'weeks',
    annualColumns: validAnnualColumns(s.annualColumns) ? s.annualColumns : 'calendar',
    miscMonths: validMiscMonths(s.miscMonths) ? s.miscMonths : MISC_MONTHS_DEFAULT,
    trackBalances: s.trackBalances === true,
    // Which uids are real Savings items is checked where the categories are known (a restore, a sync pull, the screens).
    drawOrder: validDrawOrder(s.drawOrder) ? [...new Set(s.drawOrder)] : undefined,
  }
}

const validDrawOrder = (o: unknown): o is string[] => Array.isArray(o) && o.length <= DRAW_ORDER_MAX && o.every(u => typeof u === 'string' && UID_RE.test(u))

export const DATE_RE = /^\d{4}-\d{2}-\d{2}$/
export const isMoney = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && Math.abs(n) <= MONEY_MAX

// ---------- shape checks for stored rows (security-v0.2 6.5) ----------

export function validItem(r: unknown): r is BudgetItem {
  const x = r as BudgetItem
  return !!x && Number.isInteger(x.categoryId) && isMoney(x.amount) && typeof x.date === 'string' && DATE_RE.test(x.date)
    && (x.description === undefined || (typeof x.description === 'string' && x.description.length <= DESCRIPTION_MAX))
    && (x.undated === undefined || typeof x.undated === 'boolean')
    && (x.paidFrom === undefined || (typeof x.paidFrom === 'string' && UID_RE.test(x.paidFrom)))
}

/** A row's past estimates (v0.8 Estimate history): a short list of dated, positive amounts, each period ending on or after it starts. */
function validPastEstimates(h: unknown): h is PastEstimate[] {
  return Array.isArray(h) && h.length <= PAST_ESTIMATES_MAX && h.every((e: PastEstimate) => !!e && typeof e === 'object'
    && typeof e.from === 'string' && DATE_RE.test(e.from) && typeof e.to === 'string' && DATE_RE.test(e.to) && e.from <= e.to
    && isMoney(e.amount) && e.amount > 0 && FREQS.has(e.frequency))
}

/** The shape a past estimate is stored in: no fields beyond the four, so a synced or restored row can't carry extras. */
export const cleanPastEstimates = (h: PastEstimate[]): PastEstimate[] => h.map(({ from, to, amount, frequency }) => ({ from, to, amount, frequency }))

export function validCategory(r: unknown): r is Category {
  const x = r as Category
  return !!x && typeof x.name === 'string' && x.name.length > 0 && typeof x.color === 'string'
    && (x.parentId === null || Number.isInteger(x.parentId))
    && (x.estimate === undefined || isMoney(x.estimate))
    && (x.frequency === undefined || FREQS.has(x.frequency))
    && (x.estimateHistory === undefined || validPastEstimates(x.estimateHistory))
    && (x.openingBalance === undefined) === (x.balanceAsOf === undefined)
    && (x.openingBalance === undefined || (isMoney(x.openingBalance) && x.openingBalance >= 0))
    && (x.balanceAsOf === undefined || (typeof x.balanceAsOf === 'string' && DATE_RE.test(x.balanceAsOf)))
    && (x.balanceSetAt === undefined || (x.openingBalance !== undefined && Number.isInteger(x.balanceSetAt) && x.balanceSetAt >= 0))
    && (x.seedKey === undefined || isSeedKey(x.seedKey))
    && (x.order === undefined || Number.isInteger(x.order))
    && (x.dueDate === undefined || (typeof x.dueDate === 'string' && DATE_RE.test(x.dueDate)))
    && (x.dueWeekday === undefined || (Number.isInteger(x.dueWeekday) && x.dueWeekday >= 0 && x.dueWeekday <= 6))
    && [x.dueDay, x.dueDay2].every(d => d === undefined || d === 'last' || (Number.isInteger(d) && (d as number) >= 1 && (d as number) <= 27))
    && ['autopay', 'selected', 'computed', 'rollup', 'removed', 'pinned'].every(k => x[k as keyof Category] === undefined || typeof x[k as keyof Category] === 'boolean')
}

/** Deepest level the app supports: category › subcategory › item (deep nesting: v0.6). */
const MAX_DEPTH = 2

/**
 * Rows whose parent chain loops or runs deeper than MAX_DEPTH (security-v0.3
 * 3.1). Walks iteratively, so a hostile chain can't exhaust the stack. A
 * missing parent is treated as top level.
 */
export function badTreeRows(cats: Category[]): Set<number> {
  const byId = new Map(cats.map(c => [c.id, c]))
  const bad = new Set<number>()
  for (const c of cats) {
    let p = c.parentId, depth = 0
    const seen = new Set([c.id])
    while (p != null && byId.has(p)) {
      if (seen.has(p) || ++depth > MAX_DEPTH) { bad.add(c.id!); break }
      seen.add(p)
      p = byId.get(p)!.parentId
    }
  }
  return bad
}

/** Rows that failed a shape check on the last read; the app tells the user. */
export const skipped = { items: 0, categories: 0 }

export const budgetItemRepo = {
  async add(item: Omit<BudgetItem, 'id' | 'createdAt' | 'updatedAt'>) {
    const now = Date.now()
    return db.budgetItems.add({ ...item, createdAt: now, updatedAt: now })
  },
  async list() {
    const rows = await db.budgetItems.toArray()
    const ok = rows.filter(validItem)
    skipped.items = rows.length - ok.length
    return ok
  },
  async update(id: number, patch: Partial<BudgetItem>) {
    return db.budgetItems.update(id, { ...patch, updatedAt: Date.now() })
  },
  async remove(id: number) { return db.budgetItems.delete(id) },
  /**
   * Replace a purchase with a new record (Day Edit dialog, 0009 §4): the old one is removed and the new one added, all or nothing.
   * The new record keeps the old one's time and import mark (D003).
   */
  async replace(oldId: number, item: Omit<BudgetItem, 'id' | 'createdAt' | 'updatedAt'>) {
    return db.transaction('rw', db.budgetItems, async () => {
      const old = await db.budgetItems.get(oldId)
      await db.budgetItems.delete(oldId)
      return db.budgetItems.add({ ...item, ...keptFrom(old, item.date, Date.now()) })
    })
  },
}

/**
 * What an edited purchase keeps from the record it replaces (D003): its time (`createdAt`, which the Day table
 * shows and sorts by), and its import mark (`undated`) unless the date changed, since then the date is the user's.
 */
function keptFrom(old: BudgetItem | undefined, date: string, now: number): Pick<BudgetItem, 'createdAt' | 'updatedAt'> & { undated?: true } {
  return { createdAt: old?.createdAt ?? now, updatedAt: now, ...(old?.undated && old.date === date ? { undated: true as const } : {}) }
}

/**
 * Charity rule (0009 §6): Charity takes purchases itself until a child other than
 * Miscellaneous is selected; then it is a roll-up for good (`rollup`) and its
 * purchases move to Charity › Miscellaneous, now and whenever any reappear.
 * Safe to run after any change. Returns how many purchases moved.
 * Run inside a transaction that includes categories and budgetItems.
 */
async function settleCharity(): Promise<number> {
  const cats = await db.categories.toArray()
  const expenses = cats.find(c => c.parentId == null && c.name === 'Expenses')
  const charity = expenses && cats.find(c => c.parentId === expenses.id && c.name === 'Charity')
  if (!charity) return 0
  const kids = cats.filter(c => c.parentId === charity.id)
  if (!charity.rollup) {
    if (!kids.some(c => c.selected && c.name !== 'Miscellaneous')) return 0
    await db.categories.update(charity.id!, { rollup: true })
  }
  const own = db.budgetItems.where('categoryId').equals(charity.id!)
  const count = await own.count()
  if (!count) return 0
  let misc = kids.find(c => c.name === 'Miscellaneous')?.id
  if (misc == null) {
    const order = kids.reduce((m, c) => Math.max(m, (c.order ?? -1) + 1), 0)
    misc = await db.categories.add({ name: 'Miscellaneous', color: kids[0]?.color ?? charity.color, parentId: charity.id!, order })
  }
  await own.modify({ categoryId: misc })
  return count
}

export const categoryRepo = {
  /**
   * Add a row at the end of its siblings. When it is the first item of a
   * subcategory that holds a manual estimate, that estimate (with recurrence
   * and autopay) moves to a Miscellaneous item (0007 §2.1); the result names
   * the subcategory so the UI can say so.
   */
  async add(cat: Omit<Category, 'id' | 'order'>): Promise<{ id: number; movedFrom?: string }> {
    return db.transaction('rw', db.categories, async () => {
      const siblings = cat.parentId == null
        ? await db.categories.filter(c => c.parentId == null).toArray()
        : await db.categories.where('parentId').equals(cat.parentId).toArray()
      const order = siblings.reduce((m, c) => Math.max(m, (c.order ?? -1) + 1), 0)
      const name = cleanName(cat.name)
      const parent = cat.parentId == null ? undefined : await db.categories.get(cat.parentId)
      const moves = !!parent && (parent.parentId != null || !parent.computed) && siblings.length === 0 && holdsEstimate(parent)
      if (!moves) return { id: await db.categories.add({ ...cat, name, order }) }
      const held = { estimate: parent.estimate, frequency: parent.frequency, estimateHistory: parent.estimateHistory, autopay: parent.autopay, selected: parent.selected || undefined }
      await db.categories.update(parent.id!, { estimate: undefined, frequency: undefined, estimateHistory: undefined, autopay: undefined })
      if (name === 'Miscellaneous') return { id: await db.categories.add({ ...cat, ...held, name, order }), movedFrom: parent.name }
      await db.categories.add({ name: 'Miscellaneous', color: cat.color, parentId: parent.id!, order, ...held })
      return { id: await db.categories.add({ ...cat, name, order: order + 1 }), movedFrom: parent.name }
    })
  },
  async list() {
    const rows = await db.categories.toArray()
    const shaped = rows.filter(validCategory)
    const bad = badTreeRows(shaped)
    const ok = shaped.filter(c => !bad.has(c.id!))
    skipped.categories = rows.length - ok.length
    return ok
  },
  async update(id: number, patch: Partial<Category>) {
    return db.categories.update(id, patch.name === undefined ? patch : { ...patch, name: cleanName(patch.name) })
  },
  /**
   * Rename a subcategory or item, and optionally move it under another parent of the
   * same level (0009 §4). Checked inside the transaction, since the dialog can stay open
   * while another tab changes the tree (security-v0.4 3.1): the row must still exist and
   * have a parent, and no sibling at the destination may have the name. `recolor` sets
   * the colors of the moved rows. Moving runs the Charity rule; returns purchases moved.
   */
  async rename(id: number, name: string, move?: { parentId: number; recolor: { id: number; color: string }[] }): Promise<number> {
    return db.transaction('rw', db.categories, db.budgetItems, async () => {
      const c = await db.categories.get(id)
      if (!c) throw new RowInUseError('it no longer exists.')
      if (c.parentId == null) throw new RowInUseError('top-level rows can’t be renamed.')
      const target = move && move.parentId !== c.parentId ? await db.categories.get(move.parentId) : undefined
      if (move && move.parentId !== c.parentId && !target) throw new RowInUseError('the category it was moving to no longer exists.')
      const parentId = target ? target.id! : c.parentId
      const parent = target ?? await db.categories.get(c.parentId)
      const sibs = await db.categories.where('parentId').equals(parentId).toArray()
      if (sibs.some(s => s.id !== id && !s.removed && slug(s.name) === slug(name))) throw new NameTakenError(`“${cleanName(name)}” already exists in ${parent?.name ?? 'this category'}`)
      await absorbRemoved(id, sibs, name, parent?.name ?? 'this category')
      if (!target) { await db.categories.update(id, { name: cleanName(name) }); return 0 }
      // The destination must hold items already, or be empty of purchases and estimate, so nothing is stranded.
      if (sibs.length === 0 && target.parentId != null && (holdsEstimate(target) || await db.budgetItems.where('categoryId').equals(target.id!).count()))
        throw new RowInUseError(`${target.name} holds its own amounts, so nothing can be moved into it.`)
      const order = sibs.reduce((m, s) => Math.max(m, (s.order ?? -1) + 1), 0)
      await db.categories.update(id, { name: cleanName(name), parentId, order })
      for (const r of move!.recolor) await db.categories.update(r.id, { color: r.color })
      return settleCharity()
    })
  },
  async remove(id: number) { return db.categories.delete(id) },
  /**
   * "Move to" in the highlight dialog (v0.7 step 11): a subcategory or item becomes the last
   * child of a category (it is then a subcategory) or of a subcategory (it is then an item).
   * Its id stays, so its purchases and estimate go with it. Refused, inside the transaction,
   * when: a row with items would go inside a subcategory (too deep), the destination is the row
   * or under it, or a sibling there has the name (NameTakenError). A destination with nothing under it that
   * holds its own estimate or purchases first hands them to a new Miscellaneous row (`movedFrom` names it).
   * `recolor` sets the moved rows' colors. Runs the Charity rule (`charity`: purchases it moved).
   */
  async moveTo(id: number, parentId: number, recolor: { id: number; color: string }[]): Promise<{ charity: number; movedFrom?: string }> {
    return db.transaction('rw', db.categories, db.budgetItems, async () => {
      const c = await db.categories.get(id)
      if (!c || c.parentId == null) throw new RowInUseError('it no longer exists.')
      const target = await db.categories.get(parentId)
      if (!target) throw new RowInUseError('the category it was moving to no longer exists.')
      if (target.id === id || target.parentId === id) throw new RowInUseError('a row can’t go inside itself.')
      if (target.parentId != null) {
        if ((await db.categories.get(target.parentId))?.parentId != null) throw new RowInUseError(`${target.name} is an item, so nothing can go inside it.`)
        if (await db.categories.where('parentId').equals(id).count()) throw new RowInUseError('it has items, so it can’t go inside another subcategory. Move its items out first.')
      }
      const sibs = await db.categories.where('parentId').equals(target.id!).toArray()
      if (sibs.some(s => s.id !== id && !s.removed && slug(s.name) === slug(c.name))) throw new NameTakenError(`“${c.name}” already exists in ${target.name}`)
      await absorbRemoved(id, sibs, c.name, target.name)
      let order = sibs.reduce((m, s) => Math.max(m, (s.order ?? -1) + 1), 0)
      // A destination with no rows under it that holds its own amounts: they move to a new
      // Miscellaneous row under it first, as in Budget setup (0007 §2.1).
      const own = db.budgetItems.where('categoryId').equals(target.id!)
      let movedFrom: string | undefined
      if (sibs.length === 0 && !target.computed && (holdsEstimate(target) || await own.count())) {
        if (slug(c.name) === 'miscellaneous') throw new NameTakenError(`“${c.name}” is the name used for ${target.name}’s own amounts`)
        const held = { estimate: target.estimate, frequency: target.frequency, estimateHistory: target.estimateHistory, autopay: target.autopay, selected: target.selected || undefined }
        await db.categories.update(target.id!, { estimate: undefined, frequency: undefined, estimateHistory: undefined, autopay: undefined })
        const misc = await db.categories.add({ name: 'Miscellaneous', color: recolor[0]?.color ?? c.color, parentId: target.id!, order: order++, ...held })
        await own.modify({ categoryId: misc })
        movedFrom = target.name
      }
      await db.categories.update(id, { parentId: target.id!, order })
      for (const r of recolor) await db.categories.update(r.id, { color: r.color })
      return { charity: await settleCharity(), movedFrom }
    })
  },
  /**
   * Delete a subcategory or item (0007 §9.2, §10). Refused for top-level rows,
   * rows with items, and rows with more than one purchase, checked inside the
   * transaction; a single purchase is deleted with the row.
   */
  async removeEmpty(id: number) {
    await db.transaction('rw', db.categories, db.budgetItems, async () => {
      const c = await db.categories.get(id)
      if (!c || c.parentId == null) throw new RowInUseError('top-level rows can’t be deleted.')
      if (await db.categories.where('parentId').equals(id).count()) throw new RowInUseError('it has items. Delete its items first.')
      const bought = db.budgetItems.where('categoryId').equals(id)
      // A row with a single purchase can go, taking that purchase with it (0007 §10).
      if (await bought.count() > 1) throw new RowInUseError('it has more than one purchase. Delete them in the Day table first.')
      await bought.delete()
      await db.categories.delete(id)
    })
  },
}

/** Why a row can't be deleted, checked inside the delete transaction (security-v0.3 8.1). */
export class RowInUseError extends Error {}

/** A name already used by a sibling; the message finishes "Invalid: {field} …". */
export class NameTakenError extends Error {}

/**
 * The sibling that already uses `name` when it was deleted in Budget setup (0019 §5, X1): the caller brings it back,
 * with its past purchases, instead of making a second row. A live sibling with the name is refused.
 */
async function removedSibling(parentId: number, name: string, where: string): Promise<Category | undefined> {
  const same = (await db.categories.where('parentId').equals(parentId).toArray()).find(c => slug(c.name) === slug(name))
  if (same && !same.removed) throw new NameTakenError(`“${cleanName(name)}” already exists in ${where}`)
  return same
}

/**
 * Row `id` is taking `name` (a rename or a move) and a sibling deleted in Budget setup has it (D010): the deleted
 * row's purchases join row `id` and the deleted row goes, so the name is used once. Refused when the deleted row
 * has rows under it, or when it has purchases and row `id` has rows under it (a purchase can't sit on a total row).
 */
async function absorbRemoved(id: number, sibs: Category[], name: string, where: string) {
  const gone = sibs.find(s => s.id !== id && s.removed && slug(s.name) === slug(name))
  if (!gone) return
  const bought = db.budgetItems.where('categoryId').equals(gone.id!)
  const held = await bought.count()
  if (await db.categories.where('parentId').equals(gone.id!).count() || (held && await db.categories.where('parentId').equals(id).count()))
    throw new NameTakenError(`“${cleanName(name)}” is a deleted row in ${where} that still holds purchases. Bring it back from Add purchase first`)
  await bought.modify({ categoryId: id })
  await db.categories.delete(gone.id!)
}

/** A new subcategory under a top-level row, or the deleted one of that name brought back. Returns its id. */
async function addSubcategory(p: { newSub: string; root: { id: number; name: string }; color: string }, selected: boolean): Promise<number> {
  const back = await removedSibling(p.root.id, p.newSub, p.root.name)
  if (!back) return (await categoryRepo.add({ name: p.newSub, parentId: p.root.id, color: p.color, selected: selected || undefined })).id
  await db.categories.update(back.id!, { removed: undefined, selected: selected || undefined })
  return back.id!
}

/** Where a new item goes: under an existing row, or under a new subcategory of a top-level row (0007 §4.2). */
export type ItemParent = { id: number; name: string } | { newSub: string; root: { id: number; name: string }; color: string }

/**
 * The new-item flow's writes (0007 §4.2): the optional new subcategory, then the item. Run inside a
 * transaction over categories. A new item under Charity always counts as selected, so Charity stops
 * taking purchases (0009 §6). Returns the item's id and, when its parent's own estimate moved to
 * Miscellaneous (§2.1), that parent's name.
 */
async function createItem(o: { name: string; parent: ItemParent; color: string; selected: boolean }): Promise<{ id: number; movedFrom?: string }> {
  let parent: { id: number; name: string }
  if ('newSub' in o.parent) {
    parent = { id: await addSubcategory(o.parent, o.selected), name: cleanName(o.parent.newSub) }
  } else {
    parent = o.parent
  }
  const selected = o.selected || parent.name === 'Charity' || undefined
  const back = await removedSibling(parent.id, o.name, parent.name)
  if (!back) return categoryRepo.add({ name: o.name, parentId: parent.id, color: o.color, selected })
  await db.categories.update(back.id!, { removed: undefined, selected })
  return { id: back.id! }
}

/**
 * Add form new-item flow (0007 §4.2), all-or-nothing: an optional new
 * subcategory, the new item, and its first amount. `selected` is the
 * "Save for future" choice. Returns the subcategory name when its estimate moved
 * to Miscellaneous (§2.1).
 */
export async function addNewItem(o: {
  name: string
  parent: ItemParent
  color: string
  selected: boolean
  amount: number
  date: string
  description?: string
  /** Uid of the Savings item the purchase is paid from (0022). */
  paidFrom?: string
  /** A purchase this one replaces (Day Edit dialog): deleted in the same transaction. */
  replaceId?: number
}): Promise<{ movedFrom?: string; charityMoved: number }> {
  return db.transaction('rw', db.categories, db.budgetItems, async () => {
    const old = o.replaceId != null ? await db.budgetItems.get(o.replaceId) : undefined
    if (o.replaceId != null) await db.budgetItems.delete(o.replaceId)
    const r = await createItem(o)
    await db.budgetItems.add({ categoryId: r.id, amount: o.amount, date: o.date, description: o.description, ...(o.paidFrom ? { paidFrom: o.paidFrom } : {}), ...keptFrom(old, o.date, Date.now()) })
    const charityMoved = await settleCharity()
    return { movedFrom: r.movedFrom, charityMoved }
  })
}

/** What the Update window in Week and Month asks for (0019 §4); every part is optional. */
export interface RowUpdate {
  rowId: number
  /** The period shown: only the records dated in it move, unless `all`. */
  range: { from: string; to: string }
  all: boolean
  /** Move to: the whole row goes under another parent (see `categoryRepo.moveTo`). */
  moveTo?: { parentId: number; recolor: { id: number; color: string }[] }
  /** Item Search: the records go to an existing row or to a new item; the row itself (or nothing) moves nothing. */
  item?: { kind: 'existing'; id: number } | { kind: 'new'; name: string; parent: ItemParent; color: string; selected: boolean }
  /** An amount added to the item the records end up on (it adds or subtracts; it never replaces). */
  amount?: { value: number; date: string; paidFrom?: string }
}

/**
 * Update in Week and Month (0019 §4), all-or-nothing. Move to first, then Item Search:
 * - an existing item takes the records (those in the period, or all of them when `all`);
 * - a new item with `all` and a row that can be renamed renames the row in place (its id, estimate and
 *   records stay, so nothing is left behind); otherwise the new item takes the records;
 * then the amount is added as a new purchase on the item. Records outside the period never change unless `all`.
 */
export async function updateRow(o: RowUpdate): Promise<{ moved: number; renamedTo?: string; created?: string; charity: number; movedFrom?: string }> {
  if (o.amount && (!isMoney(o.amount.value) || !DATE_RE.test(o.amount.date))) throw new RowInUseError('the amount or date isn’t valid.')
  return db.transaction('rw', db.categories, db.budgetItems, async () => {
    if (!(await db.categories.get(o.rowId))) throw new RowInUseError('it no longer exists.')
    let charity = 0, movedFrom: string | undefined, renamedTo: string | undefined, created: string | undefined
    if (o.moveTo) {
      const r = await categoryRepo.moveTo(o.rowId, o.moveTo.parentId, o.moveTo.recolor)
      charity += r.charity; movedFrom = r.movedFrom
    }
    const row = (await db.categories.get(o.rowId))!
    let targetId = o.rowId
    if (o.item?.kind === 'existing' && o.item.id !== o.rowId) {
      if (!(await db.categories.get(o.item.id))) throw new RowInUseError('the item it was moving to no longer exists.')
      targetId = o.item.id
    } else if (o.item?.kind === 'new') {
      const item = o.item
      if (o.all && row.parentId != null) {
        const parentId = 'newSub' in item.parent ? await addSubcategory(item.parent, item.selected) : item.parent.id
        charity += await categoryRepo.rename(o.rowId, item.name, parentId !== row.parentId ? { parentId, recolor: [{ id: o.rowId, color: item.color }] } : undefined)
        if (item.selected) await db.categories.update(o.rowId, { selected: true })
        renamedTo = cleanName(item.name)
      } else {
        const r = await createItem(item)
        targetId = r.id; created = cleanName(item.name); movedFrom ??= r.movedFrom
      }
    }
    let moved = 0
    if (targetId !== o.rowId) {
      const own = db.budgetItems.where('categoryId').equals(o.rowId)
      moved = await (o.all ? own : own.filter(i => i.date >= o.range.from && i.date <= o.range.to)).modify({ categoryId: targetId })
    }
    if (o.amount && o.amount.value !== 0) {
      const now = Date.now()
      await db.budgetItems.add({ categoryId: targetId, amount: o.amount.value, date: o.amount.date, ...(o.amount.paidFrom ? { paidFrom: o.amount.paidFrom } : {}), createdAt: now, updatedAt: now })
    }
    charity += await settleCharity()
    return { moved, renamedTo, created, charity, movedFrom }
  })
}

/**
 * Misc. Breakdown "Save for future" (0019 §8): the item keeps its own Annual row however few months it was bought in,
 * and stays in the item lists. Nothing moves; the purchases stay on the item.
 */
export async function pinItem(id: number): Promise<void> {
  const n = await db.categories.update(id, { pinned: true, selected: true })
  if (!n) throw new RowInUseError('that item no longer exists.')
}

/**
 * The Balances dialog's Save (0022 §8): each changed balance replaces its account's starting balance and date, all or nothing.
 * Written straight to the database, also when the dialog was opened from Budget setup. `setAt` is the moment Save was pressed; it is stored with them as `balanceSetAt`.
 */
export async function saveBalances(list: { id: number; balance: number; asOf: string }[], setAt = Date.now()): Promise<void> {
  if (!Number.isInteger(setAt) || setAt < 0 || list.some(b => !isMoney(b.balance) || b.balance < 0 || !DATE_RE.test(b.asOf))) throw new RowInUseError('the amount or date isn’t valid.')
  await db.transaction('rw', db.categories, async () => {
    for (const b of list) if (!(await db.categories.update(b.id, { openingBalance: b.balance, balanceAsOf: b.asOf, balanceSetAt: setAt }))) throw new RowInUseError('it no longer exists.')
  })
}

export const settingsRepo = {
  async get(): Promise<Settings> {
    const s = await db.settings.toCollection().first()
    if (s) return cleanSettings(s)
    // Concurrent first loads (StrictMode, Budget setup) all land here; write
    // transactions on the table run one at a time, so re-check before adding (D002).
    return db.transaction('rw', db.settings, async () => {
      const again = await db.settings.toCollection().first()
      if (again) return cleanSettings(again)
      const created = cleanSettings({})
      delete created.id
      const id = await db.settings.add(created)
      return { ...created, id }
    })
  },
  async update(patch: Partial<Settings>) {
    const s = await this.get()
    if (s.id != null) await db.settings.update(s.id, patch)
  },
}

/**
 * Budget setup save (0007 §5.5): the edited category list and settings in one
 * transaction (security-v0.2 8.3). Rows with negative ids are new; they are
 * added parents-first and their temporary ids are swapped for real ones.
 */
/** Returns how many Charity purchases moved to Miscellaneous (0009 §6). */
export async function saveSetup(working: Category[], original: Category[], settings: Partial<Settings>): Promise<number> {
  const before = new Map(original.map(c => [c.id, JSON.stringify(c)]))
  return db.transaction('rw', db.categories, db.budgetItems, db.settings, async () => {
    // Another tab, or a sync, may have changed the tree while the dialog was open (security-v0.5 3.2):
    // refuse to write over a row that changed, or under a parent that is gone.
    const current = new Map((await db.categories.toArray()).map(c => [c.id!, c]))
    for (const c of working) {
      if (c.id! < 0) {
        if (c.parentId != null && c.parentId >= 0 && !current.has(c.parentId)) throw new SetupConflictError()
      } else if (before.get(c.id) !== JSON.stringify(c) && JSON.stringify(current.get(c.id!)) !== before.get(c.id)) throw new SetupConflictError()
    }
    const touched = new Set<number>()
    const real = new Map<number, number>()
    const mapId = (id: number | null) => (id != null && id < 0 ? real.get(id)! : id)
    const fresh = working.filter(c => c.id! < 0)
    while (fresh.length) {
      const i = fresh.findIndex(c => c.parentId == null || c.parentId >= 0 || real.has(c.parentId))
      if (i < 0) throw new Error('New row has no parent')
      const [c] = fresh.splice(i, 1)
      const { id, ...row } = c
      const added = await db.categories.add({ ...row, name: cleanName(row.name), parentId: mapId(row.parentId) })
      real.set(id!, added)
      touched.add(added)
    }
    for (const c of working) {
      if (c.id! < 0 || before.get(c.id) === JSON.stringify(c)) continue
      await db.categories.put({ ...c, name: cleanName(c.name), parentId: mapId(c.parentId) })
      touched.add(c.id!)
    }
    // Sibling names stay unique: checked here, where it holds for the data as it is now.
    const all = await db.categories.toArray()
    const key = (c: Category) => `${c.parentId ?? ''}|${slug(c.name)}`
    const count = new Map<string, number>()
    for (const c of all) count.set(key(c), (count.get(key(c)) ?? 0) + 1)
    if (all.some(c => touched.has(c.id!) && count.get(key(c))! > 1)) throw new SetupConflictError()
    const moved = await settleCharity()
    await settingsRepo.update(settings)
    return moved
  })
}

/** Budget setup or the wizard could not save because the budget changed while it was open (another tab or a sync). Nothing was written. */
export class SetupConflictError extends Error {}
export const SETUP_CONFLICT_TEXT = 'Error: The budget changed in another tab or on another device while this was open, so nothing was saved. Close this and open it again.'

// ---------- backup (security-v0.2 6.2) ----------

export const BACKUP_FORMAT = 'simple-budget-backup'
export const BACKUP_MAX_BYTES = 5 * 1024 * 1024

export interface Backup {
  format: typeof BACKUP_FORMAT
  version: 1
  exportedAt: string
  categories: Category[]
  budgetItems: BudgetItem[]
  settings: Settings[]
}

export async function exportBackup(): Promise<Backup> {
  return db.transaction('r', db.categories, db.budgetItems, db.settings, async () => ({
    format: BACKUP_FORMAT,
    version: 1,
    exportedAt: new Date().toISOString(),
    categories: await db.categories.toArray(),
    budgetItems: await db.budgetItems.toArray(),
    settings: await db.settings.toArray(),
  }))
}

/** Why a backup file was rejected; completes the sentence "Invalid: Backup file …". */
export class BackupError extends Error {}

/** Check a parsed backup file fully before anything is written. */
export function checkBackup(data: unknown): Backup {
  const b = data as Backup
  if (!b || b.format !== BACKUP_FORMAT || b.version !== 1) throw new BackupError('is not a Simple Budget backup. Choose the .json file you exported.')
  if (!Array.isArray(b.categories) || !Array.isArray(b.budgetItems) || !Array.isArray(b.settings)) throw new BackupError('is incomplete. Export a new backup and try again.')
  // Backups made before Dexie v8 store frequency 'year'; map it to 'annual'.
  for (const c of b.categories as { frequency?: string }[]) if (c?.frequency === 'year') c.frequency = 'annual'
  if (!b.categories.every(c => validCategory(c) && Number.isInteger(c.id))) throw new BackupError('has a damaged category list. Export a new backup and try again.')
  const ids = new Set(b.categories.map(c => c.id))
  if (ids.size !== b.categories.length) throw new BackupError('has a damaged category list. Export a new backup and try again.')
  if (!b.budgetItems.every(i => validItem(i) && ids.has(i.categoryId))) throw new BackupError('has damaged amounts. Export a new backup and try again.')
  // Backups made before the v7 structure (no stored order) get the same upgrade the database got.
  const cats = b.categories.some(c => c.order === undefined) ? toV7Structure(b.categories) : b.categories
  if (badTreeRows(cats).size) throw new BackupError('has categories nested in a loop or more than three levels deep. Export a new backup and try again.')
  // A record id becomes a row id in the sync sheet, so only well-formed, unique ones are kept; any other row gets a fresh id.
  const seenUids = new Set<string>()
  const goodUid = (uid: unknown): uid is string => {
    if (typeof uid !== 'string' || !UID_RE.test(uid) || seenUids.has(uid)) return false
    seenUids.add(uid)
    return true
  }
  const withUid = <T extends { uid?: string }>(r: T): T => { const { uid, ...rest } = r; return (goodUid(uid) ? { ...rest, uid } : rest) as T }
  const categories = cats.map(c => withUid({ ...c, name: cleanName(c.name), ...(c.estimateHistory ? { estimateHistory: cleanPastEstimates(c.estimateHistory) } : {}) }))
  // A Paid from or a draw order that names something other than a Savings item of this backup is dropped (0022 §3).
  const savings = savingsItemUids(categories)
  return {
    ...b,
    // Descriptions get the same cleaning as names (control and format characters out), as when they are typed or imported.
    budgetItems: b.budgetItems.map(({ id, uid, categoryId, amount, date, description, undated, paidFrom, createdAt, updatedAt }) => ({ id, ...(goodUid(uid) ? { uid } : {}), categoryId, amount, date, ...(description && cleanDescription(description) ? { description: cleanDescription(description) } : {}), ...(undated ? { undated } : {}), ...(paidFrom && savings.has(paidFrom) ? { paidFrom } : {}), createdAt, updatedAt })),
    categories,
    settings: b.settings.slice(0, 1).map(s => { const c = cleanSettings({ ...s, rewardsEnabled: !!s.rewardsEnabled }); return { ...c, drawOrder: keepKnownUids(c.drawOrder, savings) } }),
  }
}

export const isBackupFile = (file: File) => /\.json$/i.test(file.name)

/** Read and check a chosen `.json` file (`isBackupFile`); nothing is written. Any failure is a BackupError. */
export async function readBackupFile(file: File): Promise<Backup> {
  if (file.size > BACKUP_MAX_BYTES) throw new BackupError('is larger than 5 MB, so it isn’t a Simple Budget backup.')
  try {
    return checkBackup(JSON.parse(await file.text()))
  } catch (e) {
    throw e instanceof BackupError ? e : new BackupError('can’t be read. Choose the .json file you exported.')
  }
}

// ---------- spreadsheet import (0013) ----------

/**
 * Write a confirmed import preview, all-or-nothing (0013 §2): new rows parents-first,
 * moves of a row's own amounts to its new Miscellaneous, selections, estimates, then the
 * purchases; then the Charity rule. Every row the preview named is checked again inside
 * the transaction, since another tab may have changed the tree while the preview was open.
 */
export async function applyImport(plan: ImportPlan): Promise<{ purchases: number; categories: number; charityMoved: number; removed: number }> {
  if (plan.unplaced.length) throw new ImportError('File has rows that need a place. Choose where they go in the preview, or skip them.')
  return db.transaction('rw', db.categories, db.budgetItems, async () => {
    const existing = new Map((await db.categories.toArray()).map(c => [c.id!, c]))
    const changed = () => new ImportError('File changed in another tab while the preview was open. Choose the file again.')
    // Sheets set to Overwrite (0017 rule 9): their dates' existing purchases go first, in this transaction.
    let removed = 0
    for (const g of plan.overwrite) {
      if (!DATE_RE.test(g.from) || !DATE_RE.test(g.to) || g.from > g.to) throw new ImportError('File has a date range that isn’t valid.')
      removed += await db.budgetItems.where('date').between(g.from, g.to, true, true).delete()
    }
    const real = new Map<number, number>()
    const idOf = (id: number) => {
      const r = id < 0 ? real.get(id) : existing.has(id) ? id : undefined
      if (r == null) throw changed()
      return r
    }
    for (const c of plan.newCategories) {
      const parentId = c.parentId == null ? null : idOf(c.parentId)
      const name = cleanName(c.name)
      if (!name) throw changed()
      real.set(c.id, await db.categories.add({ name, color: c.color, parentId, order: c.order, selected: true, ...(c.computed ? { computed: true } : {}) }))
    }
    for (const m of plan.moves) {
      const from = existing.get(idOf(m.from))!
      const to = idOf(m.to)
      await db.budgetItems.where('categoryId').equals(from.id!).modify({ categoryId: to })
      const held = { estimate: from.estimate, frequency: from.frequency, estimateHistory: from.estimateHistory, autopay: from.autopay, dueDate: from.dueDate, dueWeekday: from.dueWeekday, dueDay: from.dueDay, dueDay2: from.dueDay2 }
      await db.categories.update(from.id!, { estimate: undefined, frequency: undefined, estimateHistory: undefined, autopay: undefined, dueDate: undefined, dueWeekday: undefined, dueDay: undefined, dueDay2: undefined })
      await db.categories.update(to, held)
    }
    // A row the sheet uses that was deleted in Budget setup comes back with its purchases (0019 §5, X1).
    for (const id of plan.select) await db.categories.update(idOf(id), { selected: true, removed: undefined })
    for (const e of plan.estimates) {
      const id = idOf(e.categoryId)
      if (!isMoney(e.estimate) || e.estimate <= 0) throw new ImportError('File has an estimate that isn’t a valid amount.')
      const now = await db.categories.get(id)
      if (now?.estimate == null) await db.categories.update(id, { estimate: e.estimate, frequency: e.frequency })
    }
    // Each sheet's estimate is kept for the sheet's own dates; the row's current estimate stays as it is (0017 rule 13).
    for (const e of plan.pastEstimates) {
      const id = idOf(e.categoryId)
      const past: PastEstimate = { from: e.from, to: e.to, amount: e.estimate, frequency: e.frequency }
      if (!validPastEstimates([past])) throw new ImportError('File has an estimate that isn’t a valid amount or period.')
      const kept = ((await db.categories.get(id))?.estimateHistory ?? []).filter(x => x.from !== past.from || x.to !== past.to)
      const next = [...kept, past].sort((a, b) => a.from.localeCompare(b.from) || a.to.localeCompare(b.to)).slice(-PAST_ESTIMATES_MAX)
      await db.categories.update(id, { estimateHistory: next })
    }
    const stamp = Date.now()
    const rows: BudgetItem[] = plan.purchases.map((p, i) => {
      const description = p.description ? cleanDescription(p.description) : ''
      if (!isMoney(p.amount) || !DATE_RE.test(p.date)) throw new ImportError('File has an amount or date that isn’t valid.')
      // The sheet's time sets when the purchase shows in the Day table (Q10); others keep the sheet's order.
      const createdAt = p.minutes != null && Number.isInteger(p.minutes) && p.minutes >= 0 && p.minutes < MINUTES_PER_DAY
        ? new Date(`${p.date}T00:00:00`).getTime() + p.minutes * 60_000
        : stamp + i
      return { categoryId: idOf(p.categoryId), amount: p.amount, date: p.date, ...(description ? { description } : {}), ...(p.undated ? { undated: true } : {}), createdAt, updatedAt: stamp }
    })
    await db.budgetItems.bulkAdd(rows)
    const charityMoved = await settleCharity()
    return { purchases: rows.length, categories: plan.newCategories.length, charityMoved, removed }
  })
}

/** Replace all data with a checked backup, all-or-nothing. */
export async function restoreBackup(b: Backup) {
  await db.transaction('rw', db.categories, db.budgetItems, db.settings, async tx => {
    markTx(tx, 'restore')
    await Promise.all([db.categories.clear(), db.budgetItems.clear(), db.settings.clear()])
    await db.categories.bulkAdd(b.categories)
    await db.budgetItems.bulkAdd(b.budgetItems)
    if (b.settings.length) await db.settings.bulkAdd(b.settings)
  })
}
