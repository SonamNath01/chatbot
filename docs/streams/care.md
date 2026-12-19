# Care stream (grievance, privacy, trust trackers): status

Branch `mc/care`, worktree `mc-care`, port 3207. **Paused mid-stream (20 Dec 2026).** Backend, API,
bot tools and 4 of 7 public pages are done and tested; admin desks, privacy UI, consent pop-up,
chat cards, hi/gu copy, seed and e2e are still to do.

## Grievance and complaints

| Item | State |
| --- | --- |
| Raise a complaint in chat and on the web, 11 categories | **partial**: web form `/complaints` done; `raise_complaint` tool + guided routing done (WhatsApp files it from the sender's number); the web chat card component is still to do |
| Instant reference number on WhatsApp and email | **done**: `MC-YYMM-XXXXXX`, sent through `lib/care/notify.ts` (WhatsApp, simulator, or the dev log sink; Resend or log), recorded as a `notified` event |
| 48-hour acknowledgement, 1-hour target | **done** in `slaFor` (`lib/care/rules.ts`, unit-tested); the staff acknowledge action is in `lib/care/complaints.ts`, admin button to do |
| Resolution within one month; 24h payment (and refund), 48h others, safety at once | **done** in `slaFor` (calendar month via `addMonths`); refund is treated as a payment issue (stricter) |
| Smart routing | **done**: `routeFor`; cinema managers by cinema, other teams from settings `care.contacts` |
| Auto-escalation on cron | **done**: `escalationLevel` + `runEscalation`, `GET /api/cron/care` (`*/15` in `vercel.json`) |
| Grievance officer details | **partial**: settings `grievance.officer` + `getGrievanceOfficer()`, shown on `/complaints` and in chat tool data; the admin editor is to do |
| Resolution options approved by a manager | **partial**: `proposeResolution` / `approveResolution` (refund via `cancelBooking` override, single-use `SORRY…` coupon, rebooking, apology); admin UI with the role check to do (use `bookings.refund_override`) |
| "Was this resolved?" one-tap reopen | **done**: `/track` + `POST /api/complaints/[ref]/feedback` |
| Any language, auto-translated for staff, replies in the customer's language | **done** in lib (`translate.ts` via the LLM interface, falls back to the original); the admin view is to do |
| Evidence attachments | **done**: images only, byte-sniffed, 5 MB × 3; private `storage/care` (gitignored) or S3 (SigV4, `CARE_STORAGE=s3`); staff-only `GET /api/complaints/[ref]/evidence/[key]` |
| Complaints desk | **partial**: `deskRows` / `summarise` (open, overdue, breached, on-time %, by category and cinema); admin page to do |
| Outside help info | **done**: `OfficerBlock` (NCH 1915 / WhatsApp 8800001915, Data Protection Board) |
| Safety and harassment channel | **done**: `/safety`, optionally anonymous, goes to senior management at level 2, hidden from non-super-admins |
| Monthly grievance report + CSV | **partial**: `monthReport` + `GET /api/complaints/report?month=YYYY-MM` (CSV); report page to do |
| NCH link-up | **partial (not code)**: `POST /api/webhooks/nch` stub with HMAC (`x-nch-signature`, `NCH_WEBHOOK_SECRET`), de-duplicated by docket. Onboarding: apply to the NCH convergence programme (Dept. of Consumer Affairs), get their payload spec and credentials, map fields in `lib/care/nch.ts` |

## Privacy and consent (DPDP)

| Item | State |
| --- | --- |
| Consent pop-up, one box per purpose, none pre-ticked | **todo** (API done: `GET/POST /api/consent`) |
| Privacy and consent centre | **todo** (API done) |
| Rights requests with a 90-day deadline | **partial**: `POST/GET /api/privacy/requests`; UI to do |
| Parent consent (age gate + parent OTP) | **partial**: `POST /api/consent/parent` (send/verify, dev code echoed outside production), `POST /api/consent` requires it for minors; UI to do |
| Consent records, append-only | **done**: `consent_records`, insert-only, unchanged choices not re-logged; mobiles stored as a blind index plus encrypted |
| Privacy desk in admin | **todo** |
| `hasConsent(mobile, purpose)` | **done**: `src/lib/care/consent.ts` |

## Trust trackers

| Item | State |
| --- | --- |
| Ticket check | **done**: `/ticket-check`, `POST /api/track/ticket` (10/min, 60/hour) |
| Refund tracker | **done**: `/track` refund tab, `POST /api/track/refund` |
| Complaint tracking | **done**: `/track`, `POST /api/track/complaint` |
| My data at a glance | **partial**: `GET /api/privacy/my-data` (+ `?download=1`); page to do |

## Routes and settings added

Pages: `/[locale]/complaints`, `/safety`, `/track`, `/ticket-check`.
API: `POST /api/complaints`, `POST /api/complaints/[ref]/feedback`, `GET /api/complaints/[ref]/evidence/[key]`,
`GET /api/complaints/report`, `POST /api/track/{complaint,refund,ticket}`, `GET|POST /api/consent`,
`POST /api/consent/parent`, `GET|POST /api/privacy/requests`, `GET /api/privacy/my-data`, `GET /api/cron/care`,
`POST /api/webhooks/nch`.
Settings: `grievance.officer`, `care.contacts`. Env: `CARE_STORAGE` (`local`|`s3`), `CARE_STORAGE_DIR`,
`S3_BUCKET`, `S3_REGION`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `S3_ENDPOINT`, `NCH_WEBHOOK_SECRET`.
Tables (`src/db/tables/care.ts`): `complaints`, `complaint_events`, `consent_records`, `rights_requests`,
`parent_otps`. Phones and emails are encrypted with `lib/fieldcrypt.ts` and looked up by blind index.

## Edits outside my folders

- `src/lib/types/index.ts`: `complaint` and `consent` ChatCard kinds (additive).
- `src/lib/bot/tools.ts`: `raise_complaint`, `track_complaint`, `privacy_choices` tools.
- `src/lib/bot/flow.ts`: exported `careTurn()`; `src/lib/bot/engine.ts`: one branch calling it before the dispute/hand-off checks (so "complaint" opens the complaint flow instead of a hand-off).
- `src/lib/whatsapp/payloads.ts`: `complaint`/`consent` cards fall back to text.
- `src/lib/admin/customer.ts`: side-panel consent now reads real consent records.
- `src/app/api/webhooks/nch/route.ts` (new file in the webhooks folder, already CSRF-exempt and outside the proof-of-work guard).
- `vercel.json` (care cron), `.gitignore` (`/storage/`).
- Proof-of-work: `POST /api/complaints` and `/api/complaints/[ref]/feedback` sit under the existing `/api/complaints` guard in `proxy.ts`; the site's `HumanCheck` fetch patch solves it. The chat card must run where `HumanCheck` is mounted, or handle 428 itself.

## Tests

`tests/care/*` (rules, pure helpers, DB lifecycle, bot): 43 passing. `tests/bot` and `tests/whatsapp` still pass.
Typecheck clean. Lint and the full `pnpm test` have not been run since the main merge. No e2e or screenshots yet.

## Resume here

1. `git merge main`, `pnpm typecheck`, `pnpm test`, `pnpm lint`.
2. Write the real `src/messages/care/hi.ts` and `gu.ts` (they are currently copies of `en`).
3. Build the components still missing in `src/components/care/`: `consent-choices.tsx` (purpose toggles),
   `consent-popup.tsx` (age gate → parent OTP → choices; mount it from the footer; skip it under `navigator.webdriver` unless an e2e cookie is set),
   `privacy-centre.tsx` + `/[locale]/privacy/page.tsx` (choices, history, rights requests, uses `PhoneSignIn`),
   `my-data.tsx` + `/[locale]/my-data/page.tsx`, and the chat cards `chat-complaint.tsx` / `chat-consent.tsx`
   (lazy-load care messages; register `complaint` and `consent` in `src/components/chat/cards/index.tsx`).
   The `privacy` and `my-data` page folders exist but are empty.
4. Footer support links (complaints, track, ticket check, privacy, my data, safety) in `src/components/site/footer.tsx`.
5. Admin under `src/app/admin/(panel)/`: `complaints` desk (stats + filters + CSV link), `complaints/[id]` (original and translation,
   events, acknowledge, reply, note, propose, approve with `bookings.refund_over­ride`, evidence thumbnails), `complaints/report`,
   `complaints/officer` (edit `grievance.officer` + `care.contacts`, `updateTag("care-settings")`, `audit`), `privacy` desk
   (rights requests with due dates, consent log). Add a Care group in `src/lib/admin/nav.ts`.
6. Short seed (officer setting, 3–4 complaints, one rights request) in `scripts/seed.ts`.
7. E2E in `e2e/care/` one file at a time on port 3207 with `RATE_LIMIT_DISABLED=1`; screenshots at 375/768/1440 into `.shots/`.
