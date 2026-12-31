import { dateLocale, t } from '../i18n'
import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { BudgetItem, Range } from '../storage/db'
import { nameLabel } from '../i18n/names'
import { actualFor, ancestors, childColor, domId, flatten, estimateTotal, isoDate, formatAmount, money, sample, showDate, isHidden, isTotal, periodsFor, rangeHasEstimates, repeatedNames, scheduleText, spokenName, type Calendar, type CatNode, type Period } from '../budget/tree'
import { slug } from '../budget/validate'
import { addNewItem, budgetItemRepo, categoryRepo, NameTakenError, RowInUseError, updateRow } from '../storage/repository'
import { PurchaseDialog } from './PurchaseDialog'
import { drawItems, isDraw, paidAccounts } from '../budget/paidFrom'
import type { Reconcile } from '../budget/reconcile'
import type { PurchaseSave } from './PurchaseForm'
import { Banner, Button, Dialog, RenameDialog, type SaveResult } from './ui'
import { UpdateDialog, type UpdateChoice } from './UpdateDialog'
import { useCollapsed } from './ui/useCollapsed'
import { useWide } from './ui/useWide'
import { useFrozenFocus, useStickyHead } from './ui/useStickyHead'
import { fireReward } from '../rewards/rewards'
import { useAnnounce } from './ui/announcer'
import { isSyncBusy } from '../storage/sync/controller'
import { Chevron } from './ui/Expander'

/** While a sync runs the tables take no changes (0015 Q4). */
export const SYNC_BUSY = t('sync_busy')

/** Note on an imported purchase whose date was not in the file (0013 §5). */
const UNDATED_NOTE = t('undated_note')

/**
 * Table actions, each opening a dialog: 'update' from a row's Update button (Week, Month),
 * 'updatePurchase' from a Day purchase's Update button, 'rename' from Annual's pencil, 'delete' from an Update dialog.
 */
type Act = 'update' | 'updatePurchase' | 'rename' | 'delete'
type Dlg = { act: Act; n: CatNode; purchase?: BudgetItem }

const GRID = '__grid__'

/** A negative Day purchase (refund or credit) is listed as a return, "(-$n.nn)" (v0.7 step 9). Totals still add the negative amount. */
const isReturn = (i: BudgetItem) => i.amount < 0
const purchaseAmount = (i: BudgetItem) => isReturn(i) ? `(-${money(-i.amount)})` : formatAmount(i.amount) || sample(0)
const purchaseNoun = (i: BudgetItem) => isReturn(i) ? t('return_of', money(-i.amount)) : t('purchase_of', formatAmount(i.amount) || sample(0))
/** A negative amount in a cell is shown like a return, "(-85.00)"; money in the Left Over row shows 0.00 for zero. */
const cellAmount = (n: number) => n < 0 ? `(-${formatAmount(-n)})` : formatAmount(n)
const PENCIL_SIZE = 18
const CENTS = 100
const charityText = (n: number) => n ? ' ' + t(n === 1 ? 'charity_table_one' : 'charity_table_many', n === 1 ? nameLabel('Charity') : n, nameLabel('Miscellaneous'), nameLabel('Charity')) : ''

/**
 * Budget table per docs/design/0004-table-design.md: tree order, indents
 * 0/1/2, category colors, computed rows, only rows with an amount, and
 * expand/collapse state kept across range changes and restarts.
 *
 * Week and Month have an Actions column with an Update button on each row; Annual renames with a pencil only
 * (0009 §4); the Day tables (Budget's Day view, and today's under Add purchase) list that day's purchases with an Update button each.
 */
export function BudgetTable({ roots, items, reconciled, range, showEstimates: wantEstimates, calendar, date, idBase = 'budget', preview = false, highlight = false, allRoots, onChanged, onMoved, pageHead = false, onDetails, headingExtra, headingLevel = 3 }: {
  /** A control shown at the right of the table heading (below it on phones). */
  headingExtra?: ReactNode
  /** The level of the table's heading (the period shown): one below the heading it sits under. */
  headingLevel?: 3 | 4
  /** Highlight dialog: a row moved under these rows; the main table opens them (v0.7 step 11). */
  onMoved?: (ids: number[]) => void
  roots: CatNode[]
  /** On the page (not in a dialog): no fixed-height box; the header row stays in view while the page scrolls (v0.7 step 6). */
  pageHead?: boolean
  /** Adds a footer row with a Details button for each period, which opens that period in a closer range (0019 §7). */
  onDetails?: (p: Period) => void
  /** A day in the range to show (0007 §9.5 date nav). Default: today. */
  date?: Date
  /** Data changed from a table action (0007 §9); reload. */
  onChanged?: () => void
  /** Prefix for this table's ids; the heading it's named by is `{idBase}-heading`. */
  idBase?: string
  /** Read-only preview (0007 §5.4): every row expanded, no buttons. */
  preview?: boolean
  /** Inside a highlight dialog (0009 §3): every row open, names are plain text, ids are prefixed so they stay unique. */
  highlight?: boolean
  /** The whole tree, when `roots` is only part of it (highlight dialog): where Move to may put a row. */
  allRoots?: CatNode[]
  calendar: Calendar
  items: BudgetItem[]
  /**
   * The Balances work (0022), given only while Track balances is on: its draw records are listed with the purchases, and Month and Annual end with a Left Over row.
   * Annual's must be worked in calendar months (its columns are), so every cell there is Net Income − Savings − Expenses of its own column.
   */
  reconciled?: Reconcile
  range: Range
  showEstimates: boolean
}) {
  const tree = allRoots ?? roots
  const did = (field: string, n: CatNode) => domId(highlight ? `hl_${field}` : field, n)
  const day = range === 'day'
  /** The purchases with the computed draw records (0022 §4); `items` stays the stored ones. */
  const shownItems = useMemo(() => reconciled ? [...items, ...drawItems(reconciled.records)] : items, [items, reconciled])
  /** Plain rows: every row open, no expand or name buttons (preview, highlight dialog, Day table). */
  const plain = preview || highlight || day
  const showEstimates = wantEstimates && rangeHasEstimates(range)
  const wide = useWide()
  // Below 640px the categories start closed until the user opens or closes a row (v0.7 step 6).
  const [collapsed, toggle, openRows] = useCollapsed(wide ? [] : roots.map(r => r.cat.id))
  const gridRef = useRef<HTMLTableElement>(null)
  useStickyHead(gridRef, pageHead)
  useFrozenFocus(gridRef)
  const [today] = useState(() => new Date())
  const { columns, total, title } = periodsFor(range, date ?? today, calendar)
  const periods = total ? [...columns, total] : columns

  const actions = !preview && !!onChanged
  /** The Actions column (v0.7 step 15d): every table but Annual, which renames with a pencil in the name cell (0009 §4). */
  const actionCol = actions && range !== 'annual'
  const repeated = repeatedNames(tree)
  const say = (n: CatNode) => spokenName(n, repeated)
  const payWord = (n: CatNode) => (ancestors(n)[0] ?? n).cat.name === 'Income' ? 'Pay' : 'Due'
  /** Open action dialog. */
  const [dlg, setDlg] = useState<Dlg | null>(null)
  /** Open highlight dialog (0009 §3): a row with its children. */
  const [hl, setHl] = useState<{ id: number } | null>(null)
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')
  /** A refusal: nothing failed, so an info banner, not the green status (0012 G12). */
  const [notice, setNotice] = useState('')
  useAnnounce(status)
  useAnnounce(error)
  useAnnounce(notice)
  const focusAfter = useRef<string | null>(null)
  const focusTries = useRef(0)
  useEffect(() => {
    if (!focusAfter.current) return
    // GRID: focus the table's first control (e.g. after the last purchase in a list is deleted).
    const el = focusAfter.current === GRID ? gridRef.current?.querySelector<HTMLElement>('tbody button, tbody input, tbody select') : document.getElementById(focusAfter.current)
    // A renamed row gets a new id only after the reload renders it, so wait a few renders for it.
    if (!el && ++focusTries.current < 4) return
    el?.focus()
    focusAfter.current = null
    focusTries.current = 0
  })

  // Day: each purchase is its own row under its item, by time (0007 §9.1).
  const purchasesOf = (n: CatNode) => day
    ? shownItems.filter(i => i.categoryId === n.cat.id && i.date === periods[0].from).sort((a, b) => a.createdAt - b.createdAt)
    : []
  const purchaseTime = (i: BudgetItem) => new Date(i.createdAt).toLocaleTimeString(dateLocale, { hour: 'numeric', minute: '2-digit' })
  const purchaseLabel = (i: BudgetItem) => t(isReturn(i) ? 'time_return' : 'time_purchase', purchaseTime(i))
  /** Prefixed: two Day tables (Budget and Add purchase) can list the same purchase. */
  const purchaseId = (n: CatNode, i: BudgetItem) => [`${idBase}_update_purchase`, n.parent && slug(n.parent.cat.name), slug(n.cat.name), i.id].filter(Boolean).join('-')
  /** Row header ids: every control in a row is described by its row header (digital_accessibility.md, Tables). */
  const rowId = (n: CatNode) => did(`${idBase}_row`, n)
  const purchaseRowId = (n: CatNode, i: BudgetItem) => purchaseId(n, i).replace(`${idBase}_update_purchase`, `${idBase}_row_purchase`)
  /** The Update button id of row `n` once it is named `name` under `parent` (after an Update reloads the tree). */
  const updateIdAfter = (n: CatNode, name: string, parent: CatNode | null) =>
    [highlight ? 'hl_update' : 'update', parent && slug(parent.cat.name), slug(name), n.cat.id].filter(Boolean).join('-')

  async function removePurchase(n: CatNode, i: BudgetItem, next: string): Promise<SaveResult> {
    if (isSyncBusy()) return SYNC_BUSY
    try {
      await budgetItemRepo.remove(i.id!)
    } catch {
      return t('err_purchase_not_deleted', nameLabel(n.cat.name))
    }
    setDlg(null)
    setStatus(t('deleted_one_record', say(n), purchaseNoun(i)))
    focusAfter.current = next
    onChanged?.()
  }

  const span = total ?? columns[0]
  const todayIso = isoDate(today)
  /** Date for an amount added from Week/Month: today if it's in range, else the range's last day. */
  const addDate = todayIso >= span.from && todayIso <= span.to ? todayIso : span.to

  /** A row takes purchases itself: not a total row (0007 §2.1). */
  const takesAmounts = (n: CatNode) => !isTotal(n) && n.cat.name !== 'Net Income'
  function act(n: CatNode, a: Act, purchase?: BudgetItem) {
    if (a === 'delete' && !purchase) {
      const why = n.children.length ? t('why_items')
        : items.filter(i => i.categoryId === n.cat.id).length > 1 ? t('why_purchases') : ''
      if (why) { setDlg(null); setNotice(t('cant_delete', say(n), why)); return }
    }
    setError(''); setNotice('')
    setDlg({ act: a, n, purchase })
  }

  /** Annual's pencil: a name change only (0009 §4). */
  async function saveRename(n: CatNode, name: string): Promise<SaveResult> {
    // The box opens with the translated name: saving it unchanged must not rename the row.
    if (name.trim() === nameLabel(n.cat.name)) { setDlg(null); return }
    if (isSyncBusy()) return SYNC_BUSY
    try {
      await categoryRepo.rename(n.cat.id, name)
    } catch (err) {
      if (err instanceof NameTakenError) return t('name_taken', err.message)
      if (err instanceof RowInUseError) { setDlg(null); setError(t('err_not_renamed_because', nameLabel(n.cat.name), err.message)); onChanged?.(); return }
      return t('err_not_renamed', nameLabel(n.cat.name))
    }
    setDlg(null)
    setStatus(t('renamed', say(n), name))
    focusAfter.current = [highlight ? 'hl_rename' : 'rename', n.parent && slug(n.parent.cat.name), slug(name), n.cat.id].filter(Boolean).join('-')
    onChanged?.()
  }

  const pathLabel = (d: CatNode) => d.parent ? `${nameLabel(d.parent.cat.name)} › ${nameLabel(d.cat.name)}` : nameLabel(d.cat.name)
  /** Where Move to may put a row: any category or subcategory but its own parent, itself and its subcategories (v0.7 step 11). */
  const moveChoices = (n: CatNode) => flatten(tree)
    .filter(d => d.depth <= 1 && !isHidden(d) && d.cat.name !== 'Net Income' && d.cat.id !== n.cat.id && d.cat.id !== n.parent?.cat.id && d.parent?.cat.id !== n.cat.id)

  /**
   * Update's Save (0019 §4): Move to, then Item Search (records to another item, in the period or all of them,
   * or a rename in place), then the amount. The Move to checks are made here first, so a refusal changes
   * nothing; every write is checked again inside the one transaction (`updateRow`).
   */
  async function saveUpdate(n: CatNode, u: UpdateChoice): Promise<SaveResult> {
    if (isSyncBusy()) return SYNC_BUSY
    const dest = u.moveTo ? flatten(tree).find(x => x.cat.id === u.moveTo) : undefined
    if (dest && dest.depth === 1 && n.children.length) {
      return t('err_has_items', say(n), n.children.length)
    }
    if (dest && dest.children.some(s => s.cat.id !== n.cat.id && slug(s.cat.name) === slug(n.cat.name))) {
      return t('err_move_exists', nameLabel(n.cat.name), nameLabel(dest.cat.name))
    }
    const s = u.save
    const stays = !s || (s.kind === 'existing' && s.target.cat.id === n.cat.id)
    const amount = s ? (s.kind === 'existing' ? s.amount : s.args.amount) : 0
    const date = s ? (s.kind === 'existing' ? s.date : s.args.date) : ''
    const paidFrom = s ? (s.kind === 'existing' ? s.paidFrom : s.args.paidFrom) : undefined
    if (!dest && stays && !amount) { setDlg(null); return }
    let res: Awaited<ReturnType<typeof updateRow>>
    try {
      res = await updateRow({
        rowId: n.cat.id, range: { from: span.from, to: span.to }, all: u.all,
        moveTo: dest && { parentId: dest.cat.id, recolor: [{ id: n.cat.id, color: childColor(dest) }, ...n.children.map(k => ({ id: k.cat.id, color: childColor({ ...n, parent: dest }) }))] },
        item: stays ? undefined : s!.kind === 'existing' ? { kind: 'existing', id: s!.target.cat.id } : { kind: 'new', name: s!.args.name, parent: s!.args.parent, color: s!.args.color, selected: s!.args.selected },
        amount: amount ? { value: amount, date, paidFrom } : undefined,
      })
    } catch (err) {
      if (err instanceof NameTakenError) throw err
      if (err instanceof RowInUseError) return t('err_not_updated_because', nameLabel(n.cat.name), err.message)
      return t('err_not_updated', nameLabel(n.cat.name))
    }
    const records = u.all ? t('all_records') : t('records_in', title)
    const done = [
      dest && t(dest.depth === 0 ? 'done_moved_sub' : 'done_moved_item', pathLabel(dest)),
      res.renamedTo && t('done_renamed', res.renamedTo),
      res.created && t('done_new_item', records, res.created),
      !stays && !res.created && !res.renamedTo && s!.kind === 'existing' && t('done_moved', records, say(s!.target)),
      amount && t('done_added', formatAmount(amount) || sample(0), showDate(date)),
    ].filter(Boolean)
    setDlg(null)
    setStatus(t('updated', say(n), done.join(', ')) + (res.movedFrom ? ' ' + t('own_moved', nameLabel(res.movedFrom), nameLabel('Miscellaneous')) : '') + charityText(res.charity))
    if (dest) {
      // Open the rows above the moved row so it shows (here, and in the main table behind a highlight).
      const open = [...ancestors(dest).map(a => a.cat.id), dest.cat.id]
      openRows(open)
      onMoved?.(open)
    }
    if (amount) fireReward()
    // Focus the row's Update button; a row whose records moved away may be gone, and in a highlight a row that moved out of it hands focus to the highlighted row's.
    const top = roots[0]
    const inHighlight = !highlight || !dest || top.cat.id === n.cat.id || flatten([top]).some(x => x.cat.id === dest.cat.id)
    const gone = res.moved > 0 && !res.renamedTo
    focusAfter.current = gone ? GRID : inHighlight ? updateIdAfter(n, res.renamedTo ?? n.cat.name, dest ?? n.parent) : top.parent ? did('update', top) : GRID
    onChanged?.()
  }

  /** A Day purchase's Update dialog Save: the old record is removed and a new one added (all or nothing). A name clash is thrown to the dialog. */
  async function savePurchase(old: BudgetItem, n: CatNode, p: PurchaseSave): Promise<SaveResult> {
    if (isSyncBusy()) return SYNC_BUSY
    let charity = 0
    let target = n
    try {
      if (p.kind === 'existing') {
        target = p.target
        await budgetItemRepo.replace(old.id!, { categoryId: p.target.cat.id, amount: p.amount, date: p.date, ...(p.description ? { description: p.description } : {}), ...(p.paidFrom ? { paidFrom: p.paidFrom } : {}) })
      } else {
        charity = (await addNewItem({ ...p.args, replaceId: old.id })).charityMoved
      }
    } catch (err) {
      if (err instanceof NameTakenError) throw err
      return t('err_purchase_not_saved', nameLabel(n.cat.name))
    }
    setDlg(null)
    const text = formatAmount(p.kind === 'existing' ? p.amount : p.args.amount) || sample(0)
    setStatus(t('saved_purchase', p.kind === 'existing' ? say(target) : p.name, text) + charityText(charity))
    // The purchase is a new record, maybe under another item or day: focus the table.
    focusAfter.current = GRID
    onChanged?.()
  }

  async function deleteRow(n: CatNode) {
    if (isSyncBusy()) { setDlg(null); setError(SYNC_BUSY); return }
    try {
      await categoryRepo.removeEmpty(n.cat.id)
    } catch (err) {
      // Name the reason when the row changed since it was shown (e.g. a purchase added in another tab).
      setError(err instanceof RowInUseError ? t('err_not_deleted_because', nameLabel(n.cat.name), err.message) : t('err_not_deleted', nameLabel(n.cat.name)))
      setDlg(null)
      onChanged?.()
      return
    }
    setDlg(null)
    setStatus(t('deleted', say(n)))
    focusAfter.current = GRID
    onChanged?.()
  }

  const withOne = (n: CatNode) => {
    const p = items.find(i => i.categoryId === n.cat.id)
    return p ? formatAmount(p.amount) || sample(0) : ''
  }

  /** Annual: the name's pencil opens Rename, a name change only (0009 §4, 0012 G9). */
  function renameControls(n: CatNode): ReactNode {
    // The Misc row of the Annual table is computed from the Misc. Breakdown (0019 §8): nothing to rename.
    if (!actions || range !== 'annual' || !n.parent || n.cat.computed) return null
    return (
      <Button type="button" className="secondary icon" id={did('rename', n)} aria-label={t('rename_name', say(n))} aria-describedby={rowId(n)} aria-haspopup="dialog"
        onClick={() => act(n, 'rename')}>
        <svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" width={PENCIL_SIZE} height={PENCIL_SIZE}>
          <path fill="currentColor" d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zm17.71-10.21a1 1 0 0 0 0-1.41l-2.34-2.34a1 1 0 0 0-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z" />
        </svg>
      </Button>
    )
  }

  /** Actions cell of a category row: its Update button in Week and Month; nothing in Day (its purchases have Update). */
  function rowActions(n: CatNode): ReactNode {
    if (!actionCol) return null
    const can = !day && (n.parent || takesAmounts(n))
    return (
      <td className="row-actions">
        {can && (
          <Button type="button" className="secondary small" id={did('update', n)} aria-haspopup="dialog" aria-label={t('update_name', say(n))} aria-describedby={rowId(n)}
            onClick={() => act(n, 'update')}>{t('update')}</Button>
        )}
      </td>
    )
  }
  const purchaseUpdate = (n: CatNode, i: BudgetItem) => (
    <Button type="button" className="secondary small" id={purchaseId(n, i)} aria-haspopup="dialog"
      aria-label={`${t('update_name', say(n))} ${purchaseNoun(i)}, ${purchaseTime(i)}${i.description ? `, ${i.description}` : ''}`} aria-describedby={purchaseRowId(n, i)}
      onClick={() => act(n, 'updatePurchase', i)}>{t('update')}</Button>
  )

  const values = (n: CatNode, p: Period) => ({ est: estimateTotal(n, p), act: actualFor(n, p, shownItems) })
  const hasAmount = (n: CatNode) =>
    periods.some(p => { const v = values(n, p); return v.act !== 0 || (showEstimates && v.est !== 0) })

  /** Week, Month and Annual: a solid border starts each period, Total included (0008 §4). */
  const start = day ? '' : ' period-start'
  const cells = (get: (p: Period) => { est: number; act: number }) => periods.map(p => {
    const v = get(p)
    return (
      <Fragment key={p.from + p.label}>
        {showEstimates && <td className={`num${start}`}>{formatAmount(v.est)}</td>}
        <td className={`num${showEstimates ? '' : start}${v.act < 0 ? ' neg' : ''}`}>{cellAmount(v.act)}</td>
      </Fragment>
    )
  })

  const byName = (name: string) => roots.find(r => r.cat.name === name)
  const netIncome = (p: Period) => {
    const sum = (name: string) => { const n = byName(name); return n ? values(n, p) : { est: 0, act: 0 } }
    const [income, tax] = [sum('Income'), sum('Taxes')]
    return { est: income.est - tax.est, act: income.act - tax.act }
  }

  const rows: ReactNode[] = []
  /** A highlight shows its row at the left edge. */
  const base = highlight ? roots[0]?.depth ?? 0 : 0
  /** A row expands when it has child rows with amounts. */
  const expandable = (n: CatNode) => n.children.some(hasAmount)
  function addRow(n: CatNode) {
    if (!hasAmount(n)) return
    const kids = n.children.filter(hasAmount)
    const open = plain || !collapsed.has(n.cat.id)
    const label = nameLabel(n.cat.name)
    rows.push(
      <tr key={n.cat.id} className={`row depth-${n.depth - base}${n.children.length ? ' group' : ''}`}
        {...(plain ? {} : { 'data-id': n.cat.id, 'aria-level': n.depth + 1, 'aria-expanded': expandable(n) ? open : undefined })}>
        <th scope="row" id={rowId(n)} className={`name clr-${n.cat.color}`}>
          <span className="name-line">
            {plain ? <span>{label}</span> : <>
              <button type="button" className="name-link" id={did('name', n)} aria-haspopup="dialog"
                aria-label={say(n) === label ? undefined : say(n)} aria-describedby={rowId(n)}
                onClick={() => setHl({ id: n.cat.id })}>{label}</button>
              {expandable(n) && <Chevron open={open} onToggle={() => toggle(n.cat.id)} id={did('expand', n)} label={say(n)} describedBy={rowId(n)} />}
            </>}
            {renameControls(n)}
          </span>
          {(range === 'week' || range === 'month') && !isTotal(n) && (scheduleText(n.cat, payWord(n)) || n.cat.autopay) && (
            <span className="row-meta">
              {[scheduleText(n.cat, payWord(n)), n.cat.autopay && t('autopay')].filter(Boolean).join(', ')}
            </span>
          )}
        </th>
        {cells(p => values(n, p))}
        {rowActions(n)}
      </tr>,
    )
    if (!open) return
    purchasesOf(n).forEach(i => {
      rows.push(
        <tr key={`p${i.id}`} className={`row purchase${isDraw(i) ? ' draw' : ''} depth-${n.depth + 1 - base}`}>
          <th scope="row" id={purchaseRowId(n, i)} className="name">
            <span className="name-line">{isDraw(i) ? (i.draw.timed ? `${i.draw.name}, ${purchaseTime(i)}` : i.draw.name) : purchaseLabel(i)}</span>
            {i.description && <span className="row-description">{i.description}</span>}
            {i.undated && <span className="row-description">{UNDATED_NOTE}</span>}
          </th>
          <td className={`num${isReturn(i) ? ' neg' : ''}`}>{/* A draw shows like the table cells, "(-85.00)"; a return keeps its "$" (v0.7 step 9). */}{isDraw(i) ? cellAmount(i.amount) : purchaseAmount(i)}</td>
          {/* A draw record has no Update: change the purchase it comes from (0022 §4). */}
          {actionCol && <td className="row-actions">{isDraw(i) ? null : purchaseUpdate(n, i)}</td>}
        </tr>,
      )
    })
    kids.forEach(addRow)
  }
  for (const r of roots) {
    if (r.cat.name !== 'Net Income') { addRow(r); continue }
    if (periods.some(p => { const v = netIncome(p); return v.act !== 0 || (showEstimates && v.est !== 0) })) {
      rows.push(
        <tr key={r.cat.id} className="row depth-0 net" {...(plain ? {} : { 'aria-level': 1 })}>
          <th scope="row" className={`name clr-${r.cat.color}`}>{nameLabel('Net Income')}</th>
          {cells(netIncome)}
          {actionCol && <td />}
        </tr>,
      )
    }
  }

  // Left Over (0022 §6): Month and Annual only, while Track balances is on. A month with no records, and every month after today, is an empty cell.
  if (reconciled && !highlight && !preview && (range === 'month' || range === 'annual') && rows.length) {
    /** Month: the month's value in Total. Annual (its `reconciled` is worked in calendar months, like its columns): each column's month, and the Total adds them. */
    const leftOver = (p: Period): number | undefined => {
      if (range === 'month') return p === total ? reconciled.months.get(p.from)?.leftOver : undefined
      if (p !== total) return reconciled.months.get(p.from)?.leftOver
      const set = columns.map(c => reconciled.months.get(c.from)?.leftOver).filter((v): v is number => v !== undefined)
      return set.length ? Math.round(set.reduce((a, v) => a + v, 0) * CENTS) / CENTS : undefined
    }
    rows.push(
      <tr key="left-over" className="row depth-0 left-over" {...(plain ? {} : { 'aria-level': 1 })}>
        <th scope="row" className="name">{t('left_over')}</th>
        {periods.map(p => {
          const v = leftOver(p)
          return (
            <Fragment key={p.from + p.label}>
              {showEstimates && <td className={`num${start}`} />}
              <td className={`num${showEstimates ? '' : start}${v !== undefined && v < 0 ? ' neg' : ''}`}>{v === undefined ? '' : cellAmount(v) || sample(0)}</td>
            </Fragment>
          )
        })}
        {actionCol && <td />}
      </tr>,
    )
  }

  const hlNode = hl ? flatten(roots).find(x => x.cat.id === hl.id) : undefined

  /** The highlight dialog (0009 §3): the row as this table shows it, with the same Actions. */
  function highlightDialog(): ReactNode {
    if (!hlNode) return null
    const close = () => setHl(null)
    return (
      <Dialog id={`${idBase}-highlight`} title={nameLabel(hlNode.cat.name)} className="highlight-dialog" onClose={close}
        buttons={<><span /><Button type="button" className="secondary" onClick={close}>{t('close')}</Button></>}>
        <p className="help">{t(hlNode.children.length ? 'rows_under' : 'nothing_under', say(hlNode))}</p>
        <BudgetTable roots={[hlNode]} items={items} reconciled={reconciled} range={range} showEstimates={wantEstimates} calendar={calendar} date={date}
          idBase={`${idBase}-hl`} highlight allRoots={tree} onChanged={onChanged} onMoved={openRows} />
      </Dialog>
    )
  }

  /** The open action dialog. */
  function actionDialog(d: Dlg): ReactNode {
    const { n, purchase } = d
    const id = `${idBase}-${d.act}`
    const close = () => setDlg(null)
    switch (d.act) {
      case 'rename':
        return <RenameDialog id={id} spoken={say(n)} name={nameLabel(n.cat.name)} onSave={name => saveRename(n, name)} onCancel={close} />
      case 'update': {
        const moves = n.parent ? [{ value: '', label: t('keep_in', pathLabel(n.parent)) }, ...moveChoices(n).map(x => ({ value: String(x.cat.id), label: pathLabel(x) }))] : undefined
        return <UpdateDialog id={id} spoken={say(n)} period={title} roots={tree} node={n} total={takesAmounts(n) ? actualFor(n, span, shownItems) : undefined}
          defaultDate={addDate} moves={moves} paid={calendar.trackBalances ? { accounts: paidAccounts(tree, items, calendar) } : undefined} onSave={u => saveUpdate(n, u)} onDelete={n.parent ? () => act(n, 'delete') : undefined} onCancel={close} />
      }
      case 'updatePurchase':
        return <PurchaseDialog id={id} title={t('update_title', `${purchaseLabel(purchase!)}, ${say(n)}`)} roots={tree} node={n} purchase={purchase!}
          paid={calendar.trackBalances ? { accounts: paidAccounts(tree, items, calendar), was: purchase!.paidFrom ? { uid: purchase!.paidFrom, amount: purchase!.amount } : undefined } : undefined}
          onSave={p => savePurchase(purchase!, n, p) as Promise<string | void>}
          onDelete={() => setDlg({ act: 'delete', n, purchase })} onCancel={close} />
      case 'delete': {
        const confirmDelete = purchase
          ? () => { const bought = purchasesOf(n); const k = bought.indexOf(purchase)
            removePurchase(n, purchase, bought[k + 1] ? purchaseId(n, bought[k + 1]) : bought[k - 1] ? purchaseId(n, bought[k - 1]) : GRID) }
          : () => deleteRow(n)
        return (
          <Dialog id={id} title={t(purchase ? 'delete_purchase_title' : 'delete_title', say(n))}
            confirm={{ label: t('delete'), danger: true, onConfirm: confirmDelete }} onClose={close}>
            {purchase ? t('delete_purchase_body', purchaseNoun(purchase)) : withOne(n) ? t('delete_row_and_purchase', nameLabel(n.cat.name), withOne(n)) : t('delete_row_body', nameLabel(n.cat.name))}
          </Dialog>
        )
      }
    }
  }

  const colSpan = showEstimates ? 2 : 1
  const Heading = headingLevel === 4 ? 'h4' : 'h3'
  return (
    <div className="table-wrap">
      <div className="table-heading"><Heading id={`${idBase}-caption`} className="table-title" tabIndex={pageHead ? -1 : undefined}>{title}</Heading>{headingExtra}</div>
      {/* Only the table scrolls sideways (v0.4 review); no help text under it (v0.7 step 8). */}
      {/* A read-only table has no controls, so its scroll box takes focus to scroll by keyboard in every browser (v0.7 step 12). */}
      <div className={`table-box${pageHead ? ' page-head' : ''}`} {...(preview ? { tabIndex: 0, role: 'region', 'aria-labelledby': `${idBase}-heading` } : {})}>
        <table className={`table budget-table${day ? ' day-table' : ''}`} aria-labelledby={highlight ? `${idBase}-caption` : `${idBase}-heading ${idBase}-caption`}
          ref={gridRef} role={plain ? undefined : 'treegrid'}>
          <thead>
            {!day && range !== 'annual' && showEstimates && (
              <tr>
                <td />
                {periods.map(p => <th key={p.label} scope="colgroup" className={start.trim()} colSpan={colSpan} aria-label={p.fullLabel}>{p.label}</th>)}
                {actionCol && <td />}
              </tr>
            )}
            <tr>
              <th scope="col" className="name">{t('col_item')}</th>
              {range === 'annual' || (!day && !showEstimates)
                // One value per period (Annual, or estimates hidden): each period heads its own column (0007 §10).
                ? periods.map(p => <th key={p.label} scope="col" className={`num${start}`} aria-label={p.fullLabel}>{p.label}</th>)
                : periods.map(p => (
                  <Fragment key={p.label}>
                    {showEstimates && <th scope="col" className={`num${start}`}><span aria-hidden="true">{t('est_short')}</span><span className="sr-only">{t('est_long')}</span></th>}
                    <th scope="col" className={`num${showEstimates ? '' : start}`}><span aria-hidden="true">{t('act_short')}</span><span className="sr-only">{t('act_long')}</span></th>
                  </Fragment>
                ))}
              {actionCol && <th scope="col" className="name">{t('actions')}</th>}
            </tr>
          </thead>
          <tbody>
            {rows.length ? rows : <tr><td className="empty" colSpan={1 + periods.length * colSpan + (actionCol ? 1 : 0)}>{t('nothing_recorded')}</td></tr>}
          </tbody>
          {onDetails && (
            <tfoot>
              <tr className="row">
                <th scope="row" id={`${idBase}_row_details`} className="name">{t('details')}</th>
                {columns.map(p => (
                  <td key={p.from} className={`num${start}`} colSpan={colSpan}>
                    <Button type="button" className="secondary small" id={`details-${p.from}`} aria-label={t('details_for', p.fullLabel ?? p.label)}
                      aria-describedby={`${idBase}_row_details`} onClick={() => onDetails(p)}>{t('details')}</Button>
                  </td>
                ))}
                {total && <td className={start.trim()} colSpan={colSpan} />}
                {actionCol && <td />}
              </tr>
            </tfoot>
          )}
        </table>
      </div>
      {notice && <Banner kind="info" title={notice} />}
      {actions && <p className="status">{status}</p>}
      {highlightDialog()}
      {dlg && actionDialog(dlg)}
      {error && <p className="error">{error}</p>}
    </div>
  )
}
