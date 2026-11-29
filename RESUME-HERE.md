# RESUME-HERE

Tracking file for current work status. Roadmap authority: `docs/design/0003-roadmap.md`.
Design: `0015-sync-design.md` (sync), `0004-table-design.md` (table), `0006-prototype.html` (v0.2 UI), `0007-v0.3-design-updates.md` (v0.3 changes), `0008-v0.5-design-updates.md` (v0.5 changes), `0009-v0.6-design-updates.md` (v0.6), `0012-design-standards.md` (standards), `0014` (Annual Misc breakdown), `0017-import-ux.md` (Import UX). Higher-numbered doc wins on conflict.

## Current version
v0.8.1 (v0.7 complete 2026-11-27, v0.7.0 to v0.7.67 plus the review fixes in v0.8.0; reports: `docs/audits/a11y/a11y-v0.7.md`, `docs/audits/security/security-v0.7.md`). v0.8.1 adds the human's v0.7 step 16 UI/UX review updates (built as v0.7.68 to v0.7.70 on `v0.7-ui-updates`, merged in via branch `v0.8-ui-review-updates`; accessibility re-run in the addendum of `a11y-v0.7.md`; the security review was done on v0.7.67 and these changes add no network, storage or dependency code). v0.8 has started with step 1 (Import UX); every step needs a design pass first (nothing is built before the human approves a mockup).

## Current work: v0.8 step 1, Import UX (started 2026-11-29)
Branch `v0.8-import-ux`, worktree `.worktrees/v0.8-import-ux` (not built in `main`). The other v0.8 steps moved back (old step 1 is now step 3, and so on; step 2 is new).

**Issue:** a very large or poorly kept budget can produce hundreds of warnings in the import review, enough to make a person quit budgeting. Spec and the human's rules: `docs/design/0017-import-ux.md`.

**Status (2026-11-29): design finished, nothing built.** All questions in `0017` §4 are answered. The human reviewed the mockups and the clickable prototype and said "everything else looks good" after one fix (done): in "Goes to" and Category, Income, Savings and Expenses are headings and each can be picked, like the Item and Category controls of the Add purchase screen. Nothing is committed: `0017`, `0018`, the mockups, the roadmap and this file are staged in the worktree. The human said to commit once the UI/UX is approved, so the first action of the next session is `git_status`, confirm the approval with the human, then commit the staged docs (`v0.8.1: [in progress] Import UX design`, check `git diff --cached --stat` first).

**For the session that builds it**
- **Read first** (higher number wins over `0013`): `docs/design/0017-import-ux.md` (§2 the rules, §3 how the code works today, §5 clean-up checks, §6 changes to `0013`, §7 misspelling list), `docs/design/0018-import-prototype.html` (open it in a browser: it is the UI to build, with invented data; its JS is a behaviour reference, not code to reuse), the frames in `docs/design/images/v0.8-import-ux/`, then `0013-import-mapping.md` and `0014-annual-misc-breakdown.md`.
- **Environment:** the worktree has no `node_modules` and no `tools/` (both git-ignored). Check the project troubleshooting doc and ask the human how to get them here; do not `npm install` as a reflex. The prototype and mockups were rendered with the main checkout's copies (`PROJECT_ROOT={main checkout} node docs/design/images/v0.8-import-ux/render.mjs`).
- **Scope of step 1:** the import only. The Annual table work (Calendar or Rolling, automatic Misc grouping, `0014` edits) is step 2. Do not change `0014` or `0004` in step 1.
- **Build order** (build, `npm run lint`, `npm run test:changed`, one checkpoint commit per piece; no version bump):
  1. **Names** (`src/import/cells.ts`, `src/budget/validate.ts`): one shared abbreviation list (add Gen = General, Trad = Traditional; `expandName` says "Not used for imports", so change that); the misspelling list of `0017` §7 replaces `ALIASES` (phrase entries "Hair cut" and "Child care" need phrase matching); British and US alternates match each other; matching ignores case, accents, spaces and punctuation, and the name kept is the existing item's, then the imported one, then the accented form; brackets stay in the name but matching ignores them, and the bracket text stays only when no item of that name exists (Q13); a trailing due day goes in the description as "Due date? {value}". Count the cleaned names for the report.
  2. **Amounts** (`parseAmount`): en dash or em dash as a minus, a trailing minus, "n/a" and a lone dash as no amount (`0017` check 15).
  3. **Plan** (`src/import/plan.ts`): drop the per-row sum warnings (rule 1); an unknown item row in Incidentals becomes a new item under Incidentals, no description (rule 10); a Day sheet row that matches nothing becomes a new item (Q9 d); rows deeper than 3 levels stay a description (Q9 c); no row for an item with no non-zero amount; merge the same name twice under one parent; group the remaining warnings by kind with counts, keeping data-loss items and blockers visible (Q8); one sorted list of cells not imported (`{sheet, cell, reason: 'Error value' | 'Not an amount'}`, sheet then cell); sheet-to-month assignment (an option per sheet; dates still come from the headers); Annual fills only months with no month sheet (rule 4; removes `monthSource` and `conflicts`); per-sheet existing-data choice Do not import, Overwrite or Merge, default Merge, replacing `annualExisting` and `skipDuplicates` (rule 9); the reason for each placement (Matched, New, You chose); bulk target choices with per-sheet choices winning (rule 5); fuzzy suggestions (distance 0 for 3 letters or fewer, 1 for 4 to 7, 2 for 8 or more; suggest only, never automatic).
  4. **Write** (`applyImport` in `src/storage/repository.ts`): Overwrite deletes the existing purchases in the sheet's whole date range inside the same transaction as the import; new categories with a Parent (Income, Savings or Expenses) and rows placed directly under one of the three.
  5. **Review UI** (`src/components/import/`: `ImportReview.tsx`, `ImportRows.tsx`, `PlaceField.tsx`, `choices.ts`, `text.ts`; styles in `src/App.css`): follow `0018`. Every section is a native expander with a status line; only "Rows and where they go" starts open; the Toggle component (`components.md`) for All sheets or By sheet and for the three data choices; "Goes to" and Category as the grouped Combobox (patterns in `src/components/ui/ItemSelector.tsx`) with typing a new value, then Category, then Parent; the Overwrite confirmation uses the app's Dialog; use named tokens, no raw values (`dev-environment.md`); announce changes through the one live region (`announce`).
  6. **Tests**: extend `tests/import/` (`npm run test:import`) for each rule above and `tests/dialogs/` for the review dialog (`npm run test:dialogs`); a new suite or folder needs a row in `tests/changed.mjs` and `tests/README.md`.
- **Not designed yet, ask the human before building:** the suggestion UI for clean-up checks 9 to 11 and the fuzzy matches (the prototype has no "Did you mean …" control); which kinds appear under "Things to check" beyond the three in the prototype.
- **Before asking to merge:** the human approves the built UI against `0005-ui-ux-review-checklist.md` at 1280, 640, 375 and 320px; full run (`npm run test:all`, Lighthouse); update `0013` as listed in `0017` §6 and tick the roadmap item; the update popup entry (human reviews the Changes list, `.claude/CLAUDE.md`); the final commit with the version bump (re-read `main`'s version first), RESUME-HERE and `Plan-Step: v0.8/1`. The merge to `main` is the human's squash merge.
- **For the step 13 security review:** Overwrite deletes data; the import's file parsing is unchanged.

## v0.8 plan of action
Versions follow "Version numbering" in `.claude/CLAUDE.md` (patch +1 per approved feature, in its final commit; trailer `Plan-Step: v0.8/N`). The final step bumps to the next minor version (v0.9.0). UI steps need human approval (`0005-ui-ux-review-checklist.md`). Baseline: v0.8.0. Data: Dexie v10 (`src/storage/db.ts`). Testing: `tests/README.md`; accessibility script approach in `a11y-v0.7.md`.

**Run option (estimate):** single session with fresh restarts. Most steps are UI steps that need the human's approval mid-way and share `App.css`, `BudgetTable.tsx` and `Backup.tsx`, so subagents would save little.

**Before building (human):** every step below starts with a design pass or has an open decision ("needs human decision"). The chart library is a new dependency and needs the human's go-ahead (two-week-old exact version).

1. **Import UX for large and messy budgets** (v0.8/1) — fewer warnings (sums use the values, grouped warnings, one list of cells not imported); sheets with a month drop-down; bulk and per-sheet row placement; "Goes to" and Category can add new rows; name clean-up checks; the three choices for data the app already has; unknown Incidentals rows become items. Design pass and mockup first.
   - Source: roadmap v0.8 "Import UX"; `0017`; `0013` §3 to §9
   - Files: `docs/design/0017-import-ux.md`, mockups in `docs/design/images/v0.8-import-ux/`, `src/import/plan.ts`, `src/import/cells.ts`, `src/budget/validate.ts` (abbreviations), `src/components/import/`, `src/App.css`, `tests/import/`
   - Verify: build + lint; `test:import`, `test:dialogs`; 1280/640/375/320px; human approval
   - Deps: none; needs human decision (`0017` §4). Uses the default Misc threshold (more than 6) until step 8 makes it a setting
2. **Annual table: Calendar or Rolling, and automatic Misc grouping** (v0.8/2) — a Toggle [Calendar | Rolling] on the Annual table (stored setting, synced); in Rolling the 12 columns end at the current month, Previous and Next move 12 months and the date button reads "{year of first month} - {year of last month}"; Incidentals items with purchases in 6 or fewer of the 12 months are counted in the Misc row (a computed row), and the Misc. Breakdown rows are those items; "Save for future" pins an item so it keeps its own row; the December highlight is removed. Design pass and mockup first.
   - Source: `0017` rule 10 and Q5; `0014`; `0004` (computed-row list)
   - Files: `docs/design/0014-annual-misc-breakdown.md` and `0004-table-design.md` updates, mockups in `docs/design/images/v0.8-annual-rolling/`, `src/components/MiscBreakdown.tsx`, the Annual table component, `src/screens/Budget.tsx`, `src/storage/db.ts` and `repository.ts` (setting, restore), `src/storage/sync/` (settings content), `src/App.css`
   - Verify: build + lint; `test:dialogs`, `test:sync`, `test:import`; keyboard operable; 1280/640/375/320px; human approval
   - Deps: 1 (the import creates the Incidentals items this groups); uses the default threshold until step 8
3. **Help, wizard and Backup UX design** (v0.8/3) — mockups and a design doc: Help dialog with sync instructions and a "What's new" list (latest 2 or 3 from `updates.json`); the wizard only on first launch; a better home for "Advanced options"; grouping and names for Import, Export, Backup and Sync.
   - Source: roadmap v0.8 "Help, wizard and Backup UX"
   - Files: `docs/design/` (new doc, mockups in `docs/design/images/v0.8-help-backup/`), roadmap update
   - Verify: the human approves the design
   - Deps: none; needs human decision
4. **Help, wizard and Backup UX build** (v0.8/4)
   - Source: step 3 design
   - Files: `src/components/Backup.tsx`, `src/screens/Onboarding.tsx`, `src/App.tsx`, `src/components/ui/`, `src/App.css`, `src/updates/`
   - Verify: build + lint; `test:dialogs`; 1280/640/375/320px
   - Deps: 3
5. **Mobile-first layout design** (v0.8/5) — 360 to 430px first, WCAG AA kept at 320px; settles the breakpoints and the media query limit in `0012`.
   - Source: roadmap v0.8; `0012` §2
   - Files: `docs/design/0012-design-standards.md`, mockups
   - Verify: the human approves
   - Deps: none; needs human decision
6. **Mobile-first layout build** (v0.8/6)
   - Files: `src/App.css`, `src/styles/tokens.css`, `src/components/BudgetTable.tsx`, screens
   - Verify: build + lint; `test:dialogs`; 1280/640/375/320px; no page-level sideways scroll
   - Deps: 5
7. **Compact rows and zoom** (v0.8/7) — a compact-rows option and zoom in and out (+/−) for the budget tables (decided 2026-11-22). Where the controls live needs a mockup.
   - Files: `src/components/BudgetTable.tsx`, `src/App.css`, settings in Budget setup
   - Verify: build + lint; `test:dialogs`; keyboard operable
   - Deps: 6
8. **Misc. Breakdown threshold setting** (v0.8/8) — the review threshold becomes a setting (default 6, meaning more than 6; `0014` M4). Steps 1 and 2 read it.
   - Files: `src/storage/db.ts` (settings, Dexie version if indexed), `src/storage/repository.ts` (`cleanSettings`, restore), `src/screens/BudgetSetup.tsx`, `src/components/MiscBreakdown.tsx`; sync carries the setting (`engine.ts` settings content)
   - Verify: build + lint; `test:import`, `test:sync`, `test:dialogs`
   - Deps: none
9. **Chart design** (v0.8/9) — chart types, the library and the Table/Chart switch; mockups first.
   - Source: roadmap v0.8; security v0.2 4.5, 2.5 (Trusted Types, escaped item names in labels)
   - Files: `docs/design/` (new doc), roadmap update
   - Verify: the human approves the design and the dependency
   - Deps: none; needs human decision
10. **Chart view** (v0.8/10) — Table/Chart switch and the chart types.
    - Files: new `src/components/charts/`, `src/screens/Budget.tsx`, `src/App.css`, `package.json` (approved library)
    - Verify: build + lint; `test:dialogs`; alt text, keyboard navigation; CSP unchanged or reviewed
    - Deps: 9, 6
11. **UI/UX review** (v0.8/11) — human approval, `0005` checklist, all widths.
    - Deps: 1–10
12. **Accessibility pass** (v0.8/12) — including chart alt text, keyboard navigation and screen reader (the v0.7 screen reader test is not recorded: include the v0.7 flows listed in `a11y-v0.7.md`).
    - Deps: 11
13. **Security review** (v0.8/13) — covers charts and the import changes (file parsing, the new "Overwrite" choice); carried items in `security-v0.7.md` (v0.2 2.5, 4.5, 4.3). On approval bump to v0.9.0.
    - Deps: 12

### Execution
- **A — Import UX** (step 1; `src/import/`, `src/components/import/`): first, on branch `v0.8-import-ux`.
- **B — Annual table** (step 2; `MiscBreakdown.tsx`, the Annual table, settings): after step 1.
- **C — Design** (steps 3, 5, 9; docs only): with the human.
- **D — Help and Backup** (step 4; `Backup.tsx`, `Onboarding.tsx`, `App.tsx`): after step 3.
- **E — Layout** (steps 6, 7; `App.css`, `BudgetTable.tsx`): after step 5.
- **F — Setting** (step 8; storage, `BudgetSetup.tsx`, `MiscBreakdown.tsx`): any time.
- **G — Charts** (step 10; new component folder): after steps 6 and 9.
- **Reviews** (steps 11–13): main session with the user.
- Status: ⏳ A · ☐ B · ☐ C · ☐ D · ☐ E · ☐ F · ☐ G · ☐ reviews

### Session process
Run option 1: one session per group, fresh start at each group boundary. A session starts by reading this file and the roadmap, then:
0. **Work in a worktree** (`dev-workflow.md`): create `.claude/worktrees/v0.8-group-<x>` from the latest `main` (or from `dev/v0.8` when a session builds several groups), build there, and at the end of the group or step stop and ask the human to approve the merge. Never merge to `main` without that approval.
1. **Find the start:** the first group in the order above that is not ✅ and whose dependencies are met; within it, the first step not marked ✅. Stop and ask if the status line and the step marks disagree.
2. **Check blockers** ("needs human decision", "blocked"). Do not build a blocked step: skip it, or stop and tell the user if it is the only one left.
3. **Build one step at a time:** build and lint; commit checkpoints when a piece builds and passes its tests (no version bump). After the human approves the step, re-read the latest version on `main` and make the final commit with the next patch version, the `Plan-Step: v0.8/N` trailer and the step marked ✅ with its version. Check `git diff --cached --stat` before each commit.
4. **UI steps** pause for human approval before they are marked ✅ (`0005`).
5. **At the end of the group:** update the Execution status line, include it in the final commit, and tell the user the group is done and waiting for merge approval. Before asking to merge to `main`, update the update popup (`src/updates/updates.json`) and have the human review its Changes list (`.claude/CLAUDE.md`, "Update popup").
6. **Reviews** (11–13) are run in the main session with the user, not by a worker.

## Rules
- Each approved feature or step: one final commit with the version bump (per `.claude/CLAUDE.md` "Version numbering history" and the global `versioning.md`). Checkpoint commits do not bump.
- Human-facing docs in `docs/`; do not duplicate docs.
- Stop and ask on any uncertainty.
