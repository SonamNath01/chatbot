# Stream: account

My Max, loyalty, gift cards, wallet, Max Pass, notifications and channels. **Paused mid-stream**
(20 Dec 2026): the server side is largely built and tested; the UI pages and channel skeletons are not.

Identity: My Max uses the booking stream's verified-mobile session (`booking_otps` verified for this
`ivl_sid`, 30 days) or a Better Auth phone sign-in with a verified number (`src/lib/account/session.ts`).
Sign-in UI should call `/api/booking-otp/send` and `/verify`. Phones and emails in account tables are
encrypted (`fieldcrypt`), looked up by `blindIndex`; dedupe keys hash any phone they mention.

## FEATURES.md items

### Seats and booking

- Repeat booking ("same seats as last time"): **partial**. `repeatHold()` + `POST /api/me/repeat`; no UI yet
- Saved preferences (favourite cinema and class): **partial**. Stored via `PATCH /api/me/profile`; no UI yet
- Book for someone else: **partial**. `sendToFriend()` + `POST /api/me/bookings/[id]/send` (WhatsApp ticket image + link, SMS sink); no UI yet
- Waitlist for sold-out shows: **partial**. `POST/DELETE /api/me/waitlist`, WhatsApp "waitlist" keyword, `sweepWaitlist()` in the cron and right after a wallet refund; no web button yet
- Seat preferences (aisle, middle, back, exit): **partial**. `preferredSeats()` (pure, tested), used by repeat booking; no UI, not wired into the booking seat picker

### Payments

- Gift cards buy/send/balance/redeem: **partial**. Buy `POST /api/me/gift-cards` → gateway order → `POST /api/me/pay` issues the code and sends it; balance `POST /api/me/gift-cards/balance`; redeem at checkout through `creditsFor()`. No `/gift-cards` page yet; checkout has no input field for `redeem` yet
- Max Club loyalty: **partial**. Points earned on payment (`earnPoints` in `afterBookingPaid`), spent at checkout, taken back on cancel, birthday points in the cron. No `/club` page
- Max Cinema wallet: **partial**. Instant refund to wallet `POST /api/me/bookings/[id]/wallet-refund`, spend at checkout. No UI
- My Max page: **todo** (`/[locale]/me`)

### Notifications (all through `src/lib/notify/send.ts`: outbox table `notifications` = dev sink, en/hi/gu copy in `copy.ts`)

- Booking confirmation WhatsApp + QR + PDF, email, SMS backup: **done** (existing ticket + email, plus PDF document, SMS sink, push in `sendConfirmationExtras`)
- Show reminder 3 h before: **done** (`sweepReminders`, cron)
- Cancellation and refund notices: **done** (`sweepRefundNotices`, cron)
- Show delay/change alerts: **partial**. `alertShowChange(showId)` built; POS webhook stub and admin-edit hook not written
- Abandoned booking recovery (consent): **done** (`sweepRecovery`)
- Offer and release campaigns (opt-in): **partial**. `sendCampaign()` built; no admin screen
- Wallet pass: **partial**. Google JWT claims + RS256 signing and Apple pass.json/manifest/openssl signer/zip, env-gated, `GET /api/me/bookings/[id]/wallet-pass?type=`; not documented in detail yet

### At the cinema and after

- Film diary: **partial**. `diaryFor()` + monthly `sweepDiary`; no page
- Share card: **todo** (`/api/me/share/[bookingId]` with `next/og`; note Geist is the only bundled OG font and is banned, fetch Mona Sans)
- Refer a friend: **partial**. `claimReferral`, `rewardReferral` (private single-use credit codes for both); `POST /api/me/refer`; no `/refer` page
- Win-back after 60 days (consent): **done** (`sweepWinback`)
- Follow a star: **partial**. `sweepStars` + `GET /api/me/stars`; follows saved via profile; no UI
- Max Pass: **partial**. `POST/DELETE /api/me/pass`, activation on payment, member price credit at checkout, expiry and "ending soon" in the cron; no `/pass` page
- Paperless counter: **partial**. `paperlessThisYear()`; no UI
- Post-show rating: **done** server side (`sweepRatings` WhatsApp poll, reply handled in `whatsapp/account.ts`, Google review link from settings `account.reviewUrls`)

### Channels

- WhatsApp parity: **partial**. `accountReply()` before each turn: ratings, resume tokens, balance keywords, gift-card codes, waitlist
- Cross-device continuity: **partial**. `GET /api/me/resume?c=` → wa.me with signed token; WhatsApp side loads the web context. No button in the chat widget yet (chat stream)
- Install to home screen: **todo** (`public/manifest.webmanifest`, icons, `public/sw.js`; add both paths to `UNLOCALISED` in `proxy.ts`)
- Push notifications: **partial**. VAPID + RFC 8291 encryption (`notify/push.ts`, tested), subscribe API `/api/me/push`; no service worker or client opt-in yet
- Instagram DMs and RCS: **todo** (adapter skeletons under `/api/webhooks/instagram` and `/api/webhooks/rcs`, already CSRF-exempt)

## Routes added

`DELETE /api/me/session`, `GET/PATCH /api/me/profile`, `POST /api/me/repeat`, `POST/DELETE /api/me/waitlist`,
`POST /api/me/bookings/[id]/send`, `POST /api/me/bookings/[id]/wallet-refund`, `GET /api/me/bookings/[id]/wallet-pass`,
`POST /api/me/gift-cards`, `POST /api/me/gift-cards/balance`, `POST/DELETE /api/me/pass`, `POST /api/me/pay`,
`POST /api/me/refer`, `GET/POST/DELETE /api/me/push`, `GET /api/me/resume`, `GET /api/me/stars`, `GET /api/cron/account`.

## Settings key

`account` (merged onto `DEFAULT_ACCOUNT_SETTINGS` in `src/lib/account/config.ts`): `club`, `pass`, `reviewUrls`, `whatsappNumber`.

## Env (all optional, nothing sends without them)

`VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`; `GOOGLE_WALLET_ISSUER_ID`, `GOOGLE_WALLET_SA_EMAIL`, `GOOGLE_WALLET_SA_KEY`;
`APPLE_PASS_TYPE_ID`, `APPLE_TEAM_ID`, `APPLE_PASS_CERT`, `APPLE_PASS_KEY`, `APPLE_WWDR_CERT`, `APPLE_PASS_KEY_PASSWORD`.

## Tables

`src/db/tables/account.ts`: `customer_profiles`, `account_ledger`, `gift_cards`, `account_orders`, `waitlist`, `notifications`, `show_ratings` (migration `drizzle/0005_lowly_carnage.sql`).

## Edits outside my folders

- `src/lib/booking/credits.ts`: `creditsFor()` now returns `accountCredits(ctx)`
- `src/lib/booking/checkout.ts`: `reserveCredits(...)` right after the booking insert (locks and debits the redeemed balances)
- `src/lib/whatsapp/pipeline.ts`: `accountReply()` before the bot turn (my folder, listed for clarity)
- `src/lib/notify/index.ts`: `afterBookingPaid` also sends extras, earns points and rewards referrals
- `vercel.json`: `/api/cron/account` every 10 minutes (Vercel Hobby allows daily only)

## Checks so far

`pnpm typecheck` clean. `tests/account` 12/12 pass (credits, reservation, restore on expiry/cancel, wallet refund, ₹1 floor,
unverified phone, seat preferences, gift codes, push encryption). Full `pnpm test`, lint and e2e not run yet.

## Resume here

1. `git merge main`, `pnpm db:reset`, `pnpm typecheck`, `pnpm test tests/account`.
2. Show change: POS webhook `src/app/api/webhooks/pos/route.ts` (HMAC-SHA256 of raw body, `POS_WEBHOOK_SECRET`, header `x-pos-signature: sha256=<hex>`, body `{showId, startsAt?, screenId?, status?}` → update show → `alertShowChange`), plus one call after `updateShow`/`cancelShow` in `src/app/admin/(panel)/shows/actions.ts`.
3. UI (Nightshow, en/hi/gu in a new `src/messages/account/`): `/[locale]/me` (sign-in with booking OTP, bookings with send/wallet-refund/wallet-pass/share, book again, preferences, stars, consent toggles + link to `/{locale}/privacy`, points, wallet, pass, paperless counter, push toggle), `/me/diary`, `/gift-cards`, `/club`, `/pass`, `/refer`; an account payment sheet posting to `/api/me/pay`; a redeem panel in checkout sending `redeem`; header link to My Max.
4. Share card route, PWA manifest/icons/`sw.js` + register component + proxy `UNLOCALISED` entries, Instagram and RCS skeletons.
5. Admin campaign screen calling `sendCampaign`; templates for new kinds in `whatsapp/TEMPLATES.md` (`maxcinema_booking_update`, `maxcinema_waitlist`, `maxcinema_ticket_for_you`, `maxcinema_gift_card`, `maxcinema_offer`, `maxcinema_star_alert`, `maxcinema_winback`, `maxcinema_birthday`, `maxcinema_seats_waiting`).
6. Tests for the cron sweeps and the WhatsApp intercept; e2e `e2e/account/`; screenshots at 375/768/1440; lint; full test run.
7. Hand-offs: care stream's consent records should replace `hasConsent()` in `profile.ts`; the Razorpay webhook should call `completeOrder()` for `account_orders` it doesn't recognise.
