# D010 — Renaming a row to the name of a deleted item says "already exists"

- Found: 2026-12-01, while building Delete items (v0.8 step 14).
- Severity: Low (the rename is refused with a clear message; nothing is lost).
- What happens: in the Update window in Week or Month, with "Change ALL historic records" ticked, typing a new name that matches a deleted sibling item is refused with "already exists". Add purchase, Budget setup and import bring a deleted item back instead (`0019` §5, X1). Move to had the same refusal.
- Expected behavior: one row keeps the name, with the purchases of both rows.
- Files: `src/storage/repository.ts` (`categoryRepo.rename`, `categoryRepo.moveTo`, `absorbRemoved`, `saveMiscForFuture`).
- Fixed (v0.8.6): a rename or move onto a deleted sibling's name moves the deleted row's purchases to the renamed row and drops the deleted row. It is refused, with a plain message, when the deleted row has rows under it, or has purchases and the renamed row has rows under it. Misc. Breakdown's "Save for future" onto a deleted item's name brings that item back (it would have put purchases on a hidden row). Check: `test:import` (3 new checks).
