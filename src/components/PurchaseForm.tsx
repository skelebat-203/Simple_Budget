import { t } from '../i18n'
import { useState, type ReactNode } from 'react'
import { AmountField, DatePicker, InfoButton, Input, ItemSelector, Toggle, type FieldError } from './ui'
import { childColor, formatAmount, isoDate, isSoloCharity, sample, showDate, type CatNode } from '../budget/tree'
import { nameLabel } from '../i18n/names'
import { cleanDescription, expandName, DESCRIPTION_MAX, dateBounds, moneyError, parseAmount, slug } from '../budget/validate'
import { isExpenseRow, isMedicalRow, type PaidAccount } from '../budget/paidFrom'
import { isMedicalOnly } from '../budget/balances'
import type { addNewItem } from '../storage/repository'

const MISC = 'Miscellaneous'
const MISC_SLUG = slug(MISC)
const EXPENSES = 'Expenses'
/** Rounding slack when comparing a purchase with an account's balance (money is in cents). */
const CENT = 0.005

type PaidSource = 'income' | 'savings'
const PAID_SOURCES: { value: PaidSource; label: string }[] = [{ value: 'income', label: t('income') }, { value: 'savings', label: t('savings_account') }]

const FIELDS = ['item', 'category', 'where', 'amount', 'account', 'description', 'date'] as const
export type PurchaseErrors = Partial<Record<typeof FIELDS[number], string>>

/** Color for a row under a new subcategory of `root` (0004 Colors). */
const itemColorUnder = (root: CatNode) =>
  childColor({ cat: { ...root.cat, id: -1, name: '' }, depth: 1, parent: root, children: [] })

/** What the form asks the caller to store: a purchase on an existing item, or a new item with its first purchase. */
export type PurchaseSave =
  | { kind: 'existing'; target: CatNode; amount: number; date: string; description?: string; paidFrom?: string }
  | { kind: 'new'; name: string; args: Parameters<typeof addNewItem>[0] }

/** Differences the Update window in Week and Month asks for (0019 §4); every other place uses the defaults. */
export interface PurchaseFormOptions {
  /** No Description field. */
  noDescription?: boolean
  /** The amount may be left blank. */
  amountOptional?: boolean
  /** Supporting text under the Item Search label. */
  itemHelp?: string
  /** Supporting text under the Amount label, in place of the info button. */
  amountHelp?: string
  /** Shown just above Amount. */
  beforeAmount?: ReactNode
  /**
   * Paid from (0022 §5): given only while Track balances is on. `accounts` are the savings accounts with their balances now;
   * `was` is the purchase being updated, whose own draw is already in the balance it was paid from.
   */
  paid?: { accounts: PaidAccount[]; was?: { uid: string; amount: number } }
}

/**
 * The Add purchase form's fields, state and checks (0007 §4), shared by the Add purchase tab and
 * the Day table's purchase dialog so both ask the same things. `init` prepopulates it; `prefix`
 * keeps ids unique when two copies are on the page. A typed name that matches no item starts the
 * new-item flow: Category, Where? and Save for future.
 */
export function usePurchaseForm(roots: CatNode[], init: { target?: CatNode; amount?: string; description?: string; date?: string; paidFrom?: string } = {}, prefix = '', opts: PurchaseFormOptions = {}) {
  const [target, setTarget] = useState<CatNode | null>(init.target ?? null)
  const [itemText, setItemText] = useState({ text: init.target ? nameLabel(init.target.cat.name) : '', matches: init.target ? 1 : 0 })
  const [category, setCategory] = useState<CatNode | null>(null)
  const [categoryText, setCategoryText] = useState({ text: '', matches: 0 })
  const [where, setWhere] = useState('')
  const [useInFuture, setUseInFuture] = useState(false)
  const [amount, setAmount] = useState(init.amount ?? '')
  const [description, setDescription] = useState(init.description ?? '')
  const [date, setDate] = useState(() => init.date ?? isoDate(new Date()))
  const [errors, setErrors] = useState<PurchaseErrors>({})
  const [formKey, setFormKey] = useState(0)
  const [bounds] = useState(() => dateBounds(new Date()))
  const [source, setSource] = useState<PaidSource>(init.paidFrom ? 'savings' : 'income')
  const [account, setAccount] = useState(init.paidFrom ?? '')
  const id = (name: string) => `${prefix}${name}`

  const isNew = !target && itemText.text.trim() !== '' && itemText.matches === 0
  const isNewSub = isNew && !category && categoryText.text.trim() !== '' && categoryText.matches === 0
  const groups = roots.filter(r => r.cat.computed && r.cat.name !== 'Net Income')

  // Paid from (0022 §5): only with Track balances on, and only for a purchase that goes to an Expenses item.
  const placeRow = target ?? category
  const expensePurchase = !!opts.paid && (placeRow ? isExpenseRow(placeRow) : isNewSub && where === EXPENSES)
  const medical = !!placeRow && isMedicalRow(placeRow)
  const accounts = (opts.paid?.accounts ?? [])
    .filter(a => medical || !isMedicalOnly(a.seedKey))
    .sort((a, b) => (medical ? Number(isMedicalOnly(b.seedKey)) - Number(isMedicalOnly(a.seedKey)) : 0))
  const usable = (a: PaidAccount) => a.balance !== null
  const chosen = accounts.find(a => a.uid === account && usable(a)) ?? accounts.find(usable)
  const paidFrom = expensePurchase && source === 'savings' ? chosen : undefined

  const toList = (e: PurchaseErrors): FieldError[] => FIELDS.filter(k => e[k]).map(k => ({ fieldId: id(k), message: e[k]! }))

  function check(): PurchaseErrors {
    const e: PurchaseErrors = {}
    if (!itemText.text.trim()) e.item = t('err_empty', t('field_item'))
    else if (!target && itemText.matches > 1) e.item = t('err_item_many')
    if (isNew && !category && !categoryText.text.trim()) e.category = t('err_empty', t('field_category'))
    if (isNewSub && !where) e.where = t('err_empty', t('field_where'))
    const amt = parseAmount(amount, { allowNegative: true })
    if (!amt.ok && !(opts.amountOptional && amt.reason === 'empty')) e.amount = moneyError(t('field_amount'), amt, `${sample(12.5)}  ${sample(12.5)}+3  ${sample(-12.5)}`)
    // The Update window's Amount is optional: with none typed there is no purchase to pay for, so nothing to check.
    if (expensePurchase && source === 'savings' && !(opts.amountOptional && !amt.ok && amt.reason === 'empty')) {
      if (!chosen) e.account = t('err_account_balance')
      else if (amt.ok && amt.value > 0) {
        // The purchase being updated is already drawn from its account, so its own amount is available again.
        const back = opts.paid?.was?.uid === chosen.uid ? opts.paid.was.amount : 0
        const have = chosen.balance! + back
        if (amt.value > have + CENT) e.account = t('err_account_short', nameLabel(chosen.name), formatAmount(have) || sample(0), formatAmount(amt.value))
      }
    }
    if (date === '') e.date = t('err_empty', t('field_date'))
    else if (date < bounds.min || date > bounds.max) e.date = t('err_date_range', showDate(bounds.min), showDate(bounds.max))
    return e
  }

  /** Run the checks, show the errors, and return them (empty when the form is good). */
  function validate(): FieldError[] {
    const e = check()
    setErrors(e)
    return toList(e)
  }

  /** The values to store. Call after validate() found no errors. */
  function build(): PurchaseSave {
    const amt = parseAmount(amount, { allowNegative: true })
    const value = amt.ok ? amt.value : 0
    const note = cleanDescription(description) || undefined
    const paidUid = paidFrom?.uid
    // A subcategory with items takes no purchases itself: the purchase goes to its Miscellaneous item,
    // made here if it has none (v0.7 step 15d). Charity before its first item still takes them itself (0009 §6).
    if (target && target.children.length && !isSoloCharity(target)) {
      const misc = target.children.find(c => slug(c.cat.name) === MISC_SLUG)
      if (misc) return { kind: 'existing', target: misc, amount: value, date, description: note, paidFrom: paidUid }
      return {
        kind: 'new', name: `${nameLabel(MISC)} (${nameLabel(target.cat.name)})`,
        args: { name: MISC, parent: { id: target.cat.id, name: target.cat.name }, color: childColor(target), selected: true, amount: value, date, description: note, paidFrom: paidUid },
      }
    }
    if (target) return { kind: 'existing', target, amount: value, date, description: note, paidFrom: paidUid }
    const name = expandName(itemText.text)
    const root = groups.find(g => g.cat.name === where)
    return {
      kind: 'new', name,
      args: {
        name,
        parent: category
          ? { id: category.cat.id, name: category.cat.name }
          : { newSub: expandName(categoryText.text), root: { id: root!.cat.id, name: root!.cat.name }, color: childColor(root!) },
        color: category ? childColor(category) : itemColorUnder(root!),
        selected: useInFuture,
        amount: value, date, description: note, paidFrom: paidUid,
      },
    }
  }

  /** A name clash found while storing: show it on the field it belongs to; returns the errors for focusing. */
  function nameTaken(message: string): FieldError[] {
    const field = category || !isNewSub ? 'item' : 'category'
    const next = { [field]: t('err_field', t(field === 'item' ? 'field_item' : 'field_category'), message) }
    setErrors(next)
    return toList(next)
  }

  function reset() {
    setTarget(null); setItemText({ text: '', matches: 0 })
    setCategory(null); setCategoryText({ text: '', matches: 0 })
    setWhere(''); setUseInFuture(false); setAmount(''); setDescription(''); setSource('income'); setAccount('')
    setFormKey(k => k + 1) // clears the Item and Category controls
  }

  const describe = (name: keyof PurchaseErrors, help?: string) =>
    [errors[name] && `${id(name)}-error_msg`, help].filter(Boolean).join(' ') || undefined

  const fields: ReactNode = (
    // Two columns from 1280px; fields keep their DOM (reading and tab) order (0007 §10).
    <div className="form-grid">
      <div className="field">
        <div className="label-row"><label className="label" htmlFor={id('item')}>{t('field_item')} <span aria-hidden="true">*</span></label></div>
        {opts.itemHelp && <p id={id('item-help')} className="help">{opts.itemHelp}</p>}
        <ItemSelector key={`item-${formKey}`} id={id('item')} label={t('items')} roots={roots}
          initial={n => !!n.cat.selected} defaultTarget={init.target}
          onChange={setTarget} onText={(text, matches) => setItemText({ text, matches })}
          invalid={!!errors.item} describedBy={describe('item', opts.itemHelp ? id('item-help') : undefined)} />
        {errors.item && <p id={id('item-error_msg')} className="error">{errors.item}</p>}
      </div>
      {isNew && (
        <div className="field">
          <div className="label-row">
            <label className="label" htmlFor={id('category')}>{t('field_category')} <span aria-hidden="true">*</span></label>
            <InfoButton id={id('category-help')} name={t('field_category')}>{t('category_help')}</InfoButton>
          </div>
          <ItemSelector key={`category-${formKey}`} id={id('category')} label={t('categories')} mode="category" roots={roots}
            onChange={setCategory} onText={(text, matches) => setCategoryText({ text, matches })}
            invalid={!!errors.category} describedBy={describe('category', id('category-help'))} />
          {errors.category && <p id={id('category-error_msg')} className="error">{errors.category}</p>}
        </div>
      )}
      {isNewSub && (
        <div className="field">
          <div className="label-row"><label className="label" htmlFor={id('where')}>{t('field_where')} <span aria-hidden="true">*</span></label></div>
          <select id={id('where')} className="input" value={where} aria-required="true" aria-invalid={!!errors.where || undefined}
            aria-describedby={describe('where')} onChange={e => setWhere(e.target.value)}>
            <option value="">{t('where_choose', categoryText.text.trim())}</option>
            {groups.map(g => <option key={g.cat.id} value={g.cat.name}>{nameLabel(g.cat.name)}</option>)}
          </select>
          {errors.where && <p id={id('where-error_msg')} className="error">{errors.where}</p>}
        </div>
      )}
      {opts.beforeAmount}
      <div className="field">
        <div className="label-row">
          <label className="label" htmlFor={id('amount')}>{t('field_amount')}{!opts.amountOptional && <span aria-hidden="true"> *</span>}</label>
          {!opts.amountHelp && <InfoButton id={id('amount-help')} name={t('field_amount')}>{t('amount_help', sample(-12.5), `${sample(12.5)}+3`)}</InfoButton>}
        </div>
        {opts.amountHelp && <p id={id('amount-help')} className="help">{opts.amountHelp}</p>}
        <AmountField id={id('amount')} allowNegative value={amount} onChange={e => setAmount(e.target.value)} aria-required={opts.amountOptional ? undefined : 'true'}
          aria-invalid={!!errors.amount || undefined} aria-describedby={describe('amount', id('amount-help'))} />
        {errors.amount && <p id={id('amount-error_msg')} className="error">{errors.amount}</p>}
      </div>
      {expensePurchase && (
        <>
          <div className="field">
            <Toggle name={t('paid_from')} above options={PAID_SOURCES} value={source} onChange={setSource} />
          </div>
          {source === 'savings' && (
            <div className="field">
              <div className="label-row"><label className="label" htmlFor={id('account')}>{t('field_account')}</label></div>
              <select id={id('account')} className="input" value={chosen?.uid ?? ''} aria-invalid={!!errors.account || undefined}
                aria-describedby={describe('account')} onChange={e => setAccount(e.target.value)}>
                {accounts.map(a => (
                  <option key={a.uid} value={a.uid} disabled={!usable(a)}>
                    {nameLabel(a.name)} ({usable(a) ? formatAmount(a.balance!) || sample(0) : t('not_set')})
                  </option>
                ))}
              </select>
              {errors.account && <p id={id('account-error_msg')} className="error">{errors.account}</p>}
            </div>
          )}
        </>
      )}
      {!opts.noDescription && (
        <div className="field">
          <div className="label-row">
            <label className="label" htmlFor={id('description')}>{t('field_description')}</label>
            <InfoButton id={id('description-help')} name={t('field_description')}>{t('description_help', DESCRIPTION_MAX)}</InfoButton>
          </div>
          <Input id={id('description')} maxLength={DESCRIPTION_MAX} autoComplete="off" value={description}
            onChange={e => setDescription(e.target.value)} aria-describedby={id('description-help')} />
        </div>
      )}
      <div className="field">
        <div className="label-row"><label className="label" htmlFor={id('date')}>{t('field_date')} <span aria-hidden="true">*</span></label></div>
        <DatePicker id={id('date')} aria-required="true" value={date} min={bounds.min} max={bounds.max} aria-invalid={!!errors.date || undefined}
          aria-describedby={describe('date')} onChange={e => setDate(e.target.value)} />
        {errors.date && <p id={id('date-error_msg')} className="error">{errors.date}</p>}
      </div>
    </div>
  )

  /** "Save for future" shows only when the typed item is new (relabelled from "Use in future", v0.7 step 13). */
  const useInFutureField: ReactNode = isNew && (
    <label className="check">
      <input type="checkbox" id={id('use_in_future')} checked={useInFuture} onChange={e => setUseInFuture(e.target.checked)} />
      {t('save_future')}
    </label>
  )

  return { fields, useInFutureField, errors, errorList: toList(errors), validate, build, nameTaken, reset }
}
