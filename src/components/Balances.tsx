import { useEffect, useMemo, useRef, useState } from 'react'
import { AmountField, Dialog, ErrorSummary, focusFirstError, type FieldError } from './ui'
import { announce } from './ui/announcer'
import { SYNC_BUSY } from './BudgetTable'
import { debtRows, reconcileBudget, savingsRows } from '../budget/paidFrom'
import { domId, formatAmount, isoDate, repeatedNames, spokenName, type Calendar, type CatNode } from '../budget/tree'
import { moneyError, parseAmount } from '../budget/validate'
import { saveBalances } from '../storage/repository'
import { isSyncBusy } from '../storage/sync/controller'
import type { BudgetItem } from '../storage/db'

const NOT_SET = 'Not set'
const CENTS = 100
const HELP = 'Type the amount you have today in each account, and the amount you owe on each debt. Today’s date is saved with it. Records you add after today change it. Come back and type a new amount when your statement shows a different one.'

/**
 * The Balances dialog (0022 §8): the amount in each savings account and the amount owed on each debt, one input in each row.
 * Savings show the balance now (the saved amount, moved by the records after its date); debts show what is still owed.
 * Save stores every changed amount straight to the database, dated today, and closes; an input left alone is not written.
 * Draws are not listed here: they are records on the savings items.
 */
export function Balances({ roots, items, calendar, onSaved, onClose }: {
  roots: CatNode[]
  items: BudgetItem[]
  calendar: Calendar
  /** After the balances were stored: the ids that changed, so the screen can reload. */
  onSaved: (ids: number[]) => void | Promise<void>
  onClose: () => void
}) {
  const result = useMemo(() => reconcileBudget(roots, items, calendar), [roots, items, calendar])
  const repeated = useMemo(() => repeatedNames(roots), [roots])
  const say = (n: CatNode) => spokenName(n, repeated)
  /** Text typed in a row's input, by row id; a row not typed in shows its balance now. */
  const [typed, setTyped] = useState<Record<number, string>>({})
  const [errors, setErrors] = useState<Record<number, string>>({})
  const [saveError, setSaveError] = useState('')
  const [busy, setBusy] = useState(false)
  /** The date saved with every balance (the time of Save is saved too, to order the records of that day). */
  const [today] = useState(() => isoDate(new Date()))
  const banner = useRef<HTMLDivElement>(null)
  /** Said once the dialog has closed (the live region lives in the open dialog until then). */
  const message = useRef('')
  useEffect(() => () => { if (message.current) announce(message.current) }, [])

  const now = (n: CatNode) => n.cat.openingBalance == null ? undefined : (result.balances.get(n.cat.id) ?? n.cat.openingBalance)
  const inputId = (n: CatNode) => domId('balances_input', n)
  const rowId = (n: CatNode) => domId('balances_row', n)
  const label = (n: CatNode, debt: boolean) => `${say(n)} ${debt ? 'amount owed' : 'balance'}`
  const rows = [...savingsRows(roots).map(n => ({ n, debt: false })), ...debtRows(roots).map(n => ({ n, debt: true }))]

  async function submit() {
    setSaveError('')
    const next: Record<number, string> = {}
    const changes: { id: number; balance: number; asOf: string }[] = []
    const failed: FieldError[] = []
    for (const { n, debt } of rows) {
      if (!(n.cat.id in typed)) continue
      const was = now(n)
      const r = parseAmount(typed[n.cat.id], { allowNegative: false })
      // An account never set may stay empty; one that has an amount cannot be emptied.
      if (!r.ok && r.reason === 'empty' && was === undefined) continue
      if (!r.ok) { next[n.cat.id] = moneyError(label(n, debt), r, '1,150.00 or 1,000+150'); failed.push({ fieldId: inputId(n), message: next[n.cat.id] }); continue }
      if (was === undefined || Math.round(r.value * CENTS) !== Math.round(was * CENTS)) changes.push({ id: n.cat.id, balance: r.value, asOf: today })
    }
    setErrors(next)
    if (failed.length) { requestAnimationFrame(() => focusFirstError(failed, banner.current)); return }
    if (isSyncBusy()) { setSaveError(SYNC_BUSY); return }
    if (!changes.length) { message.current = 'No balances were changed.'; onClose(); return }
    setBusy(true)
    try {
      await saveBalances(changes)
      await onSaved(changes.map(c => c.id))
    } catch {
      setBusy(false)
      setSaveError('Error: The balances weren’t saved, and nothing was changed. Try again.')
      return
    }
    message.current = `Saved ${changes.length} ${changes.length === 1 ? 'balance' : 'balances'}.`
    onClose()
  }

  const table = (key: string, title: string, head: string, debt: boolean) => (
    <div className="table-wrap">
      <div className="table-heading"><h3 id={`balances-${key}-heading`} className="table-title">{title}</h3></div>
      <div className="table-box">
        <table className="table budget-table balance-table" aria-labelledby={`balances-${key}-heading`}>
          <thead>
            <tr>
              <th scope="col" className="name">{debt ? 'Debt' : 'Account'}</th>
              <th scope="col" className="name">{head}</th>
            </tr>
          </thead>
          <tbody>
            {rows.filter(r => r.debt === debt).map(({ n }) => {
              const v = now(n)
              const error = errors[n.cat.id]
              return (
                <tr key={n.cat.id} className="row">
                  <th scope="row" id={rowId(n)} className={`name clr-${n.cat.color}`}>{n.cat.name}</th>
                  <td className="entry">
                    <AmountField id={inputId(n)} allowNegative={false} className="amount" placeholder={NOT_SET} aria-label={label(n, debt)}
                      aria-describedby={error ? `${rowId(n)} ${inputId(n)}-error_msg` : rowId(n)} aria-invalid={!!error || undefined}
                      value={typed[n.cat.id] ?? (v === undefined ? '' : formatAmount(v) || '0.00')} onChange={e => setTyped(t => ({ ...t, [n.cat.id]: e.target.value }))} />
                    {error && <p id={`${inputId(n)}-error_msg`} className="error">{error}</p>}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )

  return (
    <Dialog id="balances" title="Balances" className="balances-dialog" describedBy="balances-help" onClose={onClose}
      form={{ submitLabel: 'Save', onSubmit: submit, error: saveError, busy }}>
      <p id="balances-help" className="help">{HELP}</p>
      <ErrorSummary ref={banner} errors={Object.keys(errors).flatMap(k => { const row = rows.find(r => r.n.cat.id === Number(k)); return row ? [{ fieldId: inputId(row.n), message: errors[Number(k)] }] : [] })} />
      {table('savings', 'Savings', 'Balance', false)}
      {table('debts', 'Debts', 'Owed', true)}
    </Dialog>
  )
}
