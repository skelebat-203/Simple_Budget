import { useEffect, type RefObject } from 'react'

/** Sticky headers turn off on short screens (zoomed, landscape phone) and below 380px, as elsewhere in the app (digital_accessibility.md, Sticky content; 0019 §3). */
const SHORT = '(max-height: 480px), (max-width: 379.98px)'
/** Room kept between the header and a focused control under it. */
const FOCUS_GAP = 8

/** Moves the header down by `offset` px; `stuck` marks it while it is moved. */
function stick(head: HTMLElement, offset: number) {
  head.style.transform = offset ? `translateY(${offset}px)` : ''
  head.classList.toggle('stuck', offset > 0)
}

/** The Item column is frozen from this width up (0019 §3); the same width as the `min-width` query in App.css. */
const FROZEN_COLUMN = '(min-width: 380px)'

/**
 * Keeps a focused control clear of the frozen Item column and header row inside the table's scroll box (0019 §3).
 * It sets `--frozen-col-w` and `--frozen-head-h` for the box's `scroll-padding`, which moves a control that is
 * out of view. A control that is only partly under the column or header counts as in view, so a focus
 * handler scrolls the box the rest of the way (as `useStickyHead` does for the page).
 */
export function useFrozenFocus(table: RefObject<HTMLTableElement | null>) {
  useEffect(() => {
    const t = table.current
    const box = t?.parentElement
    const head = t?.tHead
    const corner = head?.rows[head.rows.length - 1]?.cells[0]
    if (!t || !box || !head || !corner) return
    const wide = matchMedia(FROZEN_COLUMN)
    const short = matchMedia(SHORT)
    const measure = () => {
      box.style.setProperty('--frozen-col-w', `${corner.offsetWidth}px`)
      box.style.setProperty('--frozen-head-h', `${head.offsetHeight}px`)
    }
    const onFocus = (e: FocusEvent) => {
      const el = e.target as HTMLElement
      const cell = el.closest('td, th') as HTMLTableCellElement | null
      // The frozen cells themselves, a header control, and a cell that spans the table (Create row) need no move.
      if (!cell || head.contains(el) || (cell.tagName === 'TH' && cell.cellIndex === 0) || cell.colSpan > 1) return
      const r = el.getBoundingClientRect()
      const underColumn = wide.matches ? corner.getBoundingClientRect().right + FOCUS_GAP - r.left : 0
      // Only a table that scrolls inside its box has a frozen header of its own (a page table: useStickyHead).
      const underHead = !short.matches && box.scrollHeight > box.clientHeight ? head.getBoundingClientRect().bottom + FOCUS_GAP - r.top : 0
      if (underColumn > 0) box.scrollLeft -= underColumn
      if (underHead > 0) box.scrollTop -= underHead
    }
    measure()
    const watch = new ResizeObserver(measure)
    watch.observe(t)
    t.addEventListener('focusin', onFocus)
    return () => {
      watch.disconnect()
      t.removeEventListener('focusin', onFocus)
      box.style.removeProperty('--frozen-col-w')
      box.style.removeProperty('--frozen-head-h')
    }
  }, [table])
}

/**
 * Keeps a table's header row at the top of the viewport while the page scrolls past the table
 * (v0.7 step 6). In a dialog, the dialog is what scrolls, so the header stays at the top of the dialog
 * and the table has no scroll of its own (one vertical scroll, human, 2026-12-01). The table sits in a sideways-scrolling box, which stops `position: sticky` from
 * reaching the page, so the header is moved down with a transform instead; it scrolls sideways
 * with the table. A control that takes focus under the header is scrolled clear of it.
 */
export function useStickyHead(table: RefObject<HTMLTableElement | null>, enabled: boolean) {
  useEffect(() => {
    const t = table.current
    const head = t?.tHead
    if (!enabled || !t || !head) return
    const short = matchMedia(SHORT)
    /** What scrolls past the table: its dialog, else the page. */
    const scroller = t.closest('dialog')
    const scrolls: HTMLElement | Window = scroller ?? window
    let frame = 0
    let current = 0
    const place = () => {
      frame = 0
      // Where the header would be without the transform (the caption sits above it), measured from the top of what scrolls.
      const top = head.getBoundingClientRect().top - current - (scroller ? scroller.getBoundingClientRect().top + scroller.clientTop : 0)
      const room = t.getBoundingClientRect().bottom - top - head.offsetHeight
      const offset = short.matches ? 0 : Math.max(0, Math.min(-top, room))
      current = offset
      stick(head, offset)
    }
    const schedule = () => { if (!frame) frame = requestAnimationFrame(place) }
    const onFocus = (e: FocusEvent) => {
      const el = e.target as HTMLElement
      if (short.matches || head.contains(el)) return
      const covered = head.getBoundingClientRect().bottom + FOCUS_GAP - el.getBoundingClientRect().top
      if (head.classList.contains('stuck') && covered > 0) scrolls.scrollBy(0, -covered)
    }
    place()
    scrolls.addEventListener('scroll', schedule, { passive: true })
    window.addEventListener('resize', schedule)
    short.addEventListener('change', schedule)
    t.addEventListener('focusin', onFocus)
    const grow = new ResizeObserver(schedule)
    grow.observe(t)
    return () => {
      cancelAnimationFrame(frame)
      scrolls.removeEventListener('scroll', schedule)
      window.removeEventListener('resize', schedule)
      short.removeEventListener('change', schedule)
      t.removeEventListener('focusin', onFocus)
      grow.disconnect()
      stick(head, 0)
    }
  }, [table, enabled])
}
