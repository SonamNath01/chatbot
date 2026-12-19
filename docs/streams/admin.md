# Admin stream report

Branch `mc/admin`. Tables in `src/db/tables/admin.ts`, migration `drizzle/0004_robust_anita_blake.sql`.

## Admin panel and analytics

- Staff login and roles: **done**. Password, then a TOTP code (native RFC 6238, the better-auth plugin needs a column in `schema.ts`). Roles show as Admin, Manager, Staff (plus read-only Analyst). `/admin/two-step`; required in production by setting `staff_security.requireTwoStep`; admins reset it per person on `/admin/staff`.
- Bookings view with Excel export: **done**. Real `.xlsx` written by `src/lib/admin/xlsx.ts` (no library was installed, so it is our own zip writer). `GET /api/admin/bookings/export?format=xlsx`.
- Pay at counter: **done**. "Mark paid at counter" on `/admin/bookings/[id]` for pending counter bookings, calling `POST /api/payments/counter/settle` (booking stream's route, audited).
- FAQ editor, three languages: **done** (existing, plus preview and reorder below).
- Coupon manager / Offer manager: **done** (existing, plus preview and reorder).
- Cancellation policy editor, versioned: **done**. Every publish is a row in `policy_versions`; `cancellation_policy` setting holds the live one with its `version`; "Make live" restores an old one. The booking engine already reads `cancellation_policy`, so no booking hook was needed.
- Cinemas and settings: **done**. Hours per cinema (existing), greeting (bot page), holiday notices `/admin/notices` (setting `notices`), shown as a strip on every public page.
- AI kill switch: **done**. `bot.aiEnabled`; off zeroes the token budget so the engine stays in quick-help mode; `/api/chat/config` reports `ai: false`.
- Conversation search, masked: **done**. `/admin/conversations`, phones and emails masked with `maskPII`.
- Privacy desk: not mine (care).
- Analytics dashboard: **done**. Added ratings (from `chat_feedback`), AI cost (`AI_COST_INR_PER_MTOK`, default ₹30) and the chat booking funnel.
- Audit log: **done** (existing); every new mutation calls `audit()`.
- Manager daily report: **done**. `/admin/daily-report` preview and send-now; cron `/api/cron/daily-report` 08:30 IST; recipients in `alert_contacts` (encrypted).
- Staff assistant: not mine (brain).
- Customer side panel: **done**. Bookings, language, account and chats next to the inbox thread (`GET /api/admin/inbox/[id]/customer`). Consent is inferred until the care stream's consent records land.
- Canned replies, three languages: **done**. `/admin/canned`, setting `canned_replies`.
- Agent alerts: **done**. Chime, badge, toast and desktop notification for chats routed to you.
- Three-language preview: **done** for FAQs and offers.
- Drag to reorder: **done** for FAQs (`faqs.sort`) and offers (setting `offer_order`), with keyboard support.
- Seat heatmap: **done**. `/admin/heatmap`, sold plus live holds, refreshes every 30s.
- Conversation replay: **done**. `/admin/conversations/[id]` with step-through and tool calls.
- Manager mobile view: **done**. Admin manifest `/admin/manifest.webmanifest`, icons `/admin/app-icon/[size]`.
- Brand editor: **done**. `/admin/brand`, setting `brand` (colours as CSS variables, logo URL, mascot on/off); greeting stays on the bot page.
- Admin dark mode: **done** by design (the admin is the dark Nightshow theme).
- Anomaly alerts: **done**. `/api/cron/monitor` every 5 minutes (Vercel cron plus GitHub Actions); thresholds in `alert_thresholds`; payment failures, errors (`error_log`) and complaint hand-offs.
- Scheduled offers: **done** (offers already carry valid-from/to; admin shows Scheduled/Live/Ended).
- Agent performance: **done**. `/admin/agents`: chats, wait, first reply, replies, rating.
- Booking funnel analytics: **done** (site funnel existing, chat funnel added).
- Language-based routing: **done**. Agent languages in setting `agent_languages`; matching chats alert those agents first, everyone after 2 minutes.
- A/B testing: **done**. `/admin/experiments`, tables `experiments` and `experiment_exposures`; hash-based assignment, conversions marked by the monitor cron, "Keep" applies the winner. `GET /api/experiments` gives a visitor their offer variant.

## Security

- Network protection: **not code**, `docs/INFRA.md`.
- Abuse limits: **done**. Rate limits (existing), self-hosted proof-of-work check (`src/lib/pow.ts`) on holds, OTPs and complaints after a per-IP threshold, OTP limits (existing).
- Encryption and data in India: **partial**. AES-256-GCM field encryption (`src/lib/fieldcrypt.ts`) for new tables; migrating old tables and AWS Mumbai are written up in `docs/SECURITY-OPS.md` and `docs/INFRA.md`.
- Key management: **not code**, `docs/SECURITY-OPS.md` (90-day rotation, `FIELD_ENCRYPTION_KEY_PREVIOUS`).
- Payment safety: **done** (gateway-hosted, existing).
- Webhook checks: **done**, tested in `tests/security/payments.test.ts` and `tests/security/whatsapp-routes.test.ts`.
- AI privacy: **done**. `maskPII` in `src/lib/ai/pii.ts`, applied in `src/lib/ai/gemini.ts` before every model call.
- AI guardrails: **done** as a mapping, `docs/LLM-GUARDRAILS.md`.
- Fraud limits: **done**. Editable on `/admin/security` (setting `booking.limits`, `booking.maxSeatsPerBooking`).
- Monitoring and alerts: **done**. `error_log` table, `onRequestError`, alerts within 5 minutes; weekly review in `docs/SECURITY-OPS.md`.
- Penetration testing, incident response, backups and rollback: **not code**, `docs/SECURITY-OPS.md` and `docs/INFRA.md`.

## Platform and hosting

- Cloud hosting, database and storage: **not code**, target in `docs/INFRA.md` (we stay on Vercel and Neon for now).
- Environments and releases: **done**. `.github/workflows/ci.yml` (typecheck, lint, tests, build, staging, production behind environment approval), `.github/workflows/cron.yml`.
- One-line install: **done** by the chat stream (`/maxi.js`, `/embed/chat`).

## Settings keys added

`staff_security`, `agent_languages`, `alert_thresholds`, `canned_replies`, `offer_order`, `notices`, `brand`; `bot.aiEnabled`; `booking.limits` edited; `cancellation_policy.version`.

## Edits outside my folders

- `src/lib/types/index.ts`: `aiEnabled?` on `BotSettings`.
- `src/lib/ai/gemini.ts`: one `maskPII` call site; new `src/lib/ai/pii.ts`.
- `src/instrumentation.ts`: `onRequestError` writes `error_log`.
- `vercel.json`: crons for monitor and daily report.
- `src/app/[locale]/layout.tsx`: mounts `SiteExtras` (brand CSS and notices).
- `src/components/site/wordmark.tsx`: `data-brand-wordmark` attribute.
- `src/components/site/header.tsx`: mounts `HumanCheck` (retries a 428 with a solved puzzle).
- `src/app/api/chat/config/route.ts`: `ai` is false while the kill switch is on.
- `tests/security/csrf.test.ts`: awaits the now-async `proxy`.
- New: `src/lib/fieldcrypt.ts`, `src/lib/pow.ts`, `src/lib/pow-client.ts`, `src/components/human-check.tsx`, `src/app/api/cron/monitor`, `src/app/api/cron/daily-report`, `src/app/api/experiments`, `.env.example` lines.

## Hand-offs

- Chat: tag the Maxi SVG with `data-maxi-mascot` so the brand editor's mascot switch can hide it.
- Site: sort public offers with `sortOffers()` from `src/lib/settings.ts` (setting `offer_order`); feature the offer from `GET /api/experiments` when one is returned.
- Care: replace the inferred consent in `src/lib/admin/customer.ts` with consent records.
- Booking: the fraud-limit form writes `booking.maxSeatsPerBooking` and `booking.limits`, the keys the engine reads; the policy editor writes `cancellation_policy`, read by `src/lib/booking/refunds.ts`.
