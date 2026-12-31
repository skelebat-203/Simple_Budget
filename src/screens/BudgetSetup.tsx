import { t } from '../i18n'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { AmountField, Button, Dialog, ErrorSummary, focusFirstError, Toggle, type FieldError } from '../components/ui'
import { Accordion } from '../components/ui/Accordion'
import { BALANCES_ENABLED } from '../features'
import { Expander } from '../components/ui/Expander'
import { BudgetTable } from '../components/BudgetTable'
import { Balances } from '../components/Balances'
import { drawChoices, type DrawChoice } from '../budget/paidFrom'
import { announce, useAnnounce } from '../components/ui/announcer'
import { useFrozenFocus, useStickyHead } from '../components/ui/useStickyHead'
import { fireReward } from '../rewards/rewards'
import { remindersOnDevice, requestNotifications } from '../notifications'
import { categoryRepo, SETUP_CONFLICT_TEXT, SetupConflictError, saveSetup } from '../storage/repository'
import { dateBounds, expandName, MISC_MONTHS_DEFAULT, MISC_MONTHS_MAX, moneyError, NAME_MAX, parseAmount, slug } from '../budget/validate'
import type { AnnualColumns, BudgetItem, Category, DefaultRange, DueDay, Frequency, MonthBoundary } from '../storage/db'
import {
  buildTree, ancestors, dayChoices, domId, estimateTotal, flatten, formatAmount, FREQUENCIES, isTotal, liveCats, repeatedNames, scheduleClears,
  sample, scheduleKind, showDate, spokenName, subtree, WEEKDAYS, type Calendar, type Cat, type CatNode,
} from '../budget/tree'
import * as edit from '../budget/setupEdits'
import { nameLabel } from '../i18n/names'
import { savedMode, savedTheme, setMode, setTheme, type Mode, type Theme } from '../theme'

const RANGES: { value: DefaultRange; label: string }[] = [
  { value: 'week', label: t('range_week') }, { value: 'month', label: t('range_month') },
]
const ANNUAL_COLUMNS: { value: AnnualColumns; label: string }[] = [
  { value: 'calendar', label: t('cal_calendar') }, { value: 'rolling', label: t('cal_rolling') },
]
/** 0 to 12 months for the Misc grouping setting. */
const MISC_MONTH_CHOICES = Array.from({ length: MISC_MONTHS_MAX + 1 }, (_, n) => n)
const DAYS = WEEKDAYS
const BOUNDARIES: { value: MonthBoundary; label: string }[] = [
  { value: 'weeks', label: t('whole_weeks') },
  { value: 'calendar', label: t('calendar_month') },
]
const MONTH = { label: '', from: '', to: '', days: 30.44 }
/** The accordion sections (0019 §10). All start open except the budget table. */
type Section = 'table' | 'dates' | 'annual' | 'balances' | 'extras' | 'appearance' | 'preview'
const SECTIONS_OPEN: Record<Section, boolean> = { table: false, dates: true, annual: true, balances: true, extras: true, appearance: true, preview: true }
const MODES: { value: Mode; label: string }[] = [
  { value: 'device', label: t('mode_device') },
  { value: 'light', label: t('mode_light') },
  { value: 'dark', label: t('mode_dark') },
]
const THEMES: { value: Theme; label: string }[] = [
  { value: 'default', label: t('theme_default') },
  { value: 'glow', label: t('theme_glow') },
]
const onOff = (on: boolean) => on ? t('on') : t('off')
/** Ids of the draw order controls: {field}-{name}-{databaseId} (components.md). */
const drawId = (field: string, c: DrawChoice) => `${field}-${slug(c.name)}-${c.id}`
const ARROW_SIZE = 20
const ARROW_PATH = { up: 'M5 15l7-7 7 7', down: 'M5 9l7 7 7-7' }
/** A Savings draw order arrow button: a chevron, no text (its name says where the account moves). */
const Arrow = ({ dir }: { dir: 'up' | 'down' }) => (
  <svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" width={ARROW_SIZE} height={ARROW_SIZE}>
    <path fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" d={ARROW_PATH[dir]} />
  </svg>
)

/** Budget setup overlay (0007 §5). Edits a working copy; Save stores it and closes, Cancel drops it. */
export function BudgetSetup({ cats, items, defaultRange, calendar, rewardsEnabled, notificationsEnabled, onClose, onSaved, onBalancesSaved }: {
  cats: Category[]
  rewardsEnabled: boolean
  notificationsEnabled: boolean
  items: BudgetItem[]
  defaultRange: DefaultRange
  calendar: Calendar
  onClose: () => void
  onSaved: (charityMoved: number) => void
  /** The Balances dialog stored balances straight to the database; the screens behind reload. */
  onBalancesSaved: () => void
}) {
  const tableRef = useRef<HTMLTableElement>(null)
  useFrozenFocus(tableRef)
  // The dialog is the one vertical scroll: the table has no scroll of its own, and its header row stays at the top of the dialog.
  useStickyHead(tableRef, true)
  const bannerRef = useRef<HTMLDivElement>(null)
  const [original, setOriginal] = useState(() => cats.filter((c): c is Cat => typeof c.id === 'number'))
  const [work, setWork] = useState<Cat[]>(original)
  /** Estimate text as typed, by row id; rows not typed in show their stored estimate. */
  const [est, setEst] = useState<Record<number, string>>({})
  const [range, setRange] = useState(defaultRange)
  const [weekStart, setWeekStart] = useState(calendar.weekStart)
  const [boundary, setBoundary] = useState(calendar.monthBoundary)
  const [annualColumns, setAnnualColumns] = useState(calendar.annualColumns)
  const [miscMonths, setMiscMonths] = useState(calendar.miscMonths)
  const [track, setTrack] = useState(calendar.trackBalances === true)
  /** The Savings draw order list (0022 §7): the accounts as listed, each on or off. Only the order of the ticked ones is stored; the rest is display order. */
  const [drawList, setDrawList] = useState<DrawChoice[]>(() => drawChoices(buildTree(liveCats(original)), calendar.drawOrder))
  /** Stays false until the user changes the list, so an untouched budget keeps the default order (settings.drawOrder missing). */
  const [drawTouched, setDrawTouched] = useState(false)
  const [balancesOpen, setBalancesOpen] = useState(false)
  const [rewards, setRewards] = useState(rewardsEnabled)
  const [mode, setModeChoice] = useState(savedMode)
  const [theme, setThemeChoice] = useState(savedTheme)
  const [notify, setNotify] = useState(notificationsEnabled)
  const [notifyMsg, setNotifyMsg] = useState('')
  /** Categories whose "Create in" fields are showing (0009 §2). */
  const [shown, setShown] = useState<Set<number>>(new Set())
  const [create, setCreate] = useState<Record<number, { name: string; parent: number }>>({})
  /** Expanded rows; categories start open, subcategories collapsed (0007 §10). */
  const [expanded, setExpanded] = useState<Set<number>>(() => new Set(original.filter(c => c.parentId == null).map(c => c.id)))
  const expand = (id: number) => setExpanded(x => new Set(x).add(id))
  const toggleRow = (id: number) => setExpanded(x => { const n = new Set(x); if (n.has(id)) n.delete(id); else n.add(id); return n })
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [status, setStatus] = useState('')
  const [saveError, setSaveError] = useState('')
  const [saving, setSaving] = useState(false)
  /** Delete mode (0019 §5): the boxes mark rows to delete, and every other control waits. `marks` holds the marked row ids. */
  const [deleting, setDeleting] = useState(false)
  const [marks, setMarks] = useState<Set<number>>(new Set())
  const [sections, setSections] = useState(SECTIONS_OPEN)
  const toggleSection = (s: Section) => setSections(o => ({ ...o, [s]: !o[s] }))
  useAnnounce(status)
  useAnnounce(notifyMsg)
  useAnnounce(saveError)
  const [bounds] = useState(() => dateBounds(new Date()))
  /** Add tooltip dismissed with Escape until the pointer or focus leaves it (WCAG 1.4.13, v0.4 review). */
  const [tipOff, setTipOff] = useState<string | null>(null)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      const shown = [...document.querySelectorAll<HTMLElement>('.tip-wrap')].find(w => w.querySelector('.tooltip') && (w.matches(':hover') || w.matches(':focus-within')))
      if (!shown || shown.dataset.tip === tipOff) return
      // Only hide the tooltip: don't also close the dialog or leave the cell.
      e.preventDefault(); e.stopPropagation()
      setTipOff(shown.dataset.tip ?? null)
    }
    document.addEventListener('keydown', onKey, true)
    return () => document.removeEventListener('keydown', onKey, true)
  }, [tipOff])
  const focusAfter = useRef<string | null>(null)
  const setFocusId = (id: string) => { focusAfter.current = id }

  // Re-focus a control after its row moved in the table.
  useEffect(() => {
    if (!focusAfter.current) return
    document.getElementById(focusAfter.current)?.focus()
    focusAfter.current = null
  })

  // Rows deleted here are hidden from the table, but their purchases still show in the Preview (0019 §5).
  const roots = useMemo(() => buildTree(liveCats(work)), [work])
  const repeated = useMemo(() => repeatedNames(roots), [roots])
  const say = (n: CatNode) => spokenName(n, repeated)
  /** Items the user has selected, for the closed table's summary line (the rows with a box, as in `setupRow`). */
  const selectedCount = useMemo(() => flatten(roots).filter(n => !n.children.length && (n.parent || !n.cat.computed) && n.cat.selected).length, [roots])
  /** The list without accounts deleted in this dialog. */
  const drawShown = useMemo(() => { const live = new Set(drawChoices(roots, undefined).map(c => c.uid)); return drawList.filter(c => live.has(c.uid)) }, [roots, drawList])
  const drawOrder = drawShown.filter(c => c.on).map(c => c.uid)
  const estText = (c: Cat) => est[c.id] ?? (c.estimate != null ? String(c.estimate) : '')

  /** Store a row's typed estimate in the working copy (before it can move, §2.1). */
  function flush(cs: Cat[], id: number): Cat[] {
    if (!(id in est)) return cs
    const r = parseAmount(est[id], { allowNegative: false })
    if (!r.ok && r.reason !== 'empty') return cs
    setEst(e => { const rest = { ...e }; delete rest[id]; return rest })
    return edit.patch(cs, id, { estimate: r.ok ? r.value : undefined })
  }

  const leaves = (n: CatNode) => subtree(n).filter(x => !x.children.length)
  /** The boxes show the selected rows, or in delete mode the rows marked for deletion (a subcategory's box marks its items too). */
  const isChecked = (n: CatNode) => deleting ? subtree(n).every(x => marks.has(x.cat.id)) : leaves(n).every(x => x.cat.selected)
  const isMixed = (n: CatNode) => !isChecked(n) && (deleting ? subtree(n).some(x => marks.has(x.cat.id)) : leaves(n).some(x => x.cat.selected))
  const mark = (n: CatNode, on: boolean) => setMarks(m => { const next = new Set(m); subtree(n).forEach(x => on ? next.add(x.cat.id) : next.delete(x.cat.id)); return next })

  function startDelete() {
    if (deleting) return
    setMarks(new Set())
    setDeleting(true)
    setStatus(t('delete_mode'))
  }
  /** Delete and Cancel both end delete mode and put the table back; Delete first hides the marked rows (stored when Budget setup is saved, so its own Cancel undoes it). */
  function endDelete(apply: boolean) {
    const next = apply ? edit.setRemoved(work, marks) : work
    const n = next.filter(c => c.removed).length - work.filter(c => c.removed).length
    if (apply) setWork(next)
    setDeleting(false)
    setMarks(new Set())
    setFocusId('delete-items')
    setStatus(!apply ? t('nothing_deleted') : n ? t('deleted_items', n) : t('nothing_marked'))
  }

  function addRow(root: CatNode) {
    if (deleting) return
    const key = `create-${slug(root.cat.name)}`
    const c = create[root.cat.id] ?? { name: '', parent: root.cat.id }
    const name = expandName(c.name)
    if (!name) return
    const parent = flatten([root]).find(n => n.cat.id === c.parent) ?? root
    // A name deleted before comes back with its past purchases (X1), instead of "already exists".
    const back = edit.removedNamed(work, parent.cat.id, name)
    if (!back && edit.nameTaken(work, parent.cat.id, name)) {
      setErrors(e => ({ ...e, [key]: t('err_exists_in', name, nameLabel(parent.cat.name)) }))
      return
    }
    const r = back ? { cats: edit.patch(flush(work, parent.cat.id), back.id!, { removed: undefined, selected: true }), movedFrom: undefined } : edit.create(flush(work, parent.cat.id), name, parent.cat.id)
    setWork(r.cats)
    expand(parent.cat.id)
    setCreate(x => ({ ...x, [root.cat.id]: { name: '', parent: c.parent } }))
    setShown(x => { const n = new Set(x); n.delete(root.cat.id); return n })
    setFocusId(`${key}-add`)
    setErrors(e => { const rest = { ...e }; delete rest[key]; return rest })
    setStatus(r.movedFrom
      ? t('added_moved', name, nameLabel(r.movedFrom), nameLabel('Miscellaneous'))
      : t(back ? 'added_back' : 'added_to', name, nameLabel(parent.cat.name)))
  }

  async function save() {
    if (deleting) return
    setSaveError('')
    const errs: Record<string, string> = {}
    let final = work
    for (const n of flatten(roots)) {
      if (isTotal(n)) { final = edit.patch(final, n.cat.id, { estimate: undefined, frequency: undefined, autopay: undefined, dueDate: undefined, dueWeekday: undefined, dueDay: undefined, dueDay2: undefined }); continue }
      const due = n.cat.dueDate
      if (due && (!/^\d{4}-\d{2}-\d{2}$/.test(due) || due < bounds.min || due > bounds.max)) {
        errs[domId('due_date', n)] = t('err_due_date', dateLabel(n), say(n), showDate(bounds.min), showDate(bounds.max))
      }
      const text = estText(n.cat).trim()
      if (text === '') { final = edit.patch(final, n.cat.id, { estimate: undefined }); continue }
      const r = parseAmount(text, { allowNegative: false })
      if (r.ok) final = edit.patch(final, n.cat.id, { estimate: r.value })
      else errs[domId('estimate', n)] = moneyError(t('estimate_for', say(n)), r, `40  40+${sample(5.25)}  ${sample(1200)}`)
    }
    setErrors(errs)
    const list: FieldError[] = Object.entries(errs).map(([fieldId, message]) => ({ fieldId, message }))
    if (list.length) {
      // The errors are in the table: open it first, so the field to focus can be seen.
      setSections(o => ({ ...o, table: true }))
      requestAnimationFrame(() => focusFirstError(list, bannerRef.current))
      return
    }
    setSaving(true)
    let moved = 0
    try {
      moved = await saveSetup(final, original, { defaultRange: range, weekStart, monthBoundary: boundary, annualColumns, miscMonths, rewardsEnabled: rewards, notificationsEnabled: notify, trackBalances: track, ...(drawTouched ? { drawOrder } : {}) })
    } catch (e) {
      setSaving(false)
      setSaveError(e instanceof SetupConflictError ? SETUP_CONFLICT_TEXT : t('err_setup_save'))
      return
    }
    onSaved(moved)
  }

  // Preview reflects typed estimates that are already valid.
  const previewRoots = useMemo(() => buildTree(work.map(c => {
    if (!(c.id in est)) return c
    const r = parseAmount(est[c.id], { allowNegative: false })
    return r.ok ? { ...c, estimate: r.value } : r.reason === 'empty' ? { ...c, estimate: undefined } : c
  })), [work, est])

  const rows: ReactNode[] = []
  const addRows = (n: CatNode) => {
    if (n.cat.name === 'Net Income') return
    rows.push(setupRow(n))
    if (!expanded.has(n.cat.id)) return
    n.children.forEach(addRows)
    // Every category gets a Create row, Taxes included (0007 §10).
    if (!n.parent) rows.push(createRow(n))
  }
  roots.forEach(addRows)

  function setupRow(n: CatNode) {
    const total = isTotal(n)
    // Prefixed so the ids stay unique while the Budget table is open behind this dialog (as the highlight dialog's `hl_` prefix does).
    const nameId = domId('setup_name', n)
    const estId = domId('estimate', n)
    const label = nameLabel(n.cat.name)
    // Categories always expand (they hold a Create row), Taxes included (v0.4 step 10).
    const expandable = n.children.length > 0 || !n.parent
    return (
      <tr key={n.cat.id} className={`row depth-${n.depth}${expandable ? ' group' : ''}`}
        data-id={n.cat.id} aria-level={n.depth + 1} aria-expanded={expandable ? expanded.has(n.cat.id) : undefined}>
        <th scope="row" id={nameId} className={`name clr-${n.cat.color}`}>
          <span className="name-line">
            {(deleting ? !!n.parent : (n.parent || !n.cat.computed)) && (
              <label className="hit">
                <input type="checkbox" className="checkbox" id={domId('select', n)}
                  aria-label={t(deleting ? (n.children.length ? 'delete_and_items' : 'delete_name') : n.children.length ? 'select_all_items' : 'select_name', say(n))} aria-describedby={nameId}
                  checked={isChecked(n)} ref={el => { if (el) el.indeterminate = isMixed(n) }}
                  onChange={e => deleting ? mark(n, e.target.checked) : setWork(edit.setSelected(work, n.cat.id, e.target.checked))} />
              </label>
            )}
            {expandable
              ? <Expander iconEnd open={expanded.has(n.cat.id)} onToggle={() => toggleRow(n.cat.id)} id={domId('setup_expand', n)}
                label={say(n) === label ? undefined : say(n)} describedBy={nameId}>{label}</Expander>
              : <span>{label}</span>}
          </span>
        </th>
        <td>
          {total
            ? n.parent && <span>{formatAmount(estimateTotal(n, MONTH)) || sample(0)} <span className="help">{t('per_month')}</span></span>
            : <>
              <AmountField id={estId} className="amount" allowNegative={false} value={estText(n.cat)}
                aria-label={t('estimate_for', say(n))} aria-describedby={errors[estId] ? `${nameId} ${estId}-error_msg` : nameId}
                aria-invalid={!!errors[estId] || undefined} readOnly={deleting} aria-disabled={deleting || undefined}
                onChange={e => { if (!deleting) setEst(x => ({ ...x, [n.cat.id]: e.target.value })) }} />
              {errors[estId] && <p id={`${estId}-error_msg`} className="error">{errors[estId]}</p>}
            </>}
        </td>
        <td>
          {!total && (
            <span className="pre">
              <span aria-hidden="true">{t('per')}</span>
              <select className="input" id={domId('recurrence', n)} aria-label={t('recurrence_for', say(n))} aria-describedby={nameId}
                value={n.cat.frequency ?? 'month'} aria-disabled={deleting || undefined}
                onChange={e => !deleting && setWork(edit.patch(work, n.cat.id, { frequency: e.target.value as Frequency, ...scheduleClears(n.cat, e.target.value as Frequency) }))}>
                {FREQUENCIES.map(f => <option key={f.value} value={f.value}>{f.label}</option>)}
              </select>
            </span>
          )}
        </td>
        <td>
          {!total && (
<label className="hit">
            <input type="checkbox" className="checkbox" id={domId('autopay', n)} aria-label={t('autopay_for', say(n))} aria-describedby={nameId}
              checked={!!n.cat.autopay} aria-disabled={deleting || undefined} onChange={e => !deleting && setWork(edit.patch(work, n.cat.id, { autopay: e.target.checked }))} />
            </label>
          )}
        </td>
        <td>{!total && scheduleCell(n)}</td>
      </tr>
    )
  }

  /**
   * A balance saved straight to the database (the Balances dialog): take its fields, and the row's new change time, into both copies of the row.
   * The original copy then matches the database, so Budget setup's own Save sees no change in the row and cannot undo or refuse it,
   * and a row also edited here is still written with the new balance.
   */
  async function balancesSaved(ids: number[]) {
    const fresh = new Map((await categoryRepo.list()).map(c => [c.id, c]))
    const take = (c: Cat): Cat => {
      const f = ids.includes(c.id) ? fresh.get(c.id) : undefined
      return f ? { ...c, openingBalance: f.openingBalance, balanceAsOf: f.balanceAsOf, balanceSetAt: f.balanceSetAt, updatedAt: f.updatedAt } : c
    }
    setOriginal(o => o.map(take))
    setWork(w => w.map(take))
    onBalancesSaved()
  }

  function changeDraw(uid: string, change: (c: DrawChoice) => DrawChoice) {
    setDrawTouched(true)
    setDrawList(list => list.map(c => (c.uid === uid ? change(c) : c)))
  }
  /** Swap an account with its neighbour in the shown list (Up and Down; no dragging). */
  function moveDraw(c: DrawChoice, dir: -1 | 1) {
    const i = drawShown.indexOf(c)
    const other = drawShown[i + dir]
    if (!other) return
    setDrawTouched(true)
    setDrawList(list => { const next = [...list]; const a = next.findIndex(x => x.uid === c.uid), b = next.findIndex(x => x.uid === other.uid); [next[a], next[b]] = [next[b], next[a]]; return next })
    setFocusId(drawId(dir < 0 ? 'draw_up' : 'draw_down', c))
  }

  /** "Next pay date" for Income, "Next due date" for Savings and Expenses (0008 §3.2). */
  function dateLabel(n: CatNode) { return t((ancestors(n)[0] ?? n).cat.name === 'Income' ? 'next_pay_date' : 'next_due_date') }

  /** Schedule column: the control for the row's recurrence (0008 §3.2). */
  function scheduleCell(n: CatNode) {
    const kind = scheduleKind(n.cat.frequency ?? 'month')
    if (kind === 'none') return null
    const set = (p: Partial<Cat>) => { if (!deleting) setWork(edit.patch(work, n.cat.id, p)) }
    const off = deleting || undefined // delete mode: the control waits (aria-disabled), and `set` ignores changes
    const word = (ancestors(n)[0] ?? n).cat.name === 'Income' ? 'pay' : 'due'
    const dayOpt = (d: DueDay) => <option key={d} value={String(d)}>{d === 'last' ? t('last') : d}</option>
    const toDay = (v: string): DueDay | undefined => v === '' ? undefined : v === 'last' ? 'last' : Number(v)
    const field = (label: string, control: ReactNode) => (
      <span className="sched-field"><span className="sched-label" aria-hidden="true">{label}</span>{control}</span>
    )
    const daySelect = (key: 'dueDay' | 'dueDay2', label: string, choices: DueDay[]) => {
      const id = domId(key === 'dueDay' ? 'due_day' : 'due_day2', n)
      return field(label,
        <select className="input" id={id} aria-label={t('for_row', label, say(n))} aria-describedby={domId('setup_name', n)} value={String(n.cat[key] ?? '')} aria-disabled={off}
          onChange={e => set({ [key]: toDay(e.target.value) })}>
          <option value="">{t('not_set')}</option>
          {choices.map(dayOpt)}
        </select>)
    }
    if (kind === 'weekday') {
      const id = domId('due_weekday', n)
      return field(t(`${word}_weekday_label`),
        <select className="input" id={id} aria-label={t('for_row', t(`${word}_weekday_label`), say(n))} aria-describedby={domId('setup_name', n)} value={n.cat.dueWeekday ?? ''} aria-disabled={off}
          onChange={e => set({ dueWeekday: e.target.value === '' ? undefined : Number(e.target.value) })}>
          <option value="">{t('not_set')}</option>
          {WEEKDAYS.map((d, i) => <option key={d} value={i}>{d}</option>)}
        </select>)
    }
    if (kind === 'day') return daySelect('dueDay', t(`${word}_monthday_label`), dayChoices(1, 27, true))
    if (kind === 'two-days') {
      return (
        <span className="sched-pair">
          {daySelect('dueDay', t('payment_1'), dayChoices(1, 15, false))}
          {daySelect('dueDay2', t('payment_2'), dayChoices(16, 27, true))}
        </span>
      )
    }
    const dueId = domId('due_date', n)
    return field(dateLabel(n), <>
      <input type="date" className="input" id={dueId} min={bounds.min} max={bounds.max} value={n.cat.dueDate ?? ''}
        aria-label={t('for_row', dateLabel(n), say(n))} aria-invalid={!!errors[dueId] || undefined} aria-disabled={off} readOnly={deleting}
        aria-describedby={errors[dueId] ? `${domId('setup_name', n)} ${dueId}-error_msg` : domId('setup_name', n)}
        onChange={e => set({ dueDate: e.target.value || undefined })} />
      {errors[dueId] && <p id={`${dueId}-error_msg`} className="error">{errors[dueId]}</p>}
    </>)
  }

  function createRow(root: CatNode) {
    const base = `create-${slug(root.cat.name)}`
    const c = create[root.cat.id] ?? { name: '', parent: root.cat.id }
    const err = errors[base]
    const open = shown.has(root.cat.id)
    const empty = !c.name.trim()
    const reveal = () => {
      if (deleting) return
      setShown(x => new Set(x).add(root.cat.id))
      setFocusId(base)
      announce(t('fields_added'))
    }
    /** Cancel hides the fields, drops what was typed and returns focus to Add. */
    const cancel = () => {
      if (deleting) return
      setShown(x => { const n = new Set(x); n.delete(root.cat.id); return n })
      setCreate(x => ({ ...x, [root.cat.id]: { name: '', parent: root.cat.id } }))
      setErrors(e => { const rest = { ...e }; delete rest[base]; return rest })
      setFocusId(`${base}-add`)
      announce(t('fields_removed'))
    }
    const set = (p: Partial<typeof c>) => { if (!deleting) setCreate(x => ({ ...x, [root.cat.id]: { ...c, ...p } })) }
    const off = deleting || undefined // delete mode: the control waits (aria-disabled), and the handlers above ignore it
    /** The Create row has no row header of its own: its controls are described by the category's (digital_accessibility.md, Tables). */
    const key = domId('setup_name', root)
    return (
      <tr key={`create-${root.cat.id}`} className={`row create depth-1 clr-${root.cat.color}`} aria-level={2}>
        <td colSpan={5}>
          <div className="create-row">
            {open && <div className="create-fields">
            <div className="create-field">
              <label className="label" htmlFor={base}>{t('create_in', nameLabel(root.cat.name))}</label>
              <input id={base} className="input" maxLength={NAME_MAX} spellCheck autoComplete="off" value={c.name} readOnly={deleting} aria-disabled={off}
                aria-invalid={!!err || undefined} aria-describedby={err ? `${key} ${base}-error_msg` : key}
                onChange={e => set({ name: e.target.value })}
                onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addRow(root) } }} />
            </div>
            <div className="create-field">
              <label className="label" htmlFor={`${base}-parent`}>{t('add_to')}<span className="sr-only"> {t('in_name', nameLabel(root.cat.name))}</span></label>
              <select id={`${base}-parent`} className="input" aria-describedby={key} value={c.parent} aria-disabled={off} onChange={e => set({ parent: Number(e.target.value) })}>
                {[root, ...root.children].map(row => <option key={row.cat.id} value={row.cat.id}>{nameLabel(row.cat.name)}</option>)}
              </select>
            </div>
            {/* While disabled, Save shows and is described by a tooltip on hover or focus (v0.4 step 10). */}
            <span className={`tip-wrap create-save${tipOff === base ? ' tip-off' : ''}`} data-tip={base}
              onMouseLeave={() => setTipOff(t => t === base ? null : t)} onBlur={() => setTipOff(t => t === base ? null : t)}>
              <Button type="button" className="secondary" id={`${base}-save`} aria-disabled={empty || deleting || undefined}
                aria-label={t('save_new_in', nameLabel(root.cat.name))}
                aria-describedby={empty ? `${key} ${base}-tooltip` : `${key} ${base}`} onClick={() => addRow(root)}>{t('save')}</Button>
              {empty && <span id={`${base}-tooltip`} role="tooltip" className="tooltip">{t('first_enter', nameLabel(root.cat.name))}</span>}
            </span>
            </div>}
            {err && open && <p id={`${base}-error_msg`} className="error">{err}</p>}
            <Button type="button" className="secondary" id={`${base}-add`} aria-disabled={off} aria-label={t(open ? 'cancel_adding' : 'add_to_name', nameLabel(root.cat.name))} aria-describedby={key}
              onClick={open ? cancel : reveal}>{open ? t('cancel') : t('add')}</Button>
          </div>
        </td>
      </tr>
    )
  }

  const errorList = Object.entries(errors).filter(([k]) => k.startsWith('estimate-') || k.startsWith('due_date-')).map(([fieldId, message]) => ({ fieldId, message }))

  return (
    // In delete mode Escape and a click outside end delete mode, not the dialog; Cancel and Save wait.
    <Dialog id="setup" title={t('budget_setup')} className="setup" onClose={deleting ? () => endDelete(false) : onClose} footerClassName="sticky-footer"
      buttons={<>
        <Button type="button" className="secondary" aria-disabled={deleting || undefined} onClick={deleting ? undefined : onClose}>{t('cancel')}</Button>
        <Button type="button" aria-disabled={deleting || undefined} onClick={save} disabled={saving}>{saving ? t('saving') : t('save')}</Button>
      </>}>
      <>
        <ErrorSummary ref={bannerRef} errors={errorList} reveal={() => setSections(o => ({ ...o, table: true }))} />
        <p id="setup-help" className="help">{t('setup_help')}</p>
        <p className="status">{status}</p>

        {/* Five accordion sections (0019 §10); all start open except the budget table. In delete mode the table's header waits. */}
        <Accordion id="setup-table" title={t('budget_table')} summary={selectedCount === 1 ? t('selected_one') : t('selected_many', selectedCount)}
          open={sections.table} onToggle={() => toggleSection('table')} waiting={deleting} flush>
        <div className="setup-delete">
          <Button type="button" className="secondary" id="delete-items" aria-disabled={deleting || undefined} aria-describedby={deleting ? 'delete-help' : undefined}
            onClick={startDelete}>{t('delete_items')}</Button>
          {deleting && <p id="delete-help" className="help">{t('delete_help')}</p>}
        </div>

        <div className="table-box page-head setup-table-box">
          <table ref={tableRef} className="table setup-table" aria-labelledby="setup-title" role="treegrid" aria-describedby="setup-help">
            <thead>
              <tr>
                <th scope="col">{t('col_item')}</th>
                <th scope="col">{t('col_estimate')}</th>
                <th scope="col">{t('col_recurrence')}</th>
                <th scope="col">{t('col_autopay')}</th>
                <th scope="col">{t('col_schedule')}</th>
              </tr>
            </thead>
            <tbody>{rows}</tbody>
          </table>
        </div>

        {deleting && (
          <div className="setup-delete-actions">
            <Button type="button" className="secondary" id="delete-cancel" aria-label={t('cancel_deleting')} onClick={() => endDelete(false)}>{t('cancel')}</Button>
            <Button type="button" className="danger" id="delete-confirm" aria-label={t('delete_marked')} onClick={() => endDelete(true)}>{t('delete')}</Button>
          </div>
        )}
        </Accordion>

        {/* Delete mode: everything below the table waits (inert: not focusable or clickable). */}
        <div className="setup-sections" inert={deleting || undefined}>
        <Accordion id="setup-dates" title={t('dates_ranges')} summary={`${DAYS[weekStart]} · ${BOUNDARIES.find(b => b.value === boundary)?.label} · ${RANGES.find(r => r.value === range)?.label}`}
          open={sections.dates} onToggle={() => toggleSection('dates')}>
          <div className="field">
            <label className="label" htmlFor="week_start">{t('week_starts')}</label>
            <select id="week_start" className="input" value={weekStart} onChange={e => setWeekStart(Number(e.target.value))}>
              {DAYS.map((d, i) => <option key={d} value={i}>{d}</option>)}
            </select>
          </div>
          <Toggle above name={t('month_boundaries')} options={BOUNDARIES} value={boundary} onChange={setBoundary}
            hint={t('boundaries_hint')} />
          <Toggle above name={t('default_range')} options={RANGES} value={range} onChange={setRange} />
        </Accordion>

        <Accordion id="setup-annual" title={t('annual_table')} summary={t(annualColumns === 'rolling' ? 'annual_summary_rolling' : 'annual_summary_calendar', miscMonths)}
          open={sections.annual} onToggle={() => toggleSection('annual')}>
          <Toggle above name={t('annual_columns')} options={ANNUAL_COLUMNS} value={annualColumns} onChange={setAnnualColumns}
            hint={t('annual_columns_hint')} />
          <div className="field">
            <label htmlFor="misc_months" className="label">{t('misc_months_label')}</label>
            <select id="misc_months" className="input" value={miscMonths} aria-describedby="misc_months-help" onChange={e => setMiscMonths(Number(e.target.value))}>
              {MISC_MONTH_CHOICES.map(n => <option key={n} value={n}>{n === MISC_MONTHS_DEFAULT ? t('n_default', n) : n}</option>)}
            </select>
            <p id="misc_months-help" className="help">{t('misc_months_help')}</p>
          </div>
        </Accordion>

        {BALANCES_ENABLED && (
          <Accordion id="setup-balances" title="beta Balances" summary={track ? `On · ${drawOrder.length ? `Draw order: ${drawShown.filter(c => c.on).map(c => c.name).join(', ')}` : 'No automatic draw'}` : 'Off'}
            open={sections.balances} onToggle={() => toggleSection('balances')}>
            <div className="field">
              <label className="check">
                <input type="checkbox" id="track_balances" checked={track} aria-describedby="track_balances-help"
                  onChange={e => { setTrack(e.target.checked); if (e.target.checked) setBalancesOpen(true) }} />
                Track balances
              </label>
              <p id="track_balances-help" className="help">Shows what is left over each month, and the balance of each savings account and debt.</p>
            </div>
            {track && (
              <>
                <fieldset className="fieldset draw-order" aria-describedby="draw-help">
                  <legend className="legend">Savings draw order</legend>
                  <p id="draw-help" className="help">When a month’s spending is more than its income, the shortfall comes out of the accounts ticked here, from the top. Retirement, HSA and FSA accounts are never drawn automatically; choose them in Paid from.</p>
                  <ul className="plain-list draw-list">
                    {drawShown.map((c, i) => {
                      return (
                        <li key={c.uid} className="draw-row">
                          <label className="check">
                            <input type="checkbox" id={drawId('draw_on', c)} aria-label={`Include ${c.name}`} checked={c.on}
                              onChange={e => changeDraw(c.uid, x => ({ ...x, on: e.target.checked }))} />
                            {c.name}
                          </label>
                          <Button type="button" className="secondary icon" id={drawId('draw_up', c)} aria-label={`Move ${c.name} up`} aria-disabled={i === 0 || undefined}
                            onClick={() => moveDraw(c, -1)}><Arrow dir="up" /></Button>
                          <Button type="button" className="secondary icon" id={drawId('draw_down', c)} aria-label={`Move ${c.name} down`} aria-disabled={i === drawShown.length - 1 || undefined}
                            onClick={() => moveDraw(c, 1)}><Arrow dir="down" /></Button>
                        </li>
                      )
                    })}
                  </ul>
                </fieldset>
                <div className="field">
                  <Button type="button" className="secondary" id="balances-setup" aria-haspopup="dialog" onClick={() => setBalancesOpen(true)}>Balances</Button>
                </div>
              </>
            )}
          </Accordion>
        )}

        <Accordion id="setup-extras" title={t('rewards_reminders')} summary={t('extras_summary', onOff(rewards), onOff(notify))}
          open={sections.extras} onToggle={() => toggleSection('extras')}>
          <div className="field">
            <label className="check">
              <input type="checkbox" id="rewards" checked={rewards} onChange={e => setRewards(e.target.checked)} />
              {t('rewards_label')}
            </label>
            <Button type="button" className="secondary small" id="reward-preview" onClick={() => fireReward(true)}>{t('preview_reward')}</Button>
          </div>
          <div className="field">
            <label className="check">
              <input type="checkbox" id="notifications" checked={notify} aria-describedby="notifications-help"
                onChange={async e => {
                  if (!e.target.checked) { setNotify(false); setNotifyMsg(''); return }
                  // Permission is asked here, from the click (0008 §6).
                  const r = await requestNotifications()
                  setNotify(r === 'granted')
                  setNotifyMsg(r === 'granted' ? '' : r === 'denied'
                    ? remindersOnDevice()
                    ? t('blocked_app')
                    : t('blocked_browser')
                    : t('no_notifications'))
                }} />
              {t('daily_reminder')}
            </label>
            <p id="notifications-help" className="help">{remindersOnDevice()
              ? t('reminder_help')
              : t('reminder_help_web')}</p>
            {notifyMsg && <p className="status">{notifyMsg}</p>}
          </div>
        </Accordion>

        <Accordion id="setup-appearance" title={t('appearance')} summary={`${THEMES.find(x => x.value === theme)!.label} · ${MODES.find(m => m.value === mode)!.label}`}
          open={sections.appearance} onToggle={() => toggleSection('appearance')}>
          {/* Both apply and save at once, whatever Budget setup's Save or Cancel does later. */}
          <Toggle above name={t('mode')} options={MODES} value={mode} onChange={m => { setMode(m); setModeChoice(m) }}
            hint={t('mode_hint')} />
          <Toggle above name={t('theme')} options={THEMES} value={theme} onChange={v => { setTheme(v); setThemeChoice(v) }} />
        </Accordion>

        <Accordion id="setup-preview" title={t('preview')} open={sections.preview} onToggle={() => toggleSection('preview')} flush>
          <BudgetTable roots={previewRoots} items={items} range={range} showEstimates idBase="preview" headingLevel={4} preview pageHead
            calendar={{ weekStart, monthBoundary: boundary, annualColumns, miscMonths }} />
        </Accordion>
        </div>

        {saveError && <p className="error">{saveError}</p>}
        {/* The balances are stored when the dialog's Save is pressed, whatever Budget setup's Save or Cancel does later. */}
        {balancesOpen && (
          <Balances roots={roots} items={items} calendar={{ weekStart, monthBoundary: boundary, annualColumns, miscMonths, trackBalances: true, drawOrder: drawTouched ? drawOrder : calendar.drawOrder }}
            onSaved={balancesSaved} onClose={() => setBalancesOpen(false)} />
        )}
      </>
    </Dialog>
  )
}
