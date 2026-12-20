# Security stream

Branch `mc/security`. Pentest of the merged chat, booking, admin, care, site and brain streams on
localhost port 3209. The account stream was still being built and was skipped. Every fix has a
regression test in `tests/security/` and its own commit. The full findings table, what was tested
and the residual risks are in `SECURITY.md` under "Second pass".

## Findings by severity

- **High (1):** S1 concurrent seat-change refunds.
- **Medium (14):** S2 cancel race, S3 staff access through the customer API, S4 counter settle
  scope, S5 manager A/B tests, S6 transcript relay, S7 search leaks masked PII, S8 `maskPII` gaps,
  S9 counter and split seat exhaustion, S20 shared ticket link was full control, S21 offer codes on
  email-only bookings, S22 anonymous safety reports linked to the session and chat, S23 photo EXIF,
  S24 `/admin/in-cinema` manager scoping, S25 kiosk reset kept the session.
- **Low (12):** S10, S11 PoW coverage and replay, S12, S13 two-step, S14 notices, S15 export audit,
  S16 analytics PII, S17 vote stuffing, S18 proxy matcher, S26 parent OTP per-IP cap, S27 status
  switch, S28 personal offers on an unverified mobile.
- **Info (1):** S19 GCM tag length.

Email-only checkout: kept. Online payment is proof enough; counter, split and offer codes now need
a mobile, which web checkout verifies by OTP.

## For the lead

- **Account (still building):** with a password-only staff session (two-step pending), Better
  Auth's own `/revoke-sessions` and `/update-user` still work; low impact.
- **Booking UI:** counter and split return `PHONE_REQUIRED`, and offer codes without a mobile return
  `OFFER_INVALID` with `code: "phone_required"` (English message from the server). The checkout
  should ask for a mobile before offering those.
- **Booking:** if the organiser pays the main order of a split booking, already-paid shares are
  never refunded.
- **Chat:** `/embed/chat` has no `HumanCheck`, so a 428 from a guarded route isn't solved there.
- **Ticket page:** shared view links hide cancel, change, snacks, invoice and resend. The page
  copy may want a "shared with you" line.
- **Status switch:** only super admins and managers without a cinema can change it now.
- **Site alerts:** add an OTP or WhatsApp double opt-in before anything sends to `site_alerts`.
- **Consent log:** revoke `UPDATE`/`DELETE` on `consent_records` for the app role in production.

## Shared-file edits

`src/proxy.ts` (matcher gains `/api/:path*`), `src/lib/staff.ts` (`experiments.write` super admin
only), `src/lib/booking/{access,changes,refunds,tickets,checkout}.ts`, `src/app/api/checkout/route.ts`,
`src/app/api/bookings/[bookingId]/route.ts`, `src/app/api/tickets/[bookingId]/access.ts`,
`src/components/booking/ticket-view.tsx`, `src/app/api/payments/counter/settle/route.ts`, chat
friends and transcript routes, `src/lib/ai/pii.ts`, `src/lib/admin/{conversations,analytics}.ts`,
`src/lib/pow.ts`, `src/lib/fieldcrypt.ts`, two-step and notices actions,
`src/lib/care/{complaints,storage}.ts`, `src/app/api/consent/parent/route.ts`,
`src/app/admin/(panel)/in-cinema/*`, `src/components/site/{actions.ts,kiosk.tsx}`,
`src/lib/bot/choose.ts`, `tests/admin/experiment-actions.test.ts` (manager case now refused).

## Gates

`pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm vitest run tests/security`. Dev server:
`BETTER_AUTH_URL=http://localhost:3209 NEXT_PUBLIC_APP_URL=http://localhost:3209 pnpm dev --port 3209`.
