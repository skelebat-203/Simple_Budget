# D009 — A combobox with no matches shows a listbox with no options

- Found: 2026-12-01, by Lighthouse (score 94, `aria-required-children`) on the new Update window with a new item typed. The same list is in Add purchase when a typed item matches nothing.
- Severity: Low (a screen reader hears a list with nothing in it; the visible note "No match." is still shown).
- What happens: when nothing matches the typed text, the list is `role="listbox"` and holds only the plain text note.
- Expected behavior: a listbox always holds options; with no choices the note is plain text.
- Files: `src/components/ui/Combobox.tsx`.
- Fixed (v0.8.5): the list has the listbox role only when it has choices. Check: Lighthouse accessibility 100 on the Update window with a new item typed, at 1280, 380 and 320px.
