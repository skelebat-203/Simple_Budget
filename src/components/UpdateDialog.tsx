import { useRef, useState } from 'react'
import { Button, Dialog, ErrorSummary, focusFirstError } from './ui'
import { usePurchaseForm, type PurchaseSave } from './PurchaseForm'
import { NameTakenError } from '../storage/repository'
import { formatAmount, type CatNode } from '../budget/tree'
import type { PaidAccount } from '../budget/paidFrom'

const AMOUNT_HELP = 'This will add or remove from current value, not replace it.'
const MOVE_HELP = 'Changes the location for ALL historic records.'

/** What Update's Save asks for: Move to, Item Search with the amount and date, and the ALL box. */
export interface UpdateChoice {
  moveTo?: number
  /** From the Add purchase form; absent for a row that takes no amounts of its own. */
  save?: PurchaseSave
  all: boolean
}

/**
 * Update in Week and Month (0019 §4; replaces the Actions menu with its New purchase and Update):
 * Move to for the whole row, Item Search (the Add purchase form's fields, so a new item or subcategory
 * works the same way), the "Change ALL historic records" box, Amount and Date. A row that holds items
 * has no records of its own, so it shows only Move to. Delete sits at the right of the footer.
 * The caller stores the result; it may throw NameTakenError, which is shown on Item Search.
 */
export function UpdateDialog({ id, spoken, period, roots, node, total, defaultDate, moves, paid, onSave, onDelete, onCancel }: {
  id: string
  spoken: string
  /** The period shown, e.g. "Week of December 6". */
  period: string
  /** The whole tree, so Item Search can pick any row. */
  roots: CatNode[]
  node: CatNode
  /** The row's total for the period; present when the row takes records itself. */
  total?: number
  /** Date offered for the new amount. */
  defaultDate: string
  /** Move to's choices: "Keep in …" first (value ''), then the places the row can go. Absent for a top-level row. */
  moves?: { value: string; label: string }[]
  /** Paid from's accounts for the new amount, given only while Track balances is on (0022 §5). */
  paid?: { accounts: PaidAccount[] }
  onSave: (choice: UpdateChoice) => Promise<string | void>
  onDelete?: () => void
  onCancel: () => void
}) {
  const takes = total !== undefined
  const [all, setAll] = useState(false)
  const [move, setMove] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const banner = useRef<HTMLDivElement>(null)
  const form = usePurchaseForm(roots, { target: takes ? node : undefined, date: defaultDate }, `${id}-`, {
    noDescription: true, amountOptional: true, amountHelp: AMOUNT_HELP, ...(paid ? { paid } : {}),
    itemHelp: all ? 'Moves ALL records to this item.' : `Moves the records in ${period} to this item.`,
    beforeAmount: (
      <label className="check">
        <input type="checkbox" id={`${id}-all`} checked={all} onChange={e => setAll(e.target.checked)} />
        <span>Change <em><strong>ALL</strong> historic records</em></span>
      </label>
    ),
  })
  const moveId = `${id}-move_to`

  async function submit() {
    setError('')
    if (takes) {
      const list = form.validate()
      if (list.length) { requestAnimationFrame(() => focusFirstError(list, banner.current)); return }
    }
    setBusy(true)
    try {
      const e = await onSave({ moveTo: move ? Number(move) : undefined, save: takes ? form.build() : undefined, all })
      if (e) setError(e)
    } catch (err) {
      if (err instanceof NameTakenError) {
        const l = form.nameTaken(err.message)
        requestAnimationFrame(() => focusFirstError(l, banner.current))
      } else setError(`Error: ${spoken} wasn’t updated. Try again.`)
    }
    setBusy(false)
  }

  return (
    <Dialog id={id} title={`Update ${spoken}`} className="update-dialog purchase-dialog" onClose={onCancel}
      form={{ submitLabel: 'Save', onSubmit: submit, error, busy, enterSubmits: false, endButton: onDelete && <Button type="button" className="danger" onClick={onDelete}>Delete</Button> }}>
      {takes && <p className="help">Change individual records in the <strong>Day table</strong>.</p>}
      {takes && <dl className="detail"><dt>Total, {period}:</dt><dd>{formatAmount(total) || '0.00'}</dd></dl>}
      <ErrorSummary ref={banner} errors={form.errorList} />
      {moves && moves.length > 1 && (
        <div className="field">
          <label className="label" htmlFor={moveId}>Move to</label>
          <p id={`${moveId}-help`} className="help">{MOVE_HELP}</p>
          <select id={moveId} className="input" value={move} aria-describedby={`${moveId}-help`} onChange={e => setMove(e.target.value)}>
            {moves.map(m => <option key={m.value} value={m.value}>{m.label}</option>)}
          </select>
        </div>
      )}
      {takes && form.fields}
      {takes && form.useInFutureField}
    </Dialog>
  )
}
