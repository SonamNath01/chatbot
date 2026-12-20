# Stream: account

My Max, loyalty, gift cards, wallet, Max Pass, notifications and channels. Branch `mc/account`, merged with main
up to `0007_public_xavin`; account tables are `drizzle/0008_goofy_daredevil.sql`.

Identity: My Max uses the booking stream's verified-mobile session (`booking_otps` verified for this `ivl_sid`)
or a Better Auth phone sign-in (`src/lib/account/session.ts`). Phones and emails in account tables are encrypted
with `fieldcrypt` and looked up by `blindIndex`. Consent lives in care's `consent_records`: the My Max "Offers"
switch is purpose `marketing` (it also covers unfinished-booking nudges), "Picks for you" is `personalisation`.

## FEATURES.md items

### Seats and booking

- Repeat booking ("same seats as last time"): **done**. Seat picker shortcut (`SeatShortcuts`) and "Book again" on past bookings in My Max
- Saved preferences (favourite cinema and class): **done**. My Max preferences card
- Book for someone else: **done**. "Send to a friend" dialog (WhatsApp ticket + link)
- Waitlist for sold-out shows: **done**. Join/leave in the seat picker when sold out, WhatsApp keyword, cron sweep
- Seat preferences (aisle, middle, back, exit): **done**. Chips in My Max, used by repeat booking

### Payments

- Gift cards buy/send/balance/redeem: **done**. `/gift-cards`, redeem panel in checkout, Razorpay webhook completes account orders
- Max Club loyalty: **done**. `/club`, points at checkout, birthday points
- Max Cinema wallet: **done**. "Refund to wallet" on bookings, spend at checkout
- My Max page: **done**. `/me`, header link

### Notifications (`src/lib/notify/send.ts`; `notifications` table is the dev sink)

- Confirmation WhatsApp + QR + PDF, email, SMS backup: **done**
- Show reminder 3 h before: **done**
- Cancellation and refund notices: **done**
- Show delay/change alerts: **done**. POS webhook plus the admin show edit/cancel hook
- Abandoned booking recovery: **done** (marketing consent)
- Offer and release campaigns: **done**. `/admin/campaigns` (`offers.write`, audited)
- Site's "notify me" / release / re-release alerts: **done**. `sweepSiteAlerts` in the account cron, consent only
- Wallet pass: **partial**. Code done, env-gated; needs Google/Apple issuer credentials

### At the cinema and after

- Film diary: **done**. `/me/diary?m=YYYY-MM` plus a monthly WhatsApp
- Share card: **done**. 1080×1920 story image, en/hi/gu
- Refer a friend: **done**. `/refer`
- Win-back after 60 days: **done** (personalisation consent)
- Follow a star: **done**
- Max Pass: **done**. `/pass` (renewal is manual, no auto-debit)
- Paperless counter: **done**. My Max stat
- Post-show rating: **done**

### Channels

- WhatsApp parity: **done**. `accountReply()` runs before the bot turn
- Cross-device continuity: **partial**. `GET /api/me/resume` works; the chat widget button belongs to chat
- Install to home screen: **done**. Manifest and `sw.js`, registered in production only
- Push notifications: **done**. Switch in My Max; needs VAPID keys
- Instagram DMs and RCS: **partial**. The webhooks verify, reply via Maxi and write to the sink. Going live needs Meta app review (`instagram_manage_messages`, an Instagram Business account) and Google RBM agent launch/verification

### Security fix (from lead)

- Split booking paid in full by the organiser: friends' paid shares are now refunded (`split_paid_in_full`) and unpaid shares voided in `bookingSweep` (`src/lib/booking/orders.ts`, test in `tests/booking/stream.test.ts`)

## Routes

Pages: `/[locale]/me`, `/me/diary`, `/gift-cards`, `/club`, `/pass`, `/refer`, `/admin/campaigns`.
API: `DELETE /api/me/session`, `GET/PATCH /api/me/profile`, `POST /api/me/repeat`, `GET/POST/DELETE /api/me/waitlist`,
`POST /api/me/bookings/[id]/send`, `POST /api/me/bookings/[id]/wallet-refund`, `GET /api/me/bookings/[id]/wallet-pass`,
`POST /api/me/gift-cards`, `POST /api/me/gift-cards/balance`, `GET /api/me/balances`, `POST/DELETE /api/me/pass`,
`POST /api/me/pay`, `POST /api/me/refer`, `GET/POST/DELETE /api/me/push`, `GET /api/me/resume`, `GET /api/me/stars`,
`GET /api/me/share/[bookingId]`, `GET /api/cron/account`, `POST /api/webhooks/pos`, `GET/POST /api/webhooks/instagram`,
`POST /api/webhooks/rcs`.

## Settings key

`account` (`src/lib/account/config.ts`): `club`, `pass`, `reviewUrls`, `whatsappNumber`.

## Env (all optional; nothing sends without them)

`POS_WEBHOOK_SECRET`; `INSTAGRAM_VERIFY_TOKEN`, `INSTAGRAM_APP_SECRET`; `RCS_CLIENT_TOKEN`; `VAPID_PUBLIC_KEY`,
`VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`; `GOOGLE_WALLET_ISSUER_ID`, `GOOGLE_WALLET_SA_EMAIL`, `GOOGLE_WALLET_SA_KEY`;
`APPLE_PASS_TYPE_ID`, `APPLE_TEAM_ID`, `APPLE_PASS_CERT`, `APPLE_PASS_KEY`, `APPLE_WWDR_CERT`, `APPLE_PASS_KEY_PASSWORD`.
`FIELD_ENCRYPTION_KEY` is required (shared).

## Edits outside my folders

- `src/lib/booking/credits.ts`: `creditsFor()` returns `accountCredits(ctx)`; `CreditContext.language`
- `src/lib/booking/checkout.ts`: `reserveCredits(...)` after the booking insert; `OrderInput.language`
- `src/lib/booking/schemas.ts`: `redeem` on `OrderSchema`
- `src/lib/booking/orders.ts`: split refund fix above
- `src/components/booking/checkout.tsx`: `RedeemPanel`, `redeem`/`language`/`contact` in the quote
- `src/components/booking/seat-picker.tsx`: `SeatShortcuts`
- `src/app/api/webhooks/razorpay/route.ts`: `completeOrder`/`failOrder` for account orders
- `src/app/admin/(panel)/shows/actions.ts`: `alertShowChange` after update/cancel
- `src/lib/admin/nav.ts`: Campaigns link
- `src/lib/notify/index.ts`: `afterBookingPaid` sends extras, earns points, rewards referrals
- `src/lib/whatsapp/pipeline.ts`: `accountReply()` before the bot turn; `src/lib/whatsapp/TEMPLATES.md`: account templates
- `src/components/site/header.tsx`, `src/messages/site/{en,hi,gu}.ts`: My Max link
- `src/app/[locale]/layout.tsx`: manifest + `PwaRegister`; `src/proxy.ts`: `/sw.js`, `/manifest.webmanifest` unlocalised
- `public/manifest.webmanifest` (icons reuse `/admin/app-icon/192` and `/512`), `public/sw.js`
- `vercel.json`: `/api/cron/account` every 10 minutes (Vercel Hobby allows daily crons only)

## Checks

`pnpm typecheck` clean, `pnpm lint` 0 errors, `pnpm test` 843/843. E2E: `e2e/account/my-max.spec.ts` 8/8,
`e2e/account/campaigns.spec.ts` 1/1 (desktop). Screenshots at 375/768/1440 with no console errors.
