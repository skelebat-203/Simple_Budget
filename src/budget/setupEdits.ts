// Budget setup edits on a working copy of the categories (0007 §5). Nothing is
// stored until Save; Cancel drops the copy. Unsaved rows get negative ids.
import { buildTree, childColor, flatten, holdsEstimate, subtree, type Cat } from './tree'
import { slug } from './validate'

let nextTempId = -1
const nodeOf = (cats: Cat[], id: number) => flatten(buildTree(cats)).find(n => n.cat.id === id)!

/** Sibling rows of `parentId` in display order. */
const siblingsOf = (cats: Cat[], parentId: number | null) => {
  const roots = buildTree(cats)
  return parentId == null ? roots : flatten(roots).find(n => n.cat.id === parentId)?.children ?? []
}

export const patch = (cats: Cat[], id: number, p: Partial<Cat>) => cats.map(c => (c.id === id ? { ...c, ...p } : c))

/** A subcategory's checkbox selects or clears all of its items; estimates are never touched (§5.2). */
export function setSelected(cats: Cat[], id: number, selected: boolean) {
  const ids = new Set(subtree(nodeOf(cats, id)).map(n => n.cat.id))
  return cats.map(c => (ids.has(c.id) ? { ...c, selected } : c))
}

/**
 * Delete items (0019 §5): the marked rows and everything under them (X2) are hidden, not deleted, so their purchases stay.
 * Top-level rows are never removed; the rows keep their `selected` mark, so bringing one back restores it.
 */
export function setRemoved(cats: Cat[], marked: Set<number>) {
  const ids = new Set<number>()
  for (const n of flatten(buildTree(cats))) if (n.parent && marked.has(n.cat.id)) subtree(n).forEach(x => ids.add(x.cat.id))
  return cats.map(c => (ids.has(c.id) ? { ...c, removed: true } : c))
}

/** The row under `parentId` that Delete items removed and that uses this name; typing the name again brings it back (X1). */
export const removedNamed = (cats: Cat[], parentId: number | null, name: string) =>
  siblingsOf(cats, parentId).find(n => n.cat.removed && slug(n.cat.name) === slug(name))?.cat

/** True when a sibling of `parentId` already uses this name (compared as an id slug, 0007 §8.2). */
export const nameTaken = (cats: Cat[], parentId: number | null, name: string, exceptId?: number) =>
  siblingsOf(cats, parentId).some(n => n.cat.id !== exceptId && slug(n.cat.name) === slug(name))

/**
 * Put `child` (already in `cats`, or new) as the last row under `parentId`.
 * If it's the parent's first item and the parent holds a manual estimate,
 * that estimate (with recurrence and autopay) moves to a Miscellaneous item
 * (0007 §2.1). Returns the parent's name when that happened.
 */
function attach(cats: Cat[], child: Cat, parentId: number): { cats: Cat[]; movedFrom?: string } {
  const parent = nodeOf(cats, parentId)
  const others = parent.children.filter(c => c.cat.id !== child.id)
  let order = others.length
  let rest = cats.filter(c => c.id !== child.id)
  let movedFrom: string | undefined
  // Subcategories, and top-level rows that hold their own estimate (Taxes).
  if ((parent.parent || !parent.cat.computed) && others.length === 0 && holdsEstimate(parent.cat)) {
    const p = parent.cat
    const held = { estimate: p.estimate, frequency: p.frequency, estimateHistory: p.estimateHistory, autopay: p.autopay, selected: p.selected }
    rest = patch(rest, p.id, { estimate: undefined, frequency: undefined, estimateHistory: undefined, autopay: undefined })
    movedFrom = p.name
    if (child.name === 'Miscellaneous') child = { ...child, ...held }
    else {
      rest = [...rest, { id: nextTempId--, name: 'Miscellaneous', color: childColor(parent), parentId: p.id, order: order++, ...held }]
    }
  }
  return { cats: [...rest, { ...child, parentId, order, color: childColor(parent) }], movedFrom }
}

export function create(cats: Cat[], name: string, parentId: number) {
  return attach(cats, { id: nextTempId--, name, color: '', parentId, selected: true }, parentId)
}
