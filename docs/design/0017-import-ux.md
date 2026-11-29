# 0017 — Import UX for large and messy budgets (v0.8 step 1)

**Status: draft 2026-11-29, rules from the human; open questions in §4. Nothing is built before the human approves a mockup (`0005`).** Roadmap: v0.8 "Import UX". Changes to `0013` and `0014` once approved are listed in §6; until then they stand.

## 1. Problem

A very large or poorly kept budget can give hundreds of warnings in the import review, enough to make a person quit budgeting. Today every warning goes in one "things to check" banner (first 10, the rest behind a button) and is repeated under its row.

## 2. Rules (human, 2026-11-29)

1. **Sums.** When a sum in the file (a total row, or a Weekly, Monthly or Total column) does not match the sum of its values, the app uses the sum of the values and drops the file's sum. No warning per row. (The app already imports from the values only, so this removes the warning, not the amount logic; see §3.)
2. **Removed (human, 2026-11-29, Q14).** It added items found in more than 6 sheets to the Item and "Choose the categories you track" lists. Rule 10 (every unknown Incidentals row is an item) and the Annual table grouping (v0.8 step 2) cover it.
3. **Sheets list with a month drop-down.** "Sheets to import" keeps its checkbox list and each sheet gets a drop-down saying which month (or the annual sheet) it belongs to, so the user can fix a wrong guess instead of being locked into it. A sheet's dates still come from its own headers; the drop-down sets the month the sheet covers (§3, "Sheets and months").
4. **Annual sheet.** If a month has a month sheet, use it and ignore the annual sheet's column for that month. If a month has no month sheet but the annual sheet has data for it, build that month from the annual sheet. The "Months in both a month sheet and the annual sheet" choice goes away (it overlapped "Sheets to import").
5. **Rows and where they go: bulk and per sheet.**
   - A bulk option: one choice applies to every sheet. It lists each unique item once. It is the fast way to settle most conflicts.
   - A per-sheet option: today's behaviour, for fine-grained choices.
   - A per-sheet choice wins over the bulk choice for that sheet. The user is never locked in: they can bulk first, then change single sheets.
6. **"Goes to" can create.**
   - "Goes to" stays searchable. Typing a value that is not in the list offers to add it, and shows the **Category** drop-down from the Add purchase screen.
   - The Category drop-down also takes a typed new value, and then shows a **Parent** drop-down with three options: Income, Savings, Expenses.
   - Both lists are grouped under Income, Savings and Expenses, as in the Item and Category controls of the Add purchase screen, and each of the three is itself a choice: it adds the row directly under it (human, 2026-11-29; prototype `0018`).
   - A row added this way appears in every other "Goes to" and Category drop-down in the review at once. Nothing is saved until Import.
7. **Guessing where items go is reviewed by the human** (§3 lists today's rules; the human decides what stays).
8. **Abbreviations.** Add "Gen" = "General" and "Trad" = "Traditional" to the abbreviation list (`src/budget/validate.ts`, `ABBREVIATIONS`). The import uses that same list as typed names do (one list), so "Medical Ins. (ck)" imports as "Medical Insurance".
9. **Months the app already has data for.** When a sheet's period already has purchases in the app, the user chooses one of: **Do not import the sheet**, **Overwrite the existing data with the import**, **Merge the import into the existing data**. (Replaces the Annual or Existing toggle of `0013` §7.) It applies to every sheet whose dates already have purchases. **Overwrite** removes every existing purchase in the sheet's date range, after a confirmation. The default is **Merge** (human, 2026-11-29; `0013` §6 defaulted to skipping). The count of existing purchases is shown beside the choice, so a repeat import of the same file is visible before it counts twice.

10. **Unknown item rows in Incidentals** (human, 2026-11-29; replaces the Miscellaneous rule of `0013` Q2, details in Q5): an item row that is not an existing item becomes a new item under Incidentals. Its name is the item's name, not a purchase description. In the month tables it is its own row. In the Annual table an Incidentals item with purchases in 6 or fewer months of the last 12 (a rolling 12-month count ending at the current month, decided 2026-11-29; the Annual table gets a setting, Toggle [Calendar | Rolling]; in Rolling, Previous and Next move 12 months and the date button reads "{year of first month} - {year of last month}") is counted in the Misc row; an item with 7 or more months has its own row (the boundary of `0014`: more than 6). The Misc row is a computed sum of the Misc. Breakdown table, whose rows are the items below the threshold. "Save for future" stays in the Misc. Breakdown as a manual option, and the Incidentals › Miscellaneous item stays for purchases saved without an item.
11. **Review summary amounts** (human, 2026-11-29, step 1 UI review): the "Ready to import" banner shows the amounts of Income, Taxes, Savings and Expenses apart, never one sum. It is a first check for the user.
12. **Savings signs** (human, 2026-11-29): a negative Savings amount is money taken out, a positive one money put in. No warning.
13. **Estimates** (human, 2026-11-29): imported estimates are historic data; they never change the current estimates. Keeping them for their own periods is the roadmap item "Estimate history" (v0.8 step 11); until then the import sets an estimate only on rows that have none.

## 3. How it works today (code, 2026-11-29)

**Sums.** The importer never imports a sum cell. Purchases come from the leaf rows' Act. cells only ("leaf" here means a sheet row with no rows under it, that is an item row; it is not a purchase). The mismatch warnings (`plan.ts`: a total row against the rows under it, a row's week cells against its Monthly cell, the Annual Misc row against the Misc. Breakdown) are checks only. Rule 1 therefore changes the warnings, not the imported amounts.

**Where a row goes** (`src/import/plan.ts`, first match wins):

| Case | Result |
|---|---|
| Row above "Incidental Income" | Income › Pay (the sheet's name becomes the description) |
| Top-level row named Pay or Incidental Income | Income › that row |
| Other top-level row | Exact name match to an existing top-level row; else the user must choose a place (the review blocks Import until every one is answered) |
| Row with rows under it | A total (its amount is skipped). Its name finds or creates the subcategory |
| Item row in Incidentals that is not an existing item and has no estimate in any sheet | Incidentals › Miscellaneous, with the row name as the description. **Replaced by rule 10 (details in Q5)** |
| Row deeper than 3 levels | An amount on the row above, with the row name as the description |
| Day sheet row | Matched by name under the row above; else a new item under the row above (human, 2026-11-29; it was a description on the row above) |
| Anything else | Matched by name under the same parent (case-insensitive, parentheses removed, the spelling aliases in `src/import/cells.ts`: Expences, Maintainance); if not found, a new row under that parent |

There is no fuzzy matching (decided 2026-11-11, `0013` §4). The import does not use the abbreviation list that typed names use (`expandName`: Misc, Ins., Mtg, and so on), so "Gen. Self Care" and "Trad 401k" become new rows today. The only guesses are the Incidentals rule and the parent taken from the sheet's own indentation.

**Annual sheet before rule 4** (`0013` §7): a month with both a month sheet and an annual column asked the user to pick one (default: the month sheet), and the two were never compared. A month with no month sheet came from the annual cells, one purchase per cell dated the first day of the month and marked as undated. If the app already had purchases that month, the default was to keep them and skip the annual cell. Rule 4 removes the first question only. The only comparison left is the Annual Misc row against the Misc. Breakdown table.

**Sheets and months.** Each month sheet's month is the most common month in its week headers. Its dates come from those headers, not from the month. The month is used for two things: the January/December year wrap, and (with rule 4) which months have a month sheet, so the annual sheet fills the rest. Week and Day sheets take their month from their own dates. The user can only tick or untick a sheet today.

## 4. Questions

| # | Question | Status |
|---|---|---|
| Q1 | What counts as "more than 6 times"? | **Answered:** rows across sheets; reuse the Misc. Breakdown threshold (rule 2) |
| Q2 | What does the month drop-down change? | **Closed:** nothing about dates (they come from the headers). It sets the month a sheet covers, for the year wrap and for which months the annual sheet fills (§3) |
| Q3 | Bulk and per-sheet precedence | **Answered:** per-sheet wins over bulk (rule 5) |
| Q4 | Annual sheet behaviour | **Answered:** rule 4 |
| Q5 | An unknown item row in Incidentals (for example "apple pie"): today it goes to Incidentals › Miscellaneous with the name as the description (decided 2026-11-11, `0013` Q2, so the Annual Misc. Breakdown, `0014`, can group them). The human says it should become a new row, Expenses › Incidentals › apple pie | **Answered (rule 10):** rolling 12 months; 7 or more months gets its own row; "Save for future" stays; the Miscellaneous item stays. **Answered:** (a) the window ends at the current month, and the Annual table gets a setting [Calendar | Rolling]; (b) "Save for future" on an item already under Incidentals pins it, so it always has its own Annual row; (c) the December highlight stays in the Misc. Breakdown as a human-check marker and has no job in the import. The setting changes both the 12 columns and the count (the count uses the columns shown). In Rolling, Previous and Next move 12 months back or forward from the current month, and the choose-a-date button reads "{year of the first month} - {year of the last month}". The Misc. Breakdown rows are items now, not descriptions (human, 2026-11-29), which is meant to settle the highlight question. The December highlight (`0014` §3) goes away; "Save for future" stays as the pin. Purchases in the Incidentals › Miscellaneous item keep their descriptions but get no breakdown rows. The Annual table work is v0.8 step 2 (RESUME-HERE) |
| Q6 | Does the import use the same abbreviation list as typed names? | **Answered:** yes, one shared list (rule 8). Reverses part of `0013` §4 |
| Q7 | Rule 9 details: (a) does it apply to every sheet whose dates already have purchases (month, week, day, annual), or only to months the annual sheet fills? (b) What does Overwrite remove: all existing purchases in the sheet's date range, or only those of the rows being imported? It deletes data, so it needs a confirmation. (c) The default choice | **Answered:** every sheet; the whole date range; default Merge (rule 9) |
| Q8 | Which warnings stay at all, and how are they shown? | **Answered:** agreed: data-loss items and blockers stay visible; the rest are grouped by kind with counts |
| Q10 | Check 5: the "?" is part of the text "Due date? {value}". Text in brackets stays in the name (human, 2026-11-29, option B), so "Charity (cash / dd)" and "Roth 401(k)" keep their brackets. Reverses `0013` §4 | **Answered** |
| Q13 | Consequence of Q10: a sheet that writes "Charity (cash / dd)" in one month and "Charity" in another gives two items, and "Medical Ins. (ck)" becomes "Medical Insurance (ck)", which matches no existing "Medical Insurance". Proposal: match on the name without its brackets (so the two sheets and the existing item are one item), and keep the bracket text in the name only when no item of that name exists yet (the name follows the check 4 rule: existing, then imported). Or: exact match only, and the bulk list (rule 5) is where the user joins them | **Answered:** the proposal; the bracket text stays in the name only when no item of that name exists yet |
| Q11 | Check 7b, fuzzy matching: explained in chat. Proposal: Suggest tier only, never automatic; the allowed distance grows with name length (none for 3 letters or fewer, 1 for 4 to 7, 2 for 8 or more); the known-misspelling list (check 7) does the Auto fixes | **Answered:** agreed. **Changed (human, 2026-11-29):** no "Did you mean" question; the close match is chosen as the row's "Goes to" and the user changes it if it's wrong. The same applies to checks 9 to 11. Two equally close rows: no guess |
| Q12 | Check 16: should the same "cells not imported" list also hold other cells that are not amounts (a word in an amount cell), now one warning each? | **Answered:** yes, one list with a reason per cell (check 16) |
| Q9 | Item guessing (rule 7). Questions on the §3 table, each with a proposal: (a) an unknown top-level row asks the user and Import waits: keep. (b) A row with rows under it makes a subcategory from its name: keep. (c) A row deeper than 3 levels becomes an amount on the row above with its name as the description: change to a new item, like rule 10? (d) A Day sheet row that matches nothing becomes a description on the row above: change to a new item? (e) Anything else: exact name match (after the clean-up checks), else a new row under the same parent, with fuzzy suggestions: keep. (f) A row's parent comes from its column in the sheet (A, B or C): keep. (g) The review shows the reason beside each placement ("Matched", "New", "You chose"): yes | **Answered:** a keep; b keep; c do not change; d change to a new item; e keep; f keep; g yes |
| Q14 | Rule 2 (an item found in more than 6 sheets is added to the Item and "Choose the categories you track" lists): rule 10 now makes every unknown row an item, and step 2 does the 7-month grouping. Is rule 2 still needed? If yes, what does it add? | **Answered:** removed |
| Q15 | Clean-up checks (§5) not yet approved: 1 to 3, 6, 8, 12, 14, 17 and 19 (Auto); 9 to 11 (Suggest); 13, 18, 20 and 21 (Flag); 22. And what is missing? | **Answered:** all as drafted |
| Q16 | Should the misspelling list (§7) also fix typed names (Add purchase, rename)? Are the four proposed alternates (paycheque, theatre, defence, programme) fine? | **Alternates:** fine. **Typed names:** import only (the human read this as a question about typos in the app; none of the listed words appear in `src/`, checked 2026-11-29) |

## 5. Clean-up checks (draft, human asked 2026-11-29)

Goal: fix what can be fixed reliably before the review, and report it as one line ("Cleaned 214 names") instead of warnings. Tiers: **Auto** = fixed silently and counted; **Suggest** = chosen as the row's "Goes to" and shown as a close match, so the user can change it (human, 2026-11-29; it was a yes or no question); **Flag** = only reported. Items marked ✓ exist in the code today.

| # | Check | Example | Tier |
|---|---|---|---|
| 1 | Case differences | "apple pie" and "Apple Pie" are one item (✓ matching is case-insensitive); the new row takes the first or most common spelling | Auto |
| 2 | Extra, leading, trailing and non-breaking spaces, zero-width characters | " Gas  " | Auto (✓ spaces) |
| 3 | Curly quotes, odd dashes, "&" and "and" | "Kid’s" and "Kid's" | Auto |
| 4 | Accents. Matching ignores them; the name kept is the first that applies: the existing item's style, then the imported version, then the generally accepted style (when imported versions disagree, the accented form) | "Café" and "Cafe" | Auto |
| 5 | Notes in brackets stay in the name (today they are removed; Q10, Q13). A trailing due day is removed from the name and goes in the purchase description as "Due date? {value}" (human, 2026-11-29: too many ways to get it wrong, so keep the text). Q10 | "Charity (cash / dd)", "Power 8th" | Auto |
| 6 | Known abbreviations (shared list, rule 8) | "Gen. Self Care", "Trad 401k" | Auto |
| 7 | Known misspellings (the list in §7, which grows as files show them; US and British spellings are equivalent alternates) | "Expences", "Maintainance" | Auto (✓ two words) |
| 7b | Fuzzy match against the existing and file names (edit distance, Q11) | "Groceires" | Suggest |
| 8 | Trailing punctuation and bullets | "Coffee.", "- Coffee" | Auto |
| 9 | ALL CAPS names | "GROCERIES" (acronyms such as IRA, HSA, 401k stay as they are) | Suggest |
| 10 | Near-duplicate names across sheets (one letter off) | "Groceires" and "Groceries" | Suggest |
| 11 | Plural and singular | "Subscription" and "Subscriptions" | Suggest |
| 12 | Same name twice under one parent in one sheet | Two "Coffee" rows | Auto: merge, add the purchases |
| 13 | Same name under different parents | "Insurance" under Auto and Home | Flag |
| 14 | Items with no non-zero amount in any sheet | A row with only $0.00 | Auto: do not create the row |
| 15 | Amount text. Already handled (✓): `$`, commas, spaces, accounting brackets, `$-135.50`, a true minus sign (−), numbers stored as text, a lone "-" or `$0.00` as no amount. To add: an en dash or em dash as a minus ("–135.50") or alone as "no amount"; a trailing minus ("135.50-"); "n/a", "none" as no amount. Today these give a "isn't an amount" warning | "135.50-", "—", "n/a" | Auto |
| 16 | Error cells (`#REF!`, `#DIV/0!`, `#N/A`) are not imported. One banner: "Cells with errors were found in the import. These will not be imported." with an expander "See error cell list" so the user can check the original file outside the app (human, 2026-11-29). The same list holds other cells that are not amounts. Sorted by sheet, then cell; each line reads "**July!N64** - Error value" (or "Not an amount"; the sheet name and cell in bold) | `#REF!` | Auto, flagged once |
| 17 | Header date shapes | "9/3", "09/03", "Sep 3", a dash or "to" in a week range | Auto |
| 18 | Sheet name against its headers | A sheet named "Sept" whose headers are October | Flag |
| 19 | Section names and totals | "Expense", "Expences", "Incidental", "Total", "Subtotal" | Auto (✓ some) |
| 20 | Comma as decimal separator | "135,50" (can't tell from thousands) | Flag |
| 21 | Dates outside the allowed range | 1960 or three years ahead | Flag (✓) |
| 22 | Stray content right of the Monthly column | Notes, DIF column | Auto: ignored, listed by header (✓) |

## 6. Changes to `0013` and `0014` (pending approval)

`0014` (rule 10): the Misc. Breakdown groups Incidentals items below the 6-month threshold, not purchase descriptions in the Miscellaneous item; the Misc row becomes a computed row (`0004` computed-row list, to update); M1 (months, not purchases) already agrees; the count becomes a rolling 12 months and the threshold is 7 or more months (M4's setting stays); M2 "Save for future" stays as a manual option (its job for items already under Incidentals is Q5(b)); the Misc. Breakdown rows are items, not descriptions (the Incidentals › Miscellaneous item's descriptions get no rows); §3 "December review" is removed; "Save for future" is the pin.

`0013`:

- §4 "Names": the alias list gains the abbreviations of rule 8 and the misspelling list of §7; text in brackets stays in the name (Q10, Q13) instead of being removed.
- §5 "Checks": the per-row sum warnings go (rule 1).
- §6 "Already-imported data": the "Skip those items" checkbox becomes the three choices of rule 9, default Merge.
- §7 and Q7: the month-or-annual choice goes (rule 4); the annual-versus-existing choice becomes rule 9.
- §9 item 2: the review layout changes (sheets and months combined, bulk and per-sheet rows, creating rows in "Goes to").
- Q2 (the Miscellaneous rule): replaced by rule 10.

## 7. Misspelling list (human draft 2026-11-29, reviewed)

Whole-word, case-insensitive, applied to imported names only (typed names keep the abbreviation list; say if misspellings should be fixed there too). Form: wrong → right. Two-word entries are phrase matches. The human's draft with these changes: removed correct words listed as wrong (Insurance, Groceries, Taxes), real words or non-misspellings (Landlord's, Cloths, Principle, Gymnasium), and Licence and Utilisation (moved to the alternates below); added Expence, Medicaton, Sallary, Salery, Bonous.

- Expence → Expense; Expences → Expenses
- Budjet, Buget → Budget
- Incom, Incume → Income
- Savins, Saveings → Savings
- Reciept → Receipt
- Balence, Ballance → Balance
- Catagory, Catergory → Category
- Transacton, Tranaction → Transaction
- Reimbursment → Reimbursement
- Dedutible, Deductable → Deductible
- Subscripton, Subcription, Subsciption → Subscription
- Miscellaneus, Miscelaneous, Miscellanious → Miscellaneous
- Intrest → Interest
- Morgage, Mortage → Mortgage
- Insurence, Insurrance → Insurance
- Aquisition → Acquisition
- Maintainance, Maintenence → Maintenance
- Elecricity, Electrisity → Electricity
- Utilites, Utilties → Utilities
- Grocerys, Grocerie, Grosery → Groceries
- Furnature → Furniture
- Apartement → Apartment
- Plumbling → Plumbing
- Refridgerator → Refrigerator
- Cleening, Cleanning → Cleaning
- Laundary → Laundry
- Toiletrys → Toiletries
- Cosmetcs → Cosmetics
- Hair cut → Haircut
- Entertianment, Entertainmnet → Entertainment
- Restaraunt, Resturant → Restaurant
- Gim → Gym
- Vacaton, Vaccation → Vacation
- Chairity, Charrity → Charity
- Donaton → Donation
- Gifs, Giftss → Gifts
- Transportaion, Transporation → Transportation
- Gasolene, Gasolin → Gasoline
- Parkin → Parking
- Registraton → Registration
- Prescripton, Perscription → Prescription
- Pharmacey, Farmacy → Pharmacy
- Dentis → Dentist
- Physican, Physcian → Physician
- Medicin → Medicine
- Medicaton → Medication
- Chiropractr → Chiropractor
- Accomodation → Accommodation
- Occassional → Occasional
- Necesary, Neccessary → Necessary
- Reccuring, Recuring → Recurring
- Withdrawl → Withdrawal
- Deposite → Deposit
- Dividen → Dividend
- Retirment → Retirement
- Investmant → Investment
- Emergancy → Emergency
- Tuiton → Tuition
- Child care → Childcare
- Alimoney → Alimony
- Taxs → Taxes
- Payrol → Payroll
- Sallary, Salery → Salary
- Bonous → Bonus
- Overdraught → Overdraft
- Allowence → Allowance
- Beneficary → Beneficiary
- Liabilty → Liability

**Alternates** (both spellings match each other; the name kept follows the accent rule in check 4, then the US spelling): licence / license, utilisation / utilization, and (proposed additions) paycheque / paycheck, theatre / theater, defence / defense, programme / program.
