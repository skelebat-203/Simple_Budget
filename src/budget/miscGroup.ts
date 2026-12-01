// The Annual table's Misc grouping (0017 rule 10 and Q5, 0019 §8). Pure logic; no storage.
import type { BudgetItem } from '../storage/db'
import { byName, flatten, type Cat, type CatNode, type Period } from './tree'

/** An Incidentals item bought in this many of the table's 12 months or fewer is counted in the Misc row (0014 M4: a setting in v0.8 step 8). */
export const MISC_MONTHS = 6
/** Name of the Misc row in the Annual table; the Incidentals › Miscellaneous item is shown under it. */
export const MISC_LABEL = 'Misc'

/** A Misc. Breakdown row: an Incidentals item counted in Misc, or the Miscellaneous item itself (`catchAll`, no Save for future). */
export interface MiscRow { cat: Cat; byMonth: number[]; total: number; /** Months with at least one purchase (0014 M1). */ months: number; catchAll: boolean }

export interface MiscView {
  /** The tree to show: the grouped items are left out, and Miscellaneous is the computed Misc row. */
  roots: CatNode[]
  /** The purchases to show: the grouped items' purchases are counted under Miscellaneous. */
  items: BudgetItem[]
  /** Breakdown rows in alphabetical order; the catch-all row is last. */
  rows: MiscRow[]
}

const findMisc = (roots: CatNode[]) =>
  flatten(roots).find(n => n.cat.name === 'Miscellaneous' && n.parent?.cat.name === 'Incidentals' && n.parent.parent?.cat.name === 'Expenses' && !n.parent.parent.parent)

/** Copy of the tree without `drop`; `misc` becomes a computed row named `MISC_LABEL` (computed rows take no purchases and have no pencil). */
function copy(nodes: CatNode[], parent: CatNode | null, drop: Set<number>, miscId: number): CatNode[] {
  return nodes.filter(n => !drop.has(n.cat.id)).map(n => {
    const c: CatNode = { ...n, parent, children: [] }
    if (n.cat.id === miscId) c.cat = { ...n.cat, name: MISC_LABEL, computed: true }
    c.children = copy(n.children, c, drop, miscId)
    return c
  })
}

/**
 * Group the Incidentals items bought in `MISC_MONTHS` months or fewer of `columns` (the 12 shown, 0019 §8) into Misc,
 * unless the item was saved for the future (`pinned`). Only items with no items below them are grouped.
 * Totals do not change: every grouped purchase moves to Miscellaneous inside the same Incidentals row.
 * Returns null when there is no Incidentals › Miscellaneous row.
 */
export function groupMisc(roots: CatNode[], items: BudgetItem[], columns: Period[]): MiscView | null {
  const misc = findMisc(roots)
  if (!misc?.parent) return null
  const from = columns[0].from, to = columns[columns.length - 1].to
  const monthOf = (date: string) => columns.findIndex(p => date >= p.from && date <= p.to)
  const byCat = new Map<number, BudgetItem[]>()
  for (const i of items) if (i.date >= from && i.date <= to) byCat.set(i.categoryId, [...(byCat.get(i.categoryId) ?? []), i])
  const rowFor = (cat: Cat, catchAll: boolean): MiscRow | null => {
    const bought = byCat.get(cat.id) ?? []
    if (!bought.length) return null
    const row: MiscRow = { cat, byMonth: columns.map(() => 0), total: 0, months: 0, catchAll }
    const seen = new Set<number>()
    for (const i of bought) { const m = monthOf(i.date); row.byMonth[m] += i.amount; row.total += i.amount; seen.add(m) }
    row.months = seen.size
    return row
  }
  const grouped: MiscRow[] = []
  for (const n of misc.parent.children) {
    if (n === misc || n.children.length || n.cat.pinned) continue
    const row = rowFor(n.cat, false)
    // Months, not purchases (0014 M1).
    if (row && row.months <= MISC_MONTHS) grouped.push(row)
  }
  grouped.sort((a, b) => byName.compare(a.cat.name, b.cat.name) || a.cat.id - b.cat.id)
  const catchAll = rowFor(misc.cat, true)
  const ids = new Set(grouped.map(r => r.cat.id))
  return {
    roots: copy(roots, null, ids, misc.cat.id),
    items: items.map(i => (ids.has(i.categoryId) ? { ...i, categoryId: misc.cat.id } : i)),
    rows: catchAll ? [...grouped, catchAll] : grouped,
  }
}
