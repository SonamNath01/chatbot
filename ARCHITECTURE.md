# Max Cinema — Architecture

One Next.js 16 app (App Router, TypeScript strict) serves the public cinema website, the chat widget,
the WhatsApp bot and the admin panel. Postgres (Drizzle) is the single source of truth. The booking
engine is plain TypeScript in `src/lib/booking`, called by the website, the bot tools, WhatsApp and
admin alike. That is why the bot can never invent a price, seat or policy.

```
 Browser (site + chat widget)        WhatsApp Cloud API            Staff browser (admin)
        │  RSC / fetch / SSE                 │ webhook                     │ RSC / fetch / SSE
        ▼                                    ▼                             ▼
 ┌──────────────────────────── Next.js on Vercel ─────────────────────────────────────┐
 │ proxy.ts: locale redirect · session cookie (ivl_sid) · same-origin CSRF check      │
 │ app/[locale]/*  public pages        app/admin/*  admin + analytics                 │
 │ app/api/*       booking APIs · chat stream · whatsapp webhook · voice · admin APIs │
 │                                                                                    │
 │ lib/bot   (Gemini function calling, language, fallback)  ──┐                       │
 │ lib/whatsapp (adapter, interactive payloads, templates)  ──┼──► lib/booking  ◄── lib/catalog
 │ lib/realtime (LISTEN/NOTIFY → SSE)                       ──┘     holds · pricing · offers · checkout
 │                                                                 fulfil · refunds · tickets · gateway
 └────────────────────────────────────────────────────────────────────────────────────┘
        │ Drizzle (postgres.js)                │ Razorpay (orders, links, refunds, webhooks)
        ▼                                      ▼
   Postgres (Neon / Docker)            Gemini (chat, STT, TTS) · Resend (email)
```

## Key decisions

| Decision | Why |
| --- | --- |
| **One app, no microservices** | Bot, site and admin share the booking engine in-process. Fewer moving parts to deploy on Vercel. |
| **Locale-prefixed routes** (`/en`, `/gu`, `/hi`) | `cacheComponents` is on. Reading a cookie in the root layout would make every page dynamic. The proxy redirects `/` to the remembered locale (cookie `ivl_lang`), then `Accept-Language`, then `en`. Visiting a locale updates the cookie. |
| **Realtime = Postgres LISTEN/NOTIFY → SSE** | No extra vendor. Each instance LISTENs once and fans out locally (`lib/realtime/bus.ts`). Channels: `show:<id>`, `conv:<id>`, `inbox`. EventSource reconnects on its own; route `maxDuration` is 300s. |
| **Seat holds = unique index** | `seat_holds (show_id, seat_id)` is UNIQUE. A hold inserts all seats in one transaction; a conflict on any seat rolls back the whole thing. Exactly one of N concurrent requests wins (tested with 20). |
| **Booked seats = partial unique index** | `booking_seats (show_id, seat_id) WHERE released_at IS NULL`. Cancellation sets `released_at`, which frees the seat without losing history. |
| **Idempotent fulfilment** | `fulfilPayment` locks the payment row (`FOR UPDATE`); already-captured returns early. Webhook events are de-duplicated by `x-razorpay-event-id`. If seats were lost while paying, it auto-refunds instead of double-selling. |
| **Test gateway** | With no Razorpay keys, `gateway.ts` issues `order_test_*` ids and `/api/payments/test/complete` stands in for Checkout. The demo works with zero third-party setup. |
| **Money in paise, time in UTC** | Integers only. Display with `formatINR`. All IST conversion goes through `lib/time.ts`. |
| **Signed QR** | `IVL1.<bookingId>.<code>.<hmac>` verified at check-in. Guest booking links use a signed, expiring access token (`?t=`). |

## Folder ownership (parallel agents)

Each agent edits **only** its folders, commits with `git add <paths>` (never `-A`), and rebases before pushing.
Anything outside your folders, especially shared types and schema, goes through the lead.

| Owner | Folders |
| --- | --- |
| **Lead** | `src/db/**`, `drizzle/**`, `src/lib/booking/**`, `src/lib/catalog/**`, `src/lib/types/**`, `src/lib/realtime/**`, `src/lib/{auth,auth-client,http,staff,settings,layouts,money,time,motion}.ts`, `src/lib/notify/**`, `src/lib/i18n/**`, `src/messages/common/**`, `src/proxy.ts`, `src/app/fonts.ts`, `src/app/globals.css`, `src/app/[locale]/layout.tsx`, `src/app/admin/layout.tsx`, `src/app/api/{auth,shows,holds,checkout,payments,webhooks,bookings,cron,track}/**`, `scripts/**`, `tests/booking/**`, `tests/helpers/**`, root config, `*.md` docs |
| **Website** | `src/app/[locale]/**` (except `layout.tsx`), `src/components/{site,ui,seat-map,ticket,motion,poster}/**`, `src/lib/posters/**`, `src/messages/site/**`, `src/app/api/posters/**`, `src/app/api/tickets/**` (PDF, wallet pass), `public/media/**`, `e2e/site/**` |
| **Bot brain + WhatsApp** | `src/lib/bot/**`, `src/lib/ai/**`, `src/lib/whatsapp/**`, `src/app/api/chat/**`, `src/app/api/whatsapp/**`, `src/messages/bot/**`, `tests/bot/**` |
| **Chat widget + voice** | `src/components/chat/**`, `src/lib/voice/**`, `src/app/api/voice/**`, `src/messages/chat/**`, `e2e/chat/**` |
| **Admin + analytics** | `src/app/admin/**` (except `layout.tsx`), `src/components/admin/**`, `src/lib/admin/**`, `src/app/api/admin/**`, `e2e/admin/**` |

Shared extension points that already exist as stubs (the owner replaces the body, keeps the signature):
`components/site/shell.tsx` (website), `components/chat/widget.tsx` (widget),
`lib/whatsapp/notify.ts` and `lib/whatsapp/otp.ts` (bot/WhatsApp).

## Data model

See `src/db/schema.ts`. Highlights:
- `screens.layout` is `ScreenLayout` JSON (rows → seats with grid columns, aisles, categories, pairs).
  `lib/layouts.ts` builds it from a compact spec and flattens it into `seats` rows (x, y).
  Admins edit layouts as data; saving regenerates `seats` (bump `layout_version`).
- `bookings.breakdown` is a frozen `PriceBreakdown` snapshot. Refund maths always uses it.
- `conversations` holds channel, language, status (`bot | waiting_human | human | closed`),
  `context` (current film, show, held seats, booking), rolling `summary` and `tokens_used`.
- `analytics_events` holds funnel events (`visit`, `showtime_view`, `seat_map_view`,
  `checkout_start`, `booking_paid`, `chat_open`, …). Revenue analytics read `bookings` and `payments` directly.

## Booking engine API (server-only, `src/lib/booking`)

```ts
getSeatMap(showId, sessionId?)            → SeatMapData        // releases expired holds on read
holdSeats({ showId, seatIds, sessionId }) → HoldResult         // all-or-nothing, max 10 per session/show
releaseSeats({ showId, sessionId, seatIds? })
quoteOrder({ showId, sessionId, fnb?, offerCode?, cardBin?, idDeclared?, contact?, channel? }) → { breakdown, holdExpiresAt, offerError }
createBooking({ ...order, contact, channel, language?, conversationId?, userId? }) → { bookingId, code, amountPaise, payment: { provider, orderId, keyId } }
fulfilPayment({ orderId, providerPaymentId, method?, raw? }) → fulfilled | seat_lost | unknown_order
markPaymentFailed(orderId, reason)
quoteBookingCancellation(bookingId) → CancellationQuote
cancelBooking({ bookingId, initiatedBy, reason, override? })
getBookingView(bookingId) · findBookingByCodeAndContact(code, phoneOrEmail) · listBookingsForContact(...)
createPaymentLink(...)  (gateway.ts, for WhatsApp)
signTicket / verifyTicket / ticketQrDataUrl / signBookingAccess / verifyBookingAccess  (tickets.ts)
suggestBestSeats(map, count, { category?, together? }) · strandedSingles(map, selectedIds) · seatAriaLabel(seat)  (seat-rules.ts, pure, client-safe)
```

Catalog (`src/lib/catalog`): `listCities`, `listCinemas`, `getCinema`, `listFilms`, `getFilm`,
`searchFilms` (fuzzy, Gujarati/Devanagari/Latin), `getShowtimes(query)` (live occupancy, min price,
fast-filling, sold-out), `getShow`, `listFnb`, `listActiveOffers`, `listFaqs`, and card mappers
`toCardFilm`, `toCardCinema`, `toCardShow`.

## HTTP API (public)

| Method & path | Purpose |
| --- | --- |
| `GET /api/shows/:id/seats` | Seat map for the session (`mine` marks own holds) |
| `GET /api/shows/:id/live` | SSE `{ type: "seats", changes: [{ seatId, label, state }] }` |
| `POST/DELETE /api/holds` | Hold or release seats `{ showId, seatIds }` |
| `POST /api/checkout/quote` | Price breakdown and offer validation |
| `POST /api/checkout` | Create pending booking and payment order, returns `accessToken` |
| `POST /api/payments/verify` | Razorpay Checkout handler (signature verified) or `{ failed: true }` |
| `POST /api/payments/test/complete` | Test-gateway payment `{ orderId, outcome }` |
| `GET /api/payments/link-callback` | Razorpay payment-link redirect (WhatsApp) |
| `POST /api/webhooks/razorpay` | Signature-verified, de-duplicated webhooks |
| `GET /api/bookings/:id?t=` | Booking view, QR and cancellation quote (access rules in `access.ts`) |
| `POST /api/bookings/lookup` | `{ code, contact }` → `{ bookingId, accessToken }` |
| `POST /api/bookings/:id/cancel` | `{ confirm: true, token? }` |
| `POST /api/bookings/:id/resend` | `{ via: ["email","whatsapp"], token? }` |
| `GET /api/bookings/mine` | Signed-in customer's bookings |
| `POST /api/track` | Funnel event |
| `GET /api/cron/maintenance` | Release holds, expire stale bookings (Vercel cron, `CRON_SECRET`) |

Errors are always `{ error: { code, message, details? } }`. Validation is Zod, returning 422.
Rate limits (Postgres-backed) cover holds, checkout, look-up, cancel, resend, payments, OTP and chat.

### Chat API (bot agent) — contract for the widget

`POST /api/chat` with `{ conversationId?, message, language?, page?: { path, filmId?, showId?, cinemaId? }, viaVoice?: boolean, action?: { type, payload } }`
streams NDJSON `ChatStreamEvent` lines (see `src/lib/types`): `meta`, `thinking`, `token`,
`card`, `quick_replies`, `done` and `error`. `action` lets cards act without typing (e.g.
`{ type: "hold_seats", payload: { showId, seatIds } }`, `{ type: "confirm_payment" }`,
`{ type: "confirm_cancel", payload: { bookingId } }`).
`GET /api/chat/:id` returns history. `GET /api/chat/:id/live` is SSE for staff messages and status.
`POST /api/chat/:id/handoff` requests a human, and `/api/chat/:id/reset` starts over.
Web chat bookings use the same `ivl_sid` session as the site, so seats held in chat show as "mine" on the full map.

## Security

- `proxy.ts` rejects cross-origin unsafe requests to `/api/*` (webhooks, auth and cron are exempt
  and do their own verification).
- Admin: every page and route calls `requireStaff(permission)` from `lib/staff.ts`, and every
  mutation calls `audit(...)`.
- Secrets come only from env. Logs never include tokens, OTPs (except the dev console when no
  delivery channel is configured), card data or full phone numbers.
- Bot look-ups require booking ID plus the matching phone; WhatsApp uses the sender's verified number.

## Conventions

- Server modules start with `import "server-only"`; pure modules (pricing, offers, seat rules,
  search, layouts, time, money) are client-safe.
- Next 16: read `node_modules/next/dist/docs` before using an API. `params` are Promises,
  `RouteContext<"/path">`/`PageProps<"/path">` are global types (run `pnpm typecheck`).
  With `cacheComponents`, wrap runtime data (cookies, headers, DB reads) in `<Suspense>` or
  `"use cache"` with `cacheLife`/`cacheTag`.
- Prettier formats everything. Keep comments minimal and never narrating. Commit small and often.

## Local development

```bash
pnpm install
cp .env.example .env        # fill secrets; blank Razorpay keys = built-in test gateway
pnpm db:up                  # Postgres 17 on :5433
pnpm db:migrate && pnpm db:seed
pnpm dev
pnpm test                   # unit + concurrency tests (uses TEST_DATABASE_URL)
```

Staff logins (seeded): `admin@interval.test`, `manager.amd@interval.test`, `priya@interval.test`
(box office), `analyst@interval.test`. Password: `interval-demo-2026`, or `SEED_STAFF_PASSWORD`.
