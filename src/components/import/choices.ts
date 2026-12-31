// "Goes to" and Category choices of the import review (0017 rule 6, prototype 0018) and how they map to the plan's TargetChoice.
import { buildTree, flatten, liveCats, type CatNode } from '../../budget/tree'
import type { Category } from '../../storage/db'
import { t } from '../../i18n'
import { nameLabel } from '../../i18n/names'
import type { ComboGroup, ComboOption } from '../ui'
import type { AddChoice, TargetChoice } from '../../import'

/** The three top-level rows the lists are grouped under; each is itself a choice (0017 rule 6). */
export const ROOTS = ['Income', 'Savings', 'Expenses'] as const
export const SKIP = 'skip'
export const SKIP_LABEL = t('skip_row')
/** The "Add … as a new row" option of the Goes to list. */
export const ADD = 'add'

/**
 * Option values: 'skip'; `c:{id}` (an existing row that takes amounts); `h:{id}` (a new row named after the item,
 * directly under Income, Savings or Expenses); `a:{json}` (a row typed in this review, an AddChoice).
 * Category values: `h:{id}` (directly under the top-level row), `k:{id}` (an existing category), `n:{json}` (a typed category).
 */
export function toChoice(value: string, itemName: string): TargetChoice | undefined {
  if (value === SKIP) return SKIP
  const id = Number(value.slice(2))
  if (value.startsWith('c:')) return { categoryId: id }
  if (value.startsWith('h:')) return { add: itemName, parentId: id }
  if (value.startsWith('a:')) return JSON.parse(value.slice(2)) as AddChoice
  return undefined
}

export function choiceValue(c: TargetChoice | undefined): string {
  if (!c || c === 'auto' || c === 'misc') return ''
  if (c === SKIP) return SKIP
  if ('categoryId' in c) return `c:${c.categoryId}`
  if ('add' in c) return `a:${JSON.stringify({ add: c.add, parentId: c.parentId, ...(c.category ? { category: c.category } : {}) })}`
  return ''
}

const pathOf = (n: CatNode): string => (n.parent ? `${pathOf(n.parent)} › ${nameLabel(n.cat.name)}` : nameLabel(n.cat.name))

/** The review's view of the tree: top-level rows by id and paths for labels. */
export interface Places {
  roots: CatNode[]
  nodes: Map<number, CatNode>
}

export function places(categories: Category[]): Places {
  // Rows deleted in Budget setup are not offered (0019 §5); a sheet row that matches one by name brings it back.
  const roots = buildTree(liveCats(categories))
  return { roots, nodes: new Map(flatten(roots).map(n => [n.cat.id, n])) }
}

/** Where a choice puts the amounts, as a path ("Expenses › Pets › Vet bills"); '' when unknown. */
export function choicePath(p: Places, c: TargetChoice | undefined): string {
  if (c === SKIP) return SKIP_LABEL
  if (!c || typeof c === 'string') return ''
  if ('categoryId' in c) { const n = p.nodes.get(c.categoryId); return n ? pathOf(n) : '' }
  if ('add' in c) { const n = p.nodes.get(c.parentId); return n ? [pathOf(n), c.category, c.add].filter(Boolean).join(' › ') : '' }
  return ''
}

/** Rows typed in this review, once each, so every list offers them (0017 rule 6). */
export function addedRows(choices: (TargetChoice | undefined)[]): AddChoice[] {
  const out = new Map<string, AddChoice>()
  for (const c of choices) if (c && typeof c === 'object' && 'add' in c) out.set(choiceValue(c), c)
  return [...out.values()]
}

const rootsOf = (p: Places) => ROOTS.flatMap(name => p.roots.filter(r => r.cat.parentId == null && r.cat.name === name))
/** A path without its top-level row ("Pets › Vet bills"), for options under that row's heading. */
const under = (path: string) => path.split(' › ').slice(1).join(' › ')

type RootGroup = ComboGroup & { rootName: string }

/** The Goes to list: every row that takes amounts and every typed row, under Income, Savings and Expenses (each a choice), then other top-level rows. */
export function goesToGroups(p: Places, added: AddChoice[]): ComboGroup[] {
  const leaves = [...p.nodes.values()].filter(n => !n.cat.computed && !n.children.length && n.cat.name !== 'Net Income')
  const groups: ComboGroup[] = rootsOf(p).map((r): RootGroup => ({
    key: `root-${r.cat.id}`,
    heading: t('new_under', nameLabel(r.cat.name)),
    rootName: nameLabel(r.cat.name),
    headingClassName: `clr-${r.cat.color}`,
    choice: `h:${r.cat.id}`,
    options: [
      ...leaves.filter(n => n.parent && rootOf(n) === r).map((n): ComboOption => ({ value: `c:${n.cat.id}`, label: under(pathOf(n)), search: [pathOf(n)] })),
      ...added.filter(a => rootOf(p.nodes.get(a.parentId)) === r).map((a): ComboOption => {
        const path = choicePath(p, a)
        return { value: choiceValue(a), label: t('new_suffix', under(path)), search: [path] }
      }),
    ],
  }))
  const others = leaves.filter(n => !n.parent)
  if (others.length) groups.push({ key: 'other', options: others.map(n => ({ value: `c:${n.cat.id}`, label: nameLabel(n.cat.name) })) })
  return groups
}

/** The Category list of a new row: Income, Savings and Expenses (each a choice) and the rows directly under them, plus typed categories. */
export function categoryGroups(p: Places, added: AddChoice[]): ComboGroup[] {
  return rootsOf(p).map(r => ({
    key: `cat-${r.cat.id}`,
    heading: nameLabel(r.cat.name),
    headingClassName: `clr-${r.cat.color}`,
    choice: `h:${r.cat.id}`,
    options: [
      ...r.children.map((n): ComboOption => ({ value: `k:${n.cat.id}`, label: nameLabel(n.cat.name), search: [n.cat.name] })),
      ...[...new Set(added.filter(a => a.parentId === r.cat.id && a.category).map(a => a.category!))]
        .filter(name => !r.children.some(n => [n.cat.name, nameLabel(n.cat.name)].some(x => x.toLowerCase() === name.toLowerCase())))
        .map((name): ComboOption => ({ value: `n:${JSON.stringify({ parentId: r.cat.id, category: name })}`, label: t('new_suffix', name) })),
    ],
  }))
}

/** The AddChoice a Category pick makes for a new row named `name`. */
export function addFromCategory(value: string, name: string): AddChoice | undefined {
  if (value.startsWith('h:') || value.startsWith('k:')) return { add: name, parentId: Number(value.slice(2)) }
  if (value.startsWith('n:')) { const c = JSON.parse(value.slice(2)) as { parentId: number; category: string }; return { add: name, ...c } }
  return undefined
}

/** Income, Savings and Expenses, for the Parent of a typed category. */
export const parentRoots = (p: Places) => rootsOf(p).map(r => ({ id: r.cat.id, name: nameLabel(r.cat.name) }))

function rootOf(n: CatNode | undefined): CatNode | undefined {
  let x = n
  while (x?.parent) x = x.parent
  return x
}

/** Flattened places for a native select: existing rows, new rows directly under a top-level row (named after the item), typed rows, Do not import. */
export function flatPlaces(goesTo: ComboGroup[]): { value: string; label: string }[] {
  return [
    ...goesTo.flatMap(g => [
      ...(g.choice ? [{ value: g.choice, label: t('new_row_under', (g as RootGroup).rootName) }] : []),
      ...g.options.map(o => ({ value: o.value, label: o.search?.[0] ?? o.label })),
    ]),
    { value: SKIP, label: SKIP_LABEL },
  ]
}

