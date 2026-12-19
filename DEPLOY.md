# Deploying Interval (Vercel + Neon)

The app is one Next.js project on Vercel, with Postgres on Neon. Payments, AI, WhatsApp and email
are optional add-ons: with none of them, the site still books tickets through the built-in test
gateway and the assistant runs its guided (buttons-only) mode.

Production needs **Fluid compute** (the Vercel default for new projects). The SSE routes ask for
`maxDuration = 300`, which fits both Hobby and Pro on Fluid compute.

## 1. Neon

1. Create a Neon project in the region nearest your customers (Singapore if Neon lists nothing in
   India), and set Vercel → Settings → Functions → Region to the matching region (`sin1` for
   Singapore). Every request makes several queries, so the two must sit together.
2. From **Connect**, copy both connection strings:
   - **Pooled** (host contains `-pooler`) → `DATABASE_URL`. App queries go through PgBouncer in
     transaction mode, which allows up to 10,000 client connections.
   - **Direct** (no `-pooler`) → `DATABASE_URL_UNPOOLED`. Migrations and realtime LISTEN use it.
3. Migrate and seed from your machine **before the first Vercel build**. The build prerenders the
   catalogue, so it needs a database with films in it.

   ```bash
   export DATABASE_URL_UNPOOLED='postgres://…direct…?sslmode=require'
   DATABASE_URL="$DATABASE_URL_UNPOOLED" pnpm db:migrate
   DATABASE_URL="$DATABASE_URL_UNPOOLED" pnpm db:seed      # demo data: films, 44 days of shows, staff
   ```

   `db:migrate` prefers `DATABASE_URL_UNPOOLED`. Seeding wipes the data, so run it only on a fresh
   database. The seeded shows run for 44 days from the seed date; reseed (and redeploy) to refresh
   a demo after that.

The Vercel Neon integration can create a database branch for each preview deployment. If you use
it, it sets `DATABASE_URL` and `DATABASE_URL_UNPOOLED` for you. Each preview branch is a copy of
production data at the time it was created.

## 2. Vercel

1. Import the GitHub repository. The framework preset is Next.js, and the build command is
   `pnpm build`. Leave the defaults.
2. Add the environment variables from the table below, per environment.
3. Deploy. Then open `/en`, `/admin` (sign in with a seeded staff account) and run the smoke test:

   ```bash
   CRON_SECRET=<prod secret> pnpm exec tsx scripts/smoke.ts https://<your-domain>
   ```

   It books and cancels a real test-gateway booking, so run it only while `ALLOW_TEST_GATEWAY=1`.
   Behind Vercel Deployment Protection, use a bypass token or run it against production.

If a required variable is missing or a secret is a placeholder, every request fails with a 500
and the function log says exactly which variable to fix (`src/instrumentation.ts`).

### Environment variables

Secrets are marked **S**. Generate each with `openssl rand -hex 32`, and use different values for
Production and Preview.

| Variable                                                                                                       | Production                                            | Preview                                                 | Local (`.env`)                                         |
| -------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------- | ------------------------------------------------------- | ------------------------------------------------------ |
| `DATABASE_URL`                                                                                                 | Neon pooled URL                                       | Neon branch pooled URL                                  | `postgres://interval:interval@localhost:5433/interval` |
| `DATABASE_URL_UNPOOLED`                                                                                        | Neon direct URL                                       | Neon branch direct URL                                  | blank                                                  |
| `NEXT_PUBLIC_APP_URL`                                                                                          | `https://<your-domain>`                               | the preview's stable alias, or leave the production URL | `http://localhost:3000`                                |
| `BETTER_AUTH_URL`                                                                                              | same as `NEXT_PUBLIC_APP_URL`                         | same as above                                           | same as above                                          |
| `BETTER_AUTH_SECRET` **S**                                                                                     | required                                              | required                                                | any 32+ chars                                          |
| `TICKET_SIGNING_SECRET` **S**                                                                                  | required                                              | required                                                | any 32+ chars                                          |
| `CRON_SECRET` **S**                                                                                            | required                                              | optional                                                | optional                                               |
| `ALLOW_TEST_GATEWAY`                                                                                           | `1` for a demo without Razorpay keys, otherwise unset | `1`                                                     | unset (on by default outside production)               |
| `RAZORPAY_KEY_ID`, `NEXT_PUBLIC_RAZORPAY_KEY_ID`                                                               | test-mode key id                                      | test-mode key id                                        | blank                                                  |
| `RAZORPAY_KEY_SECRET` **S**, `RAZORPAY_WEBHOOK_SECRET` **S**                                                   | with Razorpay                                         | with Razorpay                                           | blank                                                  |
| `GEMINI_API_KEY` **S**                                                                                         | optional                                              | optional                                                | optional                                               |
| `GEMINI_MODEL`, `GEMINI_TTS_MODEL`, `GEMINI_STT_MODEL`, `GEMINI_TIMEOUT_MS`                                    | optional overrides                                    | same                                                    | same                                                   |
| `WHATSAPP_TOKEN` **S**, `WHATSAPP_APP_SECRET` **S**, `WHATSAPP_VERIFY_TOKEN` **S**, `WHATSAPP_PHONE_NUMBER_ID` | with WhatsApp                                         | usually blank (use `/admin/whatsapp`)                   | blank                                                  |
| `WHATSAPP_GRAPH_VERSION`                                                                                       | optional, default `v23.0`                             |                                                         |                                                        |
| `RESEND_API_KEY` **S**, `EMAIL_FROM`                                                                           | with email                                            | optional                                                | blank                                                  |
| `DB_POOL_MAX`                                                                                                  | optional, default 10 per instance                     |                                                         |                                                        |
| `TMDB_API_KEY` **S**                                                                                           | not needed                                            | not needed                                              | only for `pnpm films:sync`                             |

Required in Production and Preview: `DATABASE_URL`, `BETTER_AUTH_SECRET`, `TICKET_SIGNING_SECRET`
and `NEXT_PUBLIC_APP_URL`. Never set `RATE_LIMIT_DISABLED` or `REALTIME_DISABLED` on Vercel; they
exist for tests.

Staff sign-in works on preview URLs too: Better Auth trusts `VERCEL_URL` and `VERCEL_BRANCH_URL`,
which Vercel sets on every deployment.

### Cron

`vercel.json` runs `GET /api/cron/maintenance` every 5 minutes. It releases expired seat holds,
expires unpaid bookings and prunes rate-limit rows. Vercel sends `Authorization: Bearer
$CRON_SECRET` on its own; without the secret the route returns 401 in production.

**On the Hobby plan**, cron jobs may run at most once a day, and a deploy with `*/5` fails. Change
the schedule in `vercel.json` to `0 3 * * *` there. Nothing breaks with a daily run: holds also
expire whenever a seat map is read, and stale bookings only change their status label.

## 3. Razorpay (test mode)

1. Dashboard → switch to **Test Mode** → Account & Settings → API Keys → generate a key. Set
   `RAZORPAY_KEY_ID`, `NEXT_PUBLIC_RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET`.
2. Webhooks → **Add new webhook**:
   - URL: `https://<your-domain>/api/webhooks/razorpay`
   - Secret: a new random value → `RAZORPAY_WEBHOOK_SECRET`
   - Events: `payment.captured`, `order.paid`, `payment.failed`, `payment_link.paid`,
     `refund.processed`, `refund.failed`
3. Remove `ALLOW_TEST_GATEWAY`, redeploy, and pay with Razorpay's test cards or test UPI
   (`success@razorpay`).

## 4. Gemini

Create a key in Google AI Studio and set `GEMINI_API_KEY`. The defaults are a fast flash-lite
chat model and a TTS model. A chat turn must finish inside the route's 60 s limit; on timeout or
error the assistant falls back to guided mode. Set a budget alert in Google Cloud: each
conversation has a token cap, but there is no global spend cap.

## 5. TMDB

Film data and posters come from `scripts/films.snapshot.json`, which is committed, so deploys and
seeds never call TMDB. Images load from `image.tmdb.org` through Vercel Image Optimization (allowed
in `next.config.ts` and the CSP). To refresh the catalogue: set `TMDB_API_KEY` locally, run
`pnpm films:sync`, commit the snapshot, reseed, redeploy. TMDB's terms need the attribution in the
footer and do not cover commercial use without a licence.

## 6. WhatsApp Cloud API

1. Meta for Developers → your app → WhatsApp → API Setup: note the **Phone number ID**
   (`WHATSAPP_PHONE_NUMBER_ID`) and create a **permanent System User token** with
   `whatsapp_business_messaging` (`WHATSAPP_TOKEN`). App settings → Basic → **App secret**
   (`WHATSAPP_APP_SECRET`).
2. WhatsApp → Configuration → Webhook:
   - Callback URL: `https://<your-domain>/api/whatsapp/webhook`
   - Verify token: any random string, the same as `WHATSAPP_VERIFY_TOKEN`
   - Subscribe to the `messages` field.
3. Create the templates in `src/lib/whatsapp/TEMPLATES.md` (en, hi, gu) and wait for approval.

The webhook checks the signature, answers 200 at once, and runs the bot turn in `after()` within
the route's 60 s budget. Meta's retries are de-duplicated by message id.

## 7. Resend

Add and verify your sending domain (SPF and DKIM records), create an API key (`RESEND_API_KEY`),
and set `EMAIL_FROM`, e.g. `Interval Cinemas <tickets@your-domain>`. Without a key, e-tickets show
on screen only and email sign-in codes are not sent. With neither Resend nor WhatsApp, customers
can't sign in to "My bookings", but look-up by booking ID and phone still works.

## Realtime on serverless: how it works and its limits

Seat maps, the chat hand-off and the staff inbox use Postgres `LISTEN/NOTIFY` relayed over
Server-Sent Events (`src/lib/realtime/bus.ts`).

- **Publishing** (`NOTIFY`) runs through the pooled URL, like any query.
- **Listening** needs a session, which PgBouncer's transaction mode doesn't keep, so each function
  instance opens one connection to `DATABASE_URL_UNPOOLED`. If that is unset, it strips `-pooler`
  from `DATABASE_URL`.
- That connection is opened when the first SSE stream on the instance starts, and closed when the
  last one ends, so idle instances don't hold connections or keep Neon awake.
- **Across instances:** every instance that has viewers LISTENs, and Postgres delivers each
  NOTIFY to all of them, so a hold made on instance A reaches a seat map streaming from instance B.
- **Connection limits:** one direct connection per instance with open streams. A 0.25 CU Neon
  compute allows about 100 direct connections, which is plenty for Fluid compute, where one
  instance serves many streams. Raise the compute size if you expect hundreds of concurrent
  instances.
- **Stream length:** SSE routes end after 300 s (`maxDuration`). The browser's `EventSource`
  reconnects within 1.5 s, and the seat map refetches itself on reconnect, so nothing is missed.
  Each open stream bills provisioned memory for its duration but almost no active CPU.
- **Gaps:** events sent while a listener is reconnecting are not replayed. The seat map recovers
  on its next reconnect or action; holds are always re-checked in the database. A payload over
  about 8 KB (Postgres' NOTIFY limit) only reaches viewers on the publishing instance.

Database pool: each instance keeps up to `DB_POOL_MAX` (10) pooled connections and closes them
after 20 s idle.

## Caching

Public catalogue pages are prerendered at build time from the database and kept fresh by
`cacheLife` (minutes for films and shows, hours for cinemas). Admin edits call `catalogChanged()`,
which revalidates every public page at once. Showtimes and seat maps are always live. After a
reseed, redeploy so that no page shows old films.

## First-deploy checklist

- [ ] Neon project created; pooled and direct URLs copied
- [ ] `pnpm db:migrate` and `pnpm db:seed` run against the direct URL
- [ ] Vercel env vars set for Production (and Preview), with fresh secrets
- [ ] `NEXT_PUBLIC_APP_URL` and `BETTER_AUTH_URL` match the production domain exactly (https, no
      trailing slash)
- [ ] Cron schedule matches your plan (Hobby: daily)
- [ ] Deployment succeeded; `/en`, `/gu`, `/hi` load; `/admin` sign-in works
- [ ] Staff passwords changed from the seed default (or seeded with `SEED_STAFF_PASSWORD`)
- [ ] `scripts/smoke.ts` passes against the deployment
- [ ] Payments: either `ALLOW_TEST_GATEWAY=1` (demo) or Razorpay keys and webhook configured, never
      both on a deploy that takes real money
- [ ] Optional: Gemini key, WhatsApp webhook verified (Meta shows a green tick), Resend domain
      verified
- [ ] Vercel Firewall: consider a rate-limit rule on `/api/holds` and `/api/chat` and BotID on
      holds (see SECURITY.md)

## Updating and rolling back

- **Schema changes:** take a Neon branch first (Console → Branches → Create branch, or
  `neonctl branches create --name pre-<date>`), run `pnpm db:migrate` against production's direct
  URL, then deploy. Migrations only add; keep them backward compatible so the previous deployment
  still runs on the new schema.
- **Roll back the app:** Vercel → Deployments → the last good deployment → **Instant Rollback**
  (or `vercel rollback`). This is instant and doesn't rebuild. The cron follows the active
  deployment.
- **Roll back data:** Neon → Branches → **Restore** the production branch to a point in time
  (or to the branch taken before the migration). This also discards every booking made since, so
  export recent bookings from `/admin/bookings` first.
