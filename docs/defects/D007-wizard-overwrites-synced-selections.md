# D007 — The setup wizard can overwrite selected categories from another device

- Found: 2026-12-01, while checking "selected categories sync between devices" (code review; not reproduced on two devices).
- Severity: Medium (choices and edits made on another device can be lost; purchases are not affected).
- What happens: the wizard read the selected categories once, when it opened. If a sync brought in changes before Done on step 3 (or Advanced setup), the old selections were saved and then synced to every device. Done also rewrote every row whose box was not ticked, even when unchanged. Those rows then looked newer, so they could win over another device's edits that had not synced here yet (names, estimates, selections).
- Expected behavior: only the boxes the user changes are saved; everything else keeps the synced values.
- Not the cause: the sync itself. It already carries the selected mark both ways and to a newly linked device (now covered by `tests/sync/checks.ts`).
- Files: `src/screens/Onboarding.tsx`.
- Scheduled: v0.8 step 12.
- Fixed (v0.8.3, approved by the human 2026-12-01; not yet tested on two devices): the wizard keeps only the user's changes and shows them over the stored rows; Done saves only those. Check: `tests/dialogs/run.mjs` (only the changed category is written).
