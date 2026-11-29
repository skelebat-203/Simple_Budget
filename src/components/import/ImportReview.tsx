import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { applyImport, ImportError, money, monthName, previewImport, type ExistingChoice, type ImportOptions, type PlanItem, type Snapshot, type TargetChoice, type Workbook } from '../../import'
import { dateBounds } from '../../budget/validate'
import { Banner, Button, Dialog, Toggle } from '../ui'
import { announce } from '../ui/announcer'
import { addedRows, categoryGroups, choicePath, choiceValue, flatPlaces, goesToGroups, parentRoots, places, toChoice } from './choices'
import { ItemCard, SheetItems } from './ImportItems'
import { CHECK_TITLES, LOST_VALUES_TITLE, lostValuesText, monthsText, plural, rangeText } from './text'

/** What the review returns when the import was written. */
export interface ImportDone { purchases: number; categories: number; undated: number; removed: number }

const KIND: Record<string, string> = { month: 'Month sheet', week: 'Week sheet', day: 'Day sheet', annual: 'Annual sheet (Jan to Dec)', skipped: 'Not a budget sheet, so it is skipped' }
const EXISTING: { value: ExistingChoice; label: string }[] = [{ value: 'skip', label: 'Do not import' }, { value: 'overwrite', label: 'Overwrite' }, { value: 'merge', label: 'Merge' }]
const EXISTING_SAID: Record<ExistingChoice, string> = { skip: 'do not import', overwrite: 'overwrite', merge: 'merge' }
const MONTHS = Array.from({ length: 12 }, (_, i) => i + 1)

type Section = 'cleaned' | 'checks' | 'cells' | 'columns' | 'sheets' | 'year' | 'existing' | 'rows'
type View = 'all' | 'sheet'
/** Groups of "Rows and where they go" by how the app placed each item before any choice (human, 2026-11-29). */
type Group = 'need' | 'match' | 'new'
const GROUPS: { id: Group; title: string }[] = [{ id: 'need', title: 'Needs a place' }, { id: 'match', title: 'Matched' }, { id: 'new', title: 'New' }]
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
  const amounts = byRoot.map(r => `${r.name} ${money(r.total)}`).join(' · ')
  const unplaced = plan.unplaced.length
  const needItems = plan.items.filter(i => i.how === 'need')
  const lostText = plan.lostValues.cells ? lostValuesText(plan.lostValues.cells, plan.lostValues.sheets) : ''
  const blocked = unplaced > 0 || !!yearError || purchases === 0
  const sheetName = (i: number) => plan.sheets[i]?.name.trim() || 'Sheet'
  const setSec = (id: Section, on: boolean) => setOpen(o => ({ ...o, [id]: on }))

  // ----- summary and its polite announcement -----
  const summaryTitle = unplaced ? `${plural(needItems.length || unplaced, 'row')} ${(needItems.length || unplaced) === 1 ? 'needs' : 'need'} a place` : purchases === 0 ? 'Nothing to import' : 'Ready to import'
  const summaryLine = unplaced || purchases === 0 ? `${summaryTitle}.` : `${summaryTitle}. ${plural(purchases, 'purchase')}, ${plural(newCategories, 'new row')}. ${amounts}.`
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
    change({ excludedSheets: on ? (options.excludedSheets ?? []).filter(i => i !== index) : [...(options.excludedSheets ?? []), index] }, `${sheetName(index)} ${on ? 'included' : 'left out'}.`)
  const setMonth = (index: number, m: number) => change({ sheetMonths: { ...options.sheetMonths, [index]: m } }, `${sheetName(index)} covers ${monthName(m)}.`)
  const bounds = dateBounds(snapshot.today)
  function typeYear(text: string) {
    setYearText(text)
    const n = Number(text)
    const min = Number(bounds.min.slice(0, 4)), max = Number(bounds.max.slice(0, 4))
    if (/^\d{4}$/.test(text.trim()) && n >= min && n <= max) { setYearError(''); change({ year: n }) }
    else { const e = `Invalid: Year use a four-digit year from ${min} to ${max}`; setYearError(e); announce(e) }
  }
  const annual = plan.sheets.find(s => s.included && s.kind === 'annual')
  const fillText = !annual?.fills ? '' : annual.fills.length === 12 ? 'The Annual sheet fills every month.'
    : annual.fills.length === 0 ? 'Every month has a month sheet, so the Annual sheet adds nothing.'
    : `${monthsText(annual.fills)} come from the Annual sheet (one purchase per row, dated the 1st). The other months use their month sheets.`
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
    undated > 0 && `${undated === purchases ? `All ${undated} have` : `${undated} have`} no date in the file, so they are placed on the first day of their week or month and marked in the Day table.`,
    overwriteCount > 0 && `It first removes ${plural(overwriteCount, 'purchase')} already in the app.`,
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
    return v ? [`The ${sheetName(i)} sheet uses a different choice (${choicePath(tree, toChoice(v, it.name)).split(' › ').pop()}).`] : []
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
      onFail(e instanceof ImportError ? `Error: ${e.message}` : 'Error: The import couldn’t be saved. Your existing data was not changed.')
    }
  }
  function doImport() {
    if (busy) return
    if (blocked) {
      if (unplaced) {
        setPlaceErrors(true); setView('all'); setSec('rows', true); setOpenGroups(g => ({ ...g, need: true }))
        const first = needItems[0]
        requestAnimationFrame(() => document.getElementById(first ? `${domKey(first.key)}-goes` : 'review-rows')?.focus())
        announce(first ? `Error: ${first.name} needs a place.` : summaryLine)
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
    <Dialog id="import-review" title="Review import" onClose={onCancel} className="review" describedBy="review-file" footerClassName="sticky-footer"
      buttons={<>
        <Button type="button" className="secondary" onClick={onCancel}>Cancel</Button>
        <Button type="button" aria-disabled={blocked || undefined} aria-describedby="review-summary" onClick={doImport}>Import</Button>
      </>}>
      <p id="review-file" className="review-file">{fileName} ({workbook.format.toUpperCase()}, {plural(workbook.sheets.length, 'sheet')}). Nothing is saved until you choose Import.</p>
      {lostText && <Banner kind="warn" title={LOST_VALUES_TITLE}><p>{lostText}</p></Banner>}
      <Banner id="review-summary" kind={unplaced || purchases === 0 ? 'warn' : 'info'} title={summaryTitle}>
        {unplaced
          ? <p>Choose where {needItems.length === 1 ? `“${needItems[0].name}”` : 'each of them'} goes, or choose Do not import it. You can’t import until every row has an answer.</p>
          : purchases === 0
            ? <p>The sheets and choices so far have no purchases to add.</p>
            : <>
              <p>This will add <strong>{plural(purchases, 'purchase')}</strong> and <strong>{plural(newCategories, 'new row')}</strong>:</p>
              <ul className="review-amounts">{byRoot.map(r => <li key={r.name}><span>{r.name}</span> <strong>{money(r.total)}</strong></li>)}</ul>
              {summaryNotes && <p>{summaryNotes}</p>}
            </>}
      </Banner>
      {losses.map(c => (
        <Banner key={c.kind} kind="warn" title={CHECK_TITLES[c.kind](c.lines.length)}>
          <ul className="import-help">{c.lines.map(l => <li key={l}>{l}</li>)}</ul>
        </Banner>
      ))}

      {cleanedRows > 0 && (
        <Sec id="cleaned" title={`Cleaned ${plural(cleanedRows, 'name')}`} status="spelling, spaces, accents, abbreviations" open={!!open.cleaned} onOpen={v => setSec('cleaned', v)}>
          <ul className="import-help">
            {plan.cleaned.map(c => <li key={`${c.from}→${c.to}`}>{c.from} → {c.to} ({plural(c.rows, 'row')}{c.existing ? ', matches your existing item' : ''})</li>)}
          </ul>
        </Sec>
      )}

      {others.length > 0 && (
        <Sec id="checks" title="Things to check" status={plural(others.length, 'kind')} open={!!open.checks} onOpen={v => setSec('checks', v)}>
          {others.map(c => (
            <details key={c.kind} className="review-sec review-sub">
              <summary><span className="review-sec-title">{CHECK_TITLES[c.kind](c.lines.length)}</span></summary>
              <div className="review-sec-body"><ul className="import-help">{c.lines.map(l => <li key={l}>{l}</li>)}</ul></div>
            </details>
          ))}
        </Sec>
      )}

      {plan.notImported.length > 0 && (
        <Sec id="cells" title="Cells not imported" status={plural(plan.notImported.length, 'cell')} open={!!open.cells} onOpen={v => setSec('cells', v)}>
          <Banner kind="warn" title="Cells with errors were found in the import. These will not be imported." />
          <p className="help">Check these cells in the original file.</p>
          <ul className="import-help">
            {plan.notImported.map(c => <li key={`${c.sheet}!${c.cell}`}><strong>{c.sheet}!{c.cell}</strong> - {c.reason}</li>)}
          </ul>
        </Sec>
      )}

      {plan.ignoredColumns.length > 0 && (
        <Sec id="columns" title="Columns not imported" status={plural(plan.ignoredColumns.length, 'column')} open={!!open.columns} onOpen={v => setSec('columns', v)}>
          <ul className="import-help">
            {plan.ignoredColumns.map(c => <li key={`${c.sheet}-${c.column}`}>{c.header || `Column ${c.column}`} ({c.sheet.trim()}, column {c.column})</li>)}
          </ul>
        </Sec>
      )}

      <Sec id="sheets" title="Sheets to import" status={`${budgetSheets.filter(s => !excluded.has(s.index)).length} of ${budgetSheets.length} included`} open={!!open.sheets} onOpen={v => setSec('sheets', v)}>
        <p className="help">Untick a sheet to leave it out. Change the month if the app guessed wrong. Dates always come from the sheet.</p>
        <ul className="sheet-list">
          {plan.sheets.map(s => (
            <li key={s.index} className={s.kind === 'skipped' ? 'sheet-card skipped' : 'sheet-card'}>
              <label className="check">
                <input type="checkbox" checked={s.kind !== 'skipped' && !excluded.has(s.index)} disabled={s.kind === 'skipped'} onChange={e => toggleSheet(s.index, e.target.checked)} />
                <span>{s.name.trim() || 'Sheet'}<span className="sheet-kind">{KIND[s.kind]}</span></span>
              </label>
              {s.kind === 'month' && (
                <div className="field">
                  <label htmlFor={`sheet-month-${s.index}`} className="label">Month of {s.name.trim() || 'Sheet'}</label>
                  <select id={`sheet-month-${s.index}`} className="input" value={s.month} onChange={e => setMonth(s.index, Number(e.target.value))}>
                    {MONTHS.map(m => <option key={m} value={m}>{monthName(m)}</option>)}
                  </select>
                </div>
              )}
              {(s.kind === 'week' || s.kind === 'day') && <p className="help">Month comes from its dates.</p>}
              {s.kind === 'annual' && <p className="help">Fills the months that have no month sheet.</p>}
            </li>
          ))}
        </ul>
        {fillText && <Banner kind="info" title={fillText} />}
      </Sec>

      {plan.needsYear && (
        <Sec id="year" title="Year" status={yearText ?? String(plan.year)} attn={!!yearError} open={!!open.year || !!yearError} onOpen={v => setSec('year', v)}>
          <div className="field narrow-field">
            <label htmlFor="import-year" className="label">Year<span aria-hidden="true"> *</span></label>
            <p id="year-help" className="help">The month and annual sheets have no year.</p>
            <input id="import-year" className="input" inputMode="numeric" value={yearText ?? String(plan.year)} aria-required="true"
              aria-invalid={yearError ? true : undefined} aria-describedby={yearError ? 'year-help year-error' : 'year-help'} onChange={e => typeYear(e.target.value)} />
            {yearError && <p id="year-error" className="error">{yearError}</p>}
          </div>
        </Sec>
      )}

      <Sec id="existing" title="Already in the app" status={withData.length ? `${plural(withData.length, 'sheet')} · ${allChoice ? EXISTING.find(e => e.value === allChoice)!.label : 'mixed choices'}` : 'none'}
        open={!!open.existing} onOpen={v => setSec('existing', v)}>
        {withData.length === 0
          ? <p className="help">None of the included sheets overlap data already in the app.</p>
          : <>
            <p className="help">The app already has purchases in the dates of {plural(withData.length, 'sheet')}. Choose what to do for each sheet{withData.length > 1 ? ', or all of them at once' : ''}.</p>
            {withData.length > 1 && (
              <Toggle card stacked name={`All ${withData.length} sheets`} options={EXISTING} value={allChoice}
                onChange={v => setExisting(withData.map(s => s.index), v, `All sheets: ${EXISTING_SAID[v]}.`)} />
            )}
            {withData.map(s => (
              <div key={s.index} className="existing-card">
                <Toggle card stacked name={sheetName(s.index)} hint={`The app has ${plural(s.existing!.purchases, 'purchase')} from ${rangesText(s)}.`} options={EXISTING} value={s.existing!.choice}
                  onChange={v => setExisting([s.index], v, `${sheetName(s.index)}: ${EXISTING_SAID[v]}.`)} />
                {s.existing!.choice === 'overwrite' && (
                  <Banner kind="warn" title={`Overwrite removes the ${plural(s.existing!.purchases, 'purchase')} from ${rangesText(s)}, then adds this sheet’s purchases. It can’t be undone.`} />
                )}
              </div>
            ))}
          </>}
      </Sec>

      <Sec id="rows" title="Rows and where they go" status={`${plural(plan.items.length, 'item')}${needItems.length ? ` · ${needItems.length} need${needItems.length === 1 ? 's' : ''} a place` : ''}`}
        attn={needItems.length > 0} open={!!open.rows} onOpen={v => setSec('rows', v)}>
        <p className="help">Each item is listed once. A choice here applies to every sheet. Switch to By sheet to change one sheet.</p>
        <div className="review-view"><Toggle name="Show" options={[{ value: 'all', label: 'All sheets' }, { value: 'sheet', label: 'By sheet' }]} value={view} onChange={setView} /></div>
        {view === 'all'
          ? GROUPS.map(g => {
            const list = plan.items.filter(it => (groupKey.get(it.key) ?? groupOf(it)) === g.id)
            if (!list.length) return null
            const waiting = g.id === 'need' ? list.filter(it => it.how === 'need').length : 0
            return (
              <details key={g.id} className="review-sec review-sub" id={`review-group-${g.id}`} open={!!openGroups[g.id]}
                onToggle={e => { const on = e.currentTarget.open; if (on !== !!openGroups[g.id]) setOpenGroups(o => ({ ...o, [g.id]: on })) }}>
                <summary><span className="review-sec-title">{g.title}</span> <span className={`review-status${waiting ? ' attn' : ''}`}>{plural(list.length, 'item')}{waiting ? ` · ${waiting} without a place` : ''}</span></summary>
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
              <summary><span className="review-sec-title">{sheetName(s.index)}</span> <span className="review-status">{plural(itemsInSheet(s.index).length, 'item')}</span></summary>
              <div className="review-sec-body">
                <SheetItems sheet={{ index: s.index, name: sheetName(s.index) }} items={itemsInSheet(s.index)} places={tree} options={flat}
                  values={new Map(itemsInSheet(s.index).map(it => [it.key, sheetValue(it, s.index)]))} allLabel={allLabel}
                  onChoice={(it, v, said) => setSheetItem(it, s.index, v, said)} />
              </div>
            </details>
          ))}
      </Sec>

      {confirming && (
        <Dialog id="import-overwrite" title="Overwrite existing data?" onClose={() => setConfirming(false)}
          confirm={{ label: 'Overwrite and import', danger: true, onConfirm: () => void write() }}>
          This removes {plural(overwriteCount, 'purchase')} that {overwriteCount === 1 ? 'is' : 'are'} already in the app ({overwriting.map(rangesText).join('; ')}) before importing. It can’t be undone.
        </Dialog>
      )}
    </Dialog>,
    document.body,
  )
}
