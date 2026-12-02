import { forwardRef } from 'react'

import type { FieldError } from './errors'
import { useAnnounce } from './announcer'

/**
 * Error banner per digital_accessibility.md: h2 heading, then a list whose
 * items link to each errant field. Focusable so 4+ errors can move focus here.
 * `reveal` runs before a link moves focus, for fields inside a section the user may have closed (Budget setup's table);
 * focus then waits one frame so the section is open.
 */
export const ErrorSummary = forwardRef<HTMLDivElement, { errors: FieldError[]; reveal?: () => void }>(function ErrorSummary({ errors, reveal }, ref) {
  useAnnounce(errors.length ? `To continue, correct the following errors. ${errors.map(e => e.message).join('. ')}` : '')
  if (!errors.length) return null
  return (
    <div ref={ref} className="banner" tabIndex={-1}>
      <h2 className="banner-title">To continue, correct the following errors</h2>
      <ul>
        {errors.map(e => (
          <li key={e.fieldId}>
            <a href={`#${e.fieldId}`} onClick={ev => {
              ev.preventDefault()
              const focus = () => document.getElementById(e.fieldId)?.focus()
              if (reveal) { reveal(); requestAnimationFrame(focus) } else focus()
            }}>{e.message}</a>
          </li>
        ))}
      </ul>
    </div>
  )
})
