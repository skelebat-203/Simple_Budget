import { t } from '../../i18n'
import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { useWide } from './useWide'

export interface Tab { id: string; label: string; panel: ReactNode }
/**
 * Screen switcher (0007 §6, §10). From 640px: ARIA tabs (Left/Right with
 * wrap, Home/End) with actions as buttons on the tab row. Small screens:
 * a "Screens" menu button listing the screens and the actions.
 * Hidden panels stay mounted so a half-filled form keeps its values.
 */
export function Tabs({ label, tabs }: { label: string; tabs: Tab[] }) {
  const wide = useWide()
  const [current, setCurrent] = useState(tabs[0].id)
  const refs = useRef<Record<string, HTMLButtonElement | null>>({})

  function select(i: number) {
    const t = tabs[(i + tabs.length) % tabs.length]
    setCurrent(t.id)
    refs.current[t.id]?.focus()
  }

  function onKeyDown(e: KeyboardEvent, i: number) {
    const to = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 }[e.key]
    if (to === undefined) return
    e.preventDefault()
    select(to)
  }

  return (
    <div className="tabs">
      {wide
        ? (
          <div className="tab-row">
            <div role="tablist" aria-label={label} className="tablist">
              {tabs.map((t, i) => (
                <button key={t.id} type="button" role="tab" id={`tab-${t.id}`} className="tab"
                  ref={el => { refs.current[t.id] = el }}
                  aria-selected={current === t.id} aria-controls={`tabpanel-${t.id}`}
                  tabIndex={current === t.id ? 0 : -1}
                  onClick={() => setCurrent(t.id)} onKeyDown={e => onKeyDown(e, i)}>
                  {t.label}
                </button>
              ))}
            </div>
          </div>
        )
        : (
          <div className="menu-row">
            <ScreensMenu tabs={tabs} current={current} onPick={id => {
              setCurrent(id)
              // New screen: focus its heading (SPA navigation rule).
              requestAnimationFrame(() => {
                const h = document.querySelector<HTMLElement>(`#tabpanel-${id} h2`)
                if (h) { h.tabIndex = -1; h.focus() }
              })
            }} />
          </div>
        )}
      {tabs.map(t => (
        <div key={t.id} id={`tabpanel-${t.id}`} hidden={current !== t.id}
          {...(wide ? { role: 'tabpanel', 'aria-labelledby': `tab-${t.id}`, tabIndex: 0, className: 'tabpanel' } : { className: 'screen' })}>
          {t.panel}
        </div>
      ))}
    </div>
  )
}

/** Menu button pattern: Enter/Space/Down opens; Up/Down/Home/End move; Enter picks; Escape/Tab close. */
function ScreensMenu({ tabs, current, onPick }: {
  tabs: Tab[]; current: string; onPick: (id: string) => void
}) {
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const button = useRef<HTMLButtonElement>(null)
  const items = useRef<(HTMLLIElement | null)[]>([])

  useEffect(() => { if (open) items.current[active]?.focus() }, [open, active])

  function show(at = Math.max(0, tabs.findIndex(t => t.id === current))) { setActive(at); setOpen(true) }
  function close(focusButton = true) { setOpen(false); if (focusButton) button.current?.focus() }
  function pick(i: number) {
    close()
    onPick(tabs[i].id)
  }

  return (
    <div className="menu-wrap">
      <button ref={button} type="button" id="screens-button" className="btn secondary menu-button"
        aria-haspopup="menu" aria-expanded={open} aria-controls={open ? 'screens-menu' : undefined}
        onClick={() => (open ? close() : show())}
        onKeyDown={e => {
          if (e.key === 'ArrowDown') { e.preventDefault(); show() }
          else if (e.key === 'ArrowUp') { e.preventDefault(); show(tabs.length - 1) }
        }}>
        {t('screens')} <span className="menu-current">({tabs.find(t => t.id === current)?.label})</span> <span aria-hidden="true">▾</span>
      </button>
      {open && (
        <ul id="screens-menu" role="menu" aria-labelledby="screens-button" className="menu"
          onKeyDown={e => {
            const to = { ArrowDown: active + 1, ArrowUp: active - 1, Home: 0, End: tabs.length - 1 }[e.key]
            if (to !== undefined) { e.preventDefault(); setActive((to + tabs.length) % tabs.length) }
            else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(active) }
            else if (e.key === 'Escape') { e.preventDefault(); close() }
            else if (e.key === 'Tab') close(false)
          }}>
          {tabs.map((tab, i) => (
            <li key={tab.id} role="menuitemradio" data-mark={t('current_mark')} aria-checked={tab.id === current}
              tabIndex={-1} ref={el => { items.current[i] = el }} className="menu-item"
              onClick={() => pick(i)} onMouseEnter={() => setActive(i)}>
              {tab.label}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
