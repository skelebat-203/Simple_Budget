# Security Review — v0.8.14 launch changes (NETWORKED matrix)

Scope: what the launch added in v0.8.14: browser sign-in for the Android app, the Android project and its permissions, the move to `https://budget.wyrcan.dev`, the privacy and how-to pages, and `npm audit`. It is not a review of all of v0.8 (steps still open are not covered). Run 2026-12-29. The severity matrix file is outside the folders this session can read, so the ratings need the human's confirmation. Live response headers were not checked (blocked in the sandbox); the CSP was read from the local production build.

## Summary

No Critical or High finding in the shipped app. 5.1, 5.2 and 7.2 were fixed the same day; after the updates lint, the build, the full test run and Lighthouse accessibility (100) passed. Nothing found that should stop a test release. One carried Medium (security headers on the host) was held for a hosting decision and is still open.

| ID | Severity | CWE | Status | Issue |
| --- | --- | --- | --- | --- |
| 4.1 | Low | CWE-939 | Open | A link to `budget.wyrcan.dev/#app-signin` with someone else's key is accepted. The token it returns (drive.file, about one hour) goes to whichever app on the phone owns `dev.wyrcan.simplebudget://`, so abuse needs a hostile app already installed and the person tapping through. The page warns to continue only if they started it. Verified Android App Links (`assetlinks.json`, needs the release signing key) would close it. |
| 5.1 | Low | CWE-350 | Fixed 2026-12-29 | `wyrcan.dev` is not verified in the GitHub account, so if the Pages site is ever removed while the `budget` CNAME stays, another GitHub account could claim the address. Fix: verify the domain in GitHub account settings (one TXT record). |
| 5.2 | Low | CWE-668 | Fixed 2026-12-29 | The Google API key and OAuth client still allow the old `skelebat-203.github.io` address next to the new one. Fix: remove the old entries. |
| 7.1 | Info | CWE-1395 | Open | `npm audit --omit=dev`: 1 moderate advisory, `fast-xml-parser` (XMLValidator). The app only uses `XMLParser`, so it is not reachable. The fixed version 5.12.2 was published 2026-12-24; update on or after 2027-01-07 (two-week rule). |
| 7.2 | Low | CWE-1395 | Fixed 2026-12-29 | `vite` 8.3.8 (pinned), `cross-spawn` 7.1.2 and `ws` 7.5.15 / 8.23.2 cleared the 2 critical and 1 high advisories in build and test tools (not committed). 7 moderate remain, including 7.1; the PWA plugin's chain needs a breaking downgrade. |
| 9.1 | Info | CWE-489 | Open | The APK sent for testing is a debug build (`debuggable=true`). Anything given to other people must be release-signed. |
| 9.2 | Info | CWE-250 | Open | The notification library adds `SCHEDULE_EXACT_ALARM`; the 8 PM reminder does not ask for an exact time. Check whether it can be removed. |
| 9.3 | Info | CWE-732 | Open | The default `FileProvider` paths cover all of external storage. The provider is not exported. Narrow or remove it. |
| 9.4 | Info | CWE-476 | Open | If the sign-in token expires while the person sits on the "Sign in for the app" page, Finish sends back a result with no token. Not a security exposure; show "sign in again" instead. |
| v0.2 5.1, 5.2 | Medium | CWE-1021, CWE-693 | Carried | GitHub Pages cannot send `frame-ancestors`, `nosniff`, `Referrer-Policy` or `Permissions-Policy`. HTTPS is enforced and `.dev` is HSTS-preloaded. Needs a host that sends headers, or a decision to accept. |
| v0.7 5.1 | Info | CWE-829 | Carried | The deploy workflow pins actions by version tag, not commit hash. |
| v0.7 5.2 | Info | CWE-668 | Closed | The app now has its own origin, so other github.io pages on the account cannot read its data. |

## Checked and found sound

- Sign-in handoff (`src/storage/sync/handoff.ts`): ECDH P-256 and AES-GCM, a new non-extractable key for each request, a random `state` checked on return, the key kept in memory only. Another app that catches the return link cannot read it.
- Token handling: kept in memory only; the request kept in `sessionStorage` holds a public key and `state`, no secret.
- Android: `allowBackup=false`; only the launcher activity (with the sign-in link) and a `DUMP`-protected AndroidX receiver are exported; no cleartext setting.
- CSP is in the production build with no wildcard hosts and `form-action 'none'`. The new pages contain no scripts.
- No `innerHTML`, `dangerouslySetInnerHTML` or `eval(` in `src/`.
- The reminder text is fixed and carries no budget data.
