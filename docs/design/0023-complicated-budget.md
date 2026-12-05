# 0023 — Complicated budget (parking lot)

Created 2026-12-05 (human). Features judged too much for the Simple Budget are listed here. If a "complicated budget" app is ever made, this is the source for its first features. Nothing here is scheduled or built; the roadmap does not cover it (`dev-workflow.md`: never implement from a doc the roadmap does not cover).

**How to use it:** when a request or a design question turns out to need more than the Simple Budget's rule (below), add it here with one line saying why, then keep the simple version in the roadmap. Do not delete an item; mark it "moved to the Simple Budget {version}" if it is pulled back.

**The Simple Budget's rule** (`0022` §1): values are derived from the records; the only things stored beyond the records are a few settings and, for balances, a starting amount with a date.

| # | Feature | Why it is not simple | Origin |
|---|---|---|---|
| 1 | **Pay-period date-range tables for every pay type** (weekly, every 2 weeks, twice a month, monthly): the tables' columns follow the user's pay periods, not the calendar | Every table, the reconcile and the date navigation would need a second kind of range; pay dates drift across months | Human, 2026-12-05 (the reconcile uses the month instead, `0022` §4) |
| 2 | **Interest and payoff schedules** for debts (rates, minimum payments, payoff date, what-if extra payments) | Needs a rate and a schedule per debt, and a calendar of future payments | `0022` §2 ("no interest") |
| 3 | **Transfers between accounts** (savings to savings, savings to debt) as their own records | A second record type that every table, sync and restore must understand | `0022` §1 |
| 4 | **Investments**: a top-level category, holdings, market value, gains and losses, contributions vs. growth | Value changes with the market and needs prices from outside the app; a new computed row and its math | Human, 2026-12-05 (Brokerage is a Savings item with a hand-set balance instead) |
| 5 | **Net worth** over time (savings and investments minus debts, charted) | Needs dated balance history, not one starting balance | `0022` |
| 6 | **A ledger per account**: a running balance line for each purchase, deposit and draw, with a statement to tick off | Needs stored draw and deposit records and a reconcile state per line; the Simple Budget derives balances and shows draws as computed records instead (`0022` §4) | Human, 2026-12-05 ("like a ledger would have") |
| 7 | **Negative balances and credit-card funding**: an unfunded shortfall becomes new debt instead of staying "Unfunded" | Needs rules for which debt, its limit and its interest | `0022` §4 |
| 8 | **Per-purchase draw rules**: for example, a Medical purchase takes HSA first automatically; rules per category | A rule editor and an order of rules; the automatic draw works per month, not per purchase | Human, 2026-12-05 |
| 9 | **Automatic sweep of Left Over into savings** (Savings computed as income − spending, the roadmap's deferred exploration) | The user's custom savings items and categories make the split ambiguous | Roadmap "Deferred exploration", `0004` |
| 10 | **Separate draw order per category or per month**, and draw from an account up to a limit (keep a minimum balance) | More settings per account and per rule | `0022` §7 |
