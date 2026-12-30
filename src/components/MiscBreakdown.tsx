import { useEffect, useRef, useState } from 'react'
import { formatAmount, periodsFor, type Calendar } from '../budget/tree'
import type { MiscRow } from '../budget/miscGroup'
import { slug } from '../budget/validate'
import { pinItem, RowInUseError } from '../storage/repository'
import { isSyncBusy } from '../storage/sync/controller'
import { useAnnounce } from './ui/announcer'
import { Button } from './ui'
import { SYNC_BUSY } from './BudgetTable'
import { useFrozenFocus, useStickyHead } from './ui/useStickyHead'

/**
 * Misc. Breakdown under the Annual table (0014, M5 option A; 0019 §8): one row per Incidentals item counted in the
 * Misc row (bought in `calendar.miscMonths` months or fewer of the 12 shown), then a Miscellaneous row for purchases saved
 * without an item. The rows add up to the Misc row. "Save for future" gives an item its own Annual row.
 */
export function MiscBreakdown({ rows, calendar, date, onChanged }: {
  rows: MiscRow[]
  calendar: Calendar
  /** A day in the 12 months shown. */
  date: Date
  onChanged: () => void
}) {
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  useAnnounce(status)
  useAnnounce(error)
  const tableRef = useRef<HTMLTableElement>(null)
  useStickyHead(tableRef, true)
  useFrozenFocus(tableRef)
  const focusAfter = useRef<string | null>(null)
  useEffect(() => {
    if (!focusAfter.current) return
    document.getElementById(focusAfter.current)?.focus()
    focusAfter.current = null
  })

  const { columns, total, title } = periodsFor('annual', date, calendar)
  const rowId = (r: MiscRow) => `misc-row-${slug(r.cat.name)}-${r.cat.id}`
  const saveId = (r: MiscRow) => `misc-save-${slug(r.cat.name)}-${r.cat.id}`

  async function save(r: MiscRow, k: number) {
    setStatus(''); setError('')
    if (isSyncBusy()) { setError(SYNC_BUSY); return }
    setBusy(true)
    try {
      await pinItem(r.cat.id)
      setStatus(`Saved ${r.cat.name} for future. It now has its own row in the Annual table.`)
      const next = rows.slice(k + 1).find(x => !x.catchAll) ?? rows.slice(0, k).reverse().find(x => !x.catchAll)
      focusAfter.current = next ? saveId(next) : 'misc-heading'
      onChanged()
    } catch (err) {
      setError(err instanceof RowInUseError ? `Error: ${r.cat.name} wasn’t saved because ${err.message}` : `Error: ${r.cat.name} wasn’t saved. Try again.`)
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="misc-breakdown" aria-labelledby="misc-heading">
      <h3 id="misc-heading" className="misc-heading" tabIndex={-1}>Misc. Breakdown</h3>
      <p className="help">
        {calendar.miscMonths ? `Items bought in ${calendar.miscMonths} or fewer of these 12 months are counted in the Misc row.` : 'No items are counted in the Misc row by months. Budget setup › Preferences changes this.'} Save for future gives an item its own row.
      </p>
      <div className="table-heading"><h4 id="misc-caption" className="table-title">{title}</h4></div>
      {/* Focusable so a keyboard can scroll it sideways. */}
      <div className="table-box page-head" tabIndex={0} role="region" aria-labelledby="misc-caption">
        <table ref={tableRef} className="table budget-table misc-table" aria-labelledby="misc-heading misc-caption">
          <thead>
            <tr>
              <th scope="col" className="name">Item</th>
              {columns.map(p => <th key={p.label} scope="col" className="num period-start" aria-label={p.fullLabel}>{p.label}</th>)}
              {total && <th scope="col" className="num period-start">{total.label}</th>}
              <th scope="col" className="name">Save</th>
            </tr>
          </thead>
          <tbody>
            {rows.length ? rows.map((r, k) => (
              <tr key={r.cat.id} className="row">
                <th scope="row" className="name" id={rowId(r)}>
                  <span className="name-line">{r.cat.name}</span>
                  {r.catchAll && <span className="sr-only"> (purchases saved without an item)</span>}
                </th>
                {r.byMonth.map((v, m) => <td key={m} className={`num period-start${v < 0 ? ' neg' : ''}`}>{formatAmount(v)}</td>)}
                <td className={`num period-start${r.total < 0 ? ' neg' : ''}`}>{formatAmount(r.total)}</td>
                <td className="row-actions">
                  {!r.catchAll && (
                    <Button type="button" className="secondary small" id={saveId(r)} disabled={busy}
                      aria-label={`Save for future: ${r.cat.name}`} aria-describedby={rowId(r)} onClick={() => save(r, k)}>Save for future</Button>
                  )}
                </td>
              </tr>
            )) : <tr><td className="empty" colSpan={columns.length + 3}>No Incidentals items are counted in Misc in these 12 months.</td></tr>}
          </tbody>
        </table>
      </div>
      <p className="status">{status}</p>
      {error && <p className="error">{error}</p>}
    </section>
  )
}
