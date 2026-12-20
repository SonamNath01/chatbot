# Security stream (paused)

Branch `mc/security`. Pentest of the merged chat, booking and admin streams, on localhost port 3209.
Every fix has a regression test in `tests/security/` and its own commit. The earlier 25 findings in
`SECURITY.md` were checked for regressions; none were found.

## Findings so far (S = this pass)

| #   | Severity | Finding                                                                                                                                                                 | Commit    |
| --- | -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------- |
| S1  | High     | Two concurrent confirms of a cheaper seat change, or a change racing a partial cancel, each refunded the difference again (and could return a cancelled seat).          | `4213333` |
| S2  | Medium   | A full cancel racing a partial cancel was priced before the row lock and refunded the cancelled seat's share again.                                                     | `2bfeaeb` |
| S3  | Medium   | `canAccessBooking` let any staff (analysts, other cinemas' box office) cancel, change, resend or split any booking through the customer API, unscoped and unaudited.    | `7337892` |
| S4  | Medium   | `POST /api/payments/counter/settle` had no cinema scope: one cinema's box office could mark another's counter booking paid.                                             | `deb6a1d` |
| S5  | Medium   | Managers could run A/B tests: keeping a greeting winner rewrote the chain-wide greeting (bypass of A3), ending an offer test switched off other cinemas' offers.        | `e1bd2c0` |
| S6  | Medium   | Chat transcript: anyone could have their own text sent from the Max Cinema WhatsApp number to any customer active in the last day (and learn who was), or to any email. | `362802b` |
| S7  | Medium   | Conversation search matched raw text, so masked phones, cards and Aadhaar numbers could be read back digit by digit.                                                    | `8d59433` |
| S8  | Medium   | `maskPII` missed leading-0, 3-3-4, dotted and Devanagari/Gujarati-digit phones, lower-case PANs and most UPI handles; `+91…` without a space was mistaken for Aadhaar.  | `6c0a15a` |
| S9  | Medium   | Pay-at-counter and split bookings hold seats 30 minutes unpaid and accepted email-only contacts, skipping OTP and per-mobile limits: a seat-exhaustion DoS.             | `8d4919b` |
| S10 | Low      | Proof-of-work guarded `/api/bookings/otp` (doesn't exist), not the real `/api/booking-otp/send` (paid WhatsApp per call).                                               | `af43025` |
| S11 | Low      | Solved proof-of-work puzzles could be replayed once the 10-minute counting window rolled over.                                                                          | `2482c4b` |
| S12 | Low      | Two-step codes: 6 guesses per 5 minutes only (about 0.5% success a day with a stolen password); now also 20 a day.                                                      | `341093e` |
| S13 | Low      | The same two-step code sent from two sessions at once was accepted by both.                                                                                             | `6a57ee0` |
| S14 | Low      | Any cinema manager could publish site-wide public notices.                                                                                                              | `948d89a` |
| S15 | Low      | Bookings CSV/XLSX exports (all customer PII) were not audit-logged.                                                                                                     | `29ac45a` |
| S16 | Low      | Chat analytics showed raw customer questions (phones, cards) to managers and analysts and in the CSV.                                                                   | `33b4e9f` |
| S17 | Low      | Poll votes, plan joins, polls and plans were limited per session only (vote stuffing by clearing the cookie).                                                           | `0a0d438` |
| S18 | Low      | The proxy matcher skipped `/api/*.txt`, `.png` etc., so such paths got no CSRF check, no PoW and a client-set `x-ivl-sid` was trusted. Not reachable today.             | `e1f7446` |
| S19 | Info     | `decryptField` accepted truncated GCM tags (4 bytes).                                                                                                                   | `a9a100e` |

Confirmed sound (tests added where useful): CSRF on every new mutation, `/embed` headers (`frame-ancestors *` only on `/embed/*`, encoded `..` tricks fall back to `'none'`), `maxi.js` postMessage origin and source checks (the iframe only sends open/close), partitioned embed cookie, answer reports and notices render as text (no stored XSS), brand CSS (hex and URL regex), XLSX cells are inline strings (no formulas), UPI QR (fixed amount, single use, signed webhook), cron auth on monitor and daily report, new admin route role matrix, enquiry email escaping, no open redirects or SSRF. `pnpm audit`: unchanged (1 moderate, esbuild via drizzle-kit, dev only).

## Open, not yet fixed

- **Medium: shared ticket link is a full-control token.** "Share" on the ticket (`ticket-view.tsx` `nativeShare`) shares `/bookings/<id>?t=<access token>`; whoever receives it can cancel, change, re-send and see the buyer's phone and email. Fix plan: a view-only token (`signBookingView` in `tickets.ts`), `canAccessBooking` returning `viewOnly`, mutation routes (cancel, change, snacks, resend, split) refusing it, and the page passing a view token for sharing.

## For the lead (areas still being built)

- **Brain:** web-chat bookings (`executePayment` in `src/lib/bot/flow.ts`) skip the mobile OTP that `/api/checkout` enforces, so a booking can still use someone else's number through Maxi.
- **Account:** with a password-only staff session (two-step pending), Better Auth's own endpoints (`/revoke-sessions`, `/update-user`) still work; low impact.
- **Booking UI:** counter and split now need a mobile (`PHONE_REQUIRED`, English message from the server); the review sheet should hide those options or ask for a mobile first.
- **Booking:** if the organiser pays the main order of a split booking, already-paid shares are never refunded.
- **Chat:** `/embed/chat` has no `HumanCheck`, so a 428 from a guarded route isn't solved there.

## Residual risks to add to SECURITY.md

PoW at 16 bits is cheap for native code (a speed bump, not a wall). A/B exposures can be inflated with made-up session cookies. Emailed transcripts can still relay small volumes (3 per recipient per day, 20 per network per hour). Two-step enrolment is trust-on-first-use. `blindIndex` shares the AES key. Seat-hold DoS from many IPs remains (WAF/BotID).

## Shared-file edits

`src/proxy.ts` (matcher gains `/api/:path*`), `src/lib/staff.ts` (`experiments.write` admin only), `src/lib/booking/{access,changes,refunds}.ts`, `src/app/api/checkout/route.ts`, `src/app/api/payments/counter/settle/route.ts`, chat friends and transcript routes, `src/lib/ai/pii.ts`, `src/lib/admin/{conversations,analytics}.ts`, `src/lib/pow.ts`, `src/lib/fieldcrypt.ts`, two-step and notices actions, `tests/admin/experiment-actions.test.ts` (manager case now refused).

## Resume here

1. `git merge main` to pick up the remaining streams, then `pnpm test` (last full run before this pass: 449 passing; new security files all pass on their own).
2. Fix the open shared-ticket-token finding above (test first in `tests/security/booking-access.test.ts`).
3. Re-run the checklist against the new account, care, site and brain code: role matrix on new actions and `/api/admin/*`, CSRF, PoW coverage (`/api/complaints`, `/api/care` are listed but unbuilt), PII masking, IDOR.
4. Add S1–S19 and the residuals to `SECURITY.md`.
5. Gates: `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm vitest run tests/security`. Dev server: `BETTER_AUTH_URL=http://localhost:3209 NEXT_PUBLIC_APP_URL=http://localhost:3209 pnpm dev --port 3209`.
