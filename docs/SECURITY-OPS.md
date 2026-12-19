# Security operations

Runbooks for the security items in `FEATURES.md` that are operations, not code. The code-side
controls (rate limits, CSRF, webhook signatures, staff roles, two-step sign-in, field encryption,
PII masking, error log) are in `SECURITY.md` and the admin stream report
(`docs/streams/admin.md`). Each section says what is **code** (in this repo) and what is **ops**
(done in a console, by a person, on a schedule).

Hosting today is Vercel + Neon (see `docs/INFRA.md`). Where a step differs on the AWS target, it
says so.

## 1. Network protection (ops)

Cloudflare sits in front of Vercel for `maxcinema.in`.

1. Add the zone to Cloudflare and move the registrar's nameservers to Cloudflare.
2. DNS: `maxcinema.in` and `www` as `CNAME` to `cname.vercel-dns.com`, **proxied** (orange cloud).
   Add the domain in Vercel too, so Vercel issues its certificate.
3. SSL/TLS mode **Full (strict)**. Minimum TLS version **1.2**, TLS 1.3 on, "Always Use HTTPS" on,
   HSTS on (`max-age=31536000; includeSubDomains`, preload only after a month with no issues).
4. WAF: Cloudflare Managed Ruleset and OWASP Core Ruleset on, in "log" for one week, then "block".
5. Rate-limit rules (per IP, action "Managed Challenge" unless noted):

   | Path                                       | Method | Limit                                              | Action            |
   | ------------------------------------------ | ------ | -------------------------------------------------- | ----------------- |
   | `/api/holds`                               | POST   | 30 / 1 min                                         | Managed Challenge |
   | `/api/auth/*`                              | POST   | 10 / 1 min                                         | Block 10 min      |
   | `/api/chat`                                | POST   | 60 / 1 min                                         | Managed Challenge |
   | `/api/bookings/lookup`                     | POST   | 20 / 10 min                                        | Block 10 min      |
   | `/api/webhooks/*`, `/api/whatsapp/webhook` | POST   | none (skip WAF challenge; signatures protect them) | Skip              |

   These sit on top of the app's own Postgres limits in `src/lib/http.ts` (code), which still hold
   if Cloudflare is bypassed.

6. Bot Fight Mode on (Super Bot Fight Mode on a paid plan: "definitely automated" = block,
   "likely automated" = challenge on `/api/holds` and `/api/auth/*` only). Verified bots allowed.
7. DDoS: Cloudflare's L3/L4/L7 DDoS protection is always on. Keep "Under Attack" mode as the
   first lever in an attack (section 5).
8. Lock the origin: in Vercel, enable Deployment Protection for preview URLs, and only expose the
   production domain. Optional: Vercel Firewall rule that rejects requests without Cloudflare's
   `cf-connecting-ip` header.

Check monthly: TLS grade A on SSL Labs, HSTS header present, WAF events reviewed (section 6).

## 2. Secrets and key rotation (ops, with code support)

Today secrets live in Vercel environment variables (encrypted at rest). On AWS they move to
Secrets Manager with a KMS customer-managed key, read at boot. Every secret rotates **every 90
days**, and at once after a staff exit or a suspected leak. Rotation is logged in the audit
sheet (date, secret, who).

| Secret                                              | What it protects                         | Rotation steps                                                                                                                                          |
| --------------------------------------------------- | ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `BETTER_AUTH_SECRET`                                | Session cookies and auth tokens          | Set a new 32+ byte value (`openssl rand -hex 32`), redeploy. All customer and staff sessions end; announce to staff first.                              |
| `TICKET_SIGNING_SECRET`                             | QR codes and booking access tokens       | Rotate between shows (late night). Old e-ticket links and QR codes stop verifying, so resend tickets for future shows from the admin bookings page.     |
| `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`            | Payments and refunds                     | Generate new keys in the Razorpay dashboard, update both together (and `NEXT_PUBLIC_RAZORPAY_KEY_ID`), redeploy, then revoke the old key.               |
| `RAZORPAY_WEBHOOK_SECRET`                           | Payment webhook signatures               | Edit the webhook in Razorpay with a new secret, update the env var, redeploy within minutes; failed deliveries retry and are de-duplicated.             |
| `WHATSAPP_TOKEN`                                    | Sending WhatsApp messages                | Create a new system-user token in Meta Business Manager, update, redeploy, revoke the old token.                                                        |
| `WHATSAPP_APP_SECRET`                               | Inbound webhook signatures               | Reset the app secret in the Meta app dashboard, update, redeploy at once (inbound messages fail signature checks in between).                           |
| `WHATSAPP_VERIFY_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID` | Webhook verification, sender id          | Verify token: change in Meta and env together. Phone number id is not secret; no rotation.                                                              |
| `RESEND_API_KEY`                                    | Ticket and OTP emails                    | New key in Resend (sending scope only), update, redeploy, delete the old key.                                                                           |
| `CRON_SECRET`                                       | `/api/cron/*` endpoints                  | New value in Vercel env **and** the GitHub secret `CRON_SECRET` (used by `.github/workflows/cron.yml`), redeploy.                                       |
| `GEMINI_API_KEY`                                    | The AI assistant                         | New key in Google AI Studio / GCP with an API restriction, update, redeploy, delete the old key. The guided fallback keeps the chat working in between. |
| `TMDB_API_KEY`                                      | Film data sync (build/scripts only)      | New key on themoviedb.org, update, delete the old key.                                                                                                  |
| `FIELD_ENCRYPTION_KEY`                              | Encrypted personal fields (see 3)        | See "Field key rotation" below.                                                                                                                         |
| `FIELD_ENCRYPTION_KEY_PREVIOUS`                     | Decrypt-only during a field key rotation | Set only during a rotation; remove when the re-encrypt finishes.                                                                                        |
| `DATABASE_URL`, `DATABASE_URL_UNPOOLED`             | Database access                          | Reset the role password in Neon (or RDS via Secrets Manager rotation Lambda), update both, redeploy.                                                    |

Field key rotation:

1. Generate a key: `openssl rand -base64 32`.
2. Set `FIELD_ENCRYPTION_KEY_PREVIOUS` to the current key and `FIELD_ENCRYPTION_KEY` to the new
   one. Redeploy. New writes use the new key; reads try the new key, then the previous one.
3. Re-encrypt every encrypted column in batches (decrypt with either key, encrypt with the new
   one) using a one-off script run with `pnpm exec tsx`.
4. When the script reports zero rows left on the old key, remove `FIELD_ENCRYPTION_KEY_PREVIOUS`
   and redeploy. Destroy the old key.

Never paste secrets into tickets, chat or logs. The app never logs them (code: `errorMessage()` in
`src/lib/http.ts` strips query parameters; OTPs only print in development).

## 3. Field encryption (code)

`src/lib/fieldcrypt.ts` encrypts personal data at rest on top of disk encryption.

- AES-256-GCM, a fresh 12-byte IV per value.
- Stored format: `v1:<iv>:<ciphertext+tag>`, both parts base64url.
- Key: `FIELD_ENCRYPTION_KEY`, 32 bytes, base64. `FIELD_ENCRYPTION_KEY_PREVIOUS` is tried for
  decryption during a rotation.
- Lookups use an HMAC-SHA256 blind index of the normalised value (lower-cased email, digits-only
  phone), so equality search works without decrypting.
- Used for phone and email in new tables (for example the staff alert contacts) and for staff
  two-step secrets.

Migrating older tables (ops plan, not done yet). The plaintext columns today are
`bookings` contact phone and email, `user.phone_number` and `user.email`,
`handoffs.callback_phone` and `conversations.external_id` (the WhatsApp number). Use
expand/contract so every step is reversible:

1. **Expand:** add `<col>_enc text` and `<col>_hash text` (indexed) next to each plaintext column.
   Write both the plaintext and the encrypted columns from the app.
2. **Backfill:** a script encrypts existing rows in batches of 1,000 (`where <col>_enc is null`),
   committing each batch, so it can stop and resume.
3. **Switch reads:** look-ups use `<col>_hash = blindIndex(input)` and display uses `decrypt()`.
   Ship, watch the error log for a week.
4. **Contract:** stop writing plaintext, then drop the plaintext column in a later release.

Better Auth looks users up by `user.email` and `user.phone_number` itself, so those two columns must
stay plaintext unless they are replaced by hashed identifiers (for example a synthetic email made
from the blind index) and the real values move to `_enc` columns. Do that only with a sign-in
regression run (`tests/security/auth-otp.test.ts`, `admin-auth.test.ts`).

## 4. Penetration testing (ops)

| When                                                                               | Who                                    | Scope                                                                                                                                                                                    |
| ---------------------------------------------------------------------------------- | -------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Before go-live                                                                     | A CERT-In empanelled auditor           | Public site, booking and payment APIs, chat and voice, WhatsApp webhook, admin panel (all four roles), staff sign-in and two-step, LLM prompt injection (OWASP LLM Top 10), cloud config |
| Every year, and after a major change (new payment flow, new channel, hosting move) | The same or another empanelled auditor | Same scope, plus a retest of open findings                                                                                                                                               |
| Every release                                                                      | CI (code)                              | Unit and security regression tests (`tests/security`, `tests/bot`), `pnpm audit --prod` reviewed monthly                                                                                 |

Process: give the auditor a staging environment with seeded data and one account per role, never
production customer data. Fix Critical and High before go-live; Medium within 30 days; Low within 90. Record each finding and fix commit in `SECURITY.md`, as done for the internal reviews.

## 5. Incident response (ops)

Severity:

| Level | Examples                                                                                | Response          |
| ----- | --------------------------------------------------------------------------------------- | ----------------- |
| SEV1  | Customer data exposed, payment tampering, admin account takeover, site down on a Friday | Now, all hands    |
| SEV2  | Bookings failing for one cinema, WhatsApp down, AI giving wrong prices                  | Within 30 minutes |
| SEV3  | One feature broken, error spike without customer impact                                 | Next working day  |

Roles: **Incident lead** (owns decisions and the clock), **Fixer** (engineering), **Comms** (staff,
customers, regulators), **Scribe** (timeline). One person can hold two roles in a small team; the
lead and the scribe should differ.

Steps:

1. **Detect.** Anomaly and error alerts reach on-call contacts on WhatsApp/email within 5 minutes
   (section 7), or a staff member reports it.
2. **Contain.** Pick the smallest lever: Cloudflare "Under Attack" mode, block an IP range, the AI
   kill switch in admin settings (guided quick-help stays on), turn off a coupon, disable a staff
   account, rotate a leaked secret (section 2), roll back the release (section 8).
3. **Preserve evidence** before changing data: export the audit log, `error_log`, relevant
   `webhook_events` and Vercel/Cloudflare logs for the window; take a Neon branch (snapshot) of the
   database. Store them in the incident folder with restricted access.
4. **Report.**
   - **CERT-In within 6 hours** of noticing a reportable incident (CERT-In Directions of 28 April
     2022: data breach or leak, unauthorised access, attacks on servers or apps, and the other listed
     types). Email `incident@cert-in.org.in` using the form on cert-in.org.in; send what is known
     and follow up.
   - **Data Protection Board and affected people**: for a personal data breach, tell each affected
     person without delay, and send the Board an intimation without delay and a full report
     **within 72 hours** (DPDP Act 2023 and DPDP Rules 2025): what happened, data and people
     affected, likely impact, what was done, and the contact point.
   - Razorpay or Meta, if their keys or webhooks are involved.
5. **Recover.** Fix, deploy, verify with the smoke test (`scripts/smoke.ts`) and a real booking.
6. **Review** within 5 working days: timeline, root cause, what worked, actions with owners.

Logs are kept **180 days in India** (CERT-In requirement): Vercel log drain to a store in
India (AWS S3 `ap-south-1` with a lifecycle rule), plus the in-database `audit_log` and `error_log`.

Contacts to keep current in this file's private copy: incident lead, on-call rota, CERT-In, the
Data Protection Officer / grievance officer, Razorpay and Meta support.

## 6. Weekly log review (ops)

Every Monday, the on-call engineer spends 30 minutes on:

- [ ] Admin `/admin/audit`: staff and role changes, policy, pricing, offer and settings edits,
      two-step resets, exports. Anything not expected gets a question to the person.
- [ ] Error log (admin monitoring page): top errors by count, anything new since last week.
- [ ] Failed sign-ins and rate-limit hits (`rate_limits` buckets `auth-*`, `holds*`, `lookup*`).
- [ ] Payment failures and refunds against the Razorpay dashboard.
- [ ] Cloudflare WAF and rate-limit events; new attack patterns.
- [ ] AI usage and cost on the analytics dashboard; unusual token use per conversation.
- [ ] Open complaints and privacy requests past their deadline.
- [ ] `pnpm audit --prod` (first Monday of the month).

Note the date, reviewer and anything found in the review log.

## 7. Monitoring and alerts (code + ops)

Code:

- Server errors are written to the `error_log` table (route, message without parameters, time).
- `/api/cron/monitor` runs **every 5 minutes**. It checks the error count, payment failures and
  complaints against the thresholds in admin settings and sends an alert to on-call contacts
  through WhatsApp (or email when WhatsApp is not configured). Repeat alerts for the same issue are
  held back.
- Vercel Hobby only runs crons daily, so the 5-minute trigger is a GitHub Actions schedule:
  `.github/workflows/cron.yml` calls the endpoint with `Authorization: Bearer $CRON_SECRET`.
  GitHub schedules can be a few minutes late under load; on Vercel Pro or AWS (EventBridge),
  move the schedule there.

Ops:

- Keep at least two on-call contacts with the anomaly alert switched on (admin settings).
- An uptime check (Better Stack, UptimeRobot or CloudWatch Synthetics) on `/en` and
  `/api/chat/config` every minute, alerting the same contacts.
- Test the alert path monthly: force an error on staging and confirm the WhatsApp alert arrives
  within 5 minutes.

## 8. Backups and rollback (ops)

Targets: **restore data within 4 hours**, **roll back a release within 10 minutes**.

Database (today: Neon):

- Neon keeps point-in-time history (7 days on the free plan, up to 30 on paid). Use a paid plan
  at launch with at least 7 days.
- Restore: in the Neon console, create a branch at the timestamp before the incident, check it,
  then either point `DATABASE_URL` at it (fastest) or copy the affected rows back.
- Nightly `pg_dump` to encrypted storage in India for longer retention (GitHub Action or a small
  job; keep 35 days).
- **Drill every quarter**: restore yesterday's state to a branch, run the smoke script against a
  preview deployment pointed at it, record the time taken. It must be under 4 hours.

Releases (Vercel):

- Every deploy is immutable. Roll back in the Vercel dashboard (Deployments → previous → "Instant
  Rollback") or with `vercel rollback <deployment-url>`. This takes under a minute.
- Migrations are **forward-only and expand/contract**: a release only adds columns and tables;
  dropping or renaming happens in a later release, once nothing reads the old shape. That keeps
  the previous build working against the new schema, so a code rollback never needs a database
  rollback.
- After a rollback, open an incident (section 5) if customers were affected.

On AWS the same targets hold with RDS PITR and ECS/Lambda version rollback (see `docs/INFRA.md`).
