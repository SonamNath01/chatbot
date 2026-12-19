# Security

Results of the pre-launch security review of Interval: the public site, booking and payment APIs,
the chat assistant, voice, WhatsApp and customer sign-in. The admin panel had a separate pass, covered
in [Admin panel](#admin-panel) below.

## Threat model

| Asset                                          | Who might attack it                                        | Main controls                                                                                                                                                                           |
| ---------------------------------------------- | ---------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Seat inventory                                 | Scalpers and bots that hold seats to block sales           | Unique-index holds, 10 seats per session per show, per-session and per-IP hold limits, holds expire                                                                                     |
| Money (orders, refunds)                        | Anyone who forges payment callbacks or tampers with prices | Server-side pricing and offer rules, HMAC-verified Checkout, payment-link and webhook signatures, `FOR UPDATE` idempotent fulfilment, `ALLOW_TEST_GATEWAY`                              |
| Customer bookings and PII (phone, email, name) | Strangers who enumerate booking codes or reuse links       | Signed, expiring access tokens; session, owner or staff checks; code plus contact for look-up; look-ups throttled per code and per contact; WhatsApp limited to the sender's own number |
| Customer and staff accounts                    | People brute-forcing OTPs and passwords                    | Better Auth OTP attempt caps, plus Postgres-backed per-phone and per-email limits on sends and guesses                                                                                  |
| Chat and LLM budget                            | Prompt injection and cost abuse                            | Every fact comes from tools, cancel and pay need an explicit user action, a per-conversation token budget, input-length caps, and per-session and per-IP limits                         |
| Site integrity                                 | XSS, clickjacking and CSRF                                 | React escaping, sanitised poster SVG, CSP, `frame-ancestors 'none'`, same-origin check on every unsafe `/api/*` call                                                                    |

Trust boundaries: browser → `proxy.ts` (CSRF, session cookie) → route handlers (Zod, rate limits,
access checks) → `lib/booking` (pricing and state machine) → Postgres. Razorpay and Meta webhooks
enter through signature checks over the raw body. Client IPs are trusted only from Vercel's
`x-real-ip`.

## What was tested

Each area was probed live against `pnpm dev` with curl and Node scripts, read through in code,
and, where it could be unit-tested, pinned with a Vitest regression in `tests/security/`.

- **CSRF:** cross-origin, missing `Origin`, `Origin: null`, spoofed `x-forwarded-host`, `..` and
  `%2e%2e` path tricks, and look-alikes of the exempt paths (`/api/authx`, `/api/whatsapp/webhooks-x`).
  Also Better Auth's own origin check.
- **IDOR:** booking view, PDF, ICS and WhatsApp ticket image, cancel and resend. Each was tried with
  no token, a garbage token, an expired token, a re-dated token, another booking's token, another
  session's cookie and a forged `x-ivl-sid` header. Also chat history, live, reset and hand-off from
  another session, posting into a foreign conversation, releasing another session's holds, and
  `/api/bookings/mine` while signed out.
- **Brute force:** booking look-up across rotating `x-forwarded-for` values, sessions and fresh chat
  conversations; OTP sends and guesses, and staff password guesses, across rotating IPs.
- **Payments:** forged and wrong-key webhooks, replays with the same and with new event ids, a
  failure event after capture, bad and mismatched Checkout signatures, concurrent verify and webhook
  (exactly one fulfilment), client-sent amounts, discounts, channel and inactive food items, offer
  channel rules, the test-gateway page and the test-complete endpoint.
- **Injection:** every raw `sql` template and `db.execute` call (all parameterised), the chat
  rich-text renderer (React nodes only), `dangerouslySetInnerHTML` (a static opening script and the
  poster SVG), the poster API, ICS line breaks, `Content-Disposition` filenames, and redirects
  (`link-callback`, Better Auth `callbackURL`, and `//host` paths in the proxy).
- **Chat and LLM:** prompt injection (covered by `tests/bot`), oversized messages and actions,
  a foreign `conversationId`, and voice upload size and type.
- **WhatsApp:** raw-body HMAC, replays (de-duplicated by `wamid`), staff-only simulator endpoints,
  and look-ups from a sender whose number does not match.
- **Secrets and config:** `pnpm build`, then the `.next` client chunks and prerendered output were
  searched for every secret's name and value from `.env`. The only hit was Better Auth's client
  library mentioning the `BETTER_AUTH_SECRET` name; no value was present. Also reviewed: console
  logging, cookie flags and security headers.
- **Dependencies:** `pnpm audit --prod`.

## Findings

| #   | Severity | Finding                                                                                                                                                                                                 | Status                                                                                | Commit               |
| --- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- | -------------------- |
| 1   | High     | `/pay/test/<bookingCode>` served any pending booking's access token and order id. Codes are short and guessable, so a stranger could read the name, phone and email, pay, and later cancel the booking. | Fixed: links use a random 128-bit id                                                  | `8820c1d`            |
| 2   | High     | With blank Razorpay keys the test gateway also ran in production, so anyone could get tickets without paying.                                                                                           | Fixed: `ALLOW_TEST_GATEWAY` (on in dev, off in production unless `1`)                 | `6abfd83`            |
| 3   | High     | Rate limits keyed on the first `x-forwarded-for` value, so a spoofed header made booking look-up (and every other IP limit) unlimited.                                                                  | Fixed: Vercel `x-real-ip` only                                                        | `5ac1270`            |
| 4   | Medium   | Booking look-up limits could be dodged through new chat conversations or sessions (the 5-try limit lived in each conversation).                                                                         | Fixed: 10 tries per 10 min per code and per contact, shared by web, chat and WhatsApp | `20cb184`            |
| 5   | Medium   | OTP sends and guesses were limited only per IP, in memory per instance, so rotating IPs allowed unlimited OTP sends and guesses.                                                                        | Fixed: per phone/email limits in Postgres (5 sends, 10 guesses per 15 min)            | `4828ca3`            |
| 6   | Medium   | A WhatsApp sender could look up and cancel any booking by typing its code and the owner's phone number.                                                                                                 | Fixed: WhatsApp look-ups use the sender's number only                                 | `429ba10`            |
| 7   | Medium   | Poster SVG put palette colours and the slug into markup without escaping. Anyone with catalog rights could plant a script in every public page (it is rendered inline) and in `/api/posters`.           | Fixed: hex-only colours, clean slug                                                   | `69d8f29`            |
| 8   | Medium   | No security headers: no CSP, clickjacking protection, Referrer-Policy (guest `?t=` tokens could leak through the referrer) or Permissions-Policy.                                                       | Fixed                                                                                 | `9fb87d3`            |
| 9   | Low      | `Origin: null` crashed the proxy (500). A spoofed `x-forwarded-host` passed the CSRF check (not exploitable from a browser). Exempt paths matched look-alike prefixes.                                  | Fixed                                                                                 | `96e00c8`            |
| 10  | Low      | Failed-query logs included the bound parameters (phones, emails, codes).                                                                                                                                | Fixed                                                                                 | `61d0c13`            |
| 11  | Low      | The voice upload was fully parsed before its size was checked, and any MIME type was accepted. Voice and holds had no per-IP limit, so fresh sessions could get around the limits.                      | Fixed                                                                                 | `c5a44c6`, `cf016f5` |
| 12  | Low      | The cron endpoint was open when `CRON_SECRET` was unset, and the secret was compared non-constant-time.                                                                                                 | Fixed: fails closed in production                                                     | `d4cd3a9`            |
| 13  | Low      | Analytics `props` had no key limit, so one request could store megabytes.                                                                                                                               | Fixed                                                                                 | `3f2f8f1`            |
| 14  | Low      | A carriage return in a film title could inject lines into the `.ics` file.                                                                                                                              | Fixed                                                                                 | `d667233`            |
| 15  | Info     | A malformed booking id returned 500 instead of 404.                                                                                                                                                     | Fixed                                                                                 | `7d6223a`            |
| 16  | Info     | Seat SSE events included the first 6 hex characters of the holder's session id.                                                                                                                         | Fixed                                                                                 | `3c3cdfc`            |

Confirmed sound, with regression tests added: booking and ticket access tokens, chat ownership,
webhook signature and de-dup, Checkout signatures, idempotent fulfilment, server-side pricing and
offers, parameterised SQL, the staff-only simulator, and WhatsApp raw-body HMAC.

## Residual risks

- **CSP allows `'unsafe-inline'` scripts.** Nonces would force every page to render dynamically,
  which conflicts with `cacheComponents`. React escaping and the fixes above are the XSS defence; the
  CSP still blocks foreign script hosts, plugins, framing and `<base>` hijacking.
- **Third-party media origins.** Film artwork loads from `https://image.tmdb.org` (`img-src` and
  `images.remotePatterns`, path `/t/p/**` only) and trailers embed from
  `https://www.youtube-nocookie.com` (`frame-src` only). Neither origin may run script on our pages;
  the trailer iframe runs in YouTube's own origin.
- **Off Vercel, IP limits share one bucket** (`clientIp()` returns `local`). This is safe but strict.
  If you host elsewhere, change `clientIp` to read your proxy's trusted header.
- **Seat-hold denial by botnets.** Per-IP limits slow a single host but not many. For launch, add
  Vercel BotID or a WAF rate rule on `POST /api/holds`.
- **Lock-out:** the per-code, per-contact and per-email limits let an attacker who knows a victim's
  code or address block their look-up or sign-in for 10–15 minutes. This was accepted in exchange for
  brute-force resistance.
- **Offer abuse:** bank offers trust the card BIN the customer enters, student and senior offers
  trust a declaration that is checked at the door, and "new customers only" is per phone or email.
  `usageLimit` is checked at quote time, so concurrent bookings can slightly exceed it. Use
  Razorpay's native offers for bank offers when going live.
- **`/api/payments/verify` `{ failed: true }`** lets anyone who knows an order id mark it failed. That
  only bumps the attempt counter, and a later capture still wins.
- **LLM cost:** the token budget is per conversation and conversations are free to create. Cost is
  bounded by the chat limits (40/min per session, 150/min per IP). Add a daily global cap if spend
  matters.
- **Dependencies:** `pnpm audit --prod` reports 1 moderate issue: `esbuild` ≤0.24.2 via
  `better-auth → drizzle-kit → @esbuild-kit`. It affects only esbuild's dev server, which never runs
  in production, and no patch or minor upgrade path exists.

## Admin panel

### Threat model

| Asset                                             | Who might attack it                                             | Main controls                                                                                                    |
| ------------------------------------------------- | --------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| Staff accounts                                    | Password guessers, anyone with a staff inbox or a copied cookie | Password-only staff sign-in, per-IP and per-email limits, sessions checked against the database on every request |
| Other cinemas' bookings, shows, screens and films | A manager or box office at another cinema                       | `requireStaff(permission)` in every action and route, then `assertCinemaScope` on the record's own cinema        |
| Chain-wide settings (pricing, policy, bot, FAQ)   | Cinema-scoped staff                                             | `pricing.write`, `policy.write`, `bot.write` and `staff.write` are super admin only                              |
| Customer PII in exports                           | Spreadsheet formula injection through names and titles          | Cells starting with `=`, `+`, `-`, `@`, tab or CR are prefixed with `'` (plain numbers are left alone)           |
| The bot                                           | Stored prompt injection through FAQ answers and film titles     | Only super admins write FAQs; the prompt marks tool results and the catalogue as data; tools enforce every rule  |
| Server capacity                                   | Oversized admin input                                           | Zod bounds on every action, bulk expansion stops at 600 shows                                                    |

Roles: super admin (everything), manager (one cinema: shows, screens, layouts, offers for that
cinema, refunds), box office (one cinema: bookings, check-in, inbox), analyst (read-only, all cinemas).

### What was tested

Against `pnpm dev` with Node scripts (Better Auth sign-in, then direct `Next-Action` POSTs and route
calls), and pinned in `tests/security/admin-*.test.ts`:

- **Authorisation matrix:** all 26 server actions and 9 admin route handlers as anonymous, analyst,
  box office, manager and super admin; every admin page for data leaking into the streamed shell.
  Every action re-checks its permission through `runAction`, independent of the page.
- **IDOR:** an Ahmedabad manager and box office against Surat bookings (resend, cancel, refund),
  shows (create, cancel, delete), screens (edit, move), layouts, the cinema, offers and the bookings
  export `?cinema=`. Inbox conversation ids are chain-wide by design (see residual risks).
- **Escalation:** a manager creating or promoting a super admin, and editing their own role.
- **Staff sign-in:** limits, cookie flags (`HttpOnly`, `SameSite=Lax`, `Secure` over https),
  sign-out with a copied cookie, and customer OTP sessions against admin routes.
- **XSS:** every admin and chat render path uses React text nodes; the only `dangerouslySetInnerHTML`
  are the static opening script and the sanitised poster SVG. Links come from ids or validated
  `https://` URLs.
- **Check-in:** forged and re-signed QR codes, replays, cancelled bookings and the wrong cinema.
- **Inbox SSE:** anonymous, customer and analyst subscriptions to the inbox and conversation streams.
- **CSRF:** cross-origin and `Origin: null` POSTs to server actions (Next.js refuses them) and to
  `/api/admin/*` (the proxy refuses them).
- **Input:** layout JSON (size, duplicate and out-of-grid seats), bulk show size, pricing and offer
  ranges (prices clamp at ₹0 and discounts at the order total).

### Findings

| #   | Severity | Finding                                                                                                                           | Status                                                         | Commit    |
| --- | -------- | --------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- | --------- |
| A1  | High     | A staff account could sign in with the customer email OTP, skipping the staff password: admin access needed only the staff inbox. | Fixed: email-OTP sign-in, verify and reset refuse staff emails | `bd93bf6` |
| A2  | Medium   | Sign-out, a password reset or a revoked session left a copied cookie working for 5 minutes (Better Auth cookie cache).            | Fixed: staff checks bypass the cookie cache                    | `a34339b` |
| A3  | Medium   | A cinema manager could rewrite chain-wide bot settings and every FAQ answer (shown on `/help` and fed to the bot at all cinemas). | Fixed: `bot.write` is super admin only                         | `ca16f28` |
| A4  | Medium   | A manager could archive or edit a film scheduled at other cinemas, pulling it from their listings.                                | Fixed: only for films playing at their own cinema              | `abd53d0` |
| A5  | Medium   | FAQ answers and film titles reached the model with no rule marking them as data (stored prompt injection).                        | Fixed: rule covers tool results and the catalogue              | `7d40046` |
| A6  | Low      | Bulk scheduling built every slot (about 500,000 objects, hundreds of MB) before applying the 600-show cap.                        | Fixed: expansion stops at the cap; inputs bounded              | `88ac3af` |
| A7  | Low      | Check-in at the wrong cinema returned the other cinema's customer name, seats and booking id for any typed code.                  | Fixed                                                          | `280e7f4` |
| A8  | Low      | CSV exports did not defuse cells starting with tab or carriage return, and prefixed plain negative numbers.                       | Fixed                                                          | `767b5c1` |
| A9  | Low      | No upper bound on staff passwords (a megabyte straight into the hash) or layout exit row labels.                                  | Fixed                                                          | `9eecadb` |

Confirmed sound, with regression tests: the role matrix for every action, cinema scoping of
bookings, shows, screens and layouts, staff escalation, check-in signatures, replays and cancelled
tickets, inbox stream access, and CSRF on actions and routes. `RATE_LIMIT_DISABLED=1` now also turns
off Better Auth's in-memory limiter, for e2e runs only (`9e69bec`).

### Residual risks

- **The inbox is chain-wide.** Conversations carry no cinema, so any box office can read and reply to
  any chat, and can reply in a chat another staff member accepted. Scope it if cinemas get separate
  desks.
- **Analysts export customer PII** (name, phone, email) for every cinema through the bookings CSV.
  This matches "read-only", but consider masking contacts for analysts.
- **Managers still create chain-wide films** and can edit films not yet scheduled elsewhere; titles
  are public and appear in the bot's catalogue. The data rule and tool limits bound the impact.
- **Staff sessions last 30 days** with no idle timeout and no second factor. Add 2FA (Better Auth
  `twoFactor`) and a shorter staff session before launch.
- **Audit writes follow the change**, outside its transaction: a failed audit insert leaves an
  unlogged change (the action reports an error).
- **Super admins are fully trusted**: they can set any price rule, offer or policy within the
  validated ranges.
- **Cinema scoping fails open for a manager without a cinema.** The staff form cannot create one,
  but a manual database edit could.
