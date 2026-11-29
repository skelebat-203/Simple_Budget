import { useState } from 'react'
import { money, type PlanItem, type TargetChoice } from '../../import'
import { Combobox, type ComboGroup, type ComboOption } from '../ui'
import { announce } from '../ui/announcer'
import { ADD, addFromCategory, choicePath, SKIP, SKIP_LABEL, toChoice, type Places } from './choices'
import { plural } from './text'

/**
 * Where a row was placed (0017 Q9 g), shown as a tag. Matched and New have none: their group's heading says it
 * (human, 2026-11-29, to save space). A close match says so.
 */
const TAG: Partial<Record<PlanItem['how'], { text: string; cls: string }>> = {
  need: { text: 'Needs a place', cls: 'need' },
  chosen: { text: 'You chose', cls: 'chosen' },
  misc: { text: 'Miscellaneous', cls: '' },
  description: { text: 'Description on the row above', cls: '' },
}
const CLOSE_TEXT = { spelling: 'Close spelling', plural: 'Plural or singular' } as const

const sameText = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()
const labels = (groups: ComboGroup[]) => groups.flatMap(g => [...(g.heading ? [g.heading] : []), ...g.options.flatMap(o => [o.label, ...(o.search ?? [])])])

/**
 * A searchable list over `groups` with "Add … as a new {noun}" for typed text that names nothing, and
 * optionally "Do not import it" (0017 rule 6). The text shows the chosen value again when focus leaves.
 */
function PickField({ id, label, groups, valueLabel, noun, skip, required, invalid, describedBy, onPick, onAdd }: {
  id: string
  label: string
  groups: ComboGroup[]
  valueLabel: string
  noun: string
  skip?: boolean
  required?: boolean
  invalid?: boolean
  describedBy?: string
  onPick: (option: ComboOption) => void
  onAdd: (text: string) => void
}) {
  // null: not typing, so the text shows the chosen value.
  const [text, setText] = useState<string | null>(null)
  const query = text ?? valueLabel
  const typed = query.trim()
  const named = typed && labels(groups).some(l => sameText(l, typed))
  const all: ComboGroup[] = [
    ...groups,
    ...(typed && !named && typed !== valueLabel ? [{ key: 'add', options: [{ value: ADD, label: `Add “${typed}” as a new ${noun}`, search: [typed], className: 'option-add' }] }] : []),
    ...(skip ? [{ key: 'skip', heading: SKIP_LABEL, choice: SKIP, options: [] }] : []),
  ]
  return (
    <div onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setText(null) }}>
      <Combobox id={id} label={label} groups={all} query={query} search={text ?? ''} onQueryChange={setText}
        onPick={o => { setText(null); if (o.value === ADD) onAdd(typed); else onPick(o) }}
        emptyText="No rows match." announceCount chevron required={required} invalid={invalid} describedBy={describedBy} />
    </div>
  )
}

/** A row typed in Goes to, waiting for its Category (and the Parent of a typed category). */
interface Adding { name: string; category?: string }

/** One item of the file, for every sheet at once (0017 rule 5): where it goes, with a new row made here when needed (rule 6). */
export function ItemCard({ item, domId, places, goesTo, categories, parents, choice, sheetNotes, invalid, onChoice }: {
  item: PlanItem
  domId: string
  places: Places
  goesTo: ComboGroup[]
  categories: ComboGroup[]
  parents: { id: number; name: string }[]
  /** The bulk choice for this item, if any. */
  choice: TargetChoice | undefined
  /** "The Oct sheet uses a different choice (…)". */
  sheetNotes: string[]
  invalid: boolean
  onChoice: (choice: TargetChoice | undefined, said: string) => void
}) {
  const [adding, setAdding] = useState<Adding | null>(null)
  const current = choicePath(places, choice) || (item.how === 'need' ? '' : item.paths.join('; '))
  const tag = TAG[choice ? 'chosen' : item.how]
  const goesId = `${domId}-goes`, errId = `${domId}-error`, noteId = `${domId}-note`
  const catId = `${domId}-category`, parentId = `${domId}-parent`

  function pick(value: string, said: string) {
    const c = toChoice(value, item.name)
    setAdding(null)
    onChoice(c, said)
  }
  function addUnder(value: string) {
    const c = addFromCategory(value, adding!.name)
    if (!c) return
    setAdding(null)
    onChoice(c, `${adding!.name} will be a new row in ${choicePath(places, { ...c, add: '' }).replace(/ › $/, '')}.`)
  }

  return (
    <div className="item-card" id={domId}>
      <h3 className="item-name">{item.name}</h3>
      {(tag || (!choice && item.close)) && (
        <p className="item-tags">
          {tag && <span className={`tag ${tag.cls}`.trim()}>{tag.text}</span>}
          {!choice && item.close && <span className="tag">{CLOSE_TEXT[item.close]}</span>}
        </p>
      )}
      <p id={noteId} className="help">In {plural(item.sheets.length, 'sheet')} · {plural(item.purchases, 'purchase')} · {money(item.total)}</p>
      <label htmlFor={goesId} className="label">Goes to{item.needsPlace && <span aria-hidden="true"> *</span>}</label>
      <PickField id={goesId} label={`Goes to, ${item.name}`} groups={goesTo} valueLabel={current} noun="row" skip required={item.needsPlace} invalid={invalid}
        describedBy={invalid ? `${noteId} ${errId}` : noteId}
        onPick={o => pick(o.value, o.value === SKIP ? `${item.name} will not be imported.` : `${item.name} goes to ${choicePath(places, toChoice(o.value, item.name))}.`)}
        onAdd={text => { setAdding({ name: text }); announce(`Choose the Category of ${text}.`); requestAnimationFrame(() => document.getElementById(catId)?.focus()) }} />
      {invalid && <p id={errId} className="error">Error: Where {item.name} goes cannot be empty. Choose a place, or choose {SKIP_LABEL}.</p>}
      {sheetNotes.map(n => <p key={n} className="help">{n}</p>)}
      {adding && (
        <div className="item-add">
          <p id={`${catId}-help`} className="help">“{adding.name}” will be a new row. Choose its Category.</p>
          <label htmlFor={catId} className="label">Category<span aria-hidden="true"> *</span></label>
          <PickField id={catId} label={`Category of ${adding.name}`} groups={categories} valueLabel={adding.category ?? ''} noun="category" required describedBy={`${catId}-help`}
            onPick={o => addUnder(o.value)}
            onAdd={text => { setAdding({ ...adding, category: text }); announce(`Choose the Parent of ${text}.`); requestAnimationFrame(() => document.getElementById(parentId)?.focus()) }} />
          {adding.category && (
            <div className="field">
              <label htmlFor={parentId} className="label">Parent of the new category<span aria-hidden="true"> *</span></label>
              <select id={parentId} className="input" aria-required="true" aria-describedby={`${parentId}-help`} defaultValue=""
                onChange={e => {
                  const root = parents.find(p => String(p.id) === e.target.value)
                  if (!root) return
                  const c = { add: adding.name, parentId: root.id, category: adding.category! }
                  setAdding(null)
                  onChoice(c, `${adding.name} will be a new row in ${root.name} › ${c.category}. ${c.category} is a new category and now appears in every list.`)
                }}>
                <option value="" disabled>Choose…</option>
                {parents.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
              <p id={`${parentId}-help`} className="help">Choose Income, Savings or Expenses. “{adding.category}” then appears in every Goes to and Category list in this review.</p>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

/** One sheet's items in the By sheet view: a choice here wins over the All sheets choice for this sheet only (0017 rule 5). */
export function SheetItems({ sheet, items, places, options, values, allLabel, onChoice }: {
  sheet: { index: number; name: string }
  items: PlanItem[]
  places: Places
  /** Every place, flattened, for the native select. */
  options: { value: string; label: string }[]
  /** Item key → this sheet's choice value ('' = same as all sheets). */
  values: Map<string, string>
  /** Item key → what All sheets says. */
  allLabel: (item: PlanItem) => string
  onChoice: (item: PlanItem, value: string, said: string) => void
}) {
  return (
    <div className="item-list">
      {items.map(it => {
        const id = `sheet-${sheet.index}-${it.key.replace(/[^\w-]/g, '_')}`
        const value = values.get(it.key) ?? ''
        return (
          <div key={it.key} className="item-card">
            <label htmlFor={id} className="label">{it.name}: goes to in the {sheet.name} sheet</label>
            <select id={id} className="input" value={value}
              onChange={e => onChoice(it, e.target.value, e.target.value ? `${sheet.name}: ${it.name} goes to ${choicePath(places, toChoice(e.target.value, it.name))}.` : `${sheet.name}: ${it.name} uses the All sheets choice.`)}>
              <option value="">Same as all sheets ({allLabel(it) || 'not chosen yet'})</option>
              {options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
              {value && !options.some(o => o.value === value) && <option value={value}>{choicePath(places, toChoice(value, it.name))}</option>}
            </select>
          </div>
        )
      })}
    </div>
  )
}
