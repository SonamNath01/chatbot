# Max Cinema — Architecture

This document explains how the Max Cinema app is built, for a developer or client who has never seen
the code. Everything here comes from the source. Money is covered in [MONEY-FLOW.md](MONEY-FLOW.md).

Contents

1. [What the system is](#1-what-the-system-is)
2. [Tech stack](#2-tech-stack)
3. [Code map](#3-code-map)
4. [Request lifecycle](#4-request-lifecycle)
5. [Main flows](#5-main-flows)
6. [Data model](#6-data-model)
7. [Security architecture](#7-security-architecture)
8. [Languages, accessibility, kiosk and embed](#8-languages-accessibility-kiosk-and-embed)

---

## 1. What the system is

Max Cinema is a cinema chain website for Gujarat (Ahmedabad, Surat, Vadodara, Rajkot). One Next.js 16
app does four jobs: the public booking site, **Maxi** (an AI chat assistant on the site, in a kiosk, in
an embeddable widget and on WhatsApp), a **My Max** customer account, and a staff **admin** panel. Postgres
is the single source of truth. All booking rules live in one plain TypeScript engine (`src/lib/booking`)
that the site, the bot, WhatsApp and admin all call, so the assistant can never invent a price, seat or
policy. Every outside service is optional: with no keys the app runs on a built-in test gateway, a
guided (no-AI) bot and a console "sink" for messages. `DEMO_MODE=1` makes such a keyless deploy easy to
try (sign-in codes on screen, two-step optional, a "no real payments" notice), and switches itself off as
soon as any Razorpay key is set.

```mermaid
flowchart LR
  subgraph Clients
    B["Browser<br/>site + chat widget"]
    K["Lobby kiosk<br/>/[locale]/kiosk"]
    E["Other websites<br/>maxi.js embed"]
    W["WhatsApp users"]
    S["Staff browser<br/>/admin (PWA)"]
  end

  subgraph Vercel["Next.js app on Vercel"]
    P["src/proxy.ts<br/>CSRF, proof-of-work,<br/>locale, session cookie"]
    PG["Pages<br/>app/[locale], app/admin, app/embed"]
    API["Route handlers<br/>app/api/*"]
    LIB["Domain libraries<br/>lib/booking, lib/bot, lib/ai,<br/>lib/whatsapp, lib/care, lib/account"]
    RT["lib/realtime<br/>LISTEN/NOTIFY to SSE"]
  end

  DB[("Postgres<br/>Neon in prod,<br/>Docker locally")]
  GEM["Google Gemini<br/>chat, STT, TTS"]
  PAY["Razorpay<br/>or built-in test gateway"]
  WA["WhatsApp Cloud API<br/>Meta Graph"]
  RS["Resend<br/>email"]
  TM["TMDB<br/>film data + posters"]
  SMS["MSG91 or Twilio<br/>SMS backup, phone line"]
  CR["Crons<br/>vercel.json (daily) +<br/>GitHub Actions (5/10/15 min)"]

  B --> P
  K --> P
  E -->|iframe /embed/chat| P
  S --> P
  W -->|messages| WA
  WA -->|signed webhook| API
  P --> PG
  P --> API
  PG --> LIB
  API --> LIB
  LIB --> DB
  RT <--> DB
  LIB --> GEM
  LIB --> PAY
  PAY -->|signed webhook| API
  LIB --> WA
  LIB --> RS
  LIB --> SMS
  SMS -->|signed voice webhook| API
  PG -->|poster images| TM
  CR -->|Bearer CRON_SECRET| API
```

TMDB is read in two ways: `scripts/tmdb.ts` (`pnpm films:sync`) writes `scripts/films.snapshot.json`,
which the seed loads, and pages load poster images from `image.tmdb.org` through `next/image`.

---

## 2. Tech stack

Versions are from `package.json`. Package manager: `pnpm@10.20.0`.

| Group        | Package                                       | Version            | Used here for                                                        |
| ------------ | --------------------------------------------- | ------------------ | -------------------------------------------------------------------- |
| Framework    | `next`                                        | 16.5.3             | App Router, `cacheComponents`, route handlers, `proxy.ts`, `after()` |
| Framework    | `react`, `react-dom`                          | 19.3.1             | UI, `ViewTransition`, `Suspense` streaming                           |
| Framework    | `server-only`                                 | ^0.0.1             | Marks server modules so they can't be bundled for the browser        |
| UI           | `tailwindcss`, `@tailwindcss/turbopack`       | 4.3.3              | Styling; CSS is compiled through Turbopack                           |
| UI           | `motion`                                      | ^15.0.3            | Animations (`motion/react`) in UI primitives, seat map and chat      |
| UI           | `clsx`                                        | ^2.1.1             | Class name joining (`components/ui/cn.ts`)                           |
| UI           | `qrcode`                                      | ^1.5.4             | Signed ticket QR as data URL and SVG (`lib/booking/tickets.ts`)      |
| UI           | `jspdf`                                       | ^4.2.1             | PDF e-ticket (`/api/tickets/[bookingId]/pdf`)                        |
| UI           | `sharp`                                       | 0.35.6             | Share card rendered as a small JPEG (`/api/me/share/[bookingId]`)    |
| DB / ORM     | `drizzle-orm`                                 | ^0.45.4            | Schema, queries, transactions                                        |
| DB / ORM     | `postgres` (postgres.js)                      | ^4.3.0             | Driver; also the `LISTEN` connection for realtime                    |
| DB / ORM     | `drizzle-kit` (dev)                           | ^0.31.11           | Generates SQL migrations into `drizzle/`, Studio                     |
| Auth         | `better-auth`                                 | ^1.7.31            | Staff email + password, customer phone OTP and email OTP, sessions   |
| AI           | `@google/genai`                               | ^3.12.0            | Gemini chat with function calling, speech-to-text, text-to-speech    |
| Payments     | `razorpay`                                    | ^2.9.8             | Orders, payment links, UPI QR, refunds (`lib/booking/gateway.ts`)    |
| Messaging    | `resend`                                      | ^6.50.0            | Ticket, OTP, transcript, care and campaign email                     |
| Messaging    | (none)                                        |                    | WhatsApp Cloud API and Web Push are called with plain `fetch`        |
| Validation   | `zod`                                         | ^4.6.7             | Every request body, tool argument and webhook payload                |
| Dates / i18n | `date-fns`, `date-fns-tz`                     | ^4.4.0, ^3.2.0     | IST conversion (`lib/time.ts`), SLA maths                            |
| i18n         | (none)                                        |                    | Own message catalogues in `src/messages`, own language detection     |
| Telemetry    | `@vercel/analytics`, `@vercel/speed-insights` | ^2.0.1, ^2.1.1     | Page views and Core Web Vitals, loaded only on Vercel deploys        |
| Testing      | `vitest`, `@vitest/coverage-v8`               | ^5.1.2             | Unit, concurrency, bot and attack tests in `tests/`                  |
| Testing      | `@playwright/test`                            | ^1.66.1            | End-to-end tests in `e2e/`                                           |
| Tooling      | `typescript`                                  | ^5                 | Strict TypeScript; `pnpm typecheck` runs `next typegen` first        |
| Tooling      | `eslint`, `eslint-config-next`                | ^10, 16.5.3        | Linting                                                              |
| Tooling      | `prettier`, `prettier-plugin-tailwindcss`     | ^3.10.3, ^0.8.1    | Formatting                                                           |
| Tooling      | `tsx`, `dotenv`                               | ^4.23.16, ^18.0.10 | Running `scripts/*.ts` with `.env`                                   |

Infrastructure: Vercel (hosting and the two daily crons), GitHub Actions (the 5, 10 and 15-minute
crons, `.github/workflows/cron.yml`), Neon Postgres in production, `postgres:17-alpine` from
`docker-compose.yml` locally (port 5433). CI (`.github/workflows/ci.yml`) runs migrate, seed, typecheck,
lint and tests against `postgres:16-alpine`.

---

## 3. Code map

| Path                                     | What lives there                                                                                                                                                                                                                                                                                                                                                                                                       |
| ---------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/proxy.ts`                           | Runs before every page and API request: CSRF, proof-of-work, signed-out admin redirect, locale redirect, session cookie, 404 for unknown pages, and the embed's `frame-ancestors`. See [section 4](#4-request-lifecycle).                                                                                                                                                                                              |
| `src/instrumentation.ts`                 | On production boot, refuses to start if required env vars are missing or weak (including a short `CRON_SECRET` and a half-set Razorpay trio). Sends every unhandled request error to `error_log`.                                                                                                                                                                                                                      |
| `next.config.ts`                         | Security headers and the CSP (built in `lib/csp.ts`), `cacheComponents`, TMDB image host, separate headers for `/embed`.                                                                                                                                                                                                                                                                                               |
| `src/app/[locale]/`                      | Public site in `en`, `gu`, `hi`: home, `movies`, `cinemas`, `book/[showId]` (seats) and `checkout`, `bookings` (ticket, change, invoice, lookup), `me` (My Max), `complaints`, `track`, `my-data`, `privacy`, `kiosk`, `pay/test`, `plan`, `poll`, `offers`, `gift-cards`, `pass`, `club`, `refer`, festivals, events, family, help and others.                                                                        |
| `src/app/admin/`                         | Staff panel. `sign-in`, `two-step`, and `(panel)/*` pages: dashboard, inbox, conversations, bookings, check-in, complaints, privacy desk, shows, films, cinemas and screens, pricing, offers, campaigns, policy, bot settings, canned replies, A/B tests, WhatsApp simulator, FAQ learning, quality, insights, languages, notices, brand, website widget, staff, security, audit. Also its own PWA manifest and icons. |
| `src/app/embed/`                         | Bare, transparent chat page loaded in an iframe by `public/maxi.js`. It renders only for Max Cinema itself or a site on the allowed list.                                                                                                                                                                                                                                                                              |
| `src/app/global-error.tsx`               | Last-resort error page for a crash in the root layout; reports the browser error to `/api/client-error`.                                                                                                                                                                                                                                                                                                               |
| `src/app/api/`                           | Route handlers. Groups: `shows`, `holds`, `checkout`, `payments`, `bookings`, `booking-otp`, `tickets`, `chat`, `voice`, `whatsapp`, `webhooks` (razorpay, whatsapp via `whatsapp/webhook`, instagram, rcs, pos, nch, voice), `me` (My Max), `complaints`, `consent`, `privacy`, `track`, `client-error`, `health`, `experiments`, `posters`, `mcp`, `admin`, `auth`, `cron`.                                          |
| `src/lib/booking/`                       | The booking engine: holds, pricing, offers, quote, checkout, fulfil, refunds (with retries, goodwill refunds and stray-capture refunds), changes, split and snack orders, show cancellation, tickets and signed tokens, gateway, invoice, booking OTP, access rules.                                                                                                                                                   |
| `src/lib/catalog/`                       | Read side of films, cinemas, shows and showtimes; multilingual fuzzy search; travel-time helpers.                                                                                                                                                                                                                                                                                                                      |
| `src/lib/bot/`                           | Maxi's engine: `engine.ts` (one turn), `flow.ts` (guided flow and actions), `llm.ts` (function-calling loop), `tools.ts` (tool registry), `handoff.ts` (staff queue), `language.ts`, `parse.ts`, `lexicon.ts` (guided-mode word lists per Indian language), `choose.ts`, `otp.ts`.                                                                                                                                     |
| `src/lib/ai/`                            | Model access and guardrails: `gemini.ts` (LLM interface), `guard.ts`, `grounding.ts`, `pii.ts`, `budget.ts`, `intent.ts`, `mood.ts`. Plus the "brain" jobs: quality scoring, FAQ learning, translations, demand forecast, staff assistant.                                                                                                                                                                             |
| `src/lib/whatsapp/`                      | Webhook signature check, message extraction, pipeline into the bot, mapping bot output to WhatsApp messages and templates, Graph API client, simulator.                                                                                                                                                                                                                                                                |
| `src/lib/care/`                          | Complaints with SLA and escalation, consent log, privacy rights requests, parent consent, evidence storage (local disk or S3), NCH feed.                                                                                                                                                                                                                                                                               |
| `src/lib/account/`                       | My Max: session by verified mobile, profile, points/wallet/gift-card ledger, Max Pass, gift cards, referrals, waitlist, seat preferences, wallet passes, the 10-minute account jobs.                                                                                                                                                                                                                                   |
| `src/lib/admin/`                         | Staff guards (`guard.ts`), nav, analytics, ops monitor, daily report and log retention, chat routing by language, TOTP, experiments, CSV/XLSX export.                                                                                                                                                                                                                                                                  |
| `src/lib/notify/`                        | Notify outbox (`send.ts`), ticket email, Web Push, SMS backup (`sms.ts`, MSG91 or Twilio), reminder and campaign sweeps, localised copy.                                                                                                                                                                                                                                                                               |
| `src/lib/states.ts`                      | One transition map per state machine (bookings, payments, refunds, orders, shows, complaints, conversations, hand-offs and more) and `move()`, the guarded update every status change goes through. See [section 5.12](#512-state-machines).                                                                                                                                                                           |
| `src/lib/realtime/bus.ts`                | Postgres `LISTEN/NOTIFY` fan-out to Server-Sent Events.                                                                                                                                                                                                                                                                                                                                                                |
| `src/lib/voice/`                         | Server STT/TTS through Gemini, browser recording and playback. The phone line's menu lives in `src/lib/voice-call.ts`.                                                                                                                                                                                                                                                                                                 |
| `src/lib/i18n/`                          | Locales, the 33-language chat registry, script detection, per-language go-live status.                                                                                                                                                                                                                                                                                                                                 |
| `src/lib/auth.ts`, `auth-client.ts`      | Better Auth server config and browser client.                                                                                                                                                                                                                                                                                                                                                                          |
| `src/lib/staff.ts`                       | Staff roles, permission table, two-step gate, `audit()`.                                                                                                                                                                                                                                                                                                                                                               |
| `src/lib/fieldcrypt.ts`                  | AES-256-GCM field encryption and blind index for phones and emails.                                                                                                                                                                                                                                                                                                                                                    |
| `src/lib/pow.ts`, `pow-client.ts`        | Proof-of-work challenge (server) and solver (browser).                                                                                                                                                                                                                                                                                                                                                                 |
| `src/lib/http.ts`                        | Session id, client IP, `route()` wrapper, uniform error JSON, Postgres rate limiter, `logError`.                                                                                                                                                                                                                                                                                                                       |
| `src/lib/settings.ts`                    | Typed reads of the `settings` table: bot, cancellation policy, staff security, agent languages.                                                                                                                                                                                                                                                                                                                        |
| `src/lib/{demo,embed,csp}.ts`            | `DEMO_MODE` switch; the widget's allowed sites and `frame-ancestors` helper; the shared CSP string.                                                                                                                                                                                                                                                                                                                    |
| `src/lib/{money,time,layouts,motion}.ts` | Paise formatting, IST helpers, seat layout builder, motion presets.                                                                                                                                                                                                                                                                                                                                                    |
| `src/components/`                        | React components by area: `site` (including `telemetry.tsx`), `booking`, `seat-map`, `ticket`, `chat` (widget and cards), `account`, `care`, `admin`, `whatsapp-sim`, `ui`, `poster`, `motion`.                                                                                                                                                                                                                        |
| `src/messages/`                          | Message catalogues: `site`, `booking`, `account`, `care`, `common` in en/hi/gu; `chat` and `bot` in every chat language.                                                                                                                                                                                                                                                                                               |
| `src/db/`                                | `index.ts` (lazy pooled client), `schema.ts` (core tables) and `tables/*.ts` (one file per stream).                                                                                                                                                                                                                                                                                                                    |
| `drizzle/`                               | SQL migrations `0000` to `0012` and snapshots.                                                                                                                                                                                                                                                                                                                                                                         |
| `scripts/`                               | `migrate.ts`, `seed.ts` (+ `seed-data`, `seed-site`, `seed-care`, `seed-types`), `tmdb.ts`, `smoke.ts`, `films.snapshot.json`.                                                                                                                                                                                                                                                                                         |
| `public/`                                | `maxi.js` (embed loader), `embed-test.html` (stand-in partner page for the widget), `sw.js` (service worker), `manifest.webmanifest`.                                                                                                                                                                                                                                                                                  |
| `tests/`, `e2e/`                         | Vitest suites by area (booking, bot, whatsapp, care, account, admin, security, realtime, site, chat) and Playwright specs.                                                                                                                                                                                                                                                                                             |
| `docs/`                                  | Internal notes (not in the public repo).                                                                                                                                                                                                                                                                                                                                                                               |

### Scripts

| Command                          | What it does                                                                                                                                                                                                      |
| -------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm db:up`                     | Starts local Postgres 17 in Docker on port 5433.                                                                                                                                                                  |
| `pnpm db:migrate`                | `scripts/migrate.ts`: creates the database if missing, then applies `drizzle/` migrations. Uses `DATABASE_URL_UNPOOLED` when set. `--reset` drops and recreates the schema; `--test` targets `TEST_DATABASE_URL`. |
| `pnpm db:seed`                   | `scripts/seed.ts`: cities, cinemas, screens and seats, films from the TMDB snapshot, shows, prices, offers, FAQs, staff users, plus site and care demo data.                                                      |
| `pnpm db:reset`                  | Migrate with `--reset`, then seed.                                                                                                                                                                                |
| `pnpm films:sync`                | `scripts/tmdb.ts`: pulls 16 now-showing and 6 coming-soon films from TMDB, plus six re-release classics, into `films.snapshot.json`, with Hindi and Gujarati synopses where TMDB has them. Needs `TMDB_API_KEY`.  |
| `tsx scripts/smoke.ts [url]`     | Smoke test against a running deployment: locales, pages and key APIs.                                                                                                                                             |
| `pnpm db:generate` / `db:studio` | Drizzle Kit: new migration from schema changes / browse data.                                                                                                                                                     |

---

## 4. Request lifecycle

Every request except static assets passes through `src/proxy.ts` first (the matcher skips
`_next/static`, `_next/image`, fonts, media and image/video files). The proxy does six things, in this
order:

1. **CSRF.** For `POST`, `PUT`, `PATCH` and `DELETE` to `/api/*`, the `Origin` header must match the host
   (on Vercel, `x-forwarded-host`). Otherwise it answers `403 { error: { code: "CSRF" } }`. Exempt:
   `/api/webhooks`, `/api/whatsapp/webhook`, `/api/auth`, `/api/cron`, `/api/mcp`. These check their own
   signature, secret or are read-only.
2. **Proof-of-work.** For `POST` to abuse-prone endpoints (`GUARDED` in `lib/pow.ts`), each IP gets a free
   allowance per 10 minutes: 40 for `/api/holds`, 4 for OTP sends, 3 for complaints. Past it, the proxy
   answers `428` with a signed puzzle. `components/human-check.tsx` wraps `window.fetch`, solves the
   puzzle (about 65k SHA-256 tries at 16 bits) and retries once with `x-human-proof`. Each solution can be
   used once. No third-party CAPTCHA.
3. **Signed-out admin.** A request for `/admin/*` without a Better Auth session cookie gets a `307` to
   `/admin/sign-in` at the edge (the sign-in page, admin icon and manifest are exempt). This only saves a
   wasted page render; the real permission checks still run in every admin page and route.
4. **Locale routing.** A path without a locale prefix (and not in the unlocalised list `/api`, `/admin`,
   `/_next`, `/.well-known`, `/embed`, `/maxi.js`, `/embed-test.html`, `/sw.js`, `/manifest.webmanifest`)
   gets a `307` to `/<locale>/...`. The locale comes from the `ivl_lang` cookie, then `Accept-Language`,
   then `en`.
5. **Known pages only.** Under `/<locale>/`, the first path segment must be in `LOCALE_PAGES` (the list of
   top-level folders in `app/[locale]`). Anything else is served with status 404, so unknown URLs never
   return 200.
6. **Session.** Every visitor gets an anonymous `ivl_sid` cookie (32 hex chars, one year, `httpOnly`). It
   is also forwarded to the app as the `x-ivl-sid` request header so the first request already has it.
   This id owns seat holds, chats and booking OTPs. Under `/embed/` the cookie is
   `SameSite=None; Secure; Partitioned` so it works inside a third-party iframe. On document requests the
   `ivl_lang` cookie is updated to the visited locale.

**Security headers** come from `next.config.ts` `headers()`: a strict CSP (`lib/csp.ts`: scripts only
from self and Razorpay, images from self, Razorpay and TMDB, `frame-ancestors 'none'`),
`X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy`, `Permissions-Policy` (mic and location for self
only), COOP and HSTS in production. `/embed/*` drops `X-Frame-Options` and gets the same CSP with its
own `frame-ancestors`: the default is `'self'`, and the proxy replaces it with `'self'` plus the sites
saved in **Admin → Website widget** (read from the `embed` setting, cached for 15 seconds). The proxy
also lets `/embed-test.html` frame the widget.

**Rate limits** run inside route handlers, not the proxy. `rateLimit(bucket, limit, windowSec, id?)` in
`lib/http.ts` is a fixed window stored in the `rate_limits` table, so it holds across serverless
instances. Buckets are keyed by session, phone, booking code or IP (`x-real-ip`, trusted only on
Vercel). Examples: holds 60/min per session and 120/min per IP, checkout 10/min per session, chat 40/min
per session and 150/min per IP, seat map 240/min and live seat stream 60/min per IP, booking OTP 3 per
10 min per phone. Better Auth adds per-phone and per-email limits on OTP send (5 per 15 min) and verify
(10 per 15 min). On top, every code guess (booking OTP and every Better Auth code path) shares one
budget of 30 a day per mobile or email; staff password sign-in is not counted, so it can't be used to
lock staff out. The maintenance cron prunes old windows.

**Handlers** are wrapped in `route()` (public) or `adminRoute(permission, ...)` (staff). Both turn known
errors into one JSON shape: `{ error: { code, message, details? } }`. Zod errors become 422, booking
conflicts 409, auth 401/403, everything else 500 with the message logged to `error_log`. Errors in the
browser reach `error_log` too, through `/api/client-error` (see [section 5.13](#513-health-errors-and-telemetry)).

```mermaid
sequenceDiagram
  autonumber
  participant C as Browser
  participant PX as proxy.ts
  participant PW as lib/pow.ts
  participant NX as Next.js page or route
  participant H as lib/http.ts
  participant DB as Postgres

  C->>PX: POST /api/holds (cookie ivl_sid, Origin)
  PX->>PX: Unsafe method on /api and Origin != host?
  alt cross-site
    PX-->>C: 403 CSRF
  end
  PX->>PW: humanCheck(path, ip, x-human-proof)
  PW->>DB: bump rate_limits pow-count:holds:ip
  alt over free allowance and no valid proof
    PW-->>PX: challenge
    PX-->>C: 428 CHALLENGE (signed puzzle)
    C->>C: HumanCheck solves puzzle, retries with x-human-proof
  end
  PX->>PX: locale check (pages only), set or read ivl_sid
  PX->>NX: request + x-ivl-sid header
  NX->>H: route() wrapper, getSessionId(), rateLimit()
  H->>DB: upsert rate_limits window
  NX->>DB: domain work (lib/booking ...)
  NX-->>C: JSON (security headers added from next.config.ts)
```

Pages use Next 16 `cacheComponents`. Catalogue reads in `components/site/data.ts` are `"use cache"`
with `cacheLife` and `cacheTag` (`films`, `cinemas`, `offers`, `faqs`). Admin changes to the catalogue
call `catalogChanged()` which revalidates the whole site layout. Live data (seat maps, bookings) is
always read fresh.

---

## 5. Main flows

### 5.1 Browsing films and showtimes

Pages are server components. They read through cached helpers in `components/site/data.ts`, which call
`lib/catalog`. `getShowtimes()` returns live occupancy, the lowest price and "fast filling" or "sold
out" flags. Film search (`lib/catalog/search.ts`) is fuzzy across English titles, Gujarati and
Devanagari titles and aliases, with transliteration.

```mermaid
sequenceDiagram
  participant C as Browser
  participant PG as /[locale]/movies/[slug]
  participant D as components/site/data.ts
  participant CAT as lib/catalog
  participant DB as Postgres
  participant TM as image.tmdb.org

  C->>PG: GET /gu/movies/some-film
  PG->>D: film(slug), films() ("use cache", tag films)
  D->>CAT: getFilm, listFilms
  CAT->>DB: films, film_languages, film_formats
  PG->>CAT: getShowtimes(filmId, date, city) inside Suspense
  CAT->>DB: shows + booked/held counts + price rules
  PG-->>C: streamed HTML (skeleton first, then showtimes)
  C->>TM: poster and backdrop images via next/image
```

### 5.2 Seat selection and hold

The seat page (`/[locale]/book/[showId]`) renders `SeatPicker`. The client hook
`components/seat-map/use-seat-map.ts` loads the map and opens an `EventSource` on
`/api/shows/[showId]/live`.

- `getSeatMap()` first releases expired holds for the show, then returns every seat with its state
  (`available`, `held`, `booked`, `mine`), price after any running deal, and the session's own holds.
- `holdSeats()` is all-or-nothing in one transaction. The unique index `seat_holds (show_id, seat_id)`
  decides races: exactly one session wins a seat. Seats already in `booking_seats` (active rows) are
  refused. A session may hold at most `maxSeatsPerBooking` (default 10). Hold time comes from the
  `booking` setting (`HOLD_MINUTES` default 8). All of a session's holds for the show share one expiry.
  A cancelled show can't be held at all.
- After a change, the engine `publish`es `show:<id>` with seat changes, so every open seat map updates.

```mermaid
sequenceDiagram
  participant U as Customer A
  participant V as Customer B (same show)
  participant API as /api/holds
  participant BK as lib/booking/holds.ts
  participant DB as Postgres
  participant RT as realtime bus

  U->>API: GET /api/shows/:id/seats
  API->>BK: getSeatMap(showId, sessionId)
  BK->>DB: delete expired holds, read seats, holds, booking_seats
  U->>RT: EventSource /api/shows/:id/live
  V->>RT: EventSource /api/shows/:id/live
  U->>API: POST /api/holds {showId, seatIds}
  API->>API: rateLimit x4 (session, IP, hourly)
  API->>BK: holdSeats()
  BK->>DB: BEGIN, check booked seats, INSERT seat_holds ON CONFLICT (show, seat)
  alt every seat inserted
    BK->>DB: COMMIT, align expiry
    BK->>RT: NOTIFY show:id {seats held}
    RT-->>V: SSE seats changed
    API-->>U: 200 {ok, expiresAt}
  else any seat taken
    BK->>DB: ROLLBACK
    API-->>U: 409 SEAT_UNAVAILABLE {labels}
  end
```

### 5.3 Checkout and payment

Money detail (pricing rules, GST, offers, credits, split pay, pay at counter, refunds) is in
[MONEY-FLOW.md](MONEY-FLOW.md). The architecture in short:

- `POST /api/checkout/quote` prices the held seats. `POST /api/checkout` creates the booking.
- If a phone is given and `otpRequired` is on, the number must be verified in this browser session first
  (`/api/booking-otp/send` and `/verify`, codes sent on WhatsApp), unless the signed-in account already
  owns that verified number.
- `createBooking()` refuses a cancelled show (`getOpenShow()`, also used by holds and changes), expires
  any older pending booking for this session and show, inserts a `pending`
  booking with a frozen `breakdown` (the price snapshot all later maths uses), extends the holds to the
  payment grace time, reserves credits, creates a gateway order and a `payments` row.
- The gateway is Razorpay when `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET` are set. Otherwise the
  built-in **test gateway** issues `order_test_*` ids and `/[locale]/pay/test/[reference]` plus
  `/api/payments/test/complete` stand in for Checkout (allowed outside production, or with
  `ALLOW_TEST_GATEWAY=1`). Any Razorpay key turns the test gateway off, so a half-set key pair closes
  online payments instead of falling back to demo money.
- Confirmation can arrive three ways: the browser handler (`/api/payments/verify`, HMAC checked), the
  Razorpay webhook (`/api/webhooks/razorpay`, signature checked, de-duplicated by event id in
  `webhook_events`), or a payment-link redirect (`/api/payments/link-callback`, used by WhatsApp). All
  three call `fulfilPayment()`, which is idempotent. The browser handler first asks Razorpay whether the
  payment is really **captured** (`paymentCaptured()`); a payment that is only authorised gets
  `processing`, and the ticket waits for the webhook. If the webhook handler fails, it deletes its
  `webhook_events` row so Razorpay's retry runs instead of being skipped as a duplicate.

```mermaid
sequenceDiagram
  participant C as Browser
  participant CO as /api/checkout
  participant CK as lib/booking/checkout.ts
  participant GW as gateway.ts
  participant RZ as Razorpay or test gateway
  participant VF as /api/payments/verify
  participant WH as /api/webhooks/razorpay
  participant FF as fulfilPayment()
  participant DB as Postgres

  C->>CO: POST {showId, contact, fnb, offerCode, payMode}
  CO->>CO: rate limits, OTP check for the phone
  CO->>CK: createBooking()
  CK->>DB: booking (pending, breakdown frozen), extend holds
  CK->>GW: createOrder(amount)
  GW->>RZ: order
  CK->>DB: payments row (status created)
  CO-->>C: {bookingId, orderId, keyId, accessToken}
  C->>RZ: pay in Razorpay Checkout
  RZ-->>C: order_id, payment_id, signature
  C->>VF: POST signature
  VF->>GW: paymentCaptured(paymentId)
  GW->>RZ: payments.fetch
  alt only authorised
    VF-->>C: {status processing}
  else captured
    VF->>FF: fulfilPayment(orderId)
  end
  RZ->>WH: payment.captured (backstop)
  WH->>DB: insert webhook_events (dedupe)
  WH->>FF: fulfilPayment(orderId)
  opt handler throws
    WH->>DB: delete webhook_events row so the retry runs
  end
  FF->>DB: lock payment FOR UPDATE, first caller wins
  FF-->>C: {status fulfilled, accessToken}
```

### 5.4 Ticket issue, QR and check-in

Inside `fulfilPayment()` (one transaction): the payment and booking rows are locked, and the show row
is read `FOR SHARE` so a show cancel can't slip in between. If the payment is already captured it
returns early; a capture with a **different** payment id on that order is a second payment, recorded in
`stray_captures` and refunded automatically. Otherwise it deletes the session's holds, checks nobody
else now holds or owns the seats, inserts `booking_seats` (the partial unique index on `(show_id,
seat_id) WHERE released_at IS NULL` makes double-selling impossible), and sets the booking to `paid`.
The booking becomes `failed` and the money is refunded in full instead when the seats were lost while
the customer paid, the show was cancelled, the booking was already closed, or an expired booking's
credits (gift card, points, wallet) had already been given back. Tickets are only ever issued for a
captured payment.

After commit it publishes `show:<id>` (seats now `booked`) and runs `afterBookingPaid()` (fire and
forget, each failed part logged to `error_log`): ticket email via Resend with the QR inline, ticket on
WhatsApp (template outside the 24-hour window), confirmation extras, and Max Club points.

Tickets and links are signed with `TICKET_SIGNING_SECRET` (`lib/booking/tickets.ts`):

| Token        | Shape                                | Used for                                                          |
| ------------ | ------------------------------------ | ----------------------------------------------------------------- |
| QR payload   | `IVL1.<bookingId>.<code>.<hmac>`     | Door check-in                                                     |
| Access token | `<bookingId>.<exp>.<hmac>`, 30 days  | Guest manage link (`?t=`), full control                           |
| View token   | `<bookingId>.<exp>.v<hmac>`, 30 days | Read-only shared ticket link (no payment, order or GSTIN details) |

`canAccessBooking()` allows the browser session that booked, a valid access token, the signed-in
owner, or a signed-in user whose verified phone matches. Guests can also look up a booking with code
**and** phone or email (`/api/bookings/lookup`, throttled per code and per contact). Ticket extras:
PDF (`jspdf`), `.ics` calendar file, Google/Apple wallet pass (when keys are configured), share card.

```mermaid
sequenceDiagram
  participant FF as fulfilPayment()
  participant N as lib/notify afterBookingPaid
  participant RS as Resend
  participant WA as WhatsApp Cloud API
  participant G as Guest phone
  participant SC as Staff scanner /admin/check-in
  participant CI as /api/admin/check-in
  participant DB as Postgres

  FF->>N: afterBookingPaid(bookingId)
  N->>RS: e-ticket email with signed QR
  N->>WA: ticket template or free-form message
  N->>DB: earn points, analytics ticket_sent
  G->>SC: shows QR at the door
  SC->>CI: POST {code: IVL1...}
  CI->>CI: adminRoute("checkin"), verifyTicket HMAC
  CI->>DB: load booking + show
  CI->>CI: same cinema? paid? doors open (3h before) and show not ended?
  CI->>DB: UPDATE status checked_in WHERE status = paid
  CI->>DB: audit_log booking.checkin
  CI-->>SC: admitted / already / refused
```

### 5.5 Maxi chat turn

The widget (`components/chat/*`) posts to `POST /api/chat`. The handler streams NDJSON
`ChatStreamEvent` lines: `meta` (always first), `thinking`, `token`, `card`, `quick_replies`, `done`,
`error`. Web and WhatsApp share one function, `runTurn()` in `lib/bot/engine.ts`.

**Order of decisions in one turn** (first match wins):

1. Conversation is with a human (`waiting_human` or `human`): store the message, notify the inbox, no
   bot reply.
2. A button or `/command` action (`flow.ts action()`): run it directly.
3. "Start over", a 6-digit OTP during the OTP step, a prompt-injection pattern (refused), a callback
   phone number.
4. Care intents (complaint, track, privacy), refund disputes and "talk to a person" go to care or
   hand-off. Two upset messages in a row also hand off.
5. Yes or no to a pending confirmation (pay or cancel). Only a user "yes" ever starts a payment or a
   cancellation; the model can only prepare it. A prompt older than the previous turn, or one left over
   from before a staff hand-off or a reopened chat, is dropped, so a late "ok" can't cancel a booking.
6. Exact FAQ match: the vetted answer.
7. Otherwise **AI mode** if allowed, else **guided mode**.

**AI mode vs guided mode.** AI mode runs when `GEMINI_API_KEY` is set, the conversation has used less
than the bot `tokenBudget` (default 60,000), and the daily budgets in `lib/ai/budget.ts` hold (2M tokens
site-wide, 150k per session per day, stored in `rate_limits`). Voice transcription and speech, the
quality judge and brain drafts also count toward the site-wide figure (`recordAiUsage()`), and the
monitor alerts on-call staff once a day when the cap is reached. The admin **kill switch**
(`aiEnabled: false` in the `bot` setting) sets the token budget to 0, which keeps every turn in guided
mode; the brain jobs and staff assistant check it through `activeLLM()`. Guided mode is a rule-based
state machine (`flow.ts`, `parse.ts`) that reads dates, times, counts, money, phone numbers and booking
codes in English, Hindi, Gujarati and their romanised forms, and moves the booking forward with buttons.
`lexicon.ts` adds word lists for the other Indian languages (Marathi, Tamil, Telugu, Kannada, Malayalam,
Bengali, Punjabi, Odia, Urdu and Assamese, plus shorter lists for Nepali, Konkani, Maithili, Dogri,
Kashmiri and Sanskrit), in native script and romanised (Tanglish, Banglish and so on): days, times,
counts, number words and the main intents, with every Indic digit set. Bodo, Manipuri, Santali and Sindhi
fall back to digits, English and Hindi words.
If Gemini fails mid-turn (`LLMUnavailableError`), the turn falls back to guided mode and says so once.

**LLM interface.** `lib/ai/gemini.ts` defines a small `LLM` interface (`generate({ system, messages,
tools })` returning text, function calls and token usage). `GeminiLLM` implements it with
`@google/genai` streaming, model `GEMINI_MODEL` (default `gemini-flash-latest`), 20-second timeout.
Tests inject a fake with `setLLMForTesting()`. Personal data is masked before anything is sent:
`maskPII()` swaps phones and emails for numbered tokens (put back in tool arguments and replies) and
removes card, Aadhaar, PAN and UPI ids for good.

**Tools** (`lib/bot/tools.ts`, each with a Zod schema; errors come back as data, never exceptions):
`list_cities`, `list_cinemas`, `get_cinema_details`, `search_movies`, `get_movie_details`,
`get_showtimes`, `get_seat_map`, `suggest_best_seats`, `hold_seats`, `release_seats`, `list_offers`,
`apply_offer`, `add_food`, `create_payment` (prepares only, asks the user to confirm),
`check_payment_status`, `get_booking`, `resend_ticket`, `quote_cancellation`, `cancel_booking`,
`request_human_handoff`, `raise_complaint`, `track_complaint`, `privacy_choices`, `help_me_choose`,
`plan_my_evening`, `personal_offers`, `get_faq`. Booking tools only touch bookings the user has proved
they own (looked up with code and phone, made in this chat, or the WhatsApp sender's own).

**Guardrails** (`lib/ai/guard.ts`, `grounding.ts`):

| Guardrail         | What it does                                                                                                                                                                          |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Tool limits       | At most 10 tool calls and 5 model rounds per turn; per-tool caps (for example `create_payment` 1, `hold_seats` 2, `cancel_booking` 1).                                                |
| Grounding         | Every time and rupee amount in the reply must appear in tool data, cards or the user's words. Unsupported sentences are dropped; if nothing useful is left, a safe fallback is shown. |
| Prompt leak       | A canary marker sits in the system prompt. A reply that repeats it, or any 8-word run of the instructions, is replaced.                                                               |
| Output sanitising | Plain text only: markup, foreign links and anything shaped like card or OTP data are removed.                                                                                         |
| Injection check   | Known injection patterns in user text are refused before the model runs.                                                                                                              |
| Confirmation      | Payment and cancellation need the user's explicit yes.                                                                                                                                |
| Budgets           | Per-conversation, per-session-per-day and site-wide daily token caps.                                                                                                                 |
| Unsure            | If the model or flow is unsure twice in a row, the chat is handed to a person.                                                                                                        |

Long chats keep the last 12 messages and fold older ones into a masked summary after 24 messages.

```mermaid
sequenceDiagram
  participant W as Chat widget
  participant API as POST /api/chat
  participant EN as bot/engine.ts runTurn
  participant FL as bot/flow.ts (guided)
  participant LL as bot/llm.ts llmTurn
  participant G as Gemini
  participant TL as bot/tools.ts
  participant BK as lib/booking
  participant DB as Postgres

  W->>API: {message, conversationId, lang, page}
  API->>API: rateLimit chat (session, IP)
  API->>EN: runTurn (async generator)
  EN-->>W: meta {conversationId, lang, status}
  EN->>DB: find or create conversation, store user message
  EN->>EN: detect language, mood, intent hint
  alt with a human
    EN->>DB: NOTIFY conv:id and inbox
  else button action, FAQ, care, confirm
    EN->>FL: action() / exactFaq() / careTurn()
  else AI allowed (key, not killed, within budget)
    EN->>LL: llmTurn(history, summary)
    loop up to 5 rounds
      LL->>G: system + masked messages + tool declarations
      G-->>LL: text and function calls
      LL->>TL: callTool (limits checked)
      TL->>BK: real data (showtimes, holds, prices)
    end
    LL->>LL: sanitise, prompt-leak check, grounding check
  else no AI
    EN->>FL: guided(text)
  end
  EN-->>W: token, card events
  EN->>DB: store assistant message, tool calls, tokens (status left as staff set it)
  EN-->>W: quick_replies, done {fallback, unsure, source}
```

Other chat endpoints: `GET /api/chat/[id]` (history), `/live` (SSE for staff messages and status),
`/handoff`, `/feedback` (thumbs up or down), `/reset`, `/transcript` (email or WhatsApp copy),
`/api/chat/config` (greeting, voice, AI on or off), `/api/chat/faqs`, and "watch together" polls and
shared plans (`/api/chat/polls`, `/api/chat/plans`). Voice uses `/api/voice/transcribe` (Gemini STT,
with browser Web Speech as a live backup) and `/api/voice/speak` (Gemini TTS, `GEMINI_TTS_MODEL`,
returned as WAV and cached in memory).

### 5.6 WhatsApp inbound to reply

`POST /api/whatsapp/webhook` verifies Meta's `X-Hub-Signature-256` HMAC over the raw body with
`WHATSAPP_APP_SECRET`, answers `200` immediately, and runs the pipeline in `after()` so Meta never
times out. `GET` handles Meta's subscription handshake with `WHATSAPP_VERIFY_TOKEN`.

```mermaid
sequenceDiagram
  participant M as Meta WhatsApp Cloud API
  participant WH as /api/whatsapp/webhook
  participant PL as whatsapp/pipeline.ts
  participant AC as whatsapp/account.ts
  participant VO as voice/server.ts
  participant EN as bot/engine.ts
  participant PY as whatsapp/payloads.ts
  participant OUT as whatsapp/outbound.ts
  participant DB as Postgres

  M->>WH: POST messages (signed)
  WH->>WH: verifySignature(raw, x-hub-signature-256)
  WH-->>M: 200 OK at once
  WH->>PL: after() processWebhook(body)
  loop each message, in order
    PL->>DB: webhook_events wa:messageId (skip duplicates)
    PL->>DB: upsert conversation by (whatsapp, sender), open 24h window
    PL->>M: mark as read
    PL->>AC: ratings, balances, waitlist, resume links?
    alt account reply
      AC-->>OUT: messages
    else voice note
      PL->>M: download media
      PL->>VO: transcribeAudio (Gemini)
    end
    PL->>EN: runTurn(channel whatsapp, waPhone)
    EN-->>PL: collected stream events
    PL->>PY: toWhatsApp(events): text, buttons, lists, CTA, images
    PL->>OUT: deliver(phone, messages)
    OUT->>M: Graph API send (or capture if simulated)
  end
```

Notes:

- WhatsApp has no seat taps, so the bot offers best-available seats. Buttons carry encoded actions
  (`encodeAction`), decoded back into the same `action` the web widget sends.
- Payment on WhatsApp uses a Razorpay payment link instead of Checkout.
- The sender's WhatsApp number counts as a verified mobile for booking.
- Outside Meta's 24-hour window only approved templates may be sent (`TEMPLATE_NAMES` in `payloads.ts`;
  see `src/lib/whatsapp/TEMPLATES.md`).
- The **WhatsApp simulator** (`/admin/whatsapp`, `/api/whatsapp/simulate`) pushes fake inbound
  messages through the real pipeline for numbers `+91 90000 xxxxx`. Replies are stored in
  `webhook_events` (source `wa-sim`), never sent.
- Instagram (`/api/webhooks/instagram`) and Google RCS (`/api/webhooks/rcs`) are skeletons that run the
  same engine and record replies until those channels are approved.

### 5.7 Hand-off to the staff inbox (realtime)

Realtime is Postgres `LISTEN/NOTIFY` relayed as Server-Sent Events (`lib/realtime/bus.ts`). Each server
instance that has open SSE streams keeps one direct connection `LISTEN`ing on the `interval_rt`
channel (it uses `DATABASE_URL_UNPOOLED` because Neon's pooler can't hold `LISTEN`) and re-emits events
locally. Channels: `show:<id>` (seats), `conv:<id>` (one chat), `inbox` (staff queue). Payloads over
about 8 KB stay on the publishing instance. SSE routes have `maxDuration` 300 s and the browser
reconnects on its own.

A hand-off starts when the customer asks for a person, sounds upset twice, raises a refund dispute,
the bot is unsure twice, or the model calls `request_human_handoff`. Inside working hours (bot
setting, default 09:00 to 23:00) the chat goes to `waiting_human`. Out of hours it records a
**callback** with a phone number instead. Waiting chats are routed first to agents who speak the
chat's language (`agent_languages` setting) and to everyone after 120 seconds
(`lib/admin/routing.ts`).

```mermaid
sequenceDiagram
  participant CU as Customer widget
  participant EN as bot engine
  participant HO as bot/handoff.ts
  participant DB as Postgres
  participant BUS as realtime bus
  participant IN as Staff /admin/inbox
  participant API as /api/admin/inbox/[id]
  participant WA as WhatsApp (if that channel)

  CU->>EN: "I want to talk to a person"
  EN->>HO: requestHandoff(reason, trigger)
  HO->>HO: handoff enabled? within working hours?
  alt in hours
    HO->>DB: handoffs (waiting), conversation waiting_human
    HO->>BUS: NOTIFY conv:id status, NOTIFY inbox new
    BUS-->>IN: SSE /api/admin/inbox/stream
    BUS-->>CU: SSE /api/chat/:id/live status
  else out of hours
    HO->>DB: handoffs (callback, phone)
  end
  IN->>API: POST {action: accept}
  API->>HO: acceptHandoff (conversation human)
  HO->>BUS: conv:id "Priya from Box Office joined"
  HO->>WA: same notice for WhatsApp chats
  IN->>API: POST {action: reply, text}
  API->>DB: message role staff, audit_log handoff.reply
  API->>BUS: conv:id message
  BUS-->>CU: staff message appears
  IN->>API: POST {action: return} or {action: close}
```

Accepting is a guarded move (`waiting` or `callback` to `active`), so when two agents press accept at
once, the second gets `409` "Someone else is already helping this customer". The end of a bot turn never
writes the conversation status, so it can't undo a staff takeover. Returning a chat to the bot clears
any pending pay or cancel prompt.

The inbox side panel can call `assistFor()` (`lib/ai/assist.ts`) for a chat summary and suggested
replies. Canned replies are edited in `/admin/canned`.

### 5.8 Complaints and care

Complaints come from the web form (`POST /api/complaints`, multipart with up to 3 photos), the chat
tools `raise_complaint` and `track_complaint`, WhatsApp, the National Consumer Helpline feed
(`/api/webhooks/nch`, signed with `NCH_WEBHOOK_SECRET`) and safety reports (which may be anonymous).

- Photos are checked by their bytes (JPEG, PNG, WebP only), stripped of EXIF and other metadata, and
  stored on local disk (`CARE_STORAGE_DIR`) or S3 (`S3_*` env vars) through a hand-written SigV4 client.
- Contact details are encrypted (`phone_enc`, `email_enc`) with a blind-index hash for lookups.
- Each complaint gets a reference like `MC-2612-K7Q3PA`, a team (`routeFor`: finance for payment and
  refund, food team, privacy officer, senior management for safety, else cinema manager) and SLA
  deadlines (`slaFor`).

| Deadline    | Target (internal)                                            | Legal limit |
| ----------- | ------------------------------------------------------------ | ----------- |
| Acknowledge | 1 hour (safety: at once)                                     | 48 hours    |
| Resolve     | 24 h for payment and refund, 48 h for others, safety at once | 1 month     |

The rules follow the Consumer Protection (E-Commerce) Rules 2020 (`lib/care/rules.ts`). The **care
cron** runs `runEscalation()` every 15 minutes: levels go 0 cinema manager, 1 regional head, 2
grievance officer, as deadlines get close (safety starts at level 2, a reopened complaint at least at
1). Each escalation adds a `complaint_events` row and emails the next level. Staff acknowledge, reply
(translated to the customer's language when the AI is on), add notes and propose a resolution
(refund, rebooking, coupon, apology); a manager approves it and refunds or coupons are carried out
then. A refund is a **goodwill refund**: a `booking_changes` row of kind `goodwill`, capped at what is
left to refund, that leaves the booking and its seats as they are. The approval is claimed with a
conditional update, so a double click can't pay twice, and it is undone if the refund fails. Customers
track a complaint at `/[locale]/track` with a signed link or their phone or email, and can say whether
it was resolved; a reopened complaint drops its old resolution so a new one can be proposed.

```mermaid
sequenceDiagram
  participant C as Customer
  participant API as POST /api/complaints
  participant CP as care/complaints.ts
  participant ST as care/storage.ts
  participant DB as Postgres
  participant CR as /api/cron/care (every 15 min)
  participant STF as Staff /admin/complaints

  C->>API: form + photos (proof-of-work after 3 per 10 min)
  API->>ST: sniff type, strip metadata, store
  API->>CP: createComplaint()
  CP->>DB: complaints (encrypted contact, team, SLA times), complaint_events
  CP-->>C: reference + tracking link (WhatsApp and email)
  CR->>CP: runEscalation()
  CP->>DB: raise level when a deadline nears, add event
  CP->>STF: email regional head or grievance officer
  STF->>CP: acknowledge, reply, propose resolution
  STF->>CP: manager approves (goodwill refund or coupon runs)
  C->>CP: feedback resolved or not (reopen raises level)
```

Privacy (DPDP-style) lives in the same area: `consent_records` (append-only log of choices per
purpose: booking, whatsapp, marketing, personalisation, analytics, saved_details), parent consent for
minors with a parent OTP, `rights_requests` (access, correct, delete, nominate, grievance, due in 90
days), `/[locale]/my-data` with a downloadable copy, and a privacy desk in admin.

### 5.9 My Max account login (OTP)

My Max has no passwords. Its identity is a **verified mobile number in this browser**:

- `components/account/sign-in.tsx` calls `/api/booking-otp/send` then `/api/booking-otp/verify`. The
  same OTP verifies a phone at checkout, so one sign-in covers both.
- Codes are 6 digits, sent on WhatsApp (authentication template), valid 5 minutes, 5 attempts, stored
  only as an HMAC, and every mobile has a budget of 30 guesses a day across all its codes. A
  verification lasts 30 days for that `ivl_sid`. In development with no WhatsApp, the code is printed
  (masked number) and echoed to the page; with `DEMO_MODE=1` it is echoed to the page on a deploy too.
- `lib/account/session.ts currentPhone()` returns the OTP-verified number for the session, or a Better
  Auth phone sign-in with a verified number. `DELETE /api/me/session` forgets the verifications.
- The profile (`customer_profiles`) is keyed by a blind index of the phone, with the phone and email
  encrypted.

```mermaid
sequenceDiagram
  participant C as Browser (ivl_sid)
  participant S as /api/booking-otp/send
  participant V as /api/booking-otp/verify
  participant OTP as booking/otp.ts
  participant WA as WhatsApp template
  participant DB as Postgres
  participant ME as /api/me/*

  C->>S: {phone}
  S->>S: proof-of-work after 4 per IP, 3 per phone per 10 min
  S->>OTP: sendBookingOtp(phone, sid)
  OTP->>DB: booking_otps (code HMAC, expires 5 min)
  OTP->>WA: send code
  C->>V: {phone, code}
  V->>V: 10 per 15 min and 30 per day per phone
  V->>OTP: verifyBookingOtp (5 attempts)
  OTP->>DB: verified_at = now
  C->>ME: GET /api/me/balances, /bookings/mine ...
  ME->>DB: phoneForSession(sid), profile by blind index
```

What My Max offers (all in `lib/account`): bookings and "same seats as last time", Max Club points,
wallet and gift-card balances (one `account_ledger` where balances are sums and each movement has a
unique key), gift cards and the Max Pass (paid through the normal gateway as `account_orders`),
referrals, waitlist for sold-out shows, followed stars, film diary, Web Push, Google and Apple wallet
passes, and WhatsApp resume links.

### 5.10 Admin and staff auth and roles

Staff are Better Auth users with a row in `staff`. Sign-in is **email and password only**
(`/admin/sign-in`, `authClient.signIn.email`); sign-up is disabled, minimum password length 10. An
emailed or phone customer OTP can never open the admin: the auth hook rejects email-OTP and phone-code
sign-in for staff, and a staff session can't attach a phone number. Every staff password sign-in,
good or bad, is written to `audit_log` with the caller's IP.

Then a **two-step code** (TOTP, `lib/admin/totp.ts`): the secret is encrypted with the field key in
`staff_two_step`, and a session that passed is recorded in `staff_two_step_sessions`. When
`requireTwoStep` is on (default in production unless `DEMO_MODE=1`, editable in `/admin/security`), staff without TOTP are
sent to enrol. A session that still owes the code cannot change account or session settings through
Better Auth either.

```mermaid
sequenceDiagram
  participant SB as Staff browser
  participant AU as /api/auth (Better Auth)
  participant TS as /admin/two-step (server action)
  participant GU as lib/admin/guard.ts
  participant ST as lib/staff.ts
  participant DB as Postgres

  SB->>AU: sign-in/email {email, password}
  AU->>AU: rate limit 5/min, per-email limit
  AU->>DB: session row, cookie, audit_log sign_in with IP
  SB->>GU: GET /admin
  GU->>ST: getStaffGate()
  ST->>DB: staff + staff_two_step + staff_two_step_sessions
  alt step verify or enrol
    GU-->>SB: redirect /admin/two-step
    SB->>TS: submitCode(TOTP)
    TS->>DB: staff_two_step_sessions(session id)
  end
  GU-->>SB: panel, nav filtered by role
  SB->>GU: server action or adminRoute(permission)
  GU->>ST: requireStaff(permission), scopeCinema
  ST->>DB: audit_log on every change
```

Roles and permissions (`PERMISSIONS` in `lib/staff.ts`; every admin page, route and action checks
one):

| Permission                                                                                                                      | super_admin | manager | box_office | analyst |
| ------------------------------------------------------------------------------------------------------------------------------- | :---------: | :-----: | :--------: | :-----: |
| `analytics.read`                                                                                                                |     yes     |   yes   |            |   yes   |
| `bookings.read`                                                                                                                 |     yes     |   yes   |    yes     |   yes   |
| `bookings.manage`                                                                                                               |     yes     |   yes   |    yes     |         |
| `bookings.refund_override`                                                                                                      |     yes     |   yes   |            |         |
| `checkin`, `inbox`                                                                                                              |     yes     |   yes   |    yes     |         |
| `catalog.write`, `shows.write`, `offers.write`                                                                                  |     yes     |   yes   |            |         |
| `ops.read`                                                                                                                      |     yes     |   yes   |            |         |
| `conversations.read`                                                                                                            |     yes     |   yes   |            |   yes   |
| `pricing.write`, `policy.write`, `bot.write`, `staff.write`, `audit.read`, `security.write`, `brand.write`, `experiments.write` |     yes     |         |            |         |

Managers and box office are also scoped to their own cinema (`scopeCinema`, `assertCinemaScope`), and
safety complaints are visible to senior management only.

### 5.11 Crons

All cron routes require `Authorization: Bearer $CRON_SECRET` (compared in constant time). Without a
secret they only run outside production. Each job runs from exactly one place, so the set-up works on
Vercel's Hobby plan, which only allows daily crons: the two daily jobs are in `vercel.json`, and the
frequent ones are called by `.github/workflows/cron.yml` (GitHub Actions, using the repository secrets
`APP_URL` and `CRON_SECRET`; it can also be run by hand). Times are UTC; IST is UTC+5:30. GitHub may
start a scheduled run a few minutes late; seat holds also expire whenever a seat map is read.

| Route                    | Schedule              | Runs from      | What it does                                                                                                                                                                                                                                                                                                                                                                     |
| ------------------------ | --------------------- | -------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/api/cron/maintenance`  | every 5 min           | GitHub Actions | Releases expired seat holds (and broadcasts freed seats), expires stale pending bookings, prunes rate-limit windows older than a day, and runs `bookingSweep()`: full refunds for paid bookings still left on cancelled shows, refunds or voids of split-payment shares, and `retryRefunds()` (failed or stuck refunds, change refunds and stray captures, three tries each).    |
| `/api/cron/monitor`      | every 5 min           | GitHub Actions | Anomaly alerts to on-call contacts, each with a cooldown: server errors, failed payments, complaints over thresholds, refunds still failed after the retries, and the site-wide AI token cap (once per budget day). Also A/B test conversions.                                                                                                                                   |
| `/api/cron/account`      | every 10 min          | GitHub Actions | Account jobs in order: ledger settle, show reminders, refund notices, waitlist, unfinished-booking recovery, post-show ratings, followed stars, site alerts, win-back, monthly diary, birthdays, Max Pass expiry, referrals. Each message goes through the `notifications` outbox, keyed so it is sent at most once.                                                             |
| `/api/cron/care`         | every 15 min          | GitHub Actions | Complaint escalation by SLA (`runEscalation`).                                                                                                                                                                                                                                                                                                                                   |
| `/api/cron/daily-report` | 03:00 UTC (08:30 IST) | `vercel.json`  | Yesterday's summary to every manager on the report list, then log retention (`pruneOldRows()`): `error_log` after 90 days, `notifications` after 180, `analytics_events` after 400.                                                                                                                                                                                              |
| `/api/cron/brain`        | 03:30 UTC (09:00 IST) | `vercel.json`  | Scores yesterday's chats, learns FAQ drafts from unanswered questions, drafts Hindi and Gujarati translations and film copy, suggests coupons for shows forecast to be half empty, saves the 7-day demand forecast; on Mondays the weekly complaint report. Every step has a rules path, so it also runs with the AI off. Drafts wait in `brain_drafts` for a person to approve. |

On Vercel Pro the four frequent jobs can move into `vercel.json`; their schedules then come out of
`cron.yml` so nothing runs twice.

### 5.12 State machines

Every status column that matters is a small state machine in `src/lib/states.ts`: a map from each
state to the states it may move to. `move()` is the one way to change one. It runs
`UPDATE … SET status = <to> WHERE <row> AND status IN (<states allowed to reach to>) RETURNING *`, so an
illegal move or a race lost to another writer simply returns no row, and the caller stops. Two clicks,
a webhook and a cron arriving together can't push a row through the same step twice.

| Machine         | Column                          | States and moves                                                                                                                            |
| --------------- | ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `BOOKING`       | `bookings.status`               | pending → paid, expired, failed; expired → paid, failed; paid → checked_in, cancelled; checked_in → cancelled; cancelled, failed → refunded |
| `PAYMENT`       | `payments.status`               | created → captured, failed; failed → captured (a later attempt can still succeed)                                                           |
| `REFUND`        | `refunds.status`                | requested → processing, processed, failed; processing → processed, failed; failed → processing (retry), processed                           |
| `CHANGE_REFUND` | `booking_changes.refund_status` | none → processing → processed or failed; failed → processing (retry)                                                                        |
| `STRAY`         | `stray_captures.status`         | processing → processed or failed; failed → processing (retry)                                                                               |
| `ORDER`         | `booking_orders.status`         | created, failed → paid, failed, void; void → paid; paid → refunded                                                                          |
| `ACCOUNT_ORDER` | `account_orders.status`         | created, failed → paid, failed                                                                                                              |
| `SHOW`          | `shows.status`                  | scheduled → cancelled, and never back                                                                                                       |
| `COMPLAINT`     | `complaints.status`             | open → acknowledged, resolved; acknowledged, reopened → resolved; resolved → closed, reopened                                               |
| `CONVERSATION`  | `conversations.status`          | bot → waiting_human, human, closed; waiting_human → human, bot, closed; human → bot, closed; closed → bot, waiting_human                    |
| `HANDOFF`       | `handoffs.status`               | waiting → active, callback, returned, closed; callback → active, closed; active → returned, closed                                          |

`booking_orders`, `booking_changes` and `stray_captures` also have database `CHECK` constraints on
their status columns (migration `0012`).

A show is cancelled in one place, `cancelShowAndRefund()` (`lib/booking/orders.ts`), used by the admin
**Cancel show** action and the POS webhook alike: the show moves `scheduled → cancelled`, its holds are
deleted, pending bookings expire, and every paid booking is cancelled and refunded in full at once. The
POS can't un-cancel a show. `bookingSweep()` repeats the refund step as a backstop.

### 5.13 Health, errors and telemetry

- **`GET /api/health`** runs `select 1` and answers `200 {ok: true, db: "up"}` or `503`, never cached.
  It is meant for an outside uptime monitor and gives no other details.
- **Server errors** go through `logError()` into `error_log`: unhandled request errors
  (`instrumentation.ts`), unknown errors in routes and admin actions, and failures in the bot turn,
  WhatsApp send and turn, each notification channel, the post-payment fan-out, voice and every brain
  cron step.
- **Browser errors**: `app/global-error.tsx`, `[locale]/error.tsx` and a window `error` and
  `unhandledrejection` listener post to `/api/client-error` (10 an hour per session, 300 an hour for the
  whole site), which logs them with source `client`.
- **Funnel events**: `components/site/telemetry.tsx` sends `visit`, `showtime_view`, `seat_map_view`
  and `checkout_start` to `/api/track`; the chat sends `chat_open`, `chat_hello`, `chat_end` and
  `chat_voice`. On Vercel deploys, Vercel Analytics and Speed Insights add page views and Core Web Vitals.
- **AI usage** outside chat turns (speech, the quality judge, drafts) is stored as `ai_usage` analytics
  events and included in the dashboard's AI cost.
- **Retention**: the daily-report cron prunes `error_log` (90 days), `notifications` (180) and
  `analytics_events` (400).

---

## 6. Data model

72 tables. Core tables are in `src/db/schema.ts`; each feature stream adds its own file in
`src/db/tables/`. Money is integer paise, times are `timestamptz` in UTC.

```mermaid
erDiagram
  cities ||--o{ cinemas : has
  cinemas ||--o{ screens : has
  screens ||--o{ seats : has
  films ||--o{ shows : "shown in"
  screens ||--o{ shows : hosts
  shows ||--o{ seat_holds : "held seats"
  seats ||--o{ seat_holds : ""
  shows ||--o{ bookings : ""
  user |o--o{ bookings : "optional owner"
  bookings ||--|{ booking_seats : ""
  seats ||--o{ booking_seats : ""
  bookings ||--o{ payments : ""
  bookings |o--o| refunds : ""
  payments ||--o{ refunds : ""
  bookings ||--o{ booking_orders : "changes, snacks, shares"
  bookings ||--o{ booking_changes : "partial cancels, changes, goodwill"
  offers ||--o{ offer_redemptions : ""
  bookings ||--o{ offer_redemptions : ""
  user ||--o| staff : "is staff"
  user ||--o{ session : ""
  conversations ||--o{ messages : ""
  conversations ||--o{ handoffs : ""
  conversations ||--o{ chat_feedback : ""
  complaints ||--o{ complaint_events : ""
  bookings |o--o{ complaints : "about"
  customer_profiles ||--o{ account_ledger : "by phone_key"

  shows {
    uuid id
    uuid film_id
    uuid screen_id
    timestamptz starts_at
    text language
    film_format format
  }
  seat_holds {
    uuid show_id "unique with seat_id"
    uuid seat_id
    text session_id
    timestamptz expires_at
  }
  bookings {
    uuid id
    text code "IV7K3QPA"
    booking_status status
    channel channel
    jsonb breakdown "frozen price"
    int total_paise
  }
  booking_seats {
    uuid show_id "unique with seat_id while not released"
    uuid seat_id
    timestamptz released_at
  }
  payments {
    text provider "razorpay, test, counter"
    text provider_order_id
    payment_status status
  }
  conversations {
    channel channel
    conversation_status status
    jsonb context
    int tokens_used
  }
  complaints {
    text ref "MC-2612-XXXXXX"
    text status
    smallint level
    timestamptz ack_due_at
    timestamptz resolve_due_at
  }
  stray_captures {
    text provider_payment_id "unique"
    text provider_order_id
    text source "booking, order, account_order"
    text status "processing, processed, failed"
    smallint attempts
  }
```

Key integrity rules enforced by the database:

- `seat_holds (show_id, seat_id)` is unique: one holder per seat.
- `booking_seats (show_id, seat_id) WHERE released_at IS NULL` is unique: one active booking per seat.
  Cancelling sets `released_at` and keeps history.
- `refunds.booking_id` is unique, `payments.provider_order_id` is unique, `webhook_events.id` is the
  provider event id (de-duplication).
- `stray_captures.provider_payment_id` is unique, so a second payment is refunded at most once.
- `CHECK` constraints keep `booking_orders.status`, `booking_changes.refund_status` and
  `stray_captures.status` to their known values, and `booking_changes.refund_paise` at zero or more
  (migration `0012`). Every status change also goes through `move()` (section 5.12).
- `consent_records` has a trigger that refuses `UPDATE` and `DELETE` (migration `0009`).

### Every table

| Table                     | Purpose                                                                                    | File                |
| ------------------------- | ------------------------------------------------------------------------------------------ | ------------------- |
| `user`                    | Better Auth user; customers and staff share it                                             | `schema.ts`         |
| `session`                 | Better Auth sessions                                                                       | `schema.ts`         |
| `account`                 | Better Auth credentials (staff password hash)                                              | `schema.ts`         |
| `verification`            | Better Auth OTP and verification values                                                    | `schema.ts`         |
| `staff`                   | Staff role, display name, home cinema, active flag                                         | `schema.ts`         |
| `cities`                  | Cities with names in en/hi/gu and coordinates                                              | `schema.ts`         |
| `cinemas`                 | Cinema details, amenities, accessibility, hours                                            | `schema.ts`         |
| `screens`                 | Screens with formats and seat layout JSON                                                  | `schema.ts`         |
| `seats`                   | One row per seat (row, number, category, x/y, pair, blocked)                               | `schema.ts`         |
| `films`                   | Film metadata, local titles, aliases, palette, poster                                      | `schema.ts`         |
| `film_languages`          | Languages (dubbed, subtitles) per film                                                     | `schema.ts`         |
| `film_formats`            | Formats per film (2D, 3D, Vistara, Rumble, laser)                                          | `schema.ts`         |
| `notify_requests`         | "Notify me" contacts per film                                                              | `schema.ts`         |
| `shows`                   | A film on a screen at a time, language, format, status                                     | `schema.ts`         |
| `price_rules`             | Seat price rules (set, add, percent) by cinema, category, format, day, time                | `schema.ts`         |
| `offers`                  | Offer codes with benefit, eligibility, limits, validity                                    | `schema.ts`         |
| `offer_redemptions`       | Each use of an offer by a booking                                                          | `schema.ts`         |
| `fnb_items`               | Food and drink menu                                                                        | `schema.ts`         |
| `seat_holds`              | Temporary seat holds per session                                                           | `schema.ts`         |
| `bookings`                | Bookings with status, channel, contact, frozen breakdown, total                            | `schema.ts`         |
| `booking_seats`           | Seats on a booking; `released_at` on cancel                                                | `schema.ts`         |
| `payments`                | Gateway orders and captures per booking                                                    | `schema.ts`         |
| `refunds`                 | One refund record per booking with timeline                                                | `schema.ts`         |
| `webhook_events`          | Webhook de-duplication (Razorpay, WhatsApp, POS, simulator capture) and refund-part status | `schema.ts`         |
| `settings`                | Key/value JSON settings (bot, booking, policy, languages, security, embed)                 | `schema.ts`         |
| `faqs`                    | FAQ questions and answers in en/hi/gu                                                      | `schema.ts`         |
| `conversations`           | Chat sessions: channel, language, status, context, summary, tokens                         | `schema.ts`         |
| `messages`                | Chat messages with cards, tool calls, intent, tokens                                       | `schema.ts`         |
| `handoffs`                | Requests for a person: waiting, active, callback, closed                                   | `schema.ts`         |
| `analytics_events`        | First-party funnel events                                                                  | `schema.ts`         |
| `audit_log`               | Staff and system changes with before and after, caller IP, staff sign-ins                  | `schema.ts`         |
| `rate_limits`             | Fixed-window counters (rate limits, proof-of-work, AI token budgets)                       | `schema.ts`         |
| `chat_feedback`           | Thumbs up or down on an answer, with staff reply                                           | `tables/chat.ts`    |
| `watch_polls`             | "Which show?" polls shared with friends                                                    | `tables/chat.ts`    |
| `watch_poll_votes`        | Votes on those polls                                                                       | `tables/chat.ts`    |
| `shared_plans`            | Shared seat plans for a group                                                              | `tables/chat.ts`    |
| `shared_plan_joins`       | Friends who joined a plan                                                                  | `tables/chat.ts`    |
| `brain_drafts`            | AI or rules drafts (FAQs, translations, film copy, coupons) awaiting approval              | `tables/brain.ts`   |
| `quality_scores`          | Daily chat scores for accuracy, tone, resolution                                           | `tables/brain.ts`   |
| `brain_reports`           | Demand forecast and weekly complaint reports                                               | `tables/brain.ts`   |
| `booking_otps`            | Mobile verification codes per browser session                                              | `tables/booking.ts` |
| `booking_extras`          | Pay mode, business GST details, food pickup per booking                                    | `tables/booking.ts` |
| `booking_orders`          | Extra charges: change, interval snacks, split-payment shares                               | `tables/booking.ts` |
| `booking_changes`         | Partial cancellations, show or seat changes and goodwill refunds, with retry count         | `tables/booking.ts` |
| `show_events`             | Marks a show as a live event (cricket, concert, comedy, gaming)                            | `tables/booking.ts` |
| `sales_enquiries`         | Private screening, party and bulk enquiries                                                | `tables/booking.ts` |
| `stray_captures`          | Second payments on an already paid or voided order, refunded automatically                 | `tables/booking.ts` |
| `customer_profiles`       | My Max profile keyed by phone blind index                                                  | `tables/account.ts` |
| `account_ledger`          | Points, wallet, gift-card and pass movements                                               | `tables/account.ts` |
| `gift_cards`              | Issued gift cards                                                                          | `tables/account.ts` |
| `account_orders`          | Gift card and Max Pass purchases                                                           | `tables/account.ts` |
| `waitlist`                | Waitlist for sold-out shows                                                                | `tables/account.ts` |
| `notifications`           | Notify outbox, one row per message key, channel results                                    | `tables/account.ts` |
| `show_ratings`            | Post-show rating per booking                                                               | `tables/account.ts` |
| `site_alerts`             | "Tell me when bookings open" and re-release sign-ups                                       | `tables/site.ts`    |
| `site_film_flags`         | Audio description flag and short summaries per film                                        | `tables/site.ts`    |
| `site_lost_items`         | Lost and found reports                                                                     | `tables/site.ts`    |
| `site_cinema_alerts`      | In-show requests from a seat (AC, sound, usher)                                            | `tables/site.ts`    |
| `site_reviews`            | One verified review per booking                                                            | `tables/site.ts`    |
| `staff_two_step`          | Encrypted TOTP secret per staff member                                                     | `tables/admin.ts`   |
| `staff_two_step_sessions` | Sessions that passed the second step                                                       | `tables/admin.ts`   |
| `policy_versions`         | History of cancellation policy versions                                                    | `tables/admin.ts`   |
| `error_log`               | Server errors watched by the monitor                                                       | `tables/admin.ts`   |
| `alert_contacts`          | On-call and daily-report recipients (encrypted contact)                                    | `tables/admin.ts`   |
| `ops_alerts`              | Alerts sent, for cooldowns                                                                 | `tables/admin.ts`   |
| `experiments`             | A/B tests on greeting or offer                                                             | `tables/admin.ts`   |
| `experiment_exposures`    | Which subject saw which variant, and conversion                                            | `tables/admin.ts`   |
| `complaints`              | Complaints with team, level, SLA deadlines, resolution                                     | `tables/care.ts`    |
| `complaint_events`        | Timeline of a complaint (replies, notes, escalations)                                      | `tables/care.ts`    |
| `consent_records`         | Append-only consent log per subject and purpose                                            | `tables/care.ts`    |
| `rights_requests`         | Data rights requests with 90-day due date                                                  | `tables/care.ts`    |
| `parent_otps`             | OTPs for parental consent                                                                  | `tables/care.ts`    |

### Migrations

| File                              | Adds                                                                                   |
| --------------------------------- | -------------------------------------------------------------------------------------- |
| `0000_previous_ultimatum.sql`     | All core tables in `schema.ts` except `rate_limits`                                    |
| `0001_conscious_master_chief.sql` | `rate_limits`                                                                          |
| `0002_complex_shocker.sql`        | Chat stream: feedback, polls, shared plans                                             |
| `0003_peaceful_shaman.sql`        | Booking stream: OTPs, extras, orders, changes, show events, enquiries                  |
| `0004_robust_anita_blake.sql`     | Admin stream: two-step, policy versions, error log, alerts, experiments                |
| `0005_colossal_wolf_cub.sql`      | Site stream: alerts, film flags, lost items, cinema alerts, reviews                    |
| `0006_flowery_doomsday.sql`       | Care stream: complaints, events, consent, rights requests, parent OTPs                 |
| `0007_public_xavin.sql`           | Brain stream: drafts, quality scores, reports                                          |
| `0008_goofy_daredevil.sql`        | Account stream: profiles, ledger, gift cards, orders, waitlist, notifications, ratings |
| `0009_consent_append_only.sql`    | Trigger that makes `consent_records` append-only                                       |
| `0010_yellow_santa_claus.sql`     | `stray_captures`                                                                       |
| `0011_lovely_george_stacy.sql`    | `booking_changes.refund_attempts`                                                      |
| `0012_hard_hellion.sql`           | `CHECK` constraints on order, change-refund and stray-capture statuses                 |

---

## 7. Security architecture

Short summary. The full threat model and operations notes are kept in an internal security review.

| Area                     | How it works                                                                                                                                                                                                                                                                             | Where                                                                              |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| Encryption at rest       | Phones and emails in account, care, consent and alert tables are AES-256-GCM encrypted (`v1:<iv>:<ciphertext+tag>`) with `FIELD_ENCRYPTION_KEY`. Lookups use a keyed HMAC "blind index". `FIELD_ENCRYPTION_KEY_PREVIOUS` allows key rotation. Production refuses to run without the key. | `lib/fieldcrypt.ts`, `lib/care/pii.ts`, `lib/account/profile.ts`                   |
| Signed tickets and links | QR, guest access, read-only view, split-share and complaint links are HMAC-signed with `TICKET_SIGNING_SECRET` and compared in constant time.                                                                                                                                            | `lib/booking/tickets.ts`, `orders.ts`, `care/complaints.ts`                        |
| CSRF                     | Same-origin check on unsafe `/api` calls in the proxy; webhooks verify signatures instead.                                                                                                                                                                                               | `src/proxy.ts`                                                                     |
| Webhook auth             | Razorpay, WhatsApp, NCH, POS and RCS bodies are HMAC-verified over the raw body (RCS by a constant-time token check, the phone line by Twilio's signature); events are de-duplicated, and an event whose handling fails is released so the provider's retry runs.                        | `api/webhooks/*`, `lib/whatsapp/inbound.ts`                                        |
| Rate limits and bots     | Postgres-backed fixed windows per session, phone, code and IP; proof-of-work after free allowances; Better Auth per-identity OTP limits; one daily budget of 30 code guesses per mobile or email.                                                                                        | `lib/http.ts`, `lib/pow.ts`, `lib/auth.ts`                                         |
| Roles                    | Four staff roles, a permission table, cinema scoping, TOTP second step, password-only staff sign-in (no email or phone codes), signed-out admin requests redirected at the edge.                                                                                                         | `lib/staff.ts`, `lib/admin/guard.ts`                                               |
| Audit                    | Every admin change writes `audit_log` with before and after and the caller's IP; staff sign-ins and failed sign-ins are recorded too.                                                                                                                                                    | `audit()` in `lib/staff.ts`                                                        |
| Consent log              | Insert-only, enforced by a database trigger; the latest row per subject and purpose is the current choice.                                                                                                                                                                               | `drizzle/0009_consent_append_only.sql`, `lib/care/consent.ts`                      |
| AI safety                | PII masking before the model, grounding, prompt-leak canary, sanitising, tool caps, token budgets, kill switch.                                                                                                                                                                          | `lib/ai/*`                                                                         |
| Headers                  | Strict CSP, HSTS, frame denial. `/embed` may be framed only by Max Cinema and the sites saved in **Admin → Website widget**.                                                                                                                                                             | `next.config.ts`, `lib/csp.ts`, `src/proxy.ts`                                     |
| Startup checks           | Production boot fails if `DATABASE_URL`, `BETTER_AUTH_SECRET`, `TICKET_SIGNING_SECRET` or `NEXT_PUBLIC_APP_URL` is missing, if a secret (including `CRON_SECRET`) is shorter than 32 characters or still a placeholder, or if only some of the three Razorpay keys are set.              | `src/instrumentation.ts`                                                           |
| Logs                     | `errorMessage()` drops query parameters (phones, codes) from error text; phones are masked in logs; gift card codes are hashed in the outbox key and shown only as their last four characters; old log rows are pruned daily.                                                            | `lib/http.ts`, `lib/whatsapp/inbound.ts`, `lib/notify/send.ts`, `lib/admin/ops.ts` |

---

## 8. Languages, accessibility, kiosk and embed

### Site languages

The site has three locales: **English (`en`), Gujarati (`gu`), Hindi (`hi`)** (`lib/i18n/config.ts`).
Each lives under its own URL prefix so pages can be cached (reading a cookie in the root layout would
make every page dynamic). Catalogue text (film synopsis, city names, offers, FAQs) is stored as
`{ en, hi, gu }` JSON in the database; film synopses in Hindi and Gujarati come from TMDB's
translations when TMDB has one and fall back to English otherwise. UI strings are TypeScript catalogues in `src/messages/<area>/`.
Email, WhatsApp and push copy are localised in `lib/notify/copy.ts`.

### Chat languages

Maxi supports **33 languages** in `lib/i18n/languages.ts`, plus romanised styles (Hinglish, Gujlish and
`<code>-Latn` for each Indian language):

| Group            | Codes                                        | Phase                  |
| ---------------- | -------------------------------------------- | ---------------------- |
| Core             | en, hi, gu                                   | live by default        |
| Indian (phase 2) | mr, ta, te, kn, ml, bn, pa, or, ur, as       | draft until signed off |
| Indian (phase 3) | brx, doi, ks, kok, mai, mni, ne, sa, sat, sd | draft until signed off |
| International    | ar, fr, de, es, pt, ru, ja, zh, ko, si       | draft until signed off |

Detection is script first, then word lists for shared scripts and romanised text
(`bot/language.ts detectChatLang`). A short or low-confidence Latin message keeps the previous
language. A language answers in its own tongue only when it is **live**: admins move a language from
draft to live in `/admin/languages` after a glossary review, an automated test run
(`lib/i18n/checklist.ts`) and a native reviewer's sign-off (`lib/i18n/status.ts`). Until then replies
are in English. Urdu, Kashmiri, Sindhi and Arabic set `dir="rtl"`. Staff hand-offs route Hinglish to Hindi speakers and
Gujlish to Gujarati speakers. Without the AI, guided mode still reads booking messages in the Indian
languages that have a word list in `bot/lexicon.ts` (section 5.5), native script or romanised.

### Accessibility modes

| Mode                                         | Where                                            | How                                                                                                                                                                       |
| -------------------------------------------- | ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| High contrast, easy read                     | Site footer (`components/site/display.tsx`)      | `data-contrast="high"` and `data-read="easy"` on `<html>`, saved in `localStorage`, applied before paint                                                                  |
| Reduced motion                               | Site footer (`motion-toggle.tsx`) and OS setting | `data-motion="reduced"`; `use-reduced-motion.ts` also honours `prefers-reduced-motion`                                                                                    |
| Chat text size, senior, easy, contrast, lite | Chat settings (`components/chat/prefs.ts`)       | Five text sizes; `data-senior`, `data-easy`, `data-contrast`, `data-lite` on the chat panel. Lite mode is offered automatically on slow networks and turns off animation. |
| Voice                                        | Chat                                             | Speak to Maxi (mic) and have replies read aloud; WhatsApp voice notes are transcribed                                                                                     |
| Seat map                                     | `lib/booking/seat-rules.ts`                      | `seatAriaLabel()` describes every seat; wheelchair and companion spaces are priced at the Classic rate                                                                    |
| Cinema info                                  | `cinemas.accessibility`, `site_film_flags`       | Per-cinema accessibility list and audio-description flag per film                                                                                                         |

### Kiosk

`/[locale]/kiosk` is a lobby screen: the chat full screen with large touch targets. After 90 seconds
idle it shows a 15-second warning, then wipes the chat session and reloads so the next guest starts
clean (`components/site/kiosk.tsx`). It uses the same `/api/chat` as the website.

### Embed widget

Any website can add Maxi with one line:

```html
<script src="https://maxcinema.in/maxi.js" data-lang="gu" async></script>
```

Options, all optional: `data-lang` (`auto`, `en`, `hi`, `gu`; `auto` reads the page's `lang`, then the
browser's), `data-theme` (`auto`, `dark`, `light`) and `data-side` (`right`, `left`). The host page can
also call `Maxi.open()`, `Maxi.open("2 tickets for tonight")` and `Maxi.close()` from its own buttons.

`public/maxi.js` adds a fixed iframe pointing at `/embed/chat?lang=..&theme=..&host=<page origin>`. The
frame stays invisible until the chat inside answers with a "ready" message, starts as a 104 px launcher
and grows when the chat opens (full screen with the page scroll locked on phones). The chat renders
only when `host` is Max Cinema itself or a site saved in **Admin → Website widget** (settings key
`embed`; `https` only, `localhost` allowed for testing), and the proxy sets the embed's
`frame-ancestors` to the same list, so browsers refuse to show Maxi anywhere else. Both sides check
`postMessage`: `maxi.js` accepts messages only from the app's origin and its own frame, and the frame
sends only to the approved parent origin. The embed page has a transparent layout and a partitioned
`SameSite=None` session cookie so holds and chats work inside a third-party page. `maxi.js` itself is
cached for an hour. `/embed-test.html` is a stand-in partner page for trying the options
(`?lang=gu&theme=light&side=left`).

### Other entry points

- **MCP server** (`POST /api/mcp`): read-only Model Context Protocol endpoint so AI assistants can show
  films, showtimes, cinemas and offers and hand over a booking link. It never books, holds seats or reads
  personal data.
- **PWA**: `public/manifest.webmanifest` and `public/sw.js` for the site; the admin panel has its own
  manifest and icons under `/admin`.
- **POS webhook** (`/api/webhooks/pos`): stub for the box-office system to push show time, screen or
  status changes; ticket holders are messaged once per change. A cancellation runs the same
  `cancelShowAndRefund()` as the admin and can't be undone from the POS.
- **Phone line** (`POST /api/webhooks/voice`): a Twilio voice webhook, checked against Twilio's
  signature and rate-limited. Callers hear a short menu in English, Hindi and Gujarati: press 1 for a
  booking link on WhatsApp (SMS as backup), or 2 to ring the box office (`BOX_OFFICE_PHONE`). Fully
  spoken booking over the phone is not built.
- **SMS backup** (`lib/notify/sms.ts`): MSG91 or Twilio, chosen by `SMS_PROVIDER`. India's DLT rules drop
  any SMS that doesn't match a registered template, so a message kind is sent only when
  `SMS_DLT_TEMPLATES` maps it to an approved template ID, and only to Indian mobiles; everything else is
  recorded as `sink`.
- **Wallet passes**: Google Wallet (signed JWT) and Apple Wallet (`.pkpass`), offered on the ticket only
  when every key for that wallet is set.
