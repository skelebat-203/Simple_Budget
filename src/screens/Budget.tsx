import { useEffect, useMemo, useRef, useState } from 'react'
import type { BudgetItem, Range } from '../storage/db'
import { isoDate, parseIso, periodsFor, rangeHasEstimates, shiftRange, type Calendar, type CatNode, type Period } from '../budget/tree'
import { groupMisc } from '../budget/miscGroup'
import { dateBounds } from '../budget/validate'
import { reconcileBudget } from '../budget/paidFrom'
import { Balances } from '../components/Balances'
import { BudgetTable } from '../components/BudgetTable'
import { MiscBreakdown } from '../components/MiscBreakdown'
import { Button, Toggle } from '../components/ui'

/** Day lists the chosen day's purchases (0019 §6). Today's are also under the Add purchase form. */
const RANGES: { value: Range; label: string }[] = [
  { value: 'day', label: 'Day' },
  { value: 'week', label: 'Week' },
  { value: 'month', label: 'Month' },
  { value: 'annual', label: 'Annual' },
]

const Chevron = ({ dir }: { dir: 'left' | 'right' }) => (
  <svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" width="20" height="20">
    <path fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" d={dir === 'left' ? 'M15 5l-7 7 7 7' : 'M9 5l7 7-7 7'} />
  </svg>
)

/** Noun for the Previous / Next button names. */
const UNIT: Record<Range, string> = { day: 'day', week: 'week', month: 'month', annual: 'year' }

/** The Annual table's columns are calendar months, so its Left Over and draws are worked in calendar months, whatever Month boundaries says. With whole-week months a Month row and its Annual cell can therefore differ, as the two tables' own rows already do. */
const annualMonths = (c: Calendar): Calendar => ({ ...c, monthBoundary: 'calendar' })

/** The range a Details button opens (0019 §7). */
const CLOSER: Partial<Record<Range, Range>> = { annual: 'month', month: 'week', week: 'day' }

export function Budget({ roots, items, range, onRangeChange, calendar, onChanged }: {
  roots: CatNode[]
  onChanged: () => void
  calendar: Calendar
  items: BudgetItem[]
  range: Range
  onRangeChange: (r: Range) => void
}) {
  const [showEstimates, setShowEstimates] = useState(false)
  /** The Balances work (0022), only while Track balances is on: draw records for the tables, and the Left Over row. */
  const reconciled = useMemo(() => (calendar.trackBalances ? reconcileBudget(roots, items, range === 'annual' ? annualMonths(calendar) : calendar) : undefined), [roots, items, calendar, range])
  const [balancesOpen, setBalancesOpen] = useState(false)
  // Date nav (0007 §9.5): the shown range contains `anchor`; defaults to today.
  const [anchor, setAnchor] = useState(() => new Date())
  const [bounds] = useState(() => dateBounds(new Date()))
  /** Set when the browser can't open its calendar from a button: the date field shows instead. */
  const [fallback, setFallback] = useState(false)
  const dateInput = useRef<HTMLInputElement>(null)
  const pickerButton = useRef<HTMLButtonElement>(null)
  const { columns, total, navTitle } = periodsFor(range, anchor, calendar)
  const rolling = range === 'annual' && calendar.annualColumns === 'rolling'
  const unit = rolling ? '12 months' : UNIT[range]
  /** Annual: Incidentals items bought in few months are counted in the Misc row (0019 §8). */
  const misc = range === 'annual' ? groupMisc(roots, items, columns, calendar.miscMonths) : null
  const shown = total ?? columns[0]
  const prev = shiftRange(range, anchor, calendar, -1)
  const next = shiftRange(range, anchor, calendar, 1)
  /** The range title opens the browser's calendar directly (0008 §5). */
  const openCalendar = () => {
    const input = dateInput.current
    try {
      if (!input || typeof input.showPicker !== 'function') throw new Error('unsupported')
      input.showPicker()
    } catch { setFallback(true) }
  }
  const closer = CLOSER[range]
  const showTitle = useRef(false)
  function openDetails(p: Period, to: Range) {
    showTitle.current = true
    // With whole weeks, a calendar month's first days can belong to the month before; its last day never does.
    setAnchor(parseIso(range === 'annual' ? p.to : p.from))
    onRangeChange(to)
  }
  // The Details button is gone once the range changes: focus goes to the new table's heading, which names the period.
  useEffect(() => {
    if (!showTitle.current) return
    showTitle.current = false
    document.getElementById('budget-caption')?.focus()
  }, [range, anchor])
  /** The Balances button sits in the Month and Annual table headings (0022 §6). */
  const withBalances = !!calendar.trackBalances && (range === 'month' || range === 'annual')
  const pick = (v: string) => { if (v && v >= bounds.min && v <= bounds.max) setAnchor(parseIso(v)) }
  return (
    <section className="panel wide" aria-labelledby="budget-heading">
      <h2 id="budget-heading" className="sr-only">Budget</h2>
      <div className="toolbar">
        <Toggle four name="Range" options={RANGES} value={range} onChange={onRangeChange} />
      </div>
      <div className="date-row">
        <nav className="toolbar" aria-label="Date range">
          <Button type="button" className="secondary icon" disabled={shown.from <= bounds.min} onClick={() => setAnchor(prev)}
            aria-label={`Previous ${unit}`}>
            <Chevron dir="left" />
          </Button>
          {/* The title opens the browser calendar; the date input is a hidden helper the calendar attaches to. */}
          <span className="date-nav-title">
            <button type="button" className="btn secondary" ref={pickerButton} id="nav_date-button"
              aria-label={`${navTitle}, choose a date`} onClick={openCalendar}>
              {navTitle}
            </button>
            <input type="date" ref={dateInput} id="nav_date" className={fallback ? 'input' : 'date-helper'}
              tabIndex={fallback ? 0 : -1} aria-hidden={fallback ? undefined : true} aria-label={rolling ? 'Go to date: shows the 12 months that end with its month' : `Go to date: shows the ${UNIT[range]} that contains it`}
              min={bounds.min} max={bounds.max} value={isoDate(anchor)}
              onChange={e => { pick(e.target.value); if (!fallback) pickerButton.current?.focus() }} />
          </span>
          <Button type="button" className="secondary icon" disabled={shown.to >= bounds.max} onClick={() => setAnchor(next)}
            aria-label={`Next ${unit}`}>
            <Chevron dir="right" />
          </Button>
        </nav>
      </div>
      {/* Estimates exist only in Week and Month, so the toggle shows only there (0004, roadmap v0.4). It sits at the right of the table heading. */}
      <BudgetTable date={anchor} roots={misc?.roots ?? roots} items={misc?.items ?? items} reconciled={reconciled} range={range} showEstimates={showEstimates} calendar={calendar} onChanged={onChanged} pageHead
        onDetails={closer && (p => openDetails(p, closer))}
        headingExtra={(rangeHasEstimates(range) || withBalances) && (
          <div className="heading-extra">
            {rangeHasEstimates(range) && (
              <label className="check">
                <input type="checkbox" checked={showEstimates} onChange={e => setShowEstimates(e.target.checked)} />
                Show estimates
              </label>
            )}
            {withBalances && <Button type="button" className="secondary small" id="balances-button" aria-haspopup="dialog" onClick={() => setBalancesOpen(true)}>Balances</Button>}
          </div>
        )} />
      {balancesOpen && <Balances roots={roots} items={items} calendar={calendar} onSaved={onChanged} onClose={() => setBalancesOpen(false)} />}
      {misc && <MiscBreakdown rows={misc.rows} calendar={calendar} date={anchor} onChanged={onChanged} />}
    </section>
  )
}
