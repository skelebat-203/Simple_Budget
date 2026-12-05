# Questions and guesses: balances design and the roadmap re-plan (2026-12-05)

The human stepped away and said to work on whatever could be done without approval and to make the mockups. Each question below was answered with the guess shown, and the guess was acted on. Guesses written into the roadmap are marked "assumed" there.

## Roadmap re-plan

| Question | Guess acted on |
|---|---|
| Which items in v0.9 count as "UI updates"? The estimate-from-date change and the sync read check are not UI work. | Kept them in v0.9 (they came from v0.9 and the human did not move them); noted as assumed in the roadmap. |
| Where do the old v0.8 reviews go, now that v0.8 loses the layout, compact rows, zoom and charts? | v0.8 keeps steps 17 to 19 for what stays (and the new steps 21 to 24); each later version has its own reviews. |
| Does the v0.8 Backup dialog grouping count as a UI update (so it moves)? | Yes, moved to v0.9. |
| Where does the v0.8 work "Offline robustness" get its scope? The roadmap only had the one line. | Added as step 24 and told the step to list its cases first, before building. |
| Do the v0.9 step numbers (5, 6, 7) and v0.10 step numbers (9, 10) keep their v0.8 numbers? | They keep the v0.8 numbers in RESUME-HERE, marked moved; the real v0.9 and v0.10 plans (with their own numbering) are made when each starts. |
| Is the dated F-Droid note (earliest 2027-01-25) still right under v0.11? | Unchanged; it is a store rule, not a version rule. |

## Balances design (`0022`)

| Question | Guess acted on |
|---|---|
| Is the Left over row shown only with Track balances on? (O4) | Yes (one switch). Written into `0004` as "unless the human says otherwise". |
| Which month does the reconcile use: calendar month or the Month boundaries setting? | The Month boundaries setting, so the Month table and the Annual table agree. To check against how the Annual columns are built. |
| Which expense items take Paid from? | Expenses items only (Income and Savings purchases do not). Debt payments can be paid from savings. |
| Can an account with no balance set be picked in Paid from? (O6) | No, listed but disabled with "Not set". |
| How are the never-automatic accounts identified? (O5) | By the seed items' ids; user-added savings items appear in the draw order, off. |
| What happens when a Paid from account has too little? | Save is refused with a message. |
| Does a month's shortfall use the account balance before or after that month's other records? | After the month's savings added and explicit withdrawals, then the automatic draw. |
| Does a positive Left over move to savings? | No. A sweep is in `0023`. |
| Where else can the Balances dialog be opened from? (O3) | A Balances button in the table heading line while Track balances is on; the Preferences button is mocked. |
| Draw order controls: drag or buttons? | Up and Down buttons (keyboard operable, no drag). |
| Mockup choices (Select or Toggle; Row or Panel) | Both options of each were drawn; recommendations are Select and Row (`0022` §9). |
| Which width and sample date for the mockups? | 380px only, normal state only (the app's optimized width; the mockup-scope rule). Sample "today" is June 20, 2026, as in the Annual Rolling mockup. In the Month and Annual stills some columns are left out and are narrower than the app's real minimums, so the Total column shows. |
| Doc numbers | `0022-balances.md` and `0023-complicated-budget.md` (the human said it needs the standard numbering). |

## Round 2 (the human's answers to the open points, same day)

| Question | Guess acted on |
|---|---|
| "Mock up good" (answer to O3, where the Balances button sits): an approval of my suggestion, or a request to mock it up? | Both: kept the suggestion (the table heading line) and mocked it in `month-380.png` and `annual-380.png`. It follows the existing Show estimates pattern (right of the title from 640px, under it on phones). |
| The human wrote "Left Over" in Title Case. | Used "Left Over" everywhere, like "Net Income". |
| Where should the prototype of both Paid from options live? | `docs/design/0024-paid-from-prototype.html` (standalone prototypes go in `docs/design/`, with the next number). It shows both forms on shared records and has a switch for O6. |
| With the Drawn from rows gone, where is the automatic draw shown? | One line under the Savings table in the Balances dialog (new open point O7). |
| The mockups showed the draw coming from Emergency, but the default order takes General Maintenance first. | Fixed the sample data: General Maintenance 560.00 (after an 80.00 draw), Emergency 1,200.00. |
| The two superseded Month mockup images (`month-row`, `month-panel`)? | Deleted (my own generated files; the single-row `month-380.png` replaces them). |

## Round 3 (Toggle, Not set disabled, draws as records)

| Question | Guess acted on |
|---|---|
| What date does the automatic draw record carry? | The last day of the month (stable; the alternative, today, would move the record every day). The human did not say. |
| Does a draw record get an Update button in the Day table? | No. The purchase's Update changes it; the automatic draw has nothing to update. |
| What happens to the draw record of a return (a negative purchase paid from an account)? | It is positive: the money goes back to the account. |
| What if a purchase paid from an account is moved to an Income or Savings item? | Its Paid from is cleared and the record goes away. |
| Does the Savings computed row include the draw records, so it can be negative? | Yes. Left Over = Net Income − Savings − Expenses, using the rows as shown; Left Over reads 0.00 when savings cover the shortfall. |
| Left Over reads 0.00 instead of the shortfall after the automatic draw. Is that what the human wants? | Yes, a consequence of answer b (the automatic draw is a record). Negative only for an unfunded part. |
| Does turning on Track balances open the Balances dialog? | Yes, so the starting balances can be entered at once (added to §7). |
| What happens to the Select mockup and the prototype's Select form and O6 switch? | Removed: both questions are decided. The prototype now shows the chosen Toggle and the draw records. |
| Color of negative draw records | The return color still open in `0021` §1 applies; the mockups use the current red. |
