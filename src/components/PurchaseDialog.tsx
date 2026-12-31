import { t } from '../i18n'
import { useRef, useState } from 'react'
import { Button, Dialog, ErrorSummary, focusFirstError } from './ui'
import { usePurchaseForm, type PurchaseFormOptions, type PurchaseSave } from './PurchaseForm'
import { NameTakenError } from '../storage/repository'
import { formatAmount, sample, showDate, type CatNode } from '../budget/tree'
import type { BudgetItem } from '../storage/db'

/**
 * Day table purchase dialog (0009 §3, §4): the purchase as recorded, then the Add purchase form
 * prepopulated with it. Save replaces the record; Delete (right) removes it after a confirmation.
 * The caller stores the result; it may throw NameTakenError, which is shown on the field.
 */
export function PurchaseDialog({ id, title, roots, node, purchase, paid, onSave, onDelete, onCancel }: {
  id: string
  title: string
  /** The whole tree, so Item can be changed to any row. */
  roots: CatNode[]
  node: CatNode
  purchase: BudgetItem
  /** Paid from's accounts, given only while Track balances is on (0022 §5). */
  paid?: PurchaseFormOptions['paid']
  onSave: (p: PurchaseSave) => Promise<string | void>
  onDelete: () => void
  onCancel: () => void
}) {
  const prefix = `${id}-`
  const form = usePurchaseForm(roots, { target: node, amount: purchase.amount.toFixed(2), description: purchase.description ?? '', date: purchase.date, paidFrom: purchase.paidFrom }, prefix, paid ? { paid } : {})
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const banner = useRef<HTMLDivElement>(null)

  async function submit() {
    setError('')
    const list = form.validate()
    if (list.length) { requestAnimationFrame(() => focusFirstError(list, banner.current)); return }
    setBusy(true)
    try {
      const e = await onSave(form.build())
      if (e) setError(e)
    } catch (err) {
      if (err instanceof NameTakenError) {
        const l = form.nameTaken(err.message)
        requestAnimationFrame(() => focusFirstError(l, banner.current))
      } else setError(t('err_purchase_not_saved_plain'))
    }
    setBusy(false)
  }

  return (
    <Dialog id={id} title={title} className="purchase-dialog" onClose={onCancel}
      form={{ submitLabel: t('save'), onSubmit: submit, error, busy, enterSubmits: false, endButton: <Button type="button" className="danger" onClick={onDelete}>{t('delete')}</Button> }}>
      <dl className="detail">
        <dt>{t('amount_colon')}</dt><dd>{formatAmount(purchase.amount) || sample(0)}</dd>
        <dt>{t('date_colon')}</dt><dd>{showDate(purchase.date)}</dd>
      </dl>
      <ErrorSummary ref={banner} errors={form.errorList} />
      {form.fields}
      {form.useInFutureField}
    </Dialog>
  )
}
