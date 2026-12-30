# 0022 — Balances, funding and reconcile (human, 2026-12-05)

Status: **design decided 2026-12-05 (every open point is closed, §9); ready to build in v0.8, steps 22 and 23.** Scope lives in the roadmap (v0.8, steps 21 to 24). Mockups (380px, sample data, "today" is June 20, 2026): `docs/design/images/v0.8-balances/` (`balances.html`, made by `render.mjs`). A working prototype of the chosen form and its result: `0024-paid-from-prototype.html` (open it in a browser; nothing is saved). Where this doc and a lower-numbered doc differ, this doc wins; the conflicts are named in §10.

## 1. The rule: computed, opt-in, small

The app stays a simple budget. Everything new is **worked out from the records**; only these things are stored:
- a **Paid from** choice on a purchase;
- a **starting balance and its date** on a savings or debt item;
- two settings: **Track balances** (off by default, like Show estimates) and the **draw order**.

A draw from savings is shown as a **record on the savings item** (§4), but it is computed from the purchase or the month, **not stored**: it can never get out of step with the purchase, and sync, backup and restore carry nothing extra for it. There are no transfer records, no stored draws, no interest and no ledger screen. Anything that needs more goes in `0023-complicated-budget.md`. If the build needs more stored data than the list above, stop and ask.

## 2. What was decided (human, 2026-12-05)

- A purchase can come from **Income** (the default) or from a savings account.
- When a month's spending is more than its income, the shortfall is **drawn from savings automatically**, in a draw order. There is a default order and the user can change it.
- **A draw is a record.** A purchase paid from somewhere other than Income adds a record drawing from that account, and the automatic draw for a shortfall is a record too (decided as "a and b", recommendations followed: computed, not stored).
- The user can **enter the amount already in each savings account and the amount still owed on each debt**.
- The budget **reconciles income, savings and expenses** each month.
  - The reconcile period is the **month**.
  - The result is a **Left Over row at the bottom of the Month table and of the Annual table**, a single row in each.
  - It always shows the **current state**: the current month's value changes with every new record, and future months are an **empty cell**.
  - **Part of Track balances:** with the setting off, there is no Left Over row.
- **Paid from is a Toggle** (Income | Savings account), then an Account drop-down.
- **An account with no balance set is disabled** in Paid from, listed with "Not set".
- **Draw defaults:** the automatic draw takes General Maintenance first, then Emergency. Brokerage is in the list but off. Retirement accounts (Roth 401k, Traditional 401k, Roth IRA, IRA, 403b), HSA and FSA are **never drawn automatically**; they are matched by the seed items' ids, so a rename does not change it, and a savings item the user adds is listed in the draw order, off.
- HSA and FSA are used only for **Expenses › Medical** records, but a Medical purchase is not always paid from them, so they are offered in Paid from for Medical items only. Every other item sees the other savings accounts.
- **Brokerage is a Savings item** (not a new top-level Investments category). Its value moves with the market, so the user sets its balance by hand. Market value and gains are in `0023`.
- A **Balances** button beside the Month and Annual table titles opens the Balances dialog.
- **Keep it small** (this doc), and drop nothing else from the budget: the feature is opt-in.

## 3. Stored data

| What | Where | Notes |
|---|---|---|
| `paidFrom` | the purchase | The id of a savings item. Missing means Income. Only Expenses items take it (Income and Savings purchases do not). |
| `openingBalance`, `balanceAsOf` | each savings item and each debt item | A money amount (the shared money rules) and a date. For a debt the amount is what is owed. |
| `balanceSetAt` | the same items | When the balance was saved: milliseconds since the epoch, taken the moment the person selects Save in the Balances dialog, and written only there, together with the two fields above (human, 2026-12-05). A whole number of 0 or more, never without `openingBalance`. It orders the records of the balance's own date (§4). |
| `trackBalances` | settings | Off by default. |
| `drawOrder` | settings | The ordered ids of the savings items included in the automatic draw. |

- A new Dexie version, the repository (`cleanSettings`, restore), and the sync content change; raise `SYNC_FORMAT` (`src/storage/sync/cells.ts`). Pre-alpha, no legacy data, so no migration of old records beyond the new fields being absent.
- Backup restore and sync treat all five as untrusted input: `paidFrom` must be a savings item id (else dropped), amounts follow the shared money rules, dates are valid dates, `balanceSetAt` is a whole number of 0 or more and has a balance with it, `drawOrder` keeps only known savings ids (no repeats). For the v0.8 security review.
- The spreadsheet import never sets `paidFrom` (imported purchases are Income). The `.json` restore carries all five. `SYNC_FORMAT` stays 6 (format 6 has not shipped).
- **Seed data:** `Brokerage` is added to the Savings items (`0004`), and so to the wizard's category list. An existing budget adds it in Budget setup.

## 4. The calculation (a pure module, `src/budget/reconcile.ts`, with its own tests)

A **month** is the month the Month table uses (the Month boundaries setting). The Annual table's columns are calendar months, so its Left Over and draws are worked in calendar months: each table matches its own rows, and with whole-week months a Month row and its Annual cell can differ (human, 2026-12-05).

**Draw records** (computed, shown wherever records are shown):
- **A purchase paid from an account** gives one record on that account's savings item: the same date and time, the amount of the purchase as a negative (a return, which is already a negative purchase, gives a positive record, so the money goes back), the name "Drawn from {account}" and the description "Paid: {item}". It shows in the Day table (with no Update button: Update the purchase instead; mock `day-380.png`) and in the Week, Month and Annual amounts of that savings item. Editing, moving or deleting the purchase changes the record with it; moving it to an Income or Savings item leaves its stored Paid from in place, and the calculation ignores that stale value (only an Expenses item draws).
- **The automatic draw** for a month is one record per account used, dated the **last day of the month, or today while the month is still running** (a draw that has happened is never dated in the future; human feedback 2026-12-05), named "Drawn from {account}", description "Spent more than income in {month year}". It is recomputed with every record, so it is not final until the month is over. Future months have none.

**Left Over.** For a month M, using the rows the tables already show:
- `Net Income(M)` (Pay + Incidental Income − Taxes), `Savings(M)` (the Savings row, now **after** draw records) and `Expenses(M)` (the Expenses row, which **includes** purchases paid from savings).
- **Left Over(M) = Net Income − Savings − Expenses.** The user can check it from the three rows above it.
- A purchase paid from savings raises Expenses and lowers Savings by the same amount, so it does not change Left Over. A purchase paid from Income raises Expenses only, so Left Over falls.
- **Automatic draw(M):** let `L0` = Net Income − (Savings before the automatic draw) − Expenses. When `L0` is negative, the shortfall `−L0` is taken from the included accounts in draw order, each up to its balance at that point (after purchases paid from it). **An account is drawn only for spending dated after its balance date** (or made after `balanceSetAt` on that date): setting a balance never pulls in earlier spending. Spending is charged to the accounts once, so a later account in the order takes only what is left of its share. The records lower Savings, so Left Over becomes `L0 + draw`: **0.00 when savings cover the shortfall**, and still negative only for the part nothing can cover (**Unfunded**).
- A positive `L0` stays as it is. Nothing moves it into savings (that is a sweep, `0023`).
- Savings can show a negative amount for a month (more drawn than saved); the Day table and the tables show it like a return, "(-85.00)".

**Balances**, worked month by month from each account's `balanceAsOf`:
- A **savings account** = starting balance + savings added − draw records on it (purchases paid from it and automatic draws). Records dated before `balanceAsOf` are ignored, and so are the records dated on it that were made before the balance was saved (they are in the amount the person typed: a record's `createdAt` is compared with `balanceSetAt`, the moment Save was pressed). A record made after that moves the balance, even on the same day. A balance with no `balanceSetAt` (saved by an older version) counts every record on its date as already in it. Renaming or editing the account does not move `balanceSetAt`. A balance never goes below 0.
- A **debt's amount owed** = starting amount − payments on that item after `balanceAsOf`. No interest; the user updates the amount when the statement differs. It never shows below 0.
- An account with **no starting balance** is never drawn from (§5, §8).
- Nothing is stored for draws: change an old record and every later balance recomputes.
- A month with no records at all, and every month after today, has an empty cell, not 0.00.

## 5. Paid from (Add purchase, the Day table's Update, and the Week and Month Update window)

- Shown only with **Track balances** on, and only for an Expenses item. Also in the Week and Month Update window, for the new purchase its Amount adds (human feedback 2026-12-05; this replaces the earlier "not in the Update window"): same rules, accounts and refusal message, and the new purchase stores `paidFrom`. With no Amount typed there is nothing to pay for, so Paid from is not checked.
- **Toggle** "Paid from": Income | Savings account. Income is the default. Savings account shows an **Account** drop-down (`form-toggle-380.png`).
- The Account list: the savings accounts, each with its balance ("Emergency (1,200.00)"). HSA and FSA only when the item is under Expenses › Medical; a Medical item lists them first. An account with no balance set is listed as "(Not set)" and **disabled**; the user sets its balance in the Balances dialog first.
- An account with too little: the Save is refused with a message that names the account, its balance and the amount ("Error: Emergency has 1,200.00. This purchase is 1,500.00. Choose Income or another account.").
- The prototype `0024-paid-from-prototype.html` runs this and shows the result.

## 6. Left Over in the tables

- **Annual:** a bottom row "Left Over", one cell per month and one in Total (`annual-380.png`). Future months are empty.
- **Month:** a single bottom row "Left Over" with the value in the Total column; the weeks stay empty because the draw is worked out for the whole month (`month-380.png`).
- Positive, zero and negative values all show: "120.00", "0.00", "(-80.00)". A negative value (unfunded) is in the alert color, like a return in the Day table, so color is never the only cue. The color of negative amounts is the open item in `0021` §1.
- Styling: the Left Over row is a computed row (not user-added, no expander), bold, with a rule above it. It is in the computed-row list in `0004`. The name is Title Case like Net Income.
- Only while Track balances is on.
- A **Balances** button sits in the table heading line of the Month and Annual tables, the same place and behavior as the Show estimates control: right of the title from 640px, under it on phones (`App.css`, `.table-heading`). It opens the Balances dialog (§8).

## 7. Settings (Budget setup › Preferences)

A new **Balances** accordion section after Annual table (`preferences-380.png`; the section follows `0019` §10):
- **Track balances** (checkbox, off by default). Turning it on opens the Balances dialog, so the starting balances can be entered right away.
- **Savings draw order:** a list of the savings items the automatic draw may use. Each row has an include checkbox and Up and Down buttons (no drag; keyboard operable). Defaults: General Maintenance on, Emergency on, Brokerage off; a savings item the user adds is listed off, at the bottom. The never-automatic accounts (§2) are not listed; a line says so.
- A **Balances** button that opens the Balances dialog.
- The summary line reads "On · Draw order: General Maintenance, Emergency" (or "Off").

## 8. The Balances dialog

One form (human feedback 2026-12-05; mock `images/v0.8-balances-inline/balances-inline-380.png`): the Savings table, then the Debts table, each row its name and an **input** (labelled "{name} balance" or "{name} amount owed"; "Not set" is the placeholder for an account never set), then Cancel and Save. There are no per-row Update buttons, no "As of" and nothing below the tables to scroll to. The help text is at reading grade 10 or lower: "Type the amount you have today in each account, and the amount you owe on each debt. Today’s date is saved with it. Records you add after today change it. Come back and type a new amount when your statement shows a different one."
- Savings show the balance now (the saved amount moved by the records after its date); Debts show what is still owed. An account never set shows "Not set". It is disabled in Paid from and skipped by the automatic draw until a balance is set.
- **Save** stores every changed amount straight to the database, dated today (local date), and closes, saying "Saved {n} balances." An input left alone is not written (its date is not stamped). Amounts follow the shared money rules (0 or more); a wrong one shows an "Error:" or "Invalid:" message under its input and in the error summary, and nothing is stored. An amount that was set cannot be emptied. **Cancel** (and Escape) drops everything typed.
- Saving a balance replaces `openingBalance` and `balanceAsOf`; records after that date, or made later that day, then move it.
- Entry points: the Balances button beside the table title (§6) and the button in Budget setup › Balances (§7). Opened from Budget setup it stores to the database the same way, not to Budget setup's working copy; Budget setup's own Save then stores only the Track balances box and the draw order, and does not undo or refuse a balance saved this way.
- Draws are not listed in the dialog: they are records on the savings items, so they show in the Day table and the tables' Savings rows.

## 9. Choices (all closed)

| # | Question | Decision (human, 2026-12-05) |
|---|---|---|
| O1 | Paid from: Select or Toggle | **Toggle.** |
| O2 | Month: Row or Panel | A single Left Over row. |
| O3 | Where the Balances button sits besides Budget setup | In the table heading line. |
| O4 | Is Left Over part of Track balances? | Yes. |
| O5 | How the never-automatic accounts are matched | By the seed items' ids. |
| O6 | Can a Paid from account be picked while its balance is "Not set"? | **No: listed and disabled, with "Not set".** |
| O7 | Where is the draw shown? | **As a record**: a purchase paid from an account adds a record drawing from it. Computed, not stored (recommendation a). The automatic draw is a record too (recommendation b). |

Assumed (the human did not say; logged in `docs/review-questions/2026-12-05-balances-and-replan.md`): a draw record has no Update button; a return keeps its Paid from and puts the money back.

## 10. Conflicts and notes

- `0004` (older): Savings items gain Brokerage; the computed-row list gains Left Over. Both were edited in `0004` in the same change.
- `0023` #6 (a ledger with stored deposit and draw records) stays out of the Simple Budget. The draw records here are computed and shown in the existing tables; nothing is stored for them. The earlier version of §1 said "no draws shown as records"; the human's answer to O7 replaced it.
- Roadmap "Deferred exploration" (Savings computed as income − spending): not done here. Left Over is shown, not moved into savings (`0023`).
- `0021` §3 (Archive years) and §2 (sync read) are v0.9. Balances read every purchase since each account's `balanceAsOf`, so archiving a year moves its purchases out of the balance work. Settle that when Archive is designed (v0.9): archived years' contributions and draws must be folded into the accounts' starting balances first.
- `0021` §1 (Day view purchase colors): draw records are negative records on savings items, so they take the return color chosen there.
- The Savings computed row can now be negative for a month (`0004`: "sum of savings items" still holds; the items include draw records).
