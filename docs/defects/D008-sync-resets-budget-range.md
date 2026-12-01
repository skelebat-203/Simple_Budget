# D008 — Each sync puts the Budget screen back on the default range

- Found: 2026-12-01, while building the Details buttons (code review).
- Severity: Low (no data is affected; the user loses their place).
- What happens: after each sync (about once a minute while signed in), the app reloads the settings and sets the range to the default display range. Someone looking at Month or Annual is put back on Week (or their default).
- Expected behavior: the range changes only when the user changes it or changes the default range.
- Files: `src/App.tsx` (`reloadSettings`).
- Scheduled: v0.8 step 12.
- Fixed (v0.8.3, approved by the human 2026-12-01): the default range is applied on load and when it changes, not on every reload. Check: `tests/dialogs/run.mjs` reloads the settings through a restore (the same code a sync uses) and checks that Month stays; a real Google sync was not run.
