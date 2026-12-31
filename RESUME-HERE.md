# RESUME-HERE

Tracking file for current work status. Roadmap authority: `docs/design/0003-roadmap.md`.
Design: `0015-sync-design.md` (sync), `0004-table-design.md` (table), `0006-prototype.html` (v0.2 UI), `0007-v0.3-design-updates.md` (v0.3 changes), `0008-v0.5-design-updates.md` (v0.5 changes), `0009-v0.6-design-updates.md` (v0.6), `0012-design-standards.md` (standards), `0014` (Annual Misc breakdown), `0017-import-ux.md` (Import UX), `0019-v0.8-updates.md` (the 2026-12-01 updates), `0021` (v0.9 updates), `0022-balances.md` (balances and Left Over, v0.8), `0024-paid-from-prototype.html` (the chosen Paid from form and the draw records), `0023-complicated-budget.md` (features too much for the Simple Budget; not scheduled). Higher-numbered doc wins on conflict.

## Current version
v0.8.17, ready for Google Play's free app translation (roadmap "Launch additions"), passed the human's phone test 2026-12-31 approved by the human 2026-12-31 and squash-merged to `main` from `v0.8-translation`, not yet pushed. Every visible word is in `src/i18n/strings.json`; the Android build turns it into string resources, and English is the fallback and the only language on the web. A test language for phone checks sits in the uncommitted `android/app/src/debug/res/values-es/`. Open: spreadsheet import reads `12,50` as 1250; the hidden Balances screens stay English. Play Console: turn app translation on before uploading the bundle.

v0.8.16, fixes to v0.8.15 found in the human's testing (switch dividers, Glow light's chosen option, the Choose File button, size and alignment of the ? and i circles), approved by the human 2026-12-30 and committed on `main`, not yet pushed or published. The sample data for test builds (`src/dev/`, `android/app/src/debug/`, `VITE_SAMPLE_DATA=1`) is left uncommitted in the main checkout.

v0.8.15, Appearance settings: Mode (Device, Light, Dark) and Theme (Default, Glow), Charcoal dark mode, tighter forms and smaller help and info circles (`docs/design/0027-final-design-shortlist.md`), approved by the human 2026-12-30 from mockups and a prototype; committed and pushed, not published. Test on the phone before publishing.

v0.8.14, the launch work (Android app with daily reminder, browser sign-in for Sync, Wyrcan restyle, wallet icon, privacy and how-to pages, Balances UI off), approved by the human 2026-12-29 and squash-merged to `main` from `v0.8-balances-data`; it carries the v0.8.13 offline robustness work. Published at https://budget.wyrcan.dev 2026-12-29. Full test run, Lighthouse accessibility, the manual screen reader and keyboard checks (reported by the human 2026-12-29) and a security review of the launch changes (`docs/audits/security/security-v0.8.md`) passed. The Android release APK is signed with `scripts/sign-apk.sh` (key in git-ignored `tools/signing/`); `versionCode` is in `package.json`. Open: the daily reminder check on a phone, the UI review, `fast-xml-parser` 5.12.2 on or after 2027-01-07.

Earlier:
v0.8.13, step 24 (Offline robustness; the case table is in the roadmap under v0.8 "Offline robustness") approved by the human 2026-12-05 on branch `v0.8-offline` (worktree `.worktrees/v0.8-offline`), waiting for the human's squash merge into `dev/v0.8`. Since 2026-12-05 v0.8 is built on the dev branch `dev/v0.8` (`dev-workflow.md`): steps 22 and 23 are being built on `v0.8-balances-data` and merge into it next, then one phone test, then `main` is fast-forwarded. Test run for step 24: 442 import, 98 sync, 252 dialog checks (no Lighthouse yet; it comes with the full run before the reviews). Before it, `main` was at v0.8.12, steps 3 and 4 (Help dialog, first-launch wizard, Backup tab removed; design `0020`) approved by the human 2026-12-01; full run passed (442 import, 88 sync, 248 dialog checks) and Lighthouse accessibility 100 in 12 snapshots (the first-launch wizard, the main view without the Backup tab, Help, and Help with Two devices and What's new open; at 1280, 380 and 320px), no console errors. Before it, `main` was at v0.8.11 (step 20, Budget setup accordion sections, `0019` §10, `95b1164`; full run 442 import, 88 sync, 233 dialog checks and Lighthouse accessibility 100 in 18 snapshots). Before that, `main` was at v0.8.10 (step 11, Estimate history, `0019` §9, `d6bf043`; no screen changed, full run 442 import, 88 sync, 226 dialog checks). Before that, `main` was at v0.8.9 (step 8, `961a84b`), and before that at v0.8.8 (`da6375b`, step 2, Annual table columns and Misc grouping, `0019` §8). The update popup's newest release is 0.8.13 and its `knownIssues` list is empty. Steps 1, 2, 3, 4, 8, 11, 12, 13, 14, 15, 16, 20 and 24 are done; every other step is not started (v0.7 complete 2026-11-27, v0.7.0 to v0.7.67 plus the review fixes in v0.8.0; reports: `docs/audits/a11y/a11y-v0.7.md`, `docs/audits/security/security-v0.7.md`). v0.8.1 added the human's v0.7 step 16 UI/UX review updates. v0.8.2 is v0.8 step 1, Import UX (`0017`, prototype `0018`), approved by the human 2026-11-29 after the UI/UX review at 1280, 375 and 320px; full run passed and Lighthouse accessibility 100 in 9 snapshots of the review (3 states at 1280, 375 and 320px). v0.8.3 is v0.8 step 12, small updates (`0019` §1, §2, §7; D007, D008), approved by the human 2026-12-01; full run passed and Lighthouse accessibility 100 in 18 snapshots (Backup, Backup with the restore confirmation, wizard with Import a file, Week, Month, Annual at 1280, 380 and 320px). v0.8.4 is v0.8 step 15, the Day view (four-option range Toggle, a drop-down below 380px, Details buttons in Week) and v0.8.5 is step 13, the one Update window in Week and Month (`0019` §4, §6); both approved by the human 2026-12-01, full run passed (390 import, 72 sync, 198 dialog checks) and Lighthouse accessibility 100 in 27 snapshots at 1280, 380 and 320px. v0.8.6 is step 14 (Delete items; D010). v0.8.7 is step 16: full run passed (398 import, 79 sync, 213 dialog checks) and Lighthouse accessibility 100 in 36 snapshots (Add purchase, Day, Week, Month and Annual with the page scrolled or not, highlight dialog, Budget setup with its table scrolled, at 1280, 380 and 320px). v0.8.8 is step 2: full run passed (412 import, 83 sync, 221 dialog checks) and Lighthouse accessibility 100 in 12 snapshots (Annual with Calendar and with Rolling, each with the Misc. Breakdown; Budget setup Preferences before and after Rolling is chosen; at 1280, 380 and 320px), no console errors. v0.8.9 is step 8: full run passed (415 import, 86 sync, 226 dialog checks) and Lighthouse accessibility 100 in 9 snapshots (Budget setup at the top and with Preferences in view, Annual with the Misc. Breakdown; at 1280, 380 and 320px), no console errors. It also made Budget setup one vertical scroll (the dialog; its tables no longer scroll inside it; `useStickyHead` follows the dialog) and added step 20. Other steps need a design pass first (nothing is built before the human approves a mockup).

## Current work
**Balances is not in this launch (human, 2026-12-28).** Its UI is off (`BALANCES_ENABLED` in `src/features.ts`); the code and data stay. Steps 22 and 23 need no further approval for this launch; the v0.8 reviews (17 to 19) skip the Balances screens. The full version is Hub task p-SimBud-0008 and an unscoped roadmap item.

**Launch additions (2026-12-29, roadmap "Launch additions"), uncommitted in this worktree.** Android app: Capacitor 8 project in `android/` (app id `dev.wyrcan.simplebudget`), 8 PM daily reminder, wallet icon, Android backup off. Test APK builds offline with JDK 17 from `../meditation_metronome/.tools/jdk` (human, 2026-12-30: no new installs), SDK and Gradle cache in `tools/`; it passed the human's phone check. Google Sync in the app signs in through the phone's browser (human chose this 2026-12-30; no Google libraries, F-Droid stays): `src/storage/sync/handoff.ts`, `browserSignIn.ts`, `components/AppSignIn.tsx`. Not tried on a phone. Web address: https://budget.wyrcan.dev (human, 2026-12-30; in `WEB_APP_URL`). Waiting on the human: the DNS record, the Pages custom domain and the Google Cloud entries, then publishing. A page about the app at https://wyrcan.dev/budget is Hub task p-SimBud-0011. Left: "Get the Android app" on the website, release signing. For the step 19 security review: the sign-in handoff over the app's own link scheme. Accessibility check of the restyle 2026-12-30: Lighthouse 100, axe clean on the main screens in light and dark (manual focus and screen reader checks not done). Restyle: the human chose A v5 (2026-12-29); built, light and dark, awaiting UI approval. Mockups and screenshots: `docs/design/images/v0.8-wyrcan-restyle/`.

**Re-plan (human, 2026-12-05).** v0.8 now ends with Balances (steps 21 to 23; spec `0022`, mockups `docs/design/images/v0.8-balances/`) and Offline robustness (step 24), then its reviews (17 to 19). Steps 5, 6, 7 (layout, compact rows, zoom) moved to **v0.9** (all the UI updates), steps 9 and 10 (charts) to **v0.10**; Android, F-Droid, Google Play, install instructions and store text are **v0.11**. Each version gets its own reviews. The v0.9, v0.10 and v0.11 plans of action are made when each starts; the roadmap holds their scope. **Next: steps 22 (Balances data and Paid from) and 23 (Left Over, Balances dialog), built together on `v0.8-balances-data`; the design is final (`0022`, no open choices). Step 24 (Offline robustness) is done (v0.8.13).** A step's UI still needs the human's approval before it is marked ✅. Work in a worktree from the latest `main`, as always. The docs, the mockups and the question log from this re-plan were written on `main` (docs only) and committed by the human.

Done in v0.8: steps 1 (v0.8.2), 12 (v0.8.3), 15 (v0.8.4), 13 (v0.8.5), 14 (v0.8.6), 16 (v0.8.7), 2 (v0.8.8), 8 (v0.8.9), 11 (v0.8.10), 20 (v0.8.11), 3 and 4 (v0.8.12), and 24 (v0.8.13). **Next: see the re-plan above (steps 22 and 23, then the reviews 17 to 19).** Step 24 (v0.8.13): sync requests time out after 20 seconds, sync also runs when the device comes online, the Google sign-in is renewed quietly before it ends and a "Sync is paused" notice with a Resume button shows when Google refuses (a change to the `0015` §7.1 auth design: for the step 19 security review; not yet tried against real Google in Chromium and Firefox), a "A new version is ready" Reload banner (`src/pwa.ts`, the worker is now `registerType: 'prompt'`), a banner when the browser clears the data while the app is open, and a line in the wizard's first step. The first update to the new worker shows no Reload banner. Steps 3 and 4 (v0.8.12): the "?" button opens Help (Backup and import, Advanced options, a How to use / Two devices Toggle, What's new); the wizard opens on first launch only and Skip or Escape count as finished; the Backup tab is gone. Still open from 3: a better grouping and names for the Backup dialog (Export, Restore / import, Sync). The Sync gate "Finish the setup questions first" (`Sync.tsx`) can almost never show now; remove it if the human agrees. Step 20 also made every dialog lock the page behind it at all widths (it was below 640px only), and added `SETUP_SHOTS={folder}` to `tests/dialogs/run.mjs` (Budget setup screenshots at 380, 320 and 1280px). Budget setup's budget table starts closed, so a test that reaches into it calls `openSetupTable()` first. Not built in step 2: there is no way to unpin an item saved for the future. D010 (rename onto a deleted item's name) was fixed in v0.8.6. The sync sheet now has a `_format` row (version 3, `src/storage/sync/cells.ts`); raise `SYNC_FORMAT` on any later change to the synced record content.

**How the last features were merged (human, 2026-12-01).** Three branches were stacked (each contained the one before). They were put on `dev/v0.8` as one commit each with `git read-tree -u --reset {branch}` (a plain squash merge of a stacked branch can keep stale lines), checked with an empty `git diff {last branch}`, phone-tested, then `main` was fast-forwarded. Prefer one branch per feature from the latest `main`, merged before the next starts. Only the human runs merges and pushes (`.git` is read-only for the agent).

**Dev server:** `npm run dev -- --host` in the main checkout. The watcher ignores `tools/`, `.worktrees/`, `docs/` and `dist/` (`vite.config.ts`); without that the Android tools used up the system's file watchers (ENOSPC, thousands of errors).

**Lighthouse at phone widths:** set `disableFullPageScreenshot: true`. Without it the window was 800px wide after each snapshot, so the width that was audited is not certain. The states audited in v0.8.3 to v0.8.5: Backup (with the restore confirmation), wizard with Import a file, Day, Week, Month, Annual, the Update window (with a new item typed). Defects fixed on the way: D007 (wizard overwrote synced selections), D008 (a sync reset the range), D009 (empty combobox list).

**Decisions to keep in mind (human, 2026-12-01; details in `0019`)**
- 380px is the width the app is optimized for and the fourth media query. The header row and Item column freeze from 380px in every table; names may wrap on phones; test the 250px minimum.
- Update windows (Week and Month, and a Day purchase) do not save or close on Enter; a click outside, Escape and the buttons close them.
- Update in Week and Month: Item Search replaces Name; with the box "Change ALL historic records" ticked and a new name typed, the row is renamed in place. Records outside the period shown never change unless the box is ticked.
- Show estimates is off by default. Import also restores the app's `.json` export (one "Restore / import existing budget" section).

**Notes from step 1 for later steps**
- Not built from `0017` §5: checks 9 to 11 have no question UI; the human decided (2026-11-29) that close spellings and the plural or singular are chosen as the row's "Goes to" and the user changes it if wrong, and ALL CAPS names become Title Case.
- The dialog harness opens the review with a small messy CSV (`tests/dialogs/run.mjs`, `reviewChecks`); `REVIEW_SHOTS={folder}` saves screenshots at 375, 320 and 1280px.
- Below 640px every dialog now fills the screen and the page behind it does not scroll (human, 2026-11-29).
- **For the step 19 security review:** Overwrite deletes the existing purchases in a sheet's dates (inside the import transaction); XLSX error cells (`#REF!`) are now read as text and listed, not imported; the file parsing is otherwise unchanged.

## v0.8 plan of action
Versions follow "Version numbering" in `.claude/CLAUDE.md` (patch +1 per approved feature, in its final commit; trailer `Plan-Step: v0.8/N`). The final step bumps to the next minor version (v0.9.0). UI steps need human approval (`0005-ui-ux-review-checklist.md`). Baseline: v0.8.0. Data: Dexie v10 (`src/storage/db.ts`). Testing: `tests/README.md`; accessibility script approach in `a11y-v0.7.md`.

**Run option (estimate):** single session with fresh restarts. Most steps are UI steps that need the human's approval mid-way and share `App.css`, `BudgetTable.tsx` and `Backup.tsx`, so subagents would save little.

**Before building (human):** every step below starts with a design pass or has an open decision ("needs human decision"). The chart library is a new dependency and needs the human's go-ahead (two-week-old exact version).

1. ✅ (v0.8.2) **Import UX for large and messy budgets** (v0.8/1) — fewer warnings (sums use the values, grouped warnings, one list of cells not imported); sheets with a month drop-down; bulk and per-sheet row placement; "Goes to" and Category can add new rows; name clean-up checks; the three choices for data the app already has; unknown Incidentals rows become items. Design pass and mockup first.
   - Source: roadmap v0.8 "Import UX"; `0017`; `0013` §3 to §9
   - Files: `docs/design/0017-import-ux.md`, mockups in `docs/design/images/v0.8-import-ux/`, `src/import/plan.ts`, `src/import/cells.ts`, `src/budget/validate.ts` (abbreviations), `src/components/import/`, `src/App.css`, `tests/import/`
   - Verify: build + lint; `test:import`, `test:dialogs`; 1280/640/375/320px; human approval
   - Deps: none; needs human decision (`0017` §4). Uses the default Misc threshold (more than 6) until step 8 makes it a setting
2. ✅ (v0.8.8) **Annual table: Calendar or Rolling, and automatic Misc grouping** (v0.8/2) — a Toggle [Calendar | Rolling] named "Annual table columns", first in Preferences in Budget setup (stored setting, synced; human, 2026-12-01, `0019` §8); in Rolling the 12 columns end at the current month, Previous and Next move 12 months and the date button reads "{year of first month} - {year of last month}"; Incidentals items with purchases in 6 or fewer of the 12 months are counted in the Misc row (a computed row), and the Misc. Breakdown rows are those items; "Save for future" pins an item so it keeps its own row; the December highlight is removed. Design pass and mockup first.
   - Source: `0017` rule 10 and Q5; `0014`; `0004` (computed-row list)
   - Files: `docs/design/0014-annual-misc-breakdown.md` and `0004-table-design.md` updates, mockups in `docs/design/images/v0.8-annual-rolling/`, `src/components/MiscBreakdown.tsx`, the Annual table component, `src/screens/Budget.tsx`, `src/storage/db.ts` and `repository.ts` (setting, restore), `src/storage/sync/` (settings content), `src/App.css`
   - Verify: build + lint; `test:dialogs`, `test:sync`, `test:import`; keyboard operable; 1280/640/375/320px; human approval
   - Deps: 1 (the import creates the Incidentals items this groups); uses the default threshold until step 8
   - Status: built and approved by the human 2026-12-01 (v0.8.8). The human chose the placement: Budget setup › Preferences, Option A's Toggle style (`0019` §8). Mockups in `docs/design/images/v0.8-annual-rolling/`: `setup-380.png`, `annual-380.png` (source `annual-preferences.html`, made by `render.mjs`); frames F and G in `annual-rolling.html` (v0.8.1) are superseded on the Toggle's placement. Decided 2026-12-01 (`0019` §8): Rolling labels "Jul ’25" on every column; a "Miscellaneous" row (no button) in the Misc. Breakdown; the date button reads "2026" when the 12 months sit in one year. Files also include `src/screens/BudgetSetup.tsx` (Preferences) and `src/storage/sync/cells.ts` (raise `SYNC_FORMAT`)
3. **Help, wizard and Backup UX design** (v0.8/3) ✅ (v0.8.12) — mockups and a design doc: Help dialog with sync instructions and a "What's new" list (latest 2 or 3 from `updates.json`); the wizard only on first launch; a better home for "Advanced options"; grouping and names for Import, Export, Backup and Sync.
   - Source: roadmap v0.8 "Help, wizard and Backup UX"
   - Files: `docs/design/` (new doc, mockups in `docs/design/images/v0.8-help-backup/`), roadmap update
   - Verify: the human approves the design
   - Deps: none; needs human decision
4. **Help, wizard and Backup UX build** (v0.8/4) ✅ (v0.8.12)
   - Status: built and approved by the human 2026-12-01 (design `0020`, mockups `docs/design/images/v0.8-help-backup/`, the human chose `franken_mock`). New `src/components/Help.tsx`; `Tabs.tsx` lost its unused `actions`.
   - Source: step 3 design
   - Files: `src/components/Backup.tsx`, `src/screens/Onboarding.tsx`, `src/App.tsx`, `src/components/ui/`, `src/App.css`, `src/updates/`
   - Verify: build + lint; `test:dialogs`; 1280/640/375/320px
   - Deps: 3
5. **Mobile-first layout design** (v0.8/5) — **moved to v0.9 (2026-12-05)** — 360 to 430px first, WCAG AA kept at 320px; settles the breakpoints and the media query limit in `0012`. 380px is the width to optimize for (human, 2026-12-01; `0012` §2).
   - Source: roadmap v0.8; `0012` §2
   - Files: `docs/design/0012-design-standards.md`, mockups
   - Verify: the human approves
   - Deps: none; needs human decision
6. **Mobile-first layout build** (v0.8/6) — **moved to v0.9 (2026-12-05)**
   - Files: `src/App.css`, `src/styles/tokens.css`, `src/components/BudgetTable.tsx`, screens
   - Verify: build + lint; `test:dialogs`; 1280/640/375/320px; no page-level sideways scroll
   - Deps: 5
7. **Compact rows and zoom** (v0.8/7) — **moved to v0.9 (2026-12-05)** — a compact-rows option and zoom in and out (+/−) for the budget tables (decided 2026-11-22). Where the controls live needs a mockup.
   - Files: `src/components/BudgetTable.tsx`, `src/App.css`, settings in Budget setup
   - Verify: build + lint; `test:dialogs`; keyboard operable
   - Deps: 6
8. ✅ (v0.8.9) **Misc. Breakdown threshold setting** (v0.8/8) — the review threshold becomes a setting (default 6, meaning more than 6; `0014` M4). Steps 1 and 2 read it.
   - Files: `src/storage/db.ts` (settings, Dexie version if indexed), `src/storage/repository.ts` (`cleanSettings`, restore), `src/screens/BudgetSetup.tsx`, `src/components/MiscBreakdown.tsx`; sync carries the setting (`engine.ts` settings content)
   - Verify: build + lint; `test:import`, `test:sync`, `test:dialogs`
   - Deps: none
9. **Chart design** (v0.8/9) — **moved to v0.10 (2026-12-05)** — chart types, the library and the Table/Chart switch; mockups first.
   - Source: roadmap v0.8; security v0.2 4.5, 2.5 (Trusted Types, escaped item names in labels)
   - Files: `docs/design/` (new doc), roadmap update
   - Verify: the human approves the design and the dependency
   - Deps: none; needs human decision
10. **Chart view** (v0.8/10) — **moved to v0.10 (2026-12-05)** — Table/Chart switch and the chart types.
    - Files: new `src/components/charts/`, `src/screens/Budget.tsx`, `src/App.css`, `package.json` (approved library)
    - Verify: build + lint; `test:dialogs`; alt text, keyboard navigation; CSP unchanged or reviewed
    - Deps: 9, 6
11. ✅ (v0.8.10) **Estimate history** (v0.8/11) — imported estimates are kept as historic data for their own periods and never change the current estimates (human, 2026-11-29). Built as a list of dated estimates on each row (`Category.estimateHistory`), no new table or sheet tab; spec `0019` §9. Approved by the human 2026-12-01.
    - Source: roadmap v0.8 "Estimate history"; `0019` §9; questions log `docs/review-questions/2026-12-01-estimate-history.md`
    - Files: `src/storage/db.ts` and `repository.ts`, `src/import/plan.ts`, `src/budget/tree.ts`, `src/budget/setupEdits.ts`, `src/storage/sync/` (format 5), tests
    - Verify: build + lint; `test:import`, `test:sync`, `test:dialogs`
    - Deps: 1. For the step 19 security review: `estimateHistory` is untrusted input from sync and restore (checked by `validPastEstimates`, at most 120 entries); no screen to view or edit it
12. ✅ (v0.8.3) **Small updates** (v0.8/12) — Show estimates off by default; one "Restore / import existing budget" section that also takes the app's `.json` export, in the wizard too; Details buttons in Month and Annual; D007 (the wizard saves only the boxes the user changed); D008 (a sync keeps the range being viewed). Approved by the human 2026-12-01.
    - Source: `0019` §1, §2, §7; defects D007, D008
    - Files: `src/screens/Budget.tsx`, `src/screens/Onboarding.tsx`, `src/App.tsx`, `src/components/BudgetTable.tsx`, `src/components/Backup.tsx`, `src/components/RestoreConfirm.tsx`, `src/components/import/ImportSection.tsx`, `src/import/index.ts`, `src/storage/repository.ts`, `tests/`
    - Verify: build + lint; `test:import`, `test:sync`, `test:dialogs`; human approval
    - Deps: none
13. ✅ (v0.8.5) **One purchase form everywhere** (v0.8/13) — the Add purchase form becomes the shared component for every place a purchase is added or updated; in Week and Month one Update window (Item Search, the ALL box, Amount, Date) replaces the Actions menu and New purchase. Approved by the human 2026-12-01.
    - Source: `0019` §4
    - Files: `src/components/PurchaseForm.tsx`, `src/components/PurchaseDialog.tsx`, `src/components/ui/EditDialogs.tsx`, `src/components/BudgetTable.tsx`, `src/storage/repository.ts` (create and move in one transaction)
    - Verify: build + lint; `test:dialogs`, `test:sync`, `test:import`; human approval
    - Deps: none
14. ✅ (v0.8.6) **Budget setup: Delete items** (v0.8/14) — delete mode; removed rows are hidden and their purchases stay. Mockup and decisions approved 2026-12-01.
    - Source: `0019` §5; security v0.2 4.3 (the synced records change)
    - Files: `src/screens/BudgetSetup.tsx`, `src/budget/setupEdits.ts`, `src/storage/db.ts` and `repository.ts`, `src/storage/sync/engine.ts`, `src/components/ui/ItemSelector.tsx`, `src/screens/Onboarding.tsx`, `src/import/plan.ts`, `src/App.css`
    - Verify: build + lint; `test:dialogs`, `test:sync`, `test:import`; 1280/640/380/320px; human approval
    - Deps: 13 (both change the item lists)
15. ✅ (v0.8.4) **Day view and Week's Details buttons** (v0.8/15) — Day on the Budget screen; a four-option Toggle, a drop-down below 380px; Week's Details buttons open a day. Today's table stays under Add purchase.
    - Source: `0019` §6, §7; mockups in `docs/design/images/v0.8-day-view/`
    - Files: `src/screens/Budget.tsx`, `src/storage/db.ts` (`BudgetRange`), `src/components/BudgetTable.tsx`, `src/components/ui/Toggle.tsx`, `src/App.css`, `tests/dialogs/run.mjs` (the Day view and Details checks)
    - Verify: build + lint; `test:dialogs`; keyboard operable; 1280/640/380/320px; human approval
    - Deps: 12; approved by the human 2026-12-01 (the Range name is above the toggle at every width)
16. ✅ (v0.8.7) **Frozen header row and Item column** (v0.8/16) — every table, from 380px; names may wrap on phones; test the 250px minimum. Focused controls are never hidden behind the frozen parts.
    - Source: `0019` §3
    - Files: `src/App.css`, `src/styles/tokens.css`, `src/components/ui/useStickyHead.ts`, `src/components/BudgetTable.tsx`, `src/components/MiscBreakdown.tsx`, `src/screens/BudgetSetup.tsx`
    - Verify: build + lint; `test:dialogs`; keyboard focus in every table; 1280/640/380/320px; human approval
    - Deps: 15 (the Day table's phone layout)
20. ✅ (v0.8.11) **Budget setup › Preferences UI update** (v0.8/20) — added 2026-12-01 (human). Built as the "Accordion" design (`0019` §10); mockups in `docs/design/images/v0.8-preferences/`; approved by the human 2026-12-01. The Preferences section is cluttered and hard to read (Annual table columns, the Misc. Breakdown months select, Rewards, Daily reminder, and the settings above it). **At the start of the work, the agent creates three possible designs and drafts a 380px mockup of each** (all options in one set of mockups, each labelled with the name used in chat; no error state; 375/380px only unless asked). The human chooses one (or a mix); only then is it built. Numbered 20 so the review steps keep their numbers.
    - Source: human request, 2026-12-01; roadmap v0.8 "Preferences UI update"
    - Files: `docs/design/` (update `0019` or a new doc), mockups in `docs/design/images/v0.8-preferences/`, `src/screens/BudgetSetup.tsx`, `src/App.css`, `src/components/ui/Toggle.tsx` if its style changes, `tests/dialogs/run.mjs`
    - Verify: build + lint; `test:dialogs`; keyboard operable; 1280/640/380/320px; human approval of the mockup and then the build
    - Deps: 2 and 8 (their controls are in Preferences); needs human decision (the choice of design)
17. **UI/UX review** (v0.8/17) — human approval, `0005` checklist, all widths.
    - Deps: the v0.8 steps that stay (1 to 4, 8, 11 to 16, 20) and 21 to 24 (5, 6, 7, 9 and 10 moved to v0.9 and v0.10)
18. **Accessibility pass** (v0.8/18) — keyboard navigation and screen reader for the v0.8 screens, including Paid from, the Left Over rows, the draw order list and the Balances dialog (the v0.7 screen reader test is not recorded: include the v0.7 flows listed in `a11y-v0.7.md`). Chart alt text moved to v0.10.
    - Deps: 17
19. **Security review** (v0.8/19) — covers the import changes (file parsing, the new "Overwrite" choice, the `.json` restore), the hidden rows (sync, backup), estimate history and the balances data (`paidFrom`, starting balances and the draw order, read from sync and restore); carried items in `security-v0.7.md` that are not about charts (v0.2 4.3; 2.5 and 4.5 moved to v0.10). On approval bump to v0.9.0.
    - Deps: 18
21. ✅ (design decided 2026-12-05; docs only, no version bump) **Balances design** (v0.8/21) — added 2026-12-05 (human). Spec `0022` (final); mockups (`docs/design/images/v0.8-balances/`: `form-toggle`, `day`, `month`, `annual`, `preferences`, `balances`, all 380px) and a working prototype (`docs/design/0024-paid-from-prototype.html`). Decided 2026-12-05: Paid from is a Toggle; a Not set account is disabled; a draw (a purchase paid from an account, or the automatic shortfall draw) is a computed record on the savings item, not stored; a single Left Over row in Month and Annual, part of Track balances; a Balances button beside the table title; the never-automatic accounts matched by seed id. No open choices. Assumed (the human did not say): the automatic draw is dated the last day of the month.
    - Source: roadmap v0.8 "Balances and where the money came from"; `0022`
    - Files: `docs/design/0022-balances.md`, mockups, `0004` (Brokerage, Left Over: already edited)
    - Verify: the human approves the design
    - Deps: none; needs human decision
22. **Balances data and Paid from** (v0.8/22) — Dexie version (`paidFrom`, `openingBalance`, `balanceAsOf`, `trackBalances`, `drawOrder`), repository and restore checks, sync content (raise `SYNC_FORMAT`), the seed item Brokerage and the wizard list, the Paid from Toggle (Income | Savings account, then an Account drop-down; Not set accounts disabled) in the shared purchase form (Add purchase and the Day table's Update).
    - Source: `0022` §3, §5
    - Files: `src/storage/db.ts` and `repository.ts`, `src/storage/sync/` (`cells.ts`, `engine.ts`), `src/budget/` (seed, validate), `src/components/PurchaseForm.tsx`, `src/screens/Onboarding.tsx`, `src/App.css`, tests (`test:sync`, `test:import`, `test:dialogs`; a row in `tests/changed.mjs` and `tests/README.md` for any new suite)
    - Verify: build + lint; `test:sync`, `test:import`, `test:dialogs`; 1280/640/380/320px; human approval
    - Deps: 21; UI step
23. **Reconcile, Balances dialog and draw order** (v0.8/23) — the calculation module (`src/budget/reconcile.ts`, with unit tests) including the computed draw records on the savings items (Day, Week, Month and Annual; `0022` §4), the Left Over rows in Month and Annual, the Balances button beside each table title, the Balances dialog, the Preferences › Balances section.
    - Source: `0022` §4, §6, §7, §8
    - Files: `src/budget/reconcile.ts`, `src/components/BudgetTable.tsx`, `src/components/Balances.tsx` (new), `src/screens/BudgetSetup.tsx`, `src/App.css`, `tests/`
    - Verify: build + lint; the new unit suite, `test:dialogs`; keyboard operable; 1280/640/380/320px; human approval
    - Deps: 22; UI step
24. ✅ (v0.8.13) **Offline robustness and cache eviction handling** (v0.8/24) — moved here from v0.9 (human, 2026-12-05). The case list is in the roadmap (v0.8 "Offline robustness"); built and approved by the human 2026-12-05: the request timeout, the online trigger, the data-cleared messages, the Reload banner, quiet sign-in renewal with a "Sync is paused" notice, and offline checks in `tests/dialogs/run.mjs`.
    - Source: roadmap v0.8 "Offline robustness"
    - Files: `src/` service worker and storage persistence code, `vite.config.ts` (PWA plugin), tests
    - Verify: build + lint; the tests the change needs; offline checks in the browser
    - Deps: none

### Execution
- **A — Import UX** (step 1; `src/import/`, `src/components/import/`): ✅ v0.8.2.
- **B — Annual table** (step 2; `MiscBreakdown.tsx`, the Annual table, settings): ✅ v0.8.8.
- **C — Design** (steps 3, 21; docs only): with the human. Step 3 ✅ v0.8.12. Step 21 ✅ (decided 2026-12-05). (Steps 5 and 9 moved to v0.9 and v0.10.)
- **D — Help and Backup** (step 4; `Help.tsx`, `Onboarding.tsx`, `App.tsx`): ✅ v0.8.12.
- **E — Layout** (steps 6, 7; `App.css`, `BudgetTable.tsx`): moved to v0.9.
- **F — Setting** (step 8; storage, `BudgetSetup.tsx`, `MiscBreakdown.tsx`): ✅ v0.8.9.
- **G — Charts** (step 10; new component folder): moved to v0.10.
- **H — Estimate history** (step 11; storage, import, tables, sync): ✅ v0.8.10.
- **I — Small updates** (step 12): ✅ v0.8.3.
- **J — Purchase form and Delete items** (steps 13, 14; forms, `BudgetSetup.tsx`, storage, sync): steps 13 ✅ v0.8.5 and 14 ✅ v0.8.6.
- **K — Day view and frozen tables** (steps 15, 16; `Budget.tsx`, `BudgetTable.tsx`, `App.css`): steps 15 ✅ v0.8.4 and 16 ✅ v0.8.7. Not at the same time as B, E or J (shared files).
- **L — Preferences UI** (step 20; `BudgetSetup.tsx`, `App.css`): ✅ v0.8.11.
- **M — Balances** (steps 22, 23; storage, sync, `PurchaseForm.tsx`, `BudgetTable.tsx`, `BudgetSetup.tsx`, `App.css`): after step 21 is approved. Step 22 first (the data), then 23. They share files, so not at the same time.
- **N — Offline robustness** (step 24; the service worker and storage persistence): ✅ v0.8.13.
- **Reviews** (steps 17–19): main session with the user.
- Status: ✅ A · ✅ B · ✅ C (3 ✅, 21 ✅) · ✅ D · ➜ E (v0.9) · ✅ F · ➜ G (v0.10) · ✅ H · ✅ I · ✅ J · ✅ K · ✅ L · ⏳ M · ✅ N · ☐ reviews

### Session process
Run option 1: one session per group, fresh start at each group boundary. A session starts by reading this file and the roadmap, then:
0. **Work in a worktree** (`dev-workflow.md`): create it with the git-broker `git_worktree_add` (it lands in `.worktrees/{name}`) from the latest `main`, build there, and at the end of the step stop and ask the human to approve the merge. Never merge to `main` without that approval. Do not stack branches on each other; if a second step needs the first, wait for the first to be merged.
1. **Find the start:** the first group in the order above that is not ✅ and whose dependencies are met; within it, the first step not marked ✅. Stop and ask if the status line and the step marks disagree.
2. **Check blockers** ("needs human decision", "blocked"). Do not build a blocked step: skip it, or stop and tell the user if it is the only one left.
3. **Build one step at a time:** build and lint; commit checkpoints when a piece builds and passes its tests (no version bump). After the human approves the step, re-read the latest version on `main` and make the final commit with the next patch version, the `Plan-Step: v0.8/N` trailer and the step marked ✅ with its version. Check `git diff --cached --stat` before each commit.
4. **UI steps** pause for human approval before they are marked ✅ (`0005`).
5. **At the end of the group:** update the Execution status line, include it in the final commit, and tell the user the group is done and waiting for merge approval. Before asking to merge to `main`, update the update popup (`src/updates/updates.json`) and have the human review its Changes list (`.claude/CLAUDE.md`, "Update popup").
6. **Reviews** (17–19) are run in the main session with the user, not by a worker.

## Rules
- Each approved feature or step: one final commit with the version bump (per `.claude/CLAUDE.md` "Version numbering history" and the global `versioning.md`). Checkpoint commits do not bump.
- Human-facing docs in `docs/`; do not duplicate docs.
- Stop and ask on any uncertainty.
