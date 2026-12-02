import type { ReactNode } from 'react'

/**
 * Expand/collapse section (human, 2026-12-01; 0019 §10): a heading holding one full-width button, and the panel it shows.
 * The button's name is the title, then the one-line `summary` of what is inside (so a closed section still shows its choices).
 * `waiting` (Budget setup's delete mode) leaves the button where it is but ignores it (aria-disabled).
 * `flush` removes the panel's side padding, for a table that needs the full width.
 */
export function Accordion({ id, title, summary, open, onToggle, waiting, flush, children }: {
  id: string
  title: string
  summary?: string
  open: boolean
  onToggle: () => void
  waiting?: boolean
  flush?: boolean
  children: ReactNode
}) {
  return (
    <div className="acc">
      <h3 className="acc-heading">
        <button type="button" className="acc-button" id={id} aria-expanded={open} aria-controls={`${id}-panel`} aria-disabled={waiting || undefined}
          onClick={waiting ? undefined : onToggle}>
          <span className="acc-text">
            <span className="acc-title">{title}</span>
            {summary && <span className="acc-sum">{summary}</span>}
          </span>
          <span className="twisty" aria-hidden="true">{open ? '▾' : '▴'}</span>
        </button>
      </h3>
      <div id={`${id}-panel`} className={`acc-panel${flush ? ' flush' : ''}`} role="region" aria-labelledby={id} hidden={!open}>
        {children}
      </div>
    </div>
  )
}
