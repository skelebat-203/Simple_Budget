import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { applyImport, ImportError, money, previewImport, type ExistingChoice, type ImportOptions, type PlanItem, type Snapshot, type TargetChoice, type Workbook } from '../../import'
import { dateBounds } from '../../budget/validate'
import { dateLocale, t } from '../../i18n'
import { nameLabel } from '../../i18n/names'
import { Banner, Button, Dialog, Toggle } from '../ui'
import { announce } from '../ui/announcer'
import { addedRows, categoryGroups, choicePath, choiceValue, flatPlaces, goesToGroups, parentRoots, places, toChoice } from './choices'
import { ItemCard, SheetItems } from './ImportItems'
import { CHECK_TITLES, LOST_VALUES_TITLE, lostValuesText, monthsText, rangeText } from './text'

/** What the review returns when the import was written. */
export interface ImportDone { purchases: number; categories: number; undated: number; removed: number }

const KIND: Record<string, string> = { month: t('kind_month'), week: t('kind_week'), day: t('kind_day'), annual: t('kind_annual'), skipped: t('kind_skipped') }
const EXISTING: { value: ExistingChoice; label: string }[] = [{ value: 'skip', label: t('do_not_import') }, { value: 'overwrite', label: t('overwrite') }, { value: 'merge', label: t('merge') }]
const EXISTING_SAID: Record<ExistingChoice, string> = { skip: t('said_skip'), overwrite: t('said_overwrite'), merge: t('said_merge') }
const MONTHS = Array.from({ length: 12 }, (_, i) => i + 1)
const monthText = (m: number) => new Date(2000, m - 1, 1).toLocaleDateString(dateLocale, { month: 'long' })

type Section = 'cleaned' | 'checks' | 'cells' | 'columns' | 'sheets' | 'year' | 'existing' | 'rows'
type View = 'all' | 'sheet'
/** Groups of "Rows and where they go" by how the app placed each item before any choice (human, 2026-11-29). */
type Group = 'need' | 'match' | 'new'
const GROUPS: { id: Group; title: string }[] = [{ id: 'need', title: t('group_need') }, { id: 'match', title: t('group_match') }, { id: 'new', title: t('group_new') }]
const groupOf = (it: PlanItem): Group => (it.how === 'need' ? 'need' : it.how === 'new' ? 'new' : 'match')
const domKey = (key: string) => `item-${key.replace(/[^\w-]/g, '_')}`

/** A section of the review: a native expander with its status line (prototype 0018). */
function Sec({ id, title, status, attn, open, onOpen, children }: {
  id: Section; title: string; status: string; attn?: boolean; open: boolean; onOpen: (open: boolean) => void; children: ReactNode
}) {
  return (
    <details className="review-sec" id={`review-${id}`} open={open} onToggle={e => { if (e.currentTarget.open !== open) onOpen(e.currentTarget.open) }}>
      <summary><span className="review-sec-title">{title}</span> <span className={`review-status${attn ? ' attn' : ''}`}>{status}</span></summary>
      <div className="review-sec-body">{children}</div>
    </details>
  )
}

/** Review dialog (0017, prototype 0018): one expander per part; only "Rows and where they go" starts open. Nothing is written until Import. */
export function ImportReview({ fileName, workbook, snapshot, onCancel, onDone, onFail }: {
  fileName: string
  workbook: Workbook
  snapshot: Snapshot
  onCancel: () => void
  onDone: (done: ImportDone) => void
  /** The write failed; nothing was saved. */
  onFail: (message: string) => void
}) {
  const [options, setOptions] = useState<ImportOptions>({})
  const [yearText, setYearText] = useState<string | null>(null)
  const [yearError, setYearError] = useState('')
  const [open, setOpen] = useState<Partial<Record<Section, boolean>>>({ rows: true })
  const [view, setView] = useState<View>('all')
  const [openGroups, setOpenGroups] = useState<Partial<Record<Group, boolean>>>({ need: true })
  const [placeErrors, setPlaceErrors] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)
  const pending = useRef('')
  const lostSaid = useRef(false)
  const [tick, setTick] = useState(0)

  const plan = useMemo(() => previewImport(workbook, snapshot, options), [workbook, snapshot, options])
  // The same plan without the row choices: an item stays in its group (Matched, New) while the user changes where it goes.
  const { year, excludedSheets, sheetMonths, existing } = options
  const base = useMemo(() => previewImport(workbook, snapshot, { year, excludedSheets, sheetMonths, existing }), [workbook, snapshot, year, excludedSheets, sheetMonths, existing])
  const groupKey = useMemo(() => new Map(base.items.map(it => [it.key, groupOf(it)])), [base])
  const tree = useMemo(() => places(snapshot.categories), [snapshot.categories])
  const itemTargets = useMemo(() => options.itemTargets ?? {}, [options.itemTargets])
  const targets = useMemo(() => options.targets ?? {}, [options.targets])
  const added = useMemo(() => addedRows([...Object.values(itemTargets), ...Object.values(targets)]), [itemTargets, targets])
  const goesTo = useMemo(() => goesToGroups(tree, added), [tree, added])
  const catGroups = useMemo(() => categoryGroups(tree, added), [tree, added])
  const flat = useMemo(() => flatPlaces(goesTo), [goesTo])
  const excluded = new Set(options.excludedSheets ?? [])
  const { purchases, newCategories, undated, byRoot } = plan.summary
  const amounts = byRoot.map(r => `${nameLabel(r.name)} ${money(r.total)}`).join(' · ')
  const unplaced = plan.unplaced.length
  const needItems = plan.items.filter(i => i.how === 'need')
  const lostText = plan.lostValues.cells ? lostValuesText(plan.lostValues.cells, plan.lostValues.sheets) : ''
  const blocked = unplaced > 0 || !!yearError || purchases === 0
  const sheetName = (i: number) => plan.sheets[i]?.name.trim() || t('sheet')
  const setSec = (id: Section, on: boolean) => setOpen(o => ({ ...o, [id]: on }))

  // ----- summary and its polite announcement -----
  const summaryTitle = unplaced ? t('need_place', needItems.length || unplaced) : purchases === 0 ? t('nothing_import') : t('ready_import')
  const summaryLine = unplaced || purchases === 0 ? `${summaryTitle}.` : `${summaryTitle}. ${t('ready_counts', purchases, newCategories, amounts)}`
  useEffect(() => {
    // The lost-values warning goes out once, with the first summary, so neither replaces the other in the one live region.
    const lost = lostText && !lostSaid.current ? `${LOST_VALUES_TITLE}. ${lostText}` : ''
    lostSaid.current = true
    announce(`${lost} ${pending.current} ${summaryLine}`.trim())
    pending.current = ''
  }, [summaryLine, tick, lostText])

  const change = (patch: Partial<ImportOptions>, said = '') => {
    pending.current = said
    setOptions(o => ({ ...o, ...patch }))
    setTick(t => t + 1)
  }

  // ----- sheets and year -----
  const toggleSheet = (index: number, on: boolean) =>
    change({ excludedSheets: on ? (options.excludedSheets ?? []).filter(i => i !== index) : [...(options.excludedSheets ?? []), index] }, t(on ? 'sheet_included' : 'sheet_left_out', sheetName(index)))
  const setMonth = (index: number, m: number) => change({ sheetMonths: { ...options.sheetMonths, [index]: m } }, t('sheet_covers', sheetName(index), monthText(m)))
  const bounds = dateBounds(snapshot.today)
  function typeYear(text: string) {
    setYearText(text)
    const n = Number(text)
    const min = Number(bounds.min.slice(0, 4)), max = Number(bounds.max.slice(0, 4))
    if (/^\d{4}$/.test(text.trim()) && n >= min && n <= max) { setYearError(''); change({ year: n }) }
    else { const e = t('err_year', min, max); setYearError(e); announce(e) }
  }
  const annual = plan.sheets.find(s => s.included && s.kind === 'annual')
  const fillText = !annual?.fills ? '' : annual.fills.length === 12 ? t('fills_every')
    : annual.fills.length === 0 ? t('fills_none')
    : t('fills_some', monthsText(annual.fills))
  const budgetSheets = plan.sheets.filter(s => s.kind !== 'skipped')

  // ----- data already in the app (rule 9) -----
  const withData = plan.sheets.filter(s => s.included && s.existing)
  const choiceOf = (i: number): ExistingChoice => plan.sheets[i].existing?.choice ?? 'merge'
  const setExisting = (indexes: number[], v: ExistingChoice, said: string) =>
    change({ existing: { ...options.existing, ...Object.fromEntries(indexes.map(i => [i, v])) } }, said)
  const allChoice = withData.length && withData.every(s => choiceOf(s.index) === choiceOf(withData[0].index)) ? choiceOf(withData[0].index) : null
  const rangesText = (s: (typeof plan.sheets)[number]) => s.kind === 'annual' ? monthsText(s.fills ?? []) : s.existing!.ranges.map(r => rangeText(r.from, r.to)).join('; ')
  const overwriting = withData.filter(s => s.existing!.choice === 'overwrite')
  const overwriteCount = overwriting.reduce((n, s) => n + s.existing!.purchases, 0)
  const summaryNotes = [
    undated > 0 && t(undated === purchases ? 'undated_all_note' : 'undated_note_n', undated),
    overwriteCount > 0 && t('removes_first', overwriteCount),
  ].filter(Boolean).join(' ')

  // ----- rows and where they go (rules 5 and 6) -----
  const itemsInSheet = (i: number) => plan.items.filter(it => it.sheets.includes(i))
  const rowsIn = (it: PlanItem, sheet: number) => it.rows.filter(k => k.startsWith(`${sheet}:`))
  const sheetValue = (it: PlanItem, sheet: number) => {
    const vals = [...new Set(rowsIn(it, sheet).map(k => choiceValue(targets[k])))]
    return vals.length === 1 ? vals[0] : ''
  }
  function setItem(it: PlanItem, c: TargetChoice | undefined, said: string) {
    const next = { ...itemTargets }
    if (c) next[it.key] = c; else delete next[it.key]
    change({ itemTargets: next }, said)
  }
  function setSheetItem(it: PlanItem, sheet: number, value: string, said: string) {
    const next = { ...targets }
    const c = value ? toChoice(value, it.name) : undefined
    for (const k of rowsIn(it, sheet)) { if (c) next[k] = c; else delete next[k] }
    change({ targets: next }, said)
  }
  const sheetNotes = (it: PlanItem) => it.sheets.flatMap(i => {
    const v = sheetValue(it, i)
    return v ? [t('sheet_differs', sheetName(i), choicePath(tree, toChoice(v, it.name)).split(' › ').pop()!)] : []
  })
  const allLabel = (it: PlanItem) => choicePath(tree, itemTargets[it.key]) || it.paths.join('; ')

  // ----- import -----
  async function write() {
    setConfirming(false)
    setBusy(true)
    try {
      const r = await applyImport(plan)
      onDone({ purchases: r.purchases, categories: r.categories, undated, removed: r.removed })
    } catch (e) {
      onFail(e instanceof ImportError ? t('error_is', e.message) : t('err_import_save'))
    }
  }
  function doImport() {
    if (busy) return
    if (blocked) {
      if (unplaced) {
        setPlaceErrors(true); setView('all'); setSec('rows', true); setOpenGroups(g => ({ ...g, need: true }))
        const first = needItems[0]
        requestAnimationFrame(() => document.getElementById(first ? `${domKey(first.key)}-goes` : 'review-rows')?.focus())
        announce(first ? t('err_name_place', first.name) : summaryLine)
      } else if (yearError) { setSec('year', true); requestAnimationFrame(() => document.getElementById('import-year')?.focus()); announce(yearError) }
      else announce(summaryLine)
      return
    }
    if (overwriting.length) { setConfirming(true); return }
    void write()
  }

  const losses = plan.checks.filter(c => c.loss)
  const others = plan.checks.filter(c => !c.loss)
  const cleanedRows = plan.cleaned.reduce((n, c) => n + c.rows, 0)

  return createPortal(
    <Dialog id="import-review" title={t('review_import')} onClose={onCancel} className="review" describedBy="review-file" footerClassName="sticky-footer"
      buttons={<>
        <Button type="button" className="secondary" onClick={onCancel}>{t('cancel')}</Button>
        <Button type="button" aria-disabled={blocked || undefined} aria-describedby="review-summary" onClick={doImport}>{t('import')}</Button>
      </>}>
      <p id="review-file" className="review-file">{t('review_file', fileName, workbook.format.toUpperCase(), workbook.sheets.length)}</p>
      {lostText && <Banner kind="warn" title={LOST_VALUES_TITLE}><p>{lostText}</p></Banner>}
      <Banner id="review-summary" kind={unplaced || purchases === 0 ? 'warn' : 'info'} title={summaryTitle}>
        {unplaced
          ? <p>{needItems.length === 1 ? t('choose_where_one', needItems[0].name) : t('choose_where_each')}</p>
          : purchases === 0
            ? <p>{t('no_purchases')}</p>
            : <>
              <p>{t('will_add', purchases, newCategories)}</p>
              <ul className="review-amounts">{byRoot.map(r => <li key={r.name}><span>{nameLabel(r.name)}</span> <strong>{money(r.total)}</strong></li>)}</ul>
              {summaryNotes && <p>{summaryNotes}</p>}
            </>}
      </Banner>
      {losses.map(c => (
        <Banner key={c.kind} kind="warn" title={CHECK_TITLES[c.kind](c.lines.length)}>
          <ul className="import-help">{c.lines.map(l => <li key={l}>{l}</li>)}</ul>
        </Banner>
      ))}

      {cleanedRows > 0 && (
        <Sec id="cleaned" title={t('cleaned_title', cleanedRows)} status={t('cleaned_status')} open={!!open.cleaned} onOpen={v => setSec('cleaned', v)}>
          <ul className="import-help">
            {plan.cleaned.map(c => <li key={`${c.from}→${c.to}`}>{t(c.existing ? 'cleaned_line_match' : 'cleaned_line', c.from, c.to, c.rows)}</li>)}
          </ul>
        </Sec>
      )}

      {others.length > 0 && (
        <Sec id="checks" title={t('things_check')} status={t('kinds_n', others.length)} open={!!open.checks} onOpen={v => setSec('checks', v)}>
          {others.map(c => (
            <details key={c.kind} className="review-sec review-sub">
              <summary><span className="review-sec-title">{CHECK_TITLES[c.kind](c.lines.length)}</span></summary>
              <div className="review-sec-body"><ul className="import-help">{c.lines.map(l => <li key={l}>{l}</li>)}</ul></div>
            </details>
          ))}
        </Sec>
      )}

      {plan.notImported.length > 0 && (
        <Sec id="cells" title={t('cells_title')} status={t('cells_n', plan.notImported.length)} open={!!open.cells} onOpen={v => setSec('cells', v)}>
          <Banner kind="warn" title={t('cells_banner')} />
          <p className="help">{t('cells_help')}</p>
          <ul className="import-help">
            {plan.notImported.map(c => <li key={`${c.sheet}!${c.cell}`}><strong>{c.sheet}!{c.cell}</strong> - {t(c.reason === 'Error value' ? 'reason_error' : 'reason_amount')}</li>)}
          </ul>
        </Sec>
      )}

      {plan.ignoredColumns.length > 0 && (
        <Sec id="columns" title={t('columns_title')} status={t('columns_n', plan.ignoredColumns.length)} open={!!open.columns} onOpen={v => setSec('columns', v)}>
          <ul className="import-help">
            {plan.ignoredColumns.map(c => <li key={`${c.sheet}-${c.column}`}>{t('column_line', c.header || t('column_n', c.column), c.sheet.trim(), c.column)}</li>)}
          </ul>
        </Sec>
      )}

      <Sec id="sheets" title={t('sheets_title')} status={t('sheets_included', budgetSheets.filter(s => !excluded.has(s.index)).length, budgetSheets.length)} open={!!open.sheets} onOpen={v => setSec('sheets', v)}>
        <p className="help">{t('sheets_help')}</p>
        <ul className="sheet-list">
          {plan.sheets.map(s => (
            <li key={s.index} className={s.kind === 'skipped' ? 'sheet-card skipped' : 'sheet-card'}>
              <label className="check">
                <input type="checkbox" checked={s.kind !== 'skipped' && !excluded.has(s.index)} disabled={s.kind === 'skipped'} onChange={e => toggleSheet(s.index, e.target.checked)} />
                <span>{s.name.trim() || t('sheet')}<span className="sheet-kind">{KIND[s.kind]}</span></span>
              </label>
              {s.kind === 'month' && (
                <div className="field">
                  <label htmlFor={`sheet-month-${s.index}`} className="label">{t('month_of', s.name.trim() || t('sheet'))}</label>
                  <select id={`sheet-month-${s.index}`} className="input" value={s.month} onChange={e => setMonth(s.index, Number(e.target.value))}>
                    {MONTHS.map(m => <option key={m} value={m}>{monthText(m)}</option>)}
                  </select>
                </div>
              )}
              {(s.kind === 'week' || s.kind === 'day') && <p className="help">{t('month_from_dates')}</p>}
              {s.kind === 'annual' && <p className="help">{t('fills_months')}</p>}
            </li>
          ))}
        </ul>
        {fillText && <Banner kind="info" title={fillText} />}
      </Sec>

      {plan.needsYear && (
        <Sec id="year" title={t('year')} status={yearText ?? String(plan.year)} attn={!!yearError} open={!!open.year || !!yearError} onOpen={v => setSec('year', v)}>
          <div className="field narrow-field">
            <label htmlFor="import-year" className="label">{t('year')}<span aria-hidden="true"> *</span></label>
            <p id="year-help" className="help">{t('year_help')}</p>
            <input id="import-year" className="input" inputMode="numeric" value={yearText ?? String(plan.year)} aria-required="true"
              aria-invalid={yearError ? true : undefined} aria-describedby={yearError ? 'year-help year-error' : 'year-help'} onChange={e => typeYear(e.target.value)} />
            {yearError && <p id="year-error" className="error">{yearError}</p>}
          </div>
        </Sec>
      )}

      <Sec id="existing" title={t('already_title')} status={withData.length ? t('already_status', withData.length, allChoice ? EXISTING.find(e => e.value === allChoice)!.label : t('mixed')) : t('none')}
        open={!!open.existing} onOpen={v => setSec('existing', v)}>
        {withData.length === 0
          ? <p className="help">{t('no_overlap')}</p>
          : <>
            <p className="help">{withData.length > 1 ? t('overlap_many', withData.length) : t('overlap_one')}</p>
            {withData.length > 1 && (
              <Toggle card stacked name={t('all_n_sheets', withData.length)} options={EXISTING} value={allChoice}
                onChange={v => setExisting(withData.map(s => s.index), v, t('all_sheets_said', EXISTING_SAID[v]))} />
            )}
            {withData.map(s => (
              <div key={s.index} className="existing-card">
                <Toggle card stacked name={sheetName(s.index)} hint={t('has_from', rangesText(s), s.existing!.purchases)} options={EXISTING} value={s.existing!.choice}
                  onChange={v => setExisting([s.index], v, `${sheetName(s.index)}: ${EXISTING_SAID[v]}.`)} />
                {s.existing!.choice === 'overwrite' && (
                  <Banner kind="warn" title={t('overwrite_warn', rangesText(s), s.existing!.purchases)} />
                )}
              </div>
            ))}
          </>}
      </Sec>

      <Sec id="rows" title={t('rows_title')} status={needItems.length ? t('items_need', plan.items.length, needItems.length) : t('items_n', plan.items.length)}
        attn={needItems.length > 0} open={!!open.rows} onOpen={v => setSec('rows', v)}>
        <p className="help">{t('rows_help')}</p>
        <div className="review-view"><Toggle name={t('show')} options={[{ value: 'all', label: t('all_sheets') }, { value: 'sheet', label: t('by_sheet') }]} value={view} onChange={setView} /></div>
        {view === 'all'
          ? GROUPS.map(g => {
            const list = plan.items.filter(it => (groupKey.get(it.key) ?? groupOf(it)) === g.id)
            if (!list.length) return null
            const waiting = g.id === 'need' ? list.filter(it => it.how === 'need').length : 0
            return (
              <details key={g.id} className="review-sec review-sub" id={`review-group-${g.id}`} open={!!openGroups[g.id]}
                onToggle={e => { const on = e.currentTarget.open; if (on !== !!openGroups[g.id]) setOpenGroups(o => ({ ...o, [g.id]: on })) }}>
                <summary><span className="review-sec-title">{g.title}</span> <span className={`review-status${waiting ? ' attn' : ''}`}>{waiting ? t('items_need', list.length, waiting) : t('items_n', list.length)}</span></summary>
                <div className="review-sec-body item-list">
                  {list.map(it => (
                    <ItemCard key={it.key} item={it} domId={domKey(it.key)} places={tree} goesTo={goesTo} categories={catGroups} parents={parentRoots(tree)}
                      choice={itemTargets[it.key]} sheetNotes={sheetNotes(it)} invalid={placeErrors && it.how === 'need'} onChoice={(c, said) => setItem(it, c, said)} />
                  ))}
                </div>
              </details>
            )
          })
          : plan.sheets.filter(s => s.included && itemsInSheet(s.index).length).map(s => (
            <details key={s.index} className="review-sec review-sub">
              <summary><span className="review-sec-title">{sheetName(s.index)}</span> <span className="review-status">{t('items_n', itemsInSheet(s.index).length)}</span></summary>
              <div className="review-sec-body">
                <SheetItems sheet={{ index: s.index, name: sheetName(s.index) }} items={itemsInSheet(s.index)} places={tree} options={flat}
                  values={new Map(itemsInSheet(s.index).map(it => [it.key, sheetValue(it, s.index)]))} allLabel={allLabel}
                  onChoice={(it, v, said) => setSheetItem(it, s.index, v, said)} />
              </div>
            </details>
          ))}
      </Sec>

      {confirming && (
        <Dialog id="import-overwrite" title={t('overwrite_title')} onClose={() => setConfirming(false)}
          confirm={{ label: t('overwrite_import'), danger: true, onConfirm: () => void write() }}>
          {t('overwrite_confirm', overwriteCount, overwriting.map(rangesText).join('; '))}
        </Dialog>
      )}
    </Dialog>,
    document.body,
  )
}
