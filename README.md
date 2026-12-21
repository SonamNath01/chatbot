# Max Cinema

Max Cinema, a premium cinema chain in Gujarat (Ahmedabad · Surat · Vadodara · Rajkot), and Maxi, its AI booking assistant.
One Next.js codebase serves:

- **The website**: browse, showtimes, live seat map, booking, payment, e-ticket, look-up, cancellation and refund.
- **Maxi, the AI assistant**: a chat widget and a WhatsApp bot on one Gemini-powered brain, by text or voice,
  in English, ગુજરાતી, हिन्दी, Hinglish and Gujlish.
- **The admin panel**: catalogue, seat-layout editor, scheduler, pricing, offers, bookings, QR check-in,
  staff hand-off inbox and analytics.

All films, posters, people and brands here are invented.

## Quick start

Requirements: Node 22+, pnpm 10, and Docker (for local Postgres).

```bash
pnpm install
cp .env.example .env              # then set the two secrets (see below)
pnpm db:up                        # Postgres 17 on localhost:5433
pnpm db:migrate
pnpm db:seed                      # ~45s: 4 cinemas, 18 screens, 22 real films, 44 days of shows, ~5.7k bookings
pnpm dev                          # http://localhost:3000
```

With no third-party keys at all, the full booking flow still works: payments go through the built-in
**test gateway**, tickets show on screen, and the assistant runs its guided (buttons-only) mode.
Add keys one at a time to light up Razorpay, Gemini, WhatsApp and email.

### Staff logins (seeded)

| Role                       | Email                       |
| -------------------------- | --------------------------- |
| Super admin                | `admin@interval.test`       |
| Cinema manager (Ahmedabad) | `manager.amd@interval.test` |
| Box office                 | `priya@interval.test`       |
| Analyst (read-only)        | `analyst@interval.test`     |

Password: `interval-demo-2026` (override with `SEED_STAFF_PASSWORD` before seeding). Admin is at `/admin`.
The default password is for local use only: always set your own `SEED_STAFF_PASSWORD` before seeding a
deployed database.

## Environment variables

| Variable                                                                                     | Required      | Notes                                                                                                                                                                                                               |
| -------------------------------------------------------------------------------------------- | ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `DATABASE_URL`                                                                               | yes           | Local: `postgres://interval:interval@localhost:5433/interval`. Neon: the **pooled** URL.                                                                                                                            |
| `DATABASE_URL_UNPOOLED`                                                                      | prod          | Neon direct URL, used for migrations and LISTEN/NOTIFY realtime.                                                                                                                                                    |
| `TEST_DATABASE_URL`                                                                          | tests         | Separate database; created and migrated automatically by `pnpm test`.                                                                                                                                               |
| `NEXT_PUBLIC_APP_URL`                                                                        | yes           | Public base URL (used in emails, payment links and WhatsApp messages).                                                                                                                                              |
| `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`                                                      | yes           | Secret: 32+ random bytes (`openssl rand -hex 32`).                                                                                                                                                                  |
| `TICKET_SIGNING_SECRET`                                                                      | yes           | HMAC key for QR codes and guest booking links.                                                                                                                                                                      |
| `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `NEXT_PUBLIC_RAZORPAY_KEY_ID`                      | optional      | Test-mode keys. Blank = built-in test gateway.                                                                                                                                                                      |
| `ALLOW_TEST_GATEWAY`                                                                         | demo prod     | The keyless test gateway lets anyone "pay" without money, so it is on outside production (set `0` to turn it off) and off in production unless this is `1`. Set `1` only on a demo deploy with blank Razorpay keys. |
| `RAZORPAY_WEBHOOK_SECRET`                                                                    | with Razorpay | Webhook URL: `/api/webhooks/razorpay`. Events: `payment.captured`, `order.paid`, `payment.failed`, `payment_link.paid`, `refund.processed`, `refund.failed`.                                                        |
| `GEMINI_API_KEY`, `GEMINI_MODEL`, `GEMINI_TTS_MODEL`                                         | optional      | Without a key the assistant uses guided flows; voice falls back to the browser.                                                                                                                                     |
| `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_VERIFY_TOKEN`, `WHATSAPP_APP_SECRET` | optional      | Webhook URL: `/api/whatsapp/webhook`. The admin simulator works without them.                                                                                                                                       |
| `RESEND_API_KEY`, `EMAIL_FROM`                                                               | optional      | E-ticket and OTP email.                                                                                                                                                                                             |
| `CRON_SECRET`                                                                                | prod          | Bearer token for every `/api/cron/*` route. Vercel Cron sends it automatically; also add it as a GitHub secret.                                                                                                     |
| `TMDB_API_KEY`                                                                               | optional      | Only for `pnpm films:sync`. A TMDB v3 API key or a v4 read-access token. Seeding never needs it.                                                                                                                    |

| `SMS_PROVIDER`, `SMS_DLT_TEMPLATES`, `MSG91_*` or `TWILIO_*` | optional | SMS backup. See `.env.example` for India's DLT rules; kinds without an approved template are never sent. |
| `GOOGLE_WALLET_*`, `APPLE_PASS_*`, `APPLE_TEAM_ID`, `APPLE_WWDR_CERT` | optional | Wallet passes. The "Add to wallet" buttons stay hidden until every key for that wallet is set. |

Never commit `.env`. Secrets are read only from the environment and never logged.

## Scripts

| Command                                                                   | What it does                                                                          |
| ------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| `pnpm dev` / `pnpm build` / `pnpm start`                                  | Next.js                                                                               |
| `pnpm typecheck` · `pnpm lint` · `pnpm format`                            | Quality gates                                                                         |
| `pnpm db:generate` · `pnpm db:migrate` · `pnpm db:seed` · `pnpm db:reset` | Schema and data (`db:reset` drops everything)                                         |
| `pnpm films:sync`                                                         | Refresh `scripts/films.snapshot.json` from TMDB (needs `TMDB_API_KEY`)                |
| `pnpm test`                                                               | Unit tests, booking-engine concurrency tests and bot conversation tests (stubbed LLM) |
| `pnpm test:bot`                                                           | Only the 40+ scripted bot conversations                                               |
| `pnpm test:e2e`                                                           | Playwright, desktop + mobile (starts `pnpm dev` unless `E2E_BASE_URL` is set)         |

## Real film data (TMDB)

The cinemas are invented; the films are real. `scripts/films.snapshot.json` holds about 16 films
now showing in India and 6 coming soon (Hindi, Gujarati, South Indian and Hollywood), with posters,
backdrops, trailers, cast, crew, CBFC certificates and Hindi/Gujarati titles and synopses where TMDB
has them. `pnpm db:seed` reads only this file, so seeding works offline and gives the same data
every time.

To refresh it:

1. Create a free account at [themoviedb.org](https://www.themoviedb.org/signup), then open
   **Settings → API** and request a developer key (personal use is approved instantly).
2. Put either the **API Key** (v3) or the **API Read Access Token** (v4) in `.env` as `TMDB_API_KEY`.
3. Run `pnpm films:sync && pnpm db:seed`. Commit the new snapshot. Where `api.themoviedb.org` is
   blocked (some Indian ISPs), the default `TMDB_API_BASE=https://api.tmdb.org/3` still works.

The sync reads `now_playing` and `upcoming` for region `IN`, plus `discover` per original language
(hi, gu, ta, te, ml, kn, en), then ranks by popularity with a language mix. Hollywood films get
English and a Hindi dub, South Indian films their own language and a Hindi dub, and only the five
biggest titles get Vistara (and Rumble when it suits the genre). Each film's palette comes from its
poster. A short list of classics (`CLASSICS` in `scripts/tmdb.ts`) is added as re-releases, some
playing now and some returning soon, so the "back on the big screen" alerts have films to show.
Hindi and Gujarati synopses come from TMDB's translations and fall back to English when TMDB has
none (most films have no Gujarati one). Run the sync again when the coming-soon titles open.

## Maxi on another website

Any site can show Maxi with one line, just before `</body>`:

```html
<script src="https://maxcinema.in/maxi.js" async></script>
```

1. **Allow the site.** In **Admin → Website widget**, add the site's address (for example
   `https://www.client.in`) and save. Browsers refuse to show Maxi anywhere else: the embed's
   `frame-ancestors` lists only Max Cinema and the saved sites, and Maxi stays invisible on a site
   that isn't listed. `http://` is accepted only for `localhost`.
2. **Pick options** on the same page, which writes the line for you:

   | Attribute    | Values                   | Default                                       |
   | ------------ | ------------------------ | --------------------------------------------- |
   | `data-lang`  | `auto`, `en`, `hi`, `gu` | `auto`: the page's `lang`, then the browser's |
   | `data-theme` | `auto`, `dark`, `light`  | `auto`: follows the visitor's device          |
   | `data-side`  | `right`, `left`          | `right`                                       |

3. **Open it from your own buttons** (optional): `Maxi.open()`, `Maxi.open("2 tickets for tonight")`
   to open with a question, and `Maxi.close()`.

Booking, seats, payment and tickets all run inside the frame on Max Cinema, so the host site never
sees card details or OTPs. Messages between the page and the frame are checked both ways: the frame
only talks to the parent it was approved for, and `maxi.js` only listens to Max Cinema. On phones
the chat opens full screen and locks the page behind it; the host page needs the usual
`<meta name="viewport" content="width=device-width, initial-scale=1">`.

**Try it:** `/embed-test.html` is a stand-in partner page with the widget and the option switches
(`?lang=gu&theme=light&side=left`).

**Licensing.** This product uses the TMDB API but is not endorsed or certified by TMDB. TMDB data and
images are used under the [TMDB API terms](https://www.themoviedb.org/api-terms-of-use), which
require the attribution line (`src/components/site/tmdb-credit.tsx`) and do not cover commercial
use without a TMDB commercial licence. Posters and trailers belong to their studios. For a real
production launch the cinema should use the artwork and metadata its distributors license to it,
entered through the admin film editor; the generated SVG posters remain the fallback whenever a
film has no poster URL.

## Deploy (Vercel + Neon)

Set up Neon and set the env vars above for each environment before the first build. Production builds
run `pnpm db:migrate` first (see `buildCommand` in `vercel.json`); preview builds do not, so migrate
their database yourself. Seeding is always manual, because `pnpm db:seed` wipes existing data.
After deploying, run `pnpm exec tsx scripts/smoke.ts https://<your-domain>`.

### Crons

Each job runs from exactly one place, so the setup works on the Hobby plan (daily Vercel crons only):

| Route                    | Schedule (UTC) | Runs from                    | Job                                                                                                              |
| ------------------------ | -------------- | ---------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `/api/cron/maintenance`  | every 5 min    | `.github/workflows/cron.yml` | Release holds, expire unpaid bookings, refund sweep, prune rate limits                                           |
| `/api/cron/monitor`      | every 5 min    | `.github/workflows/cron.yml` | Anomaly alerts, A/B conversions                                                                                  |
| `/api/cron/account`      | every 10 min   | `.github/workflows/cron.yml` | Reminders, refund notices, waitlist, ratings                                                                     |
| `/api/cron/care`         | every 15 min   | `.github/workflows/cron.yml` | Escalate complaints near their deadline                                                                          |
| `/api/cron/daily-report` | `0 3 * * *`    | `vercel.json`                | Morning report (08:30 IST), then prune `error_log` (90 days), `notifications` (180) and `analytics_events` (400) |
| `/api/cron/brain`        | `30 3 * * *`   | `vercel.json`                | Quality scores, FAQ learning, drafts, demand forecast                                                            |

The workflow needs the repo secrets `APP_URL` and `CRON_SECRET`, and can be run by hand from the Actions tab.
GitHub may start scheduled runs a few minutes late; seat holds also expire whenever a seat map is read.
On Vercel Pro you can move the four frequent jobs into `vercel.json` instead; then delete their schedules from
`cron.yml` so nothing runs twice. `/api/health` answers 200 when the database is up, for an uptime monitor.
