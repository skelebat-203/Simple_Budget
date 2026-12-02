# Questions and best guesses — Estimate history, 2026-12-01

Logged while the human was away (v0.8 step 11, branch `v0.8-estimate-history`). Each question has the guess I acted on. Spec: `docs/design/0019-v0.8-updates.md` §9.

| # | Question | Guess acted on |
|---|---|---|
| 1 | Asked before the build: dated records, sheet's own period, no new screens. | Answered: records on the row, the sheet's own period, no new UI. |
| 2 | The answer said "a new Estimates tab in the sheet". A new tab would break every sheet already linked, because the app reads all tabs in one request. | Stored the list on the category record (`estimateHistory`) instead. No tab, and `SYNC_FORMAT` 5. Same behavior for the user. |
| 3 | Does a row with no current estimate still get one from the import? | Yes, as before (`0017` rule 13): the current estimate is set only on a row that has none, and the history is added too. |
| 4 | A month sheet's first date can fall in the month before or after the sheet's month. Which dates does its estimate cover? | The whole calendar month named by the sheet's month, so a Month table in either boundary setting finds it by its first date. |
| 5 | The same dates imported again with other numbers. | The new entry replaces the old one for the same dates. Entries for different dates (a week inside a month) stay, and the shorter span wins when a table reads them. |
| 6 | A week sheet and a month sheet both give a row an estimate. | The month's is kept and the week's is dropped, as for the current estimate (`0013` R5). |
| 7 | How many entries can a row keep? | 120 (10 years of months), the oldest dropped first, so a synced record stays well under its size limit. |
