# Roadmap

Table design and category hierarchy: `docs/design/0004-table-design.md`.

Note: UI/UX must be approved by human before the accessibility pass. Agent rule: "Implementation agents must not mark a UI-touching item complete until the UI/UX has been approved by human; a11y pass starts only after sign-off." See `docs/design/0005-ui-ux-review-checklist.md`.
Computed rows: see `0004-table-design.md` (each is marked `*` in the hierarchy
with its formula).

Deferred exploration: whether Savings should be computed as (income − spending)
rather than summed from savings items. Difficult because the user can add custom
items and categories. Worth revisiting once basic functionality is built —
tracked as a later-version item. Not part of `0022-balances.md`: Left Over is
shown, not swept into savings (a sweep is in `0023-complicated-budget.md`).

## v0.1 — Web PWA foundation (complete)
- ✅ Scaffold project (React + TS, Vite, PWA plugin)
- ✅ Plain CSS design tokens (colors, spacing, typography)
- ✅ In-house UI components: button, input, dropdown-with-search, date picker, amount input, checkbox group
- ✅ IndexedDB storage via Dexie + repository layer
- ✅ Add flow (dropdown search, date picker default today, amount required, save)
- ✅ Budget screen skeleton (table view, Day/Week toggles)
- ✅ PWA manifest + service worker (offline cache)
- ✅ Finalize color tokens (rename + comments)
- ✅ Accessibility refactor of UI (labels, ARIA, focus, touch targets)
- ✅ UI fixes (contrast, combobox, refresh, layout, a11y)
- ✅ Security review (approved) → transition to v0.2.0

## v0.2 — Category model, estimates, Day table (complete)
- ✅ Cleanup + structure (Vite boilerplate removed, unused assets dropped)
- ✅ Category hierarchy model + seed data (full tree from `0004-table-design.md`, each with a color; computed rows flagged)
- ✅ `BudgetItem` gains `estimate`, `frequency`, `dueDate`, `autopay`; add flow asks for estimated spend + frequency
- ✅ Day table view (Est./Act. columns, only rows with amounts, category grouping)
- ✅ Form validation (required fields, amount parsing) + accessibility fixes
- ✅ UI/UX refactor per `0006-prototype.html`: combined Item control, Budget setup overlay, negative amounts, bi-monthly = twice a month, CSS classes instead of inline styles, table follows `0004` order/indents/colors
- ✅ Week and Month table views (pulled forward from v0.4)
- ✅ Data model rework (Dexie v5): amounts link to categories by id; estimate fields live on categories; Medical › Miscellaneous added
- ✅ UI/UX review (approved)
- ✅ Accessibility pass (Lighthouse 100 on six app states; keyboard and screen reader tests passed)
- ✅ Security review (`docs/audits/security/security-v0.2.md`, approved): storage persistence + JSON backup export/restore, non-guessing migration + review flags (Dexie v6), shared money/date/name rules, clear error handling, production CSP → transition to v0.3.0

## v0.3 — Edit/Delete in the tables + Categories CRUD
- Editing in the tables (0007 §9; replaces the 0001 Edit and Delete flows):
  - Day: each purchase on its own row; delete purchases
  - Week/Month: add a value (+/−) to an item; delete subcategories and items with no purchases
  - Annual: rename subcategories and items
- Categories CRUD: create and reorder in Budget setup (0007 §5), rename in Annual, delete in Week/Month; top-level categories are never deleted
- `dueDate`/`autopay` display + editing on items
- ✅ Search/filter dropdown shared component (item and category pickers, 0007 §8.3)
- ✅ Audit categories and items for repeated or ambiguous names (0007 §8); remove the `needsReview` flags (pre-alpha, no legacy data)
- Design updates per `0007-v0.3-design-updates.md` (plan of action made when v0.3 starts):
  - Calendar settings: week start, month boundaries (0007 §1)
  - Category structure: Income group, subcategories under Income/Savings/Expenses, calculated subcategory estimates (0007 §2)
  - Recurrence for all items; Quarterly/Annual for Debt, Utilities, Subscriptions; estimate scaling (0007 §3)
  - Add form: remove estimate fields; selected-items list; new item/subcategory flow with "Use in future" (0007 §4)
  - Budget setup overlay redesign: combined table, reordering, preview table, Save/Cancel (0007 §5)
  - Tab navigation: Add budget item / Budget (0007 §6)
  - Day (actuals only) and Annual tables (0007 §7)
- ✅ UI/UX review (human approval, four review rounds; changes in 0007 §10)
- ✅ Accessibility pass (Lighthouse 100 on 12 states; keyboard and screen reader tests passed; `docs/audits/a11y/a11y-v0.3.md`)
- ✅ Security review (`docs/audits/security/security-v0.3.md`, approved): backup restore rejects looping or too-deep category trees, restore type checks, clear delete errors → transition to v0.4.0

## v0.4 — Week/Month/Annual + navigation
- ✅ Week/Month/Annual table views (date-spanning columns, per-period Est./Act.; Week by day)
- ✅ Historical navigation (prev/next date range): a date `nav` above the tables (0007 §9.5)
- ✅ Estimate scaling math: replace day-based scaling (monthly ÷ 30.44 × days) so monthly-style estimates show the typed amount per month (`docs/audits/security/security-v0.2.md` 3.4)
- ✅ Multi-column form layout for large screens (1280px breakpoint, 0007 §10)
- ✅ Table row actions: when a row has more than one action button, put them in an actions menu so rows line up
- ✅ Rename subcategories and items from the Week and Month tables (and Annual), with a confirmation dialog: "This will change the name of all instances of {old name} to {new name} across the application." (Confirm / Cancel)
- ✅ Budget setup Create row visual redesign (keep one per category with Add to; current layout works but is cluttered)
- ✅ Budget setup: make Taxes an expander in the table, like the other categories
- ✅ Remove the border around the edit-name buttons
- ✅ Budget setup "Add" buttons: tooltip "First enter a value in 'Create in {subcategory name}'"
- ✅ Week table: break columns down by day
- ✅ Fix: Save/Cancel in the edit control overflow their container
- ✅ Remove the "Show estimates" checkbox from the Day and Annual tables
- ✅ Larger scroll bars
- ✅ Refactor "Year" to "Annual" (UI labels, code, design docs)
- ✅ Estimate toggle for the Week and Month tables (default on)
- ✅ Expand/collapse category/subcategory rows + persisted state
- ✅ UI/UX review (approved)
- ✅ Accessibility pass (Lighthouse 100 on 15 states; keyboard and screen reader tests passed; `docs/audits/a11y/a11y-v0.4.md`)
- ✅ Security review (`docs/audits/security/security-v0.4.md`, approved): rename re-checked when it saves; estimate scaling (v0.2 3.4) fixed → transition to v0.5.0

## v0.5 — Rewards, settings, onboarding (complete)
- ✅ Rewards hooks + `rewardsEnabled` toggle (`0008` §6, §7): placeholder image, animation and sound; final design after user testing
- ✅ `notificationsEnabled` toggle with permission request and `sendReminder()` hook (`0008` §6); no scheduling in v0.5
- ✅ Table fixes (`0008` §1–4): expanders as real buttons (icon + name); Budget setup without its own keyboard shortcuts (treegrid role kept); due dates place the full amount on the expected day/week/month, with the "Schedule" control set by recurrence; borders between time periods in Week, Month and Annual
- ✅ Date navigation refinement (`0008` §5): chevron Previous/Next; the range title opens the calendar directly
- ✅ Abbreviation audit: find abbreviations in visible text and accessible names (e.g. "Est.", "Act.", short dates); give each a full accessible name or spell it out
- ✅ Onboarding questionnaire (pay frequency, category opt-in multi-select with autocomplete), skippable, reopened by a ? help button next to the heading (`0008` §8)
- ✅ UI/UX review (approved)
- ✅ Accessibility pass (`docs/audits/a11y/a11y-v0.5.md`; one live region, table keyboard shortcuts removed, preview header fixed)
- ✅ Security review (`docs/audits/security/security-v0.5.md`, approved): no Medium or higher → transition to v0.6.0

## v0.6 — Data import + deep nesting (complete, v0.6.0 to v0.6.37)
- ✅ (D001 v0.6.1, D002 v0.6.2, D003 v0.6.23 to v0.6.29) Defects (`docs/defects/`): D001 onboarding name length limit; D002 duplicate settings rows; D003 editing a purchase resets its time and drops its import mark (found 2026-11-11 in import work; fixed with the import flow UI, confirmed 2026-11-11)
- ✅ (v0.6.20, v0.6.33 to v0.6.35) Spreadsheet upload + auto-categorization parsing (mapping rules in `0013`, test files in `docs/test_sheets/`); an Import option in the Backup dialog accepts CSV and XLSX here, and ODS in the next item (decided 2026-11-08, ODS split out 2026-11-11) so a user can import an existing budget. Large effort: expect several testing and refinement rounds
- ✅ (v0.6.3, v0.6.5) (Primary User Request) More informative "Saved" confirmation: the text says what was saved and how much (e.g. the item name and amount), not just "Saved"
- ✅ (v0.6.21, v0.6.22) Combine "Budget setup" and help (decided 2026-11-08, `0009` §5): the "?" button opens the onboarding wizard (automatically on first load); the wizard footer offers "Advanced options" (opens Budget setup); the "Setup Budget" tab action is removed; a "Backup" button takes its place and opens a dialog for export, restore and import. Proposed 2026-11-26 (v0.8, see "Help, wizard and Backup UX"): the "?" button opens the onboarding wizard or the Help dialog, with the wizard shown only on first launch; "Advanced options" stays in the wizard footer or moves to a better place; the Backup button and dialog stay or are replaced by a better home for Import, Export, Backup and Sync
- ✅ UI/UX changes from the v0.5 review (`0009-v0.6-design-updates.md`; prototypes `0010` and `0011` are reviewed and refined before building):
  - ✅ (v0.6.7) Onboarding as a three-step wizard with a progress bar
  - ✅ (v0.6.11, v0.6.12, v0.6.16) Budget setup: "Add" buttons in place of the four "Create in" fields
  - ✅ (v0.6.14, v0.6.17, v0.6.18) Highlight dialog: clicking an item name opens a dialog with the item and its children and the table's functions; the chevron alone expands and collapses
  - ✅ (v0.6.13, v0.6.17 to v0.6.19) Budget tables (not Annual): the Actions menu is renamed "Edit" with Rename (moves the item to its right category, with a warning that it changes all historic records), Add/Subtract (Day: New purchase) and Delete (Day and Week only), each opening a dialog; Day purchase rows have an Edit button instead, opening one dialog with the Add purchase form prepopulated (`0009` §4.1)
  - ✅ (v0.6.21, v0.6.22) Backup and upload described in the help dialog
  - ✅ (v0.6.13, v0.6.19) Add/Subtract: Day has a New purchase button on category rows; purchases are edited in their own dialog and adds to or subtracts from an item's total in Week and Month, with a date picker limited to the viewed period (`0009` §4.1)
- ✅ (v0.6.15) Hover styling on buttons and links across the app (decided 2026-11-04)
- ✅ (v0.6.17) Week, Month and Annual amount columns at least wide enough for 222,222.99, in the tables and the highlight dialog (decided 2026-11-04)
- ✅ (v0.6.4) Refactor so each tab panel's header below the tab is visually hidden (still available to screen readers)
- ✅ (v0.6.8) Add addition and subtraction to the amount fields: typed expressions (decided 2026-11-04)
- ✅ (v0.6.9) Optional description field below Amount
- ✅ (v0.6.10) Charity takes purchases itself until it gets its first item; then its purchases move to Charity › Miscellaneous and Charity becomes a roll-up (`0009` §6)
- ✅ (v0.6.23 to v0.6.29) UI/UX for the upload flow
- ✅ (v0.6.33 to v0.6.35) ODS import: a valid ODS test file (LibreOffice) and the importer, using the `0013` rules (decided 2026-11-11). Accepted loss: about 1,100 merged-cell values in the test file, with a warning banner in the review
- ✅ (v0.6.20) Import also reads Week and Day sheets (`0013` §3 and §5; invented test files in `docs/test_sheets/`, because the human has no real ones)
- ✅ (v0.6.20, v0.6.23 to v0.6.29) Imported purchases whose date was not in the file are placed on the first day of their week (or month) and marked; the Day table shows a tooltip note on each one (decided 2026-11-11, `0013` §5)
- ~~Deep subcategory nesting~~ dropped 2026-11-08: the Category › Subcategory › Item model is already built (a subcategory that has items is a total row and takes no purchases; an item is the deepest level)
- ✅ (v0.6.30, v0.6.31) Add upload step to onboarding once it works
- ✅ (v0.6.20 to v0.6.29) Data import / export: build on the v0.2 JSON backup export/restore (`docs/audits/security/security-v0.2.md` 6.2; file-handling requirements in 1.1 and 2.2)
- ✅ UI/UX review (human approval, 2026-11-21)
- ✅ Accessibility pass (`docs/audits/a11y/a11y-v0.6.md`, v0.6.37): Lighthouse 100 in 37 states at 1280, 375 and 320px; six findings fixed (A1 to A6; A6 is the wizard step 3 group row, now a checkbox beside an Expander button, 2px apart by owner exception to the control-margin rule); screen reader test passed
- ✅ Security review (`docs/audits/security/security-v0.6.md`, approved 2026-11-21): the XLSX note loop (3.1, Low) and an out-of-sync parser install (7.1, Medium) fixed; no open finding of Medium or higher in v0.6 code → transition to v0.7.0. Carried to v0.7 (⚠ before any sync work): v0.2 5.4 (Medium, sync backend network configuration) and the sync-time items listed in the report; v0.2 5.1, 5.2 held till v0.9

## v0.7 — Sync, dialogs and table updates (complete, v0.7.0 to v0.7.67; review fixes in v0.8.0)
- ✅ (v0.7.28) Rewrite the supporting text under the tables, which is out of date (decide its final content first)
- ✅ (v0.7.19 to v0.7.25) Form field alignment class: adds the same space between a label and its control as appears when supporting (help) text sits between them, so fields shown side by side in columns line up in even rows (decided 2026-11-04)
- ✅ (v0.7.29) Negative purchases (refunds or credits, `0007` §9) are listed in the Day table as a return (decided 2026-11-04; the exact label and styling are decided when built)
- ✅ (v0.7.40 to v0.7.44) Input parsing for typed names: spell check and common abbreviations (e.g. "Misc." is tracked as "Miscellaneous") (decided 2026-11-04; the abbreviation list, where it runs and whether it corrects silently or asks are decided when built)
- ✅ (v0.7.40 to v0.7.44, reworked v0.7.52) Move subcategories and items between parents: a subcategory moved into another becomes an item; an item moved out of a subcategory becomes a subcategory (e.g. a user creates "Retirement" under Savings and places IRA, 401k and 403b inside it). Must be fully keyboard accessible. Moving a subcategory that has items into another subcategory is refused with an error message (decided 2026-11-04). Decided 2026-11-22: a Move column in the highlight dialog (Up, Down, and a "Move to" menu of categories and subcategories; a row moved to a new parent becomes its last child); purchases and the estimate move with the row
- ✅ (v0.7.41) Quarterly and Annual offered in every Recurrence drop-down, not only Debt, Utilities and Subscriptions (decided 2026-11-22)
- ✅ (v0.7.19 to v0.7.25) Maximum app width of 1440px (decided 2026-11-04; content stays centered; the v0.8 charts use it)
- ✅ (v0.7.27 to v0.7.39) Item column: a persistent minimum width of 250px in every table, growing so its content never wraps (decided 2026-11-04). Not sticky in any table (decided 2026-11-22: not enough room at 400px and narrower)
- ✅ (v0.7.1 to v0.7.3) Consolidate dialogs into one component (today three: form dialogs, confirm dialogs and a generic dialog); migrate the v0.6 dialogs (Edit menu, highlight, wizard) to it (decided 2026-11-04)
- ✅ (v0.7.19 to v0.7.25) Design standards pass: bring the app in line with the decided standards in `0012-design-standards.md` (decided 2026-11-08; the open gaps in its §10 are settled first)
- ✅ (v0.7.30, v0.7.52) Read-only copy of the Day table under the Add purchase form (decided 2026-11-08, from user feedback; placed in v0.7 per the new-item rule)
- ✅ (v0.7.35) Annual table: a Misc row under Incidentals and a Misc. Breakdown table under the Annual table, with a December review highlight (decided 2026-11-11; spec `0014`; placed in v0.7 under the new-item rule)
- ✅ (v0.7.66) Week and Day sheet import: regression test the import of Week and Day sheets, then find and fill the gaps (for example a week sheet and a day sheet that cover the same day are not checked against each other) (decided 2026-11-11)
- ✅ (v0.7.64, v0.7.65) Defect D004 (`docs/defects/`): Google sign-in fails in hardened Firefox; redirect sign-in (found 2026-11-22; a later v0.7 fix, step 15b, does not block the alpha launch)
- ✅ (v0.7.4 to v0.7.17) Sync to a Google Sheet (moved from v0.8, decided 2026-11-18): the spreadsheet is a remote copy of the budget, so the same budget can be used and updated on several devices. The user links an existing spreadsheet or the app creates one in their Google account. Google Sheets first; design in a new design doc before building (the design doc holds the spec; this item holds the scope)
  - StorageAdapter interface + Google Sheets adapter (assumed stable and easier than other options; reassess if Google Sheets proves otherwise)
  - Sheet layout and data shape: open. The earlier JSON-doc shape (version + updatedAt per record) must be reconciled with a sheet that people can read, decided in the design doc
  - Sync-on-open: pull then push, last-write-wins, tombstones
  - Optional passphrase client-side encryption (open: whether encrypted content in a shared sheet is acceptable)
  - Sync in the onboarding wizard as its first step ("Local only" or "Sync with Google"; New Budget / Existing Budget tabs; Existing skips the category steps); the pay-frequency step removed (set in Advanced options, whose placement is under review: see v0.8 "Help, wizard and Backup UX"); Sync button in the Budget tab panel beside the date controls; Backup back at the far right of the tabs; Budget setup "Estimated spending" renamed "Estimated amount" (decided 2026-11-22, step 3 UI review)
  - ~~Seed categories/table layout from the sheet's current layout~~ dropped 2026-11-21: categories already sync as records (`0015` Q5)
- ✅ (v0.7.55, v0.7.60) Defect D005 (`docs/defects/`): the Google file picker lists no files, so an existing sheet cannot be linked (found 2026-11-26 in phone testing; step 15c, before the reviews)
- ✅ (v0.7.48) Defect D006 (`docs/defects/`): the left ~15px of the Edit menu items is sometimes cut off in the highlight dialog (found 2026-11-26 in phone testing; step 15c, before the reviews)
- ✅ (v0.7.49 to v0.7.54) Tester feedback (logged 2026-11-26; built in v0.7, step 15d, human 2026-11-26: everything not marked "future feature" is built now):
  - New subcategory can be created under a category in the Add purchase flow, not only a new item under a subcategory
  - Choosing a subcategory that has items in the Add purchase Item list saves the purchase to that subcategory's Miscellaneous item; the Miscellaneous item is created if missing. A subcategory with no items still takes the purchase itself. (Table rule unchanged: a subcategory with items is a totals row only.)
  - Edit and delete on the Day table under the Add purchase form (tester-requested; replaces the read-only decision of v0.7 step 12, decided 2026-11-08). Built as the Day table's Update button (Actions item below)
  - Remove the Day view from the Budget screen, toggle included (Week, Month and Annual remain); the Day table stays under Add purchase
  - Actions and Update (decided 2026-11-26; replaces the Edit menu of `0009` §4 and the Move column of v0.7 step 11):
    - The "Edit" menu is renamed "Actions" and sits in the column that is the highlight dialog's "Move" column today; that column is renamed "Actions"
    - Week and Month: the Actions menu has two options, New purchase (unchanged) and Update
    - Day table (under Add purchase): an Update button on each purchase row
    - Update opens one dialog in every table: name, amount and the "Move to" drop-down
    - "Move to" lists categories and subcategories only
    - The Up and Down move buttons are removed
    - Annual has no Actions menu: it keeps only the pencil Rename (reason in `0009` §4; human, 2026-11-26)
    - Assumed (2026-11-26, see `docs/review-questions/2026-11-26-tester-feedback.md`): Delete becomes a button in the Update dialog; a Day purchase moved to a subcategory with items goes to its Miscellaneous item
  - Sort order (decided 2026-11-26): every table except Day lists Income, then Savings, then Expenses; subcategories alphabetical inside each category; items alphabetical inside each subcategory. The Day table is chronological. Replaces manual order (Budget setup reordering, `0007` §5; Up/Down, v0.7 step 11)
  - New chibi characters: cats and generic superheroes (rewards, `0008` §6, §7)
  - New reward animations: dance, fly, thumbs up, spin
  - Date navigation (Previous, title, Next) fills 100% of the width on mobile; today it is about 60% (decided 2026-11-26)
  - Media query audit: 3 in total, 4 accepted; any more than 4 needs a written reason (`0012`). Before: width breakpoints 600, 640, 1280 and 1440px plus a 480px height query
- ✅ (v0.7.57 to v0.7.59) UI updates (human, 2026-11-26; built in v0.7 under the same rule, step 15e):
  - The Week, Month and Annual buttons become a three-option Toggle (components.md Toggle: radio group, pill)
  - The Sync control moves into the Backup dialog (replaces the 2026-11-22 placement: Sync button in the Budget tab panel and beside the Screens button on narrow views) or into a new home decided in v0.8 ("Help, wizard and Backup UX", 2026-11-26: Import, Export, Backup and Sync do not fit well under "Backup")
  - The supporting text on the Add purchase screen moves into an info button to the right of each control's label. Mockup first, build only after the human approves (`docs/design/images/v0.7-info-buttons/`)
- ✅ (v0.7.61, v0.7.62) Update popup (human, 2026-11-26; step 15f): on the first open after an update, a popup lists what changed and any new known issues. Spec and the process for keeping it current: `0016-update-popup.md`. Mockup: `docs/design/images/v0.7-update-popup/`. The popup shows only the newest update; the latest 2 or 3 update lists are kept and readable again from a place still to be chosen (open; for example a "What's new" section in the Help dialog; logged 2026-11-26, see v0.8 "Help, wizard and Backup UX")
- ✅ UI/UX review (human approval, 2026-11-26)
- ✅ Accessibility pass (`docs/audits/a11y/a11y-v0.7.md`, v0.8.0): Lighthouse 100 in 24 states at 1280, 375 and 320px; one finding fixed (A1: Misc. Breakdown "Save for future" button names); scripted focus, reflow and text spacing checks pass; screen reader test of the new flows not recorded (version closed by the human 2026-11-27)
- ✅ Security review (`docs/audits/security/security-v0.7.md`, approved 2026-11-27): four Low findings fixed (3.1 restored record ids, 3.2 sheet size and notes cap, v0.5 3.2 stale Budget setup saves, 8.1 error text); v0.2 5.4 re-rated Low and closed; the sync items held since v0.2 and v0.3 closed; CSP loosening for Google (4.1, Low) approved by the human; local encryption (v0.2 6.6) will not be part of the app; no open finding of Medium or higher in v0.7 code → transition to v0.8.0. Carried: v0.2 5.1, 5.2, 4.4 held till v0.9 (host headers, `frame-ancestors`); v0.2 2.5, 4.5 for the v0.8 charts; v0.2 4.3 (add a format version row to the sheet before its first format change); Sheets API quota reviewed before a wider release

## v0.8 — Import, help, balances and offline (re-planned 2026-12-05)
- Re-plan (human, 2026-12-05): v0.8 closes with Balances and Offline robustness. The layout and UI updates moved to v0.9, the charts to v0.10, Android and the stores to v0.11. Every version has its own UI/UX review, accessibility pass and security review. (This version was "Graphs and charts": charts moved from v0.7, decided 2026-11-22; sync moved to v0.7 earlier, decided 2026-11-18.)
- Updates from the human's 2026-12-01 lists. Decisions and open points: `0019-v0.8-updates.md`
  - ✅ (v0.8.3) Small updates (v0.8 step 12): Show estimates off by default (`0019` §2); one "Restore / import existing budget" section for spreadsheets and the app's `.json` export, in the wizard too (§1); Details buttons in the Month and Annual tables (§7); defects D007 and D008 (`docs/defects/`)
  - One purchase form in every place a purchase is added or updated, including adding new items and subcategories (v0.8 step 13; §4): in Week and Month, one Update button replaces the Actions menu and New purchase; Item Search replaces Name, and Move to stays. ✅ Built (v0.8.5)
  - Budget setup: Delete items, which trims the item lists and keeps every purchase (v0.8 step 14; §5). Mockup approved 2026-12-01. ✅ Built (v0.8.6)
  - Day view back on the Budget screen, with a four-option range Toggle (a drop-down below 380px), and Week's Details buttons (v0.8 step 15; §6, §7; replaces the v0.7 removal). ✅ Built and approved 2026-12-01 (v0.8.4)
  - Header row and Item column frozen in every table from 380px (v0.8 step 16; §3; replaces the 2026-11-22 decision in v0.7). ✅ Built (v0.8.7)
- Help, wizard and Backup UX (logged 2026-11-26). Design decided 2026-12-01, `0020` (mockups in `docs/design/images/v0.8-help-backup/`): the "?" opens a Help dialog (Backup and import and Advanced options buttons, a How to use / Two devices Toggle, a closed What's new section of the latest 3 releases); the wizard opens on first launch only; the Backup tab leaves the tab row. Built in v0.8 steps 3 and 4. The grouping and names inside the Backup dialog (the last item below) moved to v0.9 (2026-12-05). Original notes:
  - Sync instructions in the Help dialog: how to use one budget sheet across several accounts or devices (for example share the Google sheet with the other account, or share the account password; the steps and which of the two is advised are open, with security in mind)
  - The onboarding wizard appears only on first launch, not when the Help dialog opens (the Help dialog may still offer a way to reopen it)
  - Store the latest 2 or 3 "What's new" update lists (`0016`, `src/updates/updates.json`) where users can read them again; place to be chosen (for example in the Help dialog)
  - "Advanced options" sits in an odd place (the wizard footer): decide a better home
  - Better UX for everything now under "Backup" (Import, Export, Backup and restore, Sync): these do not fit under one "Backup" name; decide the grouping, names and where each lives
- ✅ (v0.8.2) Import UX for large or messy budgets (decided 2026-11-29; v0.8 step 1): the review can show hundreds of warnings, which can make a person quit budgeting. Spec and the human's rules: `0017-import-ux.md`; prototype `0018`. Built: name clean-up and close matches, sum warnings dropped, unknown Incidentals rows as items, sheet months, Annual fills only months without a month sheet, Do not import / Overwrite / Merge, items once for all sheets with a By sheet view, rows typed in the review, one list of cells not imported, grouped checks, amounts per top-level row in the summary (Lighthouse 100 at 1280, 375 and 320px)
- ✅ (v0.8.8) Annual table: a [Calendar | Rolling] setting, in Budget setup › Preferences (human, 2026-12-01, `0019` §8) (Rolling: 12 months ending at the current month) and automatic Misc grouping (an Incidentals item with purchases in 6 or fewer of the 12 months is counted in the Misc row; the Misc. Breakdown rows are items; decided 2026-11-29; v0.8 step 2; `0017` rule 10; changes `0014`). Built: Lighthouse 100 in 12 snapshots at 1280, 380 and 320px
- ✅ (v0.8.10) Estimate history (decided 2026-11-29, from the v0.8 step 1 review; v0.8 step 11): estimates read from an import are historic data and are kept for their own periods; they never change the current estimates. Spec: `0019` §9 (a list of dated estimates on each row, carried by sync, backup and restore; sync format 5). Built and approved by the human 2026-12-01
- **Not in this launch (human, 2026-12-28):** the Balances UI is switched off (`src/features.ts`); the full version is in "Unscoped ideas". What follows is what has been built.
- Balances and where the money came from (human, 2026-12-05; spec `0022-balances.md`, mockups `docs/design/images/v0.8-balances/`; v0.8 steps 21 to 23). Opt-in ("Track balances", off by default) and derived from the records:
  - A "Paid from" Toggle on each expense purchase: Income by default, or a savings account (HSA and FSA only for Medical items; an account with no balance set is disabled)
  - A purchase paid from an account, and a month's shortfall, are drawn from savings and shown as computed records on the savings items (nothing extra is stored). The shortfall is taken in a draw order the user can change (default General Maintenance, then Emergency; Brokerage off; retirement, HSA and FSA never automatic)
  - Starting savings balances and amounts owed on debts, in a Balances dialog
  - A single Left Over row at the bottom of the Month and Annual tables (the current state; future months empty), and a Balances button beside each table's title (decided 2026-12-05)
  - Brokerage added to the Savings items
  - Design decided 2026-12-05, no open choices (`0022` §9; prototype `docs/design/0024-paid-from-prototype.html`); anything beyond this goes in `0023-complicated-budget.md`
- Offline robustness + cache eviction handling (moved from v0.9, human, 2026-12-05; v0.8 step 24)
  - List of cases (drafted 2026-12-05, for the human's review; nothing is built from it until approved). "Today" was checked in the code and in a production build (`dist/sw.js`, `dist/registerSW.js`). Rules for all of it: no new dependencies; the app stays local-first, so being offline is never an error for the budget itself.
  - | # | Case | What the app does today | What it should do (proposed change) |
    |---|------|-------------------------|-------------------------------------|
    | 1 | Service worker, first load | `VitePWA` makes a `generateSW` worker (`vite.config.ts:49-67`); the build adds a `registerSW.js` script to `index.html`, which registers `sw.js` on window load. It precaches 9 files (page, JS, CSS, SVGs, manifest). The app works offline only after that first online load finishes. | Already fine. |
    | 2 | App opened with no network (after case 1) | The worker serves `index.html` for every page request (`NavigationRoute`), so the app starts. Startup reads only the local database (`main.tsx:22`, `seed.ts:37-38`). Nothing else needs the network. | Already fine in the code; not yet tested in a browser. Add an offline check: build, load once, go offline, reload, add a purchase. |
    | 3 | Service worker, new version deployed | `registerType: 'autoUpdate'`: the new worker calls `skipWaiting` and `clientsClaim`, so it takes over at once, but the open tab keeps running the old JavaScript until it is reloaded. There is no update check except the browser's own check when a page loads, so an installed app that is never closed can stay old for a long time. A database upgrade by a newer tab shows the "updated in another tab" banner in the old tab (`App.tsx:101-110`, `db.ts:296-302`). | Check for a new worker when the app becomes visible again, and show a "A new version is ready. Reload" banner with a Reload button (never an automatic reload, which could lose a half-filled form). Uses the plugin's own `virtual:pwa-register` (no new dependency); `registerType` becomes `'prompt'`. |
    | 4 | Stale or mixed cache | Precache entries are versioned and `cleanupOutdatedCaches` removes old ones, so a page never mixes old and new files (`dist/sw.js`). | Already fine. Hosting must not cache `sw.js` for long (host headers are already carried to v0.9, `security-v0.7.md`). |
    | 5 | Persistent storage request | Every load asks `navigator.storage.persist()` (`App.tsx:95`). Denied: a "Your browser may clear this budget" banner, dismissed for good with "Got it" (`App.tsx:137-140`, `Notices.tsx:61-67`). Granted or unsupported: silent. | Already fine. |
    | 6 | Data cleared while the app is closed (browser eviction, "Clear site data") | The browser clears the database, local storage and the worker together, so the app cannot tell this from a first visit. It seeds the default categories (`seed.ts:38`) and opens the first-launch wizard (`App.tsx:84`). The wizard already offers restore and import, and linking an existing sheet (`Onboarding.tsx:17,191`). The sync key and link were in the database, so the passcode must be entered again; the sheet then restores the budget. Offline at that moment, the worker is gone too and the browser shows its own offline page (nothing the app can do). | The loss cannot be detected (every marker lives in the cleared storage). Add one line to the wizard's first step: "Used Simple Budget before? Your browser may have cleared its data. Restore a backup or link your sheet below." |
    | 7 | Data cleared while the app is open | The database fires `versionchange` when it is deleted; the handler closes it and shows "The app was updated in another tab" (`db.ts:298-301`, `Notices.tsx:30-35`), which is the wrong explanation. Later reads show "Your budget couldn’t be loaded" (`App.tsx:59-65`). | When the event's `newVersion` is `null` (deleted), show "Your browser cleared this app’s data. Reload the page, then restore a backup or link your sheet." instead. |
    | 8 | Database cannot open or is full | Startup explains quota, version, blocked and private-window failures (`main.tsx:13-20`). Add purchase explains a failed save (`AddBudget.tsx:55-63`). | Already fine at startup. Audited 2026-12-05: every other save already shows a message when a write fails (Budget setup `BudgetSetup.tsx:206`, the wizard `Onboarding.tsx:134`, the Update, rename, delete and Misc. Breakdown saves in `BudgetTable.tsx` and `MiscBreakdown.tsx`, import in `ImportReview.tsx:164`). No change. |
    | 9 | Sync fails because the device is offline | `fetch` failing gives "Google couldn’t be reached. Check your connection." (`googleSheets.ts:171-174`). The run ends with "Sync failed: ... Your data on this device is safe." (`controller.ts:87-95`); local data is untouched and held saves are released (a test covers this, `tests/sync/checks.ts:327-335`). The message shows only in the Backup dialog (`Sync.tsx:48,111`). | Already fine for the data. The message stays in the Backup dialog (no new indicator on the main screen, to keep it simple). |
    | 10 | Sync recovery | Retries run every minute while visible, when the app is shown again, and after each save (`controller.ts:138-144`, `App.tsx:126`). The device coming back online is not a trigger, so a recovery can wait up to a minute. | Also run a sync on the window `online` event (about 3 lines in `startSchedule`). |
    | 11 | Sync on a poor connection (request hangs) | `fetch` has no timeout (`googleSheets.ts:171`). A request that never answers keeps the sync "busy" (`controller.ts:76`), and Add purchase waits for it before saving (`AddBudget.tsx:44`, `whenIdle`), so a save can wait for minutes. | Give each Sheets request a timeout (a named constant, `AbortSignal.timeout`); a timed-out request is the "couldn’t be reached" error, which releases held saves. This is the one real defect found. |
    | 12 | Sign-in offline | The Google sign-in and Picker scripts are not cached (they come from Google). Offline, sign-in fails with "Google sign-in couldn’t load. Check your connection and try again." (`googleSheets.ts:54,84`). | Already fine. |
    | 13 | Sync after the sign-in token is gone | The token lives in memory only (`googleSheets.ts:64`, `0015` §7.1), so after every reload and about every hour sync silently stops (`App.tsx:116`, `canSync`) with no message outside the Backup dialog, until the person signs in again. This is not an offline problem; it is the sync design. | In step 24 (human, 2026-12-05): the token stays in memory only. When a linked sheet's token is missing or ends within 5 minutes, the app renews it without a sign-in window (the token client with `prompt: ''`) on open, every minute while visible, when the app is shown again and when the device comes online. If Google refuses (or a pop-up is blocked), a "Sync is paused" notice with one "Resume sync" button appears; the click signs in, and sync runs at once. When Google's window is blocked, the notice also offers the other sign-in way (D004). A network failure does not pause sync. |
    | 14 | Install icons | The manifest has only an SVG icon (`vite.config.ts:61`). | Out of scope here; belongs to the Android and install work in v0.11. |
  - Proposed build order (4 small changes, then the browser check): 11 (timeout, the defect) -> 10 (`online` trigger) -> 7 (cleared-while-open message) and 6 (wizard line) -> 3 (update banner) -> 2 and 8 (offline browser check; message audit). Cases marked "Already fine" need no change.
- ✅ (v0.8.9) Misc. Breakdown review threshold as a setting (default 6; fixed at 6 in v0.7, `0014` M4; decided 2026-11-22): a select of 0 to 12 months in Budget setup › Preferences (v0.8 step 8). Built: Lighthouse 100 in 9 snapshots at 1280, 380 and 320px; Budget setup is now one vertical scroll
- ✅ (v0.8.11) Budget setup › Preferences UI update (human, 2026-12-01; v0.8 step 20): the section was getting cluttered and hard to read. The human chose the "Accordion" design from three 380px mockups (`0019` §10): five sections (Budget table, Dates and ranges, Annual table, Rewards and reminders, Preview), all open except the budget table. Built: Lighthouse 100 in 18 snapshots at 1280, 380 and 320px
- UI/UX review (human approval)
- Accessibility pass
- Security review (covers the import changes, the hidden rows, the `.json` restore, estimate history and the balances data: `paidFrom`, the starting balances and the draw order, which arrive through sync and restore); carried items in `security-v0.7.md` that are not about charts. On approval bump to v0.9.0

## Launch additions (human, 2026-12-28 and 2026-12-29; before the first public launch)
- Android app, built with Capacitor (pulled forward from v0.11; store submissions stay in v0.11). Hub task p-SimBud-0010
- Daily reminder, scheduled on the phone by the Android app (pulled forward from Post v1.0)
- Google sign-in for Sync inside the Android app (Google refuses sign-in from an app's web view): through the phone's browser, with no Google libraries, so F-Droid stays possible (human, 2026-12-30)
- App icon: the wallet in Wyrcan Design System colors, light or dark by system setting
- Style redesign in line with the Wyrcan Design System, more subtle than the Wyrcan site; mockups approved by the human first. Hub task p-SimBud-0009
- The website offers the Android app to Android visitors and the web app to everyone else; iPhone is not targeted
- ✅ (v0.8.17, 2026-12-31) Ready for Google Play's free app translation: all app text in one source that builds Android string resources; Chinese (Simplified), French, German, Hindi, Indonesian, Japanese, Portuguese, Russian and Spanish; no right-to-left languages.

## v0.9 — Layout, UI polish and storage (re-planned 2026-12-05: the UI updates that were in v0.8 and v0.9; Android and the stores moved to v0.11)
- Mobile-first layout (moved from v0.8, v0.8 steps 5 and 6): optimize the UI for 360 to 430px wide screens while keeping WCAG AA at 320px; desktop is secondary (human, 2026-11-26: "v0.8 or later"). Needs a design pass first: it touches the width breakpoints and the media query limit in `0012`
  - 380px is the width to optimize for (human, 2026-12-01; `0012` §2)
- Compact rows: an option that makes table rows smaller (decided 2026-11-22; moved from v0.8, step 7)
- Zoom in and out (+/−) for the budget tables (decided 2026-11-22; moved from v0.8, step 7)
- Backup dialog: the grouping and names for Export, Restore / import and Sync (moved from v0.8; from "Help, wizard and Backup UX")
- Estimate changes apply from the date they are made, not to the past (decided 2026-11-29, human; placed here under the new-item rule). Needs a design pass first: estimates live on categories today (Dexie v5) with no history, so this touches the data model, backup restore, sync and the import's estimate handling (`0013` §5)
- Updates from the human's 2026-12-04 feedback. Decisions and open points: `0021-v0.9-updates.md`. When v0.9 starts: after the plan of action is made, ask all of its open questions in one round; no mockups before v0.9 starts
  - Day view purchase colors: a positive purchase takes its category's color (Income blue, Savings green, Expenses orange); a negative one gets a clearly different, complementary color (`0021` §1; shade chosen from a mockup)
  - Sync reads less: skip the full read when the sheet has not changed (`0021` §2). Needs a design check first
  - Archive years: an Archive option in Budget setup › Preferences with an "Archive years" checkbox group (past years, `yyyy`), an Archive button and a Restore function (`0021` §3). Needs a design pass first; keeps a long-running budget under the sheet's 50,000-row read limit
- Placed here, not moved by the human (assumed 2026-12-05, `docs/review-questions/2026-12-05-balances-and-replan.md`): the estimate-dates and sync-read items above are not UI work but belong with the storage and Archive work
- UI/UX review (human approval)
- Accessibility pass
- Security review (the storage changes: estimate dates, Archive years, the sync read check). On approval bump to v0.10.0

## v0.10 — Charts (moved from v0.8, 2026-12-05)
- Chart types for Budget screen (chart types and the library to decide; a new dependency needs the human's go-ahead; security v0.2 4.5, 2.5: Trusted Types, escaped item names in chart labels)
- Chart view (Table/Chart switch)
- UI/UX review (human approval)
- Accessibility pass for charts (alt text, keyboard nav, screen reader)
- Security review (the chart library, Trusted Types, escaped item names). On approval bump to v0.11.0

## v0.11 — Distribution (Android and the stores; split from v0.9, 2026-12-05)
- Per-OS install instructions (web, Android, GrapheneOS)
- Android app (the PWA ships to Android as an APK; packaging approach to decide: Capacitor, TWA or other). Rules: global `android-release.md`
  - Signing: PKCS12 keystore in the git-ignored tools folder, generated password beside it; the human backs both up outside the machine (losing the key ends updates for the app ID)
  - Reproducible release build (two clean builds byte-identical), signed with `apksigner --alignment-preserved true --v4-signing-enabled false`; test the signature copy with `apksigcopier` before submitting
  - Until a store accepts the app: developer-signed APKs on GitHub Releases (same key, so users can update to the store build later)
- F-Droid submission: earliest 2027-01-25 (the project must be maintained for at least 3 months from its first commit, 2026-10-25; re-check the live policy before submitting). Decide before the first submission whether to use reproducible builds with developer signing (a one-way choice; recommended when the build is reproducible). Recipe in fdroiddata, `fdroid lint` and `fdroid rewritemeta` locally, categories from the live list, merge request titled "New app: Simple Budget", signed APK uploaded to the GitHub release first
- Google Play (optional): a new personal developer account must run a closed test with a minimum number of testers for a minimum number of days before production; check the current numbers on Play Console help and schedule the test period first
- Store listing text for the public at reading grade 10 or lower (`digital_accessibility.md`)
- UI/UX review (human approval)
- Final accessibility audit
- Security review

## Post v1.0
- Correct a single purchase's date (today: delete it and add it again; the amount moves to v0.6)
- Manual sort: design a good way for users to set their own row order, replacing the v0.8 alphabetical sort where they choose (future feature, logged 2026-11-26; needs design first)
- Receipt photo capture (camera API / Capacitor if needed)
- Daily end-of-day reminder: moved to "Launch additions" (2026-12-29)

## Unscoped ideas (not in any version; each needs review before it can be scoped)
- Balances, full v1 (human, 2026-12-28; Hub task p-SimBud-0008): a table that shows balances; a better place for it than Advanced options; a slightly more advanced formula for adding to and taking from accounts, including marking which account a purchase came from (for example medicine paid from an FSA). Part is built (`0022-balances.md`) with its UI off (`src/features.ts`)
- Subscriptions table: a view of recurring subscriptions with state, billing day and cost (the human's spreadsheet has a " Subscriptions " sheet; logged 2026-11-11)
- Search purchases by name, date or amount (logged 2026-11-11, from the import review)
- Undo: up to 50 steps; the list of changes lasts until the app is closed (logged 2026-11-21, from the sync design)
- Popup listing all purchases of an item, to find a specific purchase in the Week and Month tables (a design question, logged 2026-11-11; see the highlight dialog in `0009` §3)
- Complicated budget: features judged too much for the Simple Budget, kept as a source for a possible larger app (pay-period tables, interest, transfers, investments, a ledger and more): `0023-complicated-budget.md` (human, 2026-12-05)
