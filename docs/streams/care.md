# Care stream (grievance, privacy, trust trackers): status

Branch `mc/care`, worktree `mc-care`, port 3207. Every item is built. Main was merged on 20 Dec 2026 (site stream included),
and the care migration was regenerated as `drizzle/0006_flowery_doomsday.sql`, on top of main's `0005_colossal_wolf_cub`.
Refunds stay on the 24-hour payment target until the owner decides otherwise.

## Grievance and complaints

| Item | State |
| --- | --- |
| Raise a complaint in chat and on the web, 11 categories | **done**: `/complaints` form; `raise_complaint` tool; a chat complaint card (`components/care/chat-cards.tsx`) that answers the proof-of-work 428 itself; WhatsApp files it from the sender's number |
| Instant reference number on WhatsApp and email | **done**: `MC-YYMM-XXXXXX`, sent through `lib/care/notify.ts`, recorded as a `notified` event |
| 48-hour acknowledgement, 1-hour target | **done**: `slaFor`; an Acknowledge button on the admin detail page |
| Resolution within a month; 24h for payments and refunds, 48h for others, safety at once | **done**: `slaFor` (calendar month) |
| Smart routing | **done**: `routeFor`; teams come from settings `care.contacts`, editable in admin |
| Auto-escalation on cron | **done**: `runEscalation`, `GET /api/cron/care` (runs every 15 minutes) |
| Grievance officer details | **done**: settings `grievance.officer` (editor at `/admin/complaints/officer`, `policy.write`); shown on care pages, in chat and in the site footer and help page |
| Resolution options approved by a manager | **done**: propose (`inbox`), approve (`bookings.refund_override`); refund through `cancelBooking`, single-use `SORRY…` coupon, rebooking, apology |
| "Was this resolved?" one-tap reopen | **done**: `/track` |
| Any language, auto-translated for staff, replies in the customer's language | **done**: the admin detail shows the original next to the English; replies are translated (falls back to the original when AI is off) |
| Evidence attachments | **done**: private `storage/care` or S3; staff-only route; thumbnails on the detail page |
| Complaints desk | **done**: `/admin/complaints` (stats, open/late/all views, category and cinema filters, breakdowns) |
| Outside help info | **done**: `OfficerBlock` (NCH, Data Protection Board) |
| Safety and harassment channel | **done**: `/safety`, can be anonymous, super admin only |
| Monthly grievance report + CSV | **done**: `/admin/complaints/report` (month picker) and `GET /api/complaints/report` |
| NCH link-up | **partial (not code)**: signed inbound stub `POST /api/webhooks/nch` (`x-nch-signature`, `NCH_WEBHOOK_SECRET`). To go live: join the NCH convergence programme, get their payload spec and credentials, then map fields in `lib/care/nch.ts` |

## Privacy and consent (DPDP)

| Item | State |
| --- | --- |
| Consent pop-up, one box per purpose, none pre-ticked | **done**: `consent-popup.tsx`, mounted from the footer. Automated browsers skip it unless the `mc_consent_e2e=1` cookie is set |
| Privacy and consent centre | **done**: `/privacy` (browser choices, mobile sign-in, history, requests) |
| Rights requests with a 90-day deadline | **done**: access, correct, delete, nominate, grievance; due date shown |
| Parent consent (age gate + parent OTP) | **done**: shown in the pop-up; the dev code appears outside production |
| Consent records, append-only | **done**: `consent_records` |
| Privacy desk in admin | **done**: `/admin/privacy` (`audit.read`). Closing a request tells the customer on WhatsApp. Consent log uses masked subjects |
| `hasConsent(mobile, purpose)` | **done**: `src/lib/care/consent.ts` |

## Trust trackers

| Item | State |
| --- | --- |
| Ticket check | **done**: `/ticket-check` |
| Refund tracker | **done**: `/track`, refund tab |
| Complaint tracking | **done**: `/track` |
| My data at a glance | **done**: `/my-data` with a JSON download |

## Routes and settings

Pages: `/[locale]/{complaints,safety,track,ticket-check,privacy,my-data}`; admin pages `/admin/complaints`, `/admin/complaints/[id]`,
`/admin/complaints/report`, `/admin/complaints/officer` and `/admin/privacy`.

API:
- `POST /api/complaints`, `POST /api/complaints/[ref]/feedback`, `GET /api/complaints/[ref]/evidence/[key]`, `GET /api/complaints/report`
- `POST /api/track/{complaint,refund,ticket}`
- `GET|POST /api/consent`, `POST /api/consent/parent`
- `GET|POST /api/privacy/requests`, `GET /api/privacy/my-data` (guests get `{ signedIn: false }`)
- `GET /api/cron/care`, `POST /api/webhooks/nch`

Settings: `grievance.officer` and `care.contacts`. Saving them refreshes the cache tags `care-settings` and `settings`.

Env:
- Storage: `CARE_STORAGE`, `CARE_STORAGE_DIR`
- S3: `S3_BUCKET`, `S3_REGION`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `S3_ENDPOINT`
- NCH: `NCH_WEBHOOK_SECRET`

Tables live in `src/db/tables/care.ts`. Phones and emails are encrypted and looked up by blind index.

## Edits outside my folders

- `src/lib/types/index.ts`: added the `complaint` and `consent` chat card kinds.
- Bot:
  - `src/lib/bot/tools.ts`: added the `raise_complaint`, `track_complaint` and `privacy_choices` tools.
  - `src/lib/bot/flow.ts` (exports `careTurn`) and `src/lib/bot/engine.ts` (one branch that calls it).
- `src/lib/whatsapp/payloads.ts`: text fallback for the care cards.
- `src/lib/admin/customer.ts`: shows real consent.
- `src/lib/admin/nav.ts`: new "Care" group (Complaints, Privacy desk).
- `src/components/chat/cards/index.tsx`: lazy `complaint` and `consent` cases.
- `src/components/site/footer.tsx`: 6 support links plus the consent pop-up. Merged with site's footer.
- Seed:
  - `scripts/seed.ts`: 2 lines that run the new `scripts/seed-care.ts` with the `react-server` condition, because field encryption is server-only.
  - `scripts/seed-care.ts` seeds the officer, the contacts, 4 complaints, 1 privacy request and a few consent records.
- `src/app/api/webhooks/nch/route.ts`, `vercel.json` (cron), `.gitignore` (`/storage/`).

## Tests

- `pnpm test`: 507 passed (66 files), including 45 care tests. `pnpm typecheck` is clean. `pnpm lint`: 0 errors (warnings are all in other streams' files).
- E2E in `e2e/care/`, run one file at a time against port 3207. All pass on desktop, and complaints, privacy and chat also pass on mobile:
  - `complaints.spec.ts`
  - `privacy.spec.ts`
  - `admin.spec.ts`
  - `chat.spec.ts`
  - `shots.spec.ts` (`SHOTS=1`)
- Running e2e on a port other than 3000 needs `BETTER_AUTH_URL` and `NEXT_PUBLIC_APP_URL` set to that port, otherwise the OTP call returns 403.
- Screenshots at 375, 768 and 1440 are in `.shots/care-*`, with no console errors.
