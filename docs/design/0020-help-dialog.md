# 0020 — Help dialog and first-launch wizard

Decided by the human, 2026-12-01 (v0.8 steps 3 and 4). Scope lives in the roadmap (v0.8, "Help, wizard and Backup UX"). Replaces `0009` §5 (the "?" button opens the wizard; the Backup button on the tab row).

Mockups: `docs/design/images/v0.8-help-backup/` (380px). Three options were drawn (`guide`, `accordion`, `cards`, in `help.html`); the human chose a mix of them, `franken_mock`.

## 1. The wizard shows on first launch only

- The wizard opens by itself on the first launch (no purchases, and setup not finished or skipped), as before.
- Skip, and Escape, count as finishing the setup (human, 2026-12-01): the same "setup finished" mark is saved. The "?" button does not open the wizard again, and the Help dialog has no button for it. The wizard is for first setup only.
- The wizard's own "Advanced options" (footer) and "Advanced setup" (step 3) buttons stay (human, 2026-12-01).

## 2. The Help dialog (the "?" button)

From top to bottom (mockup `franken_mock-380.png`):

1. Title "Help" and an X (accessible name "Close") at the top right. No footer.
2. Two buttons, full width: **Backup and import** (opens the Backup dialog) and **Advanced options** (opens Budget setup). Help closes first; focus goes back to the "?" button when the next dialog closes.
3. A "Help topic" Toggle: **How to use** | **Two devices**, with the chosen topic's text below it.
   - How to use: five steps (Add purchase, Budget, Fix a record, Save a copy, Sync). There is no Set up step: anyone who sees Help has already been through the wizard. The Sync step says where to find it (Backup and import, then the Sync section).
   - Two devices: how to use one budget on two devices. Share the Google sheet (not the Google password); the second device links the sheet with its passcode. This is the advice the roadmap left open; the human can change the wording.
4. **What's new**: a closed section (the same Accordion as Budget setup) whose summary reads "Latest: {version} · {n} releases". Open, it lists the latest 3 releases from `src/updates/updates.json`, newest first, each as "Changes in {version}". Known issues are not listed here (the update popup shows them).

Reading level: grade 10 or lower. The dialog is medium width from 640px and fills the screen below it; the body scrolls.

## 3. The tab row

The "Backup" button leaves the tab row (and the "Screens" menu on phones): Backup and import is reached from Help. The tab row is only Add purchase and Budget.

## 4. Not changed

- The Backup dialog (Export, Restore / import existing budget, Sync) keeps its sections and names. A better grouping and naming stays open in the roadmap.
- Sync in the Backup dialog is gated on the "setup finished" mark. Skipping the wizard sets it, so nobody is blocked from Sync.
