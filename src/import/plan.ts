// Import preview (0013 §4–§9): maps the rows of every budget sheet onto the category tree
// and lists the purchases, new rows and warnings. Pure: nothing is written here; the
// confirmed plan is written by `applyImport` in one transaction.
import type { Category } from '../storage/db'
import { holdsEstimate } from '../budget/tree'
import { cleanDescription, cleanName, dateBounds } from '../budget/validate'
import { ImportError, type Workbook } from './grid'
import { coveredInData, detect, ignoredColumns, sourceRows, type Layout, type SheetKind, type SourceRow } from './sheets'
import { isoOf, nameKey, nameRank, type MonthDay } from './cells'

// ---------- inputs ----------

/** What the plan needs from the database. */
export interface Snapshot {
  categories: Category[]
  /** `amount` is only for the preview's "already has data" totals; the plan itself doesn't use it. */
  purchases: { categoryId: number; date: string; amount?: number }[]
  today: Date
}

/**
 * A row's target as chosen in the preview: the proposal, no import, Miscellaneous, or an existing row.
 * `parentId` is for a row that needs a place (R1): it is matched by name, or created, under that
 * existing row (a top-level row or a subcategory directly under one).
 * `add` is a row typed in the review (0017 rule 6): created under `parentId` (Income, Savings or
 * Expenses, or a subcategory directly under one), or, with `category`, under a new or matched
 * subcategory of that top-level row.
 */
export type TargetChoice = 'auto' | 'skip' | 'misc' | { categoryId: number } | { parentId: number } | AddChoice
export interface AddChoice { add: string; parentId: number; category?: string }

/** Choices made in the preview (0013 §9). Every field is optional; the plan proposes defaults. */
export interface ImportOptions {
  year?: number
  /** Sheet indexes the user unticked. */
  excludedSheets?: number[]
  /** Row key → target, for one sheet's row. Wins over `itemTargets` (0017 rule 5). */
  targets?: Record<string, TargetChoice>
  /** Item key (`PlanItem.key`) → target, for every sheet at once (0017 rule 5). */
  itemTargets?: Record<string, TargetChoice>
  /** Month sheet index → the month (1–12) it covers, when the guess from its headers is wrong (0017 rule 3). */
  sheetMonths?: Record<number, number>
  /** Sheet index → what to do when the app already has purchases in the sheet's dates; default Merge (0017 rule 9). */
  existing?: Record<number, ExistingChoice>
}

/** Purchases the app already has in a sheet's dates: leave the sheet out, remove them first, or add to them (0017 rule 9). */
export type ExistingChoice = 'skip' | 'overwrite' | 'merge'

export interface DateRange { from: string; to: string }

// ---------- outputs ----------

export interface PlanSheet {
  index: number
  name: string
  kind: SheetKind
  included: boolean
  /** Month sheet: its month (1–12), the user's choice or the guess; week and day sheets: the month of their first date. */
  month?: number
  /** Month sheet: the month guessed from its week headers. */
  guessedMonth?: number
  from?: string
  to?: string
  /** Annual sheet: the months it fills, those with no included month sheet (0017 rule 4). */
  fills?: number[]
  /** The app already has purchases in the sheet's dates (0017 rule 9). */
  existing?: { purchases: number; ranges: DateRange[]; choice: ExistingChoice }
}

/** One item of the file, listed once for all sheets (0017 rule 5). */
export interface PlanItem {
  /** The item's names from the top of its sheet, as matching keys ("expenses/incidentals/coffee"). */
  key: string
  name: string
  /** Keys of its rows, in sheet order. */
  rows: string[]
  sheets: number[]
  purchases: number
  total: number
  /** Where its rows go; more than one when sheets differ. */
  paths: string[]
  /** How the first placed row was placed; 'need' while a row still needs a place. */
  how: TargetHow | 'need'
  /** The first placed row matched a row whose name is close, not the same (0017 checks 7b, 10, 11). */
  close?: CloseKind
  needsPlace?: true
}

/** Why a row matched a row with another name: a spelling one or two letters off, or the plural or singular. */
export type CloseKind = 'spelling' | 'plural'

/** Kinds of things to check, grouped in the review (0017 Q8). `loss` kinds lose data and stay in view. */
export type CheckKind = 'newIncidentals' | 'sameName' | 'sheetName' | 'outsideDates' | 'unnamed' | 'badTime' | 'overlap' | 'keepsEstimate' | 'toMisc'
export interface PlanCheck { kind: CheckKind; lines: string[]; loss?: true }
const LOSS_KINDS = new Set<CheckKind>(['outsideDates', 'unnamed'])
const CHECK_ORDER: CheckKind[] = ['outsideDates', 'unnamed', 'newIncidentals', 'sameName', 'sheetName', 'overlap', 'toMisc', 'keepsEstimate', 'badTime']

/** A cell with something in it that is not imported (0017 check 16). */
export interface NotImported { sheet: string; cell: string; reason: 'Error value' | 'Not an amount' }

export type TargetHow = 'match' | 'new' | 'misc' | 'description' | 'chosen'

export interface PlanRow {
  key: string
  sheetIndex: number
  sheet: string
  /** 1-based, as the spreadsheet numbers it. */
  row: number
  name: string
  level: number
  /** total: a row with rows under it (a subcategory); computed: Net Income; item: takes amounts. */
  role: 'total' | 'computed' | 'item'
  target?: { categoryId: number; path: string; how: TargetHow; isNew: boolean; close?: CloseKind }
  /** Why nothing from this row is imported. */
  skipped?: string
  /** A top-level row the app doesn't know: the user chooses where it goes (R1). */
  needsPlace?: true
  purchases: number
  total: number
  estimate?: number
  /** Its item (`PlanItem.key`), for item rows and rows that need a place. */
  item?: string
  warnings: string[]
}

export interface NewCategory { id: number; name: string; parentId: number | null; color: string; computed?: true; order: number }

export interface PlannedPurchase {
  rowKey: string
  categoryId: number
  amount: number
  date: string
  description?: string
  /** The file had no date for it (0013 §5). */
  undated?: true
  /** Day sheet time, minutes after midnight (0013 §5, Q10). */
  minutes?: number
}

export interface ImportPlan {
  format: Workbook['format']
  sheets: PlanSheet[]
  year: number
  defaultYear: number
  /** A sheet without a year (month, week or annual) is included, so the preview asks for one (Q1). */
  needsYear: boolean
  rows: PlanRow[]
  /** Rows to create, parents first; negative ids, which purchases and other new rows refer to. */
  newCategories: NewCategory[]
  purchases: PlannedPurchase[]
  /** Monthly (or weekly) estimate for rows that have none yet (Q3). */
  estimates: { categoryId: number; estimate: number; frequency: 'month' | 'week' }[]
  /** Each sheet's estimates, kept as history for the sheet's own dates; they never change a row's current estimate (0017 rule 13). */
  pastEstimates: { categoryId: number; from: string; to: string; estimate: number; frequency: 'month' | 'week' }[]
  /** Existing rows that become selected because they get amounts or an estimate. */
  select: number[]
  /** Existing rows that gain their first child: their purchases and estimate move to the new Miscellaneous child (0007 §2.1). */
  moves: { from: number; to: number; path: string }[]
  /** Dates whose existing purchases `applyImport` removes first (sheets set to Overwrite, rule 9). */
  overwrite: DateRange[]
  /** Each item once, for the bulk choices (rule 5). */
  items: PlanItem[]
  /** Cells not imported, sorted by sheet, then cell (check 16). */
  notImported: NotImported[]
  /** The things to check, grouped by kind, data-loss kinds first (Q8). */
  checks: PlanCheck[]
  /** Names the clean-up changed (0017 §5), with how many rows each covers; `existing`: it now matches a row the app has. */
  cleaned: { from: string; to: string; rows: number; existing: boolean }[]
  ignoredColumns: { sheet: string; column: string; header: string }[]
  /** Keys of rows that need a place and have none yet (R1); `applyImport` refuses until it is empty. */
  unplaced: string[]
  /** File-level notes, such as unnamed rows with amounts. */
  warnings: string[]
  /** ODS: empty covered cells in the amount area of budget sheets, which may be values lost on save; `cells` is 0 when none. */
  lostValues: { cells: number; sheets: string[] }
  /** `byRoot`: the amounts per top-level row (Income, Taxes, Savings, Expenses), shown apart, never added together (human, 2026-11-29). */
  summary: { purchases: number; total: number; newCategories: number; undated: number; byRoot: { name: string; total: number }[] }
}

// ---------- the planned tree ----------

interface PNode {
  id: number
  name: string
  parentId: number | null
  color: string
  computed: boolean
  children: number[]
  existing: boolean
  /** Existing row that holds purchases or an estimate of its own. */
  holds: boolean
  hasEstimate: boolean
  rollup: boolean
  selected: boolean
  /** Deleted in Budget setup (0019 §5): still matched by name, and brought back when the sheet uses it. */
  removed: boolean
}

/** Top-level rows with their seed colors (0004, 0007 §2). */
const ROOTS: { name: string; color: string; computed?: true }[] = [
  { name: 'Income', color: 'blue', computed: true },
  { name: 'Taxes', color: 'red' },
  { name: 'Net Income', color: 'highlight-blue', computed: true },
  { name: 'Savings', color: 'green', computed: true },
  { name: 'Expenses', color: 'orange', computed: true },
]
const MISC = 'Miscellaneous'
/** Matching keys of the annual sheet's Misc row and its Misc. Breakdown heading ("Misc" is expanded like a typed name). */
const MISC_KEY = nameKey(MISC)
const MISC_BREAKDOWN = nameKey(`${MISC} Breakdown`)

class Tree {
  nodes = new Map<number, PNode>()
  roots: number[] = []
  created: NewCategory[] = []
  private next = -1

  constructor(cats: Category[], purchases: Snapshot['purchases']) {
    const held = new Set(purchases.map(p => p.categoryId))
    const sorted = [...cats].sort((a, b) => (a.order ?? 1e9) - (b.order ?? 1e9) || a.id! - b.id!)
    for (const c of sorted) {
      this.nodes.set(c.id!, {
        id: c.id!, name: c.name, parentId: c.parentId, color: c.color, computed: !!c.computed, children: [], existing: true,
        holds: held.has(c.id!) || holdsEstimate(c), hasEstimate: c.estimate != null, rollup: !!c.rollup, selected: !!c.selected, removed: !!c.removed,
      })
    }
    for (const n of this.nodes.values()) {
      const p = n.parentId == null ? undefined : this.nodes.get(n.parentId)
      if (p) p.children.push(n.id)
      else this.roots.push(n.id)
    }
    if (!cats.length) for (const r of ROOTS) this.add(r.name, null, r.color, r.computed)
  }

  get(id: number) { return this.nodes.get(id)! }
  kids(parentId: number | null) { return (parentId == null ? this.roots : this.get(parentId).children).map(id => this.get(id)) }
  depth(id: number) { let d = 0; for (let n = this.get(id); n.parentId != null; n = this.get(n.parentId)) d++; return d }
  root(id: number) { let n = this.get(id); while (n.parentId != null) n = this.get(n.parentId); return n }
  path(id: number): string { const n = this.get(id); return n.parentId == null ? n.name : `${this.path(n.parentId)} › ${n.name}` }

  /** Child by name, ignoring case, accents, spaces, punctuation and brackets (0017 §5). */
  find(parentId: number | null, name: string): PNode | undefined {
    const kids = this.kids(parentId)
    const k = nameKey(name)
    return kids.find(c => nameKey(c.name) === k)
  }

  /**
   * Child by name, else one whose name is close (0017 checks 7b, 10, 11; human 2026-11-29: the
   * close match is chosen for "Goes to" and the user changes it if it's wrong): the plural or
   * singular, then the one spelling within the allowed distance. Two equally close rows: no guess.
   */
  findClose(parentId: number | null, name: string): { node: PNode; close?: CloseKind } | undefined {
    const exact = this.find(parentId, name)
    if (exact) return { node: exact }
    const k = nameKey(name)
    const kids = this.kids(parentId).map(c => ({ c, k: nameKey(c.name) }))
    const plural = kids.filter(x => isPlural(x.k, k) || isPlural(k, x.k))
    if (plural.length === 1) return { node: plural[0].c, close: 'plural' }
    const max = fuzzyMax(k.length)
    if (!max) return undefined
    const near = kids.map(x => ({ ...x, d: Math.abs(x.k.length - k.length) <= max ? distance(x.k, k) : max + 1 })).filter(x => x.d <= max)
    const best = Math.min(...near.map(x => x.d))
    const top = near.filter(x => x.d === best)
    return top.length === 1 ? { node: top[0].c, close: 'spelling' } : undefined
  }

  add(name: string, parentId: number | null, color?: string, computed?: true): PNode {
    const siblings = this.kids(parentId)
    const n: PNode = {
      id: this.next--, name, parentId, color: color ?? siblings[0]?.color ?? this.childColor(parentId), computed: !!computed,
      children: [], existing: false, holds: false, hasEstimate: false, rollup: false, selected: true, removed: false,
    }
    this.nodes.set(n.id, n)
    if (parentId == null) this.roots.push(n.id)
    else this.get(parentId).children.push(n.id)
    this.created.push({ id: n.id, name, parentId, color: n.color, ...(computed ? { computed } : {}), order: siblings.length })
    return n
  }

  /** The existing child, else the one added earlier (renamed to the better spelling of the two), else a new one. */
  findOrAdd(parentId: number | null, name: string): PNode {
    const found = this.find(parentId, name)
    if (!found) return this.add(name, parentId)
    if (!found.existing && nameRank(name) > nameRank(found.name)) {
      found.name = name
      const made = this.created.find(c => c.id === found.id)
      if (made) made.name = name
    }
    return found
  }

  /** A known top-level row, created with its seed color when missing. */
  rootNamed(name: string): PNode {
    const found = this.find(null, name)
    if (found) return found
    const seed = ROOTS.find(r => r.name === name)
    return this.add(name, null, seed?.color, seed?.computed)
  }

  /** Child color by its top-level row (tree.ts childColor). */
  private childColor(parentId: number | null): string {
    if (parentId == null) return 'orange'
    const root = this.root(parentId).name
    if (root === 'Income') return 'blue'
    if (root === 'Taxes') return 'red'
    if (root === 'Savings') return 'lighter-green'
    return this.get(parentId).parentId == null ? 'lighter-orange' : 'even-lighter-orange'
  }

  isCharity(n: PNode) { return nameKey(n.name) === 'charity' && n.parentId != null && nameKey(this.get(n.parentId).name) === 'expenses' }

  /** Whether purchases can be stored on the row itself (a total can't; Charity while solo, 0009 §6). */
  takes(n: PNode): boolean {
    if (n.computed) return false
    if (!n.children.length) return true
    return this.isCharity(n) && !n.rollup && this.kids(n.id).every(c => c.name === MISC || !c.selected)
  }
}

// ---------- year ----------

/** Year for a month and day in a sheet whose own month is `sheetMonth` (a January sheet may start in December). */
function yearFor(md: MonthDay, sheetMonth: number, year: number) {
  if (sheetMonth === 1 && md.month === 12) return year - 1
  if (sheetMonth === 12 && md.month === 1) return year + 1
  return year
}

/** Most common month among the data columns' first dates. */
function sheetMonthOf(layout: Layout): number {
  const count = new Map<number, number>()
  for (const c of layout.columns) count.set(c.from.month, (count.get(c.from.month) ?? 0) + 1)
  return [...count].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0]?.[0] ?? 1
}

/** Year bounds for the year choice: the app's date limits. */
function yearBounds(today: Date) {
  const b = dateBounds(today)
  return { min: Number(b.min.slice(0, 4)), max: Number(b.max.slice(0, 4)) }
}

// ---------- plan ----------

const SEP = ' — '
const describe = (...parts: (string | undefined)[]) => cleanDescription(parts.filter(Boolean).join(SEP)) || undefined
/** Sheet kinds whose purchases carry dates from the file; the cross-check compares them with every other sheet. */
const DATED_KINDS = new Set<SheetKind>(['day', 'week'])
const DAYS_PER_WEEK = 7

/** The days a purchase stands for: its own date, or the week (month sheet) or month (annual sheet) it was placed in when the file had no date. */
function spanOf(p: PlannedPurchase, kind: SheetKind): [string, string] {
  if (!p.undated) return [p.date, p.date]
  if (kind === 'annual') return [p.date, monthEnd(Number(p.date.slice(0, 4)), Number(p.date.slice(5, 7)))]
  const end = new Date(`${p.date}T00:00:00Z`)
  end.setUTCDate(end.getUTCDate() + DAYS_PER_WEEK - 1)
  return [p.date, end.toISOString().slice(0, 10)]
}

export const money = (n: number) => `$${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
const cents = (n: number) => Math.round(n * 100)
const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const monthEnd = (y: number, m: number) => isoOf(y, m, new Date(y, m, 0).getDate())!

/** The dates a sheet's estimates cover (0017 rule 13): a month sheet's whole calendar month, a week sheet's week. */
function estimateSpan(s: PlanSheet): DateRange | undefined {
  if (!s.from || !s.to) return undefined
  if (s.kind === 'week') return { from: s.from, to: s.to }
  if (s.kind !== 'month' || !s.month) return undefined
  // The sheet's first date can sit in the month before or after the sheet's month (a January sheet starting in late December).
  const first = Number(s.from.slice(5, 7))
  const year = Number(s.from.slice(0, 4)) + (first === 12 && s.month === 1 ? 1 : first === 1 && s.month === 12 ? -1 : 0)
  return { from: isoOf(year, s.month, 1)!, to: monthEnd(year, s.month) }
}

/**
 * One estimate per row and period: the same dates from two sheets keep the first, and a week's estimate is dropped when a
 * month's estimate for the same row covers it (the month sheet wins, as for the current estimate, R5).
 */
function keepPastEstimates(list: ImportPlan['pastEstimates']): ImportPlan['pastEstimates'] {
  const months = list.filter(e => e.frequency === 'month')
  const seen = new Set<string>()
  return list.filter(e => {
    const key = `${e.categoryId}|${e.from}|${e.to}`
    if (seen.has(key)) return false
    seen.add(key)
    return e.frequency === 'month' || !months.some(m => m.categoryId === e.categoryId && m.from <= e.to && m.to >= e.from)
  })
}

export function buildPlan(wb: Workbook, snap: Snapshot, opts: ImportOptions = {}): ImportPlan {
  const layouts = wb.sheets.map(detect)
  if (!layouts.some(l => l.kind !== 'skipped')) throw new ImportError('File has no budget sheets. A budget sheet has week dates, days, a full date or the months Jan to Dec in row 1.')
  const excluded = new Set(opts.excludedSheets ?? [])
  const bounds = dateBounds(snap.today)
  const warnings: string[] = []

  // Sheets and their months.
  const sheets: PlanSheet[] = wb.sheets.map((s, index) => {
    const l = layouts[index]
    const guess = l.kind === 'day' ? Number(l.day!.date.slice(5, 7)) : l.kind === 'month' || l.kind === 'week' ? sheetMonthOf(l) : undefined
    const chosen = opts.sheetMonths?.[index]
    const month = l.kind === 'month' && chosen && Number.isInteger(chosen) && chosen >= 1 && chosen <= 12 ? chosen : guess
    return { index, name: s.name, kind: l.kind, included: l.kind !== 'skipped' && !excluded.has(index), month, ...(l.kind === 'month' ? { guessedMonth: guess } : {}) }
  })
  // Default year: the current year (Q1, changed 2026-11-11). Day sheets keep the year in their date.
  const defYear = snap.today.getFullYear()
  const yb = yearBounds(snap.today)
  const year = opts.year && Number.isInteger(opts.year) && opts.year >= yb.min && opts.year <= yb.max ? opts.year : defYear

  // Period of each dated sheet, for duplicate checks.
  for (const s of sheets) {
    const l = layouts[s.index]
    if (l.kind === 'month' || l.kind === 'week') {
      const iso = (md: MonthDay) => isoOf(yearFor(md, s.month!, year), md.month, md.day)
      s.from = iso(l.columns[0].from)
      s.to = iso(l.columns[l.columns.length - 1].to)
    } else if (l.kind === 'day') s.from = s.to = l.day!.date
  }

  // The annual sheet fills only the months with no included month sheet (0017 rule 4).
  const annual = sheets.find(s => s.included && s.kind === 'annual')
  const haveMonth = new Set(sheets.filter(s => s.included && s.kind === 'month').map(s => s.month!))
  const annualMonths = new Set<number>()
  if (annual) {
    for (let m = 1; m <= 12; m++) if (!haveMonth.has(m)) annualMonths.add(m)
    annual.fills = [...annualMonths]
  }

  // Purchases the app already has in each sheet's dates, and the choice for them (0017 rule 9).
  const overwrite: DateRange[] = []
  for (const s of sheets) {
    if (!s.included) continue
    const ranges: DateRange[] = s.kind === 'annual'
      ? [...annualMonths].map(m => ({ from: isoOf(year, m, 1)!, to: monthEnd(year, m) }))
      : s.from && s.to ? [{ from: s.from, to: s.to }] : []
    const n = snap.purchases.filter(p => ranges.some(g => p.date >= g.from && p.date <= g.to)).length
    if (!n) continue
    const c = opts.existing?.[s.index]
    const choice: ExistingChoice = c === 'skip' || c === 'overwrite' ? c : 'merge'
    s.existing = { purchases: n, ranges, choice }
    if (choice === 'overwrite') overwrite.push(...ranges)
  }

  const tree = new Tree(snap.categories, snap.purchases)
  const rows: PlanRow[] = []
  const purchases: PlannedPurchase[] = []
  const estimates = new Map<number, { estimate: number; frequency: 'month' | 'week'; rank: number }>()
  const pastEstimates: ImportPlan['pastEstimates'] = []
  const ignored: ImportPlan['ignoredColumns'] = []
  const unplaced: string[] = []

  // Things to check, grouped by kind (0017 Q8); a row warning also stays on its row.
  const checkLines = new Map<CheckKind, string[]>()
  const addCheck = (kind: CheckKind, line: string) => checkLines.set(kind, [...(checkLines.get(kind) ?? []), line])
  const warn = (row: PlanRow, kind: CheckKind, text: string) => { row.warnings.push(text); addCheck(kind, `${row.sheet.trim()}, ${row.name}: ${text}`) }
  const notImported: NotImported[] = []
  // A row's item: its names from the top of the sheet, so one choice covers it in every sheet (rule 5).
  const itemKey = (r: SourceRow): string => (r.parent ? `${itemKey(r.parent)}/${r.nameKey}` : r.nameKey)
  const itemInfo = new Map<string, { name: string; level: number }>()
  const choiceFor = (r: SourceRow, key = itemKey(r)): TargetChoice | undefined => opts.targets?.[r.key] ?? opts.itemTargets?.[key]
  /** The row an `add` choice names, found or created; undefined when the choice doesn't fit the tree. */
  const added = (choice: TargetChoice | undefined): PNode | undefined => {
    if (typeof choice !== 'object' || !('add' in choice)) return undefined
    const at = tree.nodes.get(choice.parentId)
    const name = cleanName(choice.add), category = cleanName(choice.category ?? '')
    if (!at || !name || at.computed && at.parentId != null) return undefined
    if (category) return at.parentId == null ? tree.findOrAdd(tree.findOrAdd(at.id, category).id, name) : undefined
    return tree.depth(at.id) < 2 ? tree.findOrAdd(at.id, name) : undefined
  }
  /** The row's own amounts or estimate, before any choice. */
  const hasAmount = (r: SourceRow) => r.acts.some(a => a.amount.kind === 'value') || r.dayAmount?.amount.kind === 'value' || r.est?.kind === 'value'
  /** Node each placed row landed on before any move to Miscellaneous, for the name report. */
  const landed = new Map<string, PNode>()

  const parsed = sheets.map(s => (s.kind === 'skipped' ? undefined : sourceRows(wb.sheets[s.index], layouts[s.index], s.index)))
  for (const s of sheets) {
    if (!s.included || s.existing?.choice === 'skip') continue
    const layout = layouts[s.index]
    const { rows: src, unnamed } = parsed[s.index]!
    for (const c of ignoredColumns(wb.sheets[s.index], layout)) ignored.push({ sheet: s.name, ...c })
    if (unnamed.length) {
      const w = `${s.name}: row${unnamed.length > 1 ? 's' : ''} ${unnamed.join(', ')} ${unnamed.length > 1 ? 'have' : 'has'} amounts but no name, so ${unnamed.length > 1 ? 'they were' : 'it was'} skipped.`
      warnings.push(w)
      addCheck('unnamed', w)
    }
    const nodeOf = new Map<SourceRow, PNode>()
    let inBreakdown = false

    src.forEach((r, i) => {
      const row: PlanRow = { key: r.key, sheetIndex: s.index, sheet: s.name, row: r.r + 1, name: r.raw, level: r.level, role: r.children.length ? 'total' : 'item', purchases: 0, total: 0, warnings: [] }
      rows.push(row)
      if (r.level === 0) inBreakdown = layout.kind === 'annual' && r.nameKey === MISC_BREAKDOWN
      const key = inBreakdown && r.level > 0 ? `expenses/incidentals/${r.nameKey}` : itemKey(r)
      const isItem = !r.children.length || r.level === 0
      if (isItem) { row.item = key; if (!itemInfo.has(key)) itemInfo.set(key, { name: r.name, level: r.level }) }

      // ----- where the row goes -----
      let node: PNode | undefined
      let how: TargetHow = 'match'
      let label: string | undefined
      let close: CloseKind | undefined
      const parentNode = r.parent ? nodeOf.get(r.parent) : undefined

      if (inBreakdown) {
        if (r.level === 0) { row.role = 'total'; row.skipped = 'Heading of the Misc. Breakdown table'; return }
        // The Misc. Breakdown rows are items under Incidentals (0017 rule 10).
        const incidentals = tree.findOrAdd(tree.rootNamed('Expenses').id, 'Incidentals')
        const found = tree.findClose(incidentals.id, r.name)
        node = found?.node ?? tree.add(r.name, incidentals.id)
        if (!found) how = 'new'
        close = found?.close
      } else if (r.level === 0) {
        const next = src.slice(i + 1).find(x => x.level === 0)
        if (r.nameKey === 'netincome') { row.role = 'computed'; row.skipped = 'Net Income is worked out by the app'; return }
        if (r.nameKey === 'pay' || r.nameKey === 'incidentalincome') node = tree.findOrAdd(tree.rootNamed('Income').id, r.nameKey === 'pay' ? 'Pay' : 'Incidental Income')
        else if (!r.children.length && next?.nameKey === 'incidentalincome') {
          node = tree.findOrAdd(tree.rootNamed('Income').id, 'Pay'); label = r.name
        } else {
          const found = tree.findClose(null, r.name)
          node = found?.node
          close = found?.close
          if (!node) {
            // Not a top-level row the app knows: the user chooses where it goes (R1).
            row.needsPlace = true
            const choice = choiceFor(r, key)
            if (choice === 'skip') { row.skipped = 'Not imported (your choice)'; return }
            const chosen = typeof choice === 'object' && !('add' in choice) ? tree.nodes.get('categoryId' in choice ? choice.categoryId : choice.parentId) : undefined
            const made = added(choice)
            if (made) { node = made; how = 'chosen' }
            else if (chosen?.existing && typeof choice === 'object' && 'categoryId' in choice) { node = chosen; how = 'chosen' }
            else if (chosen?.existing && tree.depth(chosen.id) < 2) {
              node = tree.findOrAdd(chosen.id, r.name); how = node.existing ? 'match' : 'new'
            } else { row.skipped = 'Needs a place: choose where it goes'; unplaced.push(r.key); return }
          }
        }
      } else if (!parentNode) {
        row.skipped = 'The row above it isn’t imported'; return
      } else if (tree.depth(parentNode.id) >= 2) {
        // Deeper than the app's three levels: an amount on the row above, named by this row (R2).
        node = parentNode; how = 'description'; label = r.name
      } else if (r.minutes != null) {
        // Day sheet purchase row (0013 §5).
        const match = tree.findClose(parentNode.id, r.name)
        if (match) { node = match.node; close = match.close }
        else { node = tree.add(r.name, parentNode.id); how = 'new' }
        if (r.minutes < 0) warn(row, 'badTime', 'Its time couldn’t be read, so it has none.')
      } else {
        const found = tree.findClose(parentNode.id, r.name)
        node = found?.node ?? tree.add(r.name, parentNode.id)
        if (!found) how = 'new'
        close = found?.close
      }
      if (r.children.length) {
        nodeOf.set(r, node)
        row.target = { categoryId: node.id, path: tree.path(node.id), how, isNew: !node.existing, ...(close ? { close } : {}) }
        row.skipped = 'Has rows under it, so its amounts are totals'
        return
      }
      if (layout.kind === 'annual' && r.nameKey === MISC_KEY && nameKey(parentNode?.name ?? '') === 'incidentals') {
        row.skipped = 'The Misc. Breakdown rows are imported instead'
        return
      }

      // ----- the user's choice (0013 §9) -----
      if (how === 'match' || how === 'new') landed.set(r.key, node!)
      const choice = choiceFor(r, key) ?? 'auto'
      if (choice === 'skip') { row.skipped = 'Not imported (your choice)'; return }
      if (choice === 'misc' && node) {
        const base = node.name === MISC && node.parentId != null ? tree.get(node.parentId) : how === 'description' ? node : node.parentId != null ? tree.get(node.parentId) : node
        node = tree.findOrAdd(base.id, MISC); how = 'misc'; label = r.name
      } else if (typeof choice === 'object' && 'categoryId' in choice && tree.nodes.get(choice.categoryId)?.existing) {
        node = tree.get(choice.categoryId); how = 'chosen'; label = undefined
      } else if (added(choice)) {
        node = added(choice); how = 'chosen'; label = undefined
      }
      if (!node) return
      row.target = { categoryId: node.id, path: tree.path(node.id), how, isNew: !node.existing, ...(close && how === 'match' ? { close } : {}) }

      // ----- amounts -----
      const dated: { amount: number; date: string | undefined; note?: string; undated?: true; minutes?: number; cell: string }[] = []
      const bad = (cell: string, a: { error?: true }) => notImported.push({ sheet: s.name.trim(), cell, reason: a.error ? 'Error value' : 'Not an amount' })
      if (layout.kind === 'day') {
        const a = r.dayAmount!
        if (a.amount.kind === 'value') dated.push({ amount: a.amount.value, date: layout.day!.date, note: a.note, minutes: r.minutes != null && r.minutes >= 0 ? r.minutes : undefined, cell: a.cell })
        else if (a.amount.kind === 'bad') bad(a.cell, a.amount)
      } else {
        layout.columns.forEach((col, ci) => {
          const a = r.acts[ci]
          if (a.amount.kind === 'bad') { if (layout.kind !== 'annual' || annualMonths.has(col.from.month)) bad(a.cell, a.amount); return }
          if (a.amount.kind !== 'value') return
          if (layout.kind === 'annual') {
            if (!annualMonths.has(col.from.month)) return
            dated.push({ amount: a.amount.value, date: isoOf(year, col.from.month, 1), note: a.note, undated: true, cell: a.cell })
          } else {
            const md = col.from
            dated.push({ amount: a.amount.value, date: isoOf(yearFor(md, s.month!, year), md.month, md.day), note: a.note, undated: layout.kind === 'month' ? true : undefined, cell: a.cell })
          }
        })
      }

      // Savings: a negative amount is money taken out, a positive one money put in (human, 2026-11-29); neither needs a warning.

      // A row note that starts with one of the row's amounts ("$172.50 New Glasses") belongs to that purchase only (R4).
      const lead = /^\$?\s*(-?[\d,]+\.\d{2})\b/.exec(r.note ?? '')
      const owner = lead ? dated.filter(d => cents(d.amount) === cents(Number(lead[1].replace(/,/g, '')))) : []
      const rowNoteFor = (d: (typeof dated)[number]) => (owner.length === 1 ? (owner[0] === d ? r.note : undefined) : r.note)
      for (const d of dated) {
        if (!d.date || d.date < bounds.min || d.date > bounds.max) {
          warn(row, 'outsideDates', `Cell ${d.cell} has a date outside ${bounds.min.slice(0, 4)} to next year, so it was skipped.`)
          continue
        }
        purchases.push({
          rowKey: r.key, categoryId: node.id, amount: d.amount, date: d.date,
          description: describe(label, r.due && `Due date? ${r.due}`, d.note ?? rowNoteFor(d)),
          ...(d.undated ? { undated: true as const } : {}), ...(d.minutes != null ? { minutes: d.minutes } : {}),
        })
      }

      // Estimate: the Monthly Est. total (Q3); a week sheet's Weekly Est. only when no month sheet gives one (R5).
      if ((how === 'match' || how === 'new' || how === 'chosen') && r.est?.kind === 'value' && r.est.value > 0 && (layout.kind === 'month' || layout.kind === 'week')) {
        row.estimate = r.est.value
        const rank = (layout.kind === 'month' ? 1e6 : 0) + Number((s.from ?? '').replace(/-/g, ''))
        const prev = estimates.get(node.id)
        if (!prev || rank > prev.rank) estimates.set(node.id, { estimate: r.est.value, frequency: layout.kind === 'month' ? 'month' : 'week', rank })
        // The same estimate, kept for the sheet's own dates (a month sheet: its whole calendar month).
        const span = estimateSpan(s)
        if (span) pastEstimates.push({ categoryId: node.id, ...span, estimate: r.est.value, frequency: layout.kind === 'month' ? 'month' : 'week' })
      }
    })
  }

  // ----- amounts that landed on a row that is now a total go to its Miscellaneous (0007 §2.1) -----
  const moves: ImportPlan['moves'] = []
  for (const n of [...tree.nodes.values()]) {
    if (!n.children.length || tree.takes(n)) continue
    const own = purchases.filter(p => p.categoryId === n.id)
    const est = estimates.get(n.id)
    const movesExisting = n.existing && n.holds && !n.computed && !tree.isCharity(n)
    if (!own.length && !est && !movesExisting) continue
    const misc = tree.findOrAdd(n.id, MISC)
    for (const p of own) p.categoryId = misc.id
    if (est) { estimates.delete(n.id); if (!estimates.has(misc.id)) estimates.set(misc.id, est) }
    for (const e of pastEstimates) if (e.categoryId === n.id) e.categoryId = misc.id
    for (const row of rows) if (row.target?.categoryId === n.id && row.role === 'item') {
      row.target = { ...row.target, categoryId: misc.id, path: tree.path(misc.id), isNew: !misc.existing }
      warn(row, 'toMisc', `${n.name} has items, so its amounts go to ${n.name} › ${MISC}.`)
    }
    // An existing row that gains its first child keeps nothing of its own (Charity has its own rule, 0009 §6).
    if (movesExisting && !n.children.some(id => tree.get(id).existing)) moves.push({ from: n.id, to: misc.id, path: tree.path(misc.id) })
  }
  for (const row of rows) if (row.target) row.target.path = tree.path(row.target.categoryId)

  const sheetOf = new Map(sheets.map(s => [s.index, s]))
  const finalPurchases = purchases
  for (const row of rows) {
    const mine = finalPurchases.filter(p => p.rowKey === row.key)
    row.purchases = mine.length
    row.total = mine.reduce((t, p) => t + cents(p.amount), 0) / 100
  }

  // ----- two sheets that cover the same days (a Day or Week sheet with another sheet; a warning only) -----
  const rowOf = new Map(rows.map(r => [r.key, r]))
  const byRow = new Map<number, PlannedPurchase[]>()
  for (const p of finalPurchases) byRow.set(p.categoryId, [...(byRow.get(p.categoryId) ?? []), p])
  const noted = new Set<string>()
  for (const list of byRow.values()) {
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
      const [a, b] = [list[i], list[j]]
      const [sa, sb] = [sheetOf.get(Number(a.rowKey.split(':')[0]))!, sheetOf.get(Number(b.rowKey.split(':')[0]))!]
      if (sa.index === sb.index || !(DATED_KINDS.has(sa.kind) || DATED_KINDS.has(sb.kind))) continue
      const [aSpan, bSpan] = [spanOf(a, sa.kind), spanOf(b, sb.kind)]
      if (aSpan[0] > bSpan[1] || bSpan[0] > aSpan[1]) continue
      for (const [x, other] of [[a, sb], [b, sa]] as const) {
        const key = `${x.rowKey}|${other.index}`
        if (noted.has(key)) continue
        noted.add(key)
        const row = rowOf.get(x.rowKey)
        if (row) warn(row, 'overlap', `${other.name.trim()} also has ${row.target?.path ?? 'this row'} purchases in these dates. Importing both may count them twice.`)
      }
    }
  }

  // ----- what gets created and selected -----
  const past = keepPastEstimates(pastEstimates)
  const used = new Set<number>([...finalPurchases.map(p => p.categoryId), ...estimates.keys(), ...past.map(e => e.categoryId), ...moves.map(m => m.to)])
  const needed = new Set<number>()
  for (const id of used) for (let n: PNode | undefined = tree.get(id); n; n = n.parentId == null ? undefined : tree.get(n.parentId)) needed.add(n.id)
  // Rows that only total others are created too, so the tree keeps the sheet's shape; an empty database also gets the five top-level rows.
  const keepEmpty = !snap.categories.length
  const newCategories = tree.created.filter(c => needed.has(c.id) || (keepEmpty && c.parentId == null))
  // Sibling order among the rows actually created.
  const orderOf = new Map<number | null, number>()
  for (const c of newCategories) {
    const base = c.parentId == null ? tree.roots.filter(id => id > 0).length : c.parentId > 0 ? tree.get(c.parentId).children.filter(id => id > 0).length : 0
    const o = orderOf.get(c.parentId) ?? base
    c.order = o
    orderOf.set(c.parentId, o + 1)
  }
  // Rows the sheet uses get selected; a deleted row it uses (or sits under) comes back (0019 §5, X1).
  const select = [...needed].filter(id => id > 0 && (tree.get(id).removed || (used.has(id) && !tree.get(id).selected)))
  const estimateList = [...estimates].filter(([id]) => id < 0 || !tree.get(id).hasEstimate).map(([categoryId, e]) => ({ categoryId, estimate: e.estimate, frequency: e.frequency }))
  for (const [id, e] of estimates) {
    if (id > 0 && tree.get(id).hasEstimate) {
      for (const row of rows) if (row.target?.categoryId === id && row.estimate != null) warn(row, 'keepsEstimate', `${tree.get(id).name} keeps its estimate. The sheet’s ${money(e.estimate)} is saved for the sheet’s own dates only.`)
    }
  }

  // ----- the report: items, names, checks (0017 §5, rule 5, Q8) -----
  const rowsOf = new Map<string, PlanRow[]>()
  const srcOf = new Map(parsed.flatMap(x => x?.rows ?? []).map(r => [r.key, r]))
  for (const row of rows) if (row.item) rowsOf.set(row.item, [...(rowsOf.get(row.item) ?? []), row])
  const items: PlanItem[] = []
  for (const [key, list] of rowsOf) {
    const need = list.some(r => r.needsPlace)
    if (!need && !list.some(r => srcOf.get(r.key) && hasAmount(srcOf.get(r.key)!))) continue
    if (!need && list.every(r => r.role !== 'item')) continue
    const placed = list.find(r => r.target)
    items.push({
      key, name: itemInfo.get(key)!.name, rows: list.map(r => r.key), sheets: [...new Set(list.map(r => r.sheetIndex))],
      purchases: list.reduce((n, r) => n + r.purchases, 0), total: list.reduce((t, r) => t + cents(r.total), 0) / 100,
      paths: [...new Set(list.flatMap(r => (r.target && r.role === 'item' ? [r.target.path] : [])))],
      how: list.some(r => r.needsPlace && unplaced.includes(r.key)) ? 'need' : placed?.target?.how ?? 'match', ...(need ? { needsPlace: true as const } : {}),
      ...(placed?.target?.close ? { close: placed.target.close } : {}),
    })
  }

  // Names the clean-up changed, counted per row (the name kept is the row's: existing, then imported).
  const cleanedMap = new Map<string, { from: string; to: string; rows: number; existing: boolean }>()
  for (const [rowKey, n] of landed) {
    const from = cleanName(srcOf.get(rowKey)!.raw)
    if (from === n.name) continue
    const k = `${from}\u0000${n.name}`
    const c = cleanedMap.get(k) ?? { from, to: n.name, rows: 0, existing: n.existing }
    c.rows++
    cleanedMap.set(k, c)
  }
  const cleaned = [...cleanedMap.values()].sort((a, b) => b.rows - a.rows || a.from.localeCompare(b.from))

  // New items under Incidentals (rule 10), and one name under two parents (check 13).
  const usedNodes = new Set(finalPurchases.map(p => p.categoryId))
  const placedNodes = [...new Set([...landed.values()].filter(n => usedNodes.has(n.id)))]
  for (const name of new Set(placedNodes.filter(n => !n.existing && n.parentId != null && nameKey(tree.get(n.parentId).name) === 'incidentals').map(n => n.name))) addCheck('newIncidentals', name)
  const parentsOf = new Map<string, { name: string; parents: Set<string> }>()
  for (const n of placedNodes) {
    if (n.parentId == null) continue
    const e = parentsOf.get(nameKey(n.name)) ?? { name: n.name, parents: new Set<string>() }
    e.parents.add(tree.get(n.parentId).name)
    parentsOf.set(nameKey(n.name), e)
  }
  for (const e of parentsOf.values()) if (e.parents.size > 1) addCheck('sameName', `${e.name}: under ${[...e.parents].join(' and ')}`)
  // A sheet named for one month whose headers are another (check 18).
  for (const s of sheets) {
    if (!s.included || s.kind !== 'month') continue
    const named = MONTH_NAMES.findIndex(m => new RegExp(`^${m.slice(0, 3)}[a-z]*\\.?(\\s|$|\\d)`, 'i').test(s.name.trim())) + 1
    if (named && named !== s.guessedMonth) addCheck('sheetName', `“${s.name.trim()}” has ${monthName(s.guessedMonth!)} dates`)
  }
  const checks: PlanCheck[] = CHECK_ORDER.flatMap(kind => {
    const lines = checkLines.get(kind)
    return lines?.length ? [{ kind, lines, ...(LOSS_KINDS.has(kind) ? { loss: true as const } : {}) }] : []
  })
  notImported.sort((a, b) => a.sheet.localeCompare(b.sheet, undefined, { numeric: true }) || cellOrder(a.cell, b.cell))

  const total = finalPurchases.reduce((t, p) => t + cents(p.amount), 0) / 100
  const rootCents = new Map<number, number>()
  for (const p of finalPurchases) { const r = tree.root(p.categoryId).id; rootCents.set(r, (rootCents.get(r) ?? 0) + cents(p.amount)) }
  const byRoot = tree.roots.filter(id => rootCents.has(id)).map(id => ({ name: tree.get(id).name, total: rootCents.get(id)! / 100 }))
  const lost = wb.sheets.map((s, i) => ({ name: s.name.trim(), n: coveredInData(s, layouts[i]) })).filter(x => x.n > 0)
  return {
    format: wb.format, sheets, year, defaultYear: defYear,
    needsYear: sheets.some(s => s.included && s.kind !== 'day'),
    rows, newCategories, purchases: finalPurchases, estimates: estimateList, pastEstimates: past, select, moves,
    overwrite, items, notImported, checks, cleaned, ignoredColumns: ignored, unplaced, warnings,
    lostValues: { cells: lost.reduce((t, x) => t + x.n, 0), sheets: lost.map(x => x.name) },
    summary: { purchases: finalPurchases.length, total, newCategories: newCategories.length, undated: finalPurchases.filter(p => p.undated).length, byRoot },
  }
}

/** "September" for 9; for preview labels. */
export const monthName = (m: number) => MONTH_NAMES[m - 1]

/** Spreadsheet cell order: column letters, then row number ("B9" before "B10" before "AA1"). */
function cellOrder(a: string, b: string): number {
  const [, ca, ra] = /^([A-Z]+)(\d+)$/.exec(a) ?? ['', a, '0']
  const [, cb, rb] = /^([A-Z]+)(\d+)$/.exec(b) ?? ['', b, '0']
  return ca.length - cb.length || ca.localeCompare(cb) || Number(ra) - Number(rb)
}

/** Whether key `b` is the plural of `a`: +s, +es, or y → ies. */
const isPlural = (a: string, b: string) => b === `${a}s` || b === `${a}es` || (a.endsWith('y') && b === `${a.slice(0, -1)}ies`)

/** Allowed edit distance for a close spelling by name length (0017 Q11): none up to 3 letters, 1 up to 7, then 2. */
const FUZZY_SHORT = 3, FUZZY_MEDIUM = 7
const fuzzyMax = (length: number) => (length <= FUZZY_SHORT ? 0 : length <= FUZZY_MEDIUM ? 1 : 2)

/** Levenshtein distance between two keys. */
function distance(a: string, b: string): number {
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j)
  for (let i = 1; i <= a.length; i++) {
    const cur = [i]
    for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    prev = cur
  }
  return prev[b.length]
}
