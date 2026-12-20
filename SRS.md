# Software Requirements Specification: Max Cinema and Maxi

| Item | Value |
| --- | --- |
| Product | Max Cinema web platform (code name "Interval"), with the Maxi assistant |
| Document | Software Requirements Specification (SRS), IEEE Std 830-1998 layout |
| Version | 1.1 |
| Date | 20 December 2026 |
| Repository | `interval-cinema` (Next.js 16 app) |
| Status of the build | Demo deploy: built-in test payment gateway, real Razorpay not yet switched on |

This SRS describes the system as built. Every requirement was taken from the project documents
(ARCHITECTURE.md, MONEY-FLOW.md and internal project notes) and checked
against the code in `src/`. Only features marked **done** or **partial** in the client feature list are
specified. Partial items say so in the requirement text.

Contents

1. [Introduction](#1-introduction)
2. [Overall description](#2-overall-description)
3. [Specific requirements](#3-specific-requirements)
4. [System models (diagrams)](#4-system-models-diagrams)
5. [Appendix](#5-appendix)

---

## 1. Introduction

### 1.1 Purpose

This document specifies the functional and non-functional requirements of the Max Cinema platform:
a cinema booking website, the Maxi AI chat assistant, a WhatsApp bot, a lobby kiosk, an embeddable
chat widget and a staff admin panel. It is written for:

- the client (Max Cinema management), to confirm what the system does;
- developers and testers, as the baseline for changes, test cases and acceptance;
- examiners and reviewers, as a structured record of the design (use cases, DFDs, ER, UML).

### 1.2 Scope

Max Cinema is a cinema chain in Gujarat (Ahmedabad, Surat, Vadodara, Rajkot). The software lets
customers find films and shows, pick seats on a live seat map, pay, receive a signed e-ticket,
cancel or change bookings, raise complaints and manage their privacy choices. The same booking
rules serve four customer channels: the website, the Maxi chat (on the site, on a kiosk and inside
other websites through a one-line script) and WhatsApp. Staff use an admin panel for bookings,
check-in, the live support inbox, catalogue, pricing, policy, complaints, privacy and analytics.

Main goals:

- One booking engine (`src/lib/booking`) for every channel, so the assistant can never invent a
  price, seat or policy.
- Safe AI: the assistant answers from tool data, masks personal data before any model call, and
  falls back to a rule-based guided mode when the AI is off or over budget.
- Indian legal fit: GST-inclusive pricing and invoices, Consumer Protection (E-Commerce) Rules 2020
  grievance timelines, and DPDP-style consent and data rights.

**Out of scope** (listed as "not code" in the client feature list; no software requirement is set for them):
fully spoken booking over the phone (only the phone menu in FR-CHN-06 is built), Meta verified-business approval, Indian Sign Language videos (only the player slot
exists), ISO 27001 badges, Cloudflare/DDoS set-up, AWS Mumbai hosting and AWS PostgreSQL/Redis/S3/SQS
provisioning, secrets-manager key rotation, external penetration tests, CERT-In and Data Protection
Board incident reporting, backup and rollback runbooks, and joining the National Consumer Helpline
convergence programme.

### 1.3 Definitions, acronyms and abbreviations

| Term | Meaning |
| --- | --- |
| Maxi | The AI chat assistant (mascot: an animated ticket) |
| My Max | Customer account identified by a verified mobile number, no password |
| Max Club | Loyalty points programme |
| Max Pass | Monthly subscription with member prices |
| Guided mode | Rule-based chat state machine used when the AI is off, unavailable or over budget |
| AI mode | Chat turn answered by Gemini with function calling over the booking tools |
| Hold | Temporary lock of seats for one browser session (default 8 minutes) |
| Breakdown | Frozen price snapshot stored on a booking; all later maths uses it |
| Fulfilment | The single step that turns a captured payment into a paid booking (`fulfilPayment`) |
| Hand-off | Transfer of a chat from Maxi to a human agent |
| Brain | Daily AI and rules jobs: quality scores, FAQ learning, drafts, forecasts |
| Paise | Integer money unit; 100 paise = 1 rupee |
| `ivl_sid` | Anonymous session cookie that owns holds, chats and OTP verifications |
| API | Application Programming Interface |
| CSP | Content Security Policy |
| DLT | Distributed Ledger Technology registry that Indian telecoms use to approve SMS senders and message templates |
| CSRF | Cross-Site Request Forgery |
| DFD | Data Flow Diagram |
| DPDP | Digital Personal Data Protection Act, 2023 (India) |
| ERD | Entity Relationship Diagram |
| F&B | Food and beverage |
| GST, CGST, SGST | Goods and Services Tax; central and state parts |
| HMAC | Hash-based Message Authentication Code |
| IDOR | Insecure Direct Object Reference |
| IST | India Standard Time (UTC+5:30) |
| IVR | Interactive Voice Response: a phone menu answered by key presses |
| LLM | Large Language Model |
| MCP | Model Context Protocol |
| NCH | National Consumer Helpline |
| NDJSON | Newline-delimited JSON (chat stream format) |
| OTP | One-Time Password |
| PII | Personally Identifiable Information |
| PoW | Proof-of-work challenge used instead of a CAPTCHA |
| POS | Point-of-sale (box office) system |
| PWA | Progressive Web App |
| RBAC | Role-Based Access Control |
| RCS | Rich Communication Services (Google business messaging) |
| RTL | Right-to-left script layout |
| SLA | Service Level Agreement (complaint deadlines) |
| SSE | Server-Sent Events |
| STT, TTS | Speech-to-text, text-to-speech |
| TMDB | The Movie Database (film metadata and posters) |
| TOTP | Time-based One-Time Password (staff two-step code) |
| UPI, VPA | Unified Payments Interface; Virtual Payment Address |

### 1.4 References

| # | Reference |
| --- | --- |
| R1 | IEEE Std 830-1998, Recommended Practice for Software Requirements Specifications |
| R2 | `ARCHITECTURE.md`: system layout, flows, data model, security architecture |
| R3 | `MONEY-FLOW.md`: pricing, payments, refunds, ledger |
| R5 | Client feature list with per-item status (20 Dec 2026, internal) |
| R6 | Internal security review: threat model and findings |
| R7 | "Nightshow" design system (internal) |
| R8 | Internal notes on LLM guardrails, security operations and infrastructure |
| R9 | Consumer Protection (E-Commerce) Rules, 2020 (India) |
| R10 | Digital Personal Data Protection Act, 2023 (India) |
| R11 | OWASP Top 10 for LLM Applications |
| R12 | Razorpay API (Orders, Payment Links, QR Codes, Refunds, Webhooks); Meta WhatsApp Cloud API; Google Gemini API; Resend API; TMDB API |

### 1.5 Overview of this document

Section 2 gives the product context, user classes, environment and constraints. Section 3 lists
the functional requirements by module (IDs `FR-<MODULE>-nn`), the external interfaces and the
non-functional requirements (IDs `NFR-<AREA>-nn`). Section 4 holds the system models: use case
diagrams, DFDs (levels 0, 1 and 2), ER diagram, class diagram, activity, sequence and state
diagrams, and the deployment diagram. Section 5 has the traceability matrix and a glossary.

---

## 2. Overall description

### 2.1 Product perspective

Max Cinema is a new, self-contained product. One Next.js 16 application, hosted on Vercel, serves
the public site, the chat (web, kiosk, embed), the WhatsApp webhook, My Max and the admin panel.
Postgres (Neon in production) is the single source of truth. Every outside service is optional:
with no keys the app runs on a built-in test payment gateway, a guided (no-AI) bot and a console
"sink" for messages. A demo switch (`DEMO_MODE=1`) makes such a deploy easy to try and turns itself
off as soon as any Razorpay key is set.

```mermaid
flowchart LR
  subgraph People["People and client devices"]
    GC(["Guest customer"])
    MM(["My Max member"])
    KU(["Kiosk user"])
    WU(["WhatsApp user"])
    TP(["Third-party website visitor"])
    PC(["Phone caller"])
    ST(["Staff"])
  end
  subgraph App["Max Cinema app on Vercel"]
    SITE["Public booking site"]
    CHAT["Maxi chat engine"]
    ACC["My Max account"]
    ADM["Staff admin panel"]
    ENG["Booking engine"]
    CARE["Care and privacy"]
    JOBS["Cron job routes"]
    PHONE["Phone line webhook"]
  end
  DB[("Postgres on Neon")]
  RZ["Razorpay or test gateway"]
  GEM["Google Gemini"]
  WA["WhatsApp Cloud API"]
  RS["Resend email"]
  TM["TMDB"]
  TW["MSG91 or Twilio"]
  CR["Vercel Cron and GitHub Actions"]
  GC --> SITE
  GC --> CHAT
  MM --> ACC
  KU --> CHAT
  TP --> CHAT
  WU --> WA
  WA --> CHAT
  ST --> ADM
  SITE --> ENG
  CHAT --> ENG
  ACC --> ENG
  ADM --> ENG
  SITE --> CARE
  CHAT --> CARE
  ADM --> CARE
  ENG --> DB
  CARE --> DB
  CHAT --> DB
  ENG --> RZ
  RZ --> ENG
  CHAT --> GEM
  ENG --> WA
  ENG --> RS
  SITE --> TM
  ENG --> TW
  PC --> TW
  TW --> PHONE
  PHONE --> WA
  CR --> JOBS
  JOBS --> ENG
  JOBS --> CARE
```

### 2.2 Product functions (summary)

1. **Discover**: films, show times, cinemas, prices, offers, FAQs, recommendations, alerts.
2. **Book**: live seat map, seat holds, mobile OTP, quote, checkout, food, pay at counter, split pay.
3. **Pay**: Razorpay Checkout, payment links, UPI QR, credits (gift card, points, wallet, Max Pass),
   GST invoice; built-in test gateway for demos.
4. **Ticket**: signed QR e-ticket, PDF, calendar file, look-up, resend, door check-in.
5. **Cancel and refund**: policy quote, full or partial cancel, change show or seats, automatic
   refunds, refund to wallet, refunds for cinema-cancelled shows.
6. **Converse**: Maxi on web, kiosk, embed and WhatsApp, in AI or guided mode, with voice and
   33-language support (3 live), hand-off to staff, and a phone menu that sends a booking link.
7. **Care**: complaints with SLA routing and escalation, tracking, reopen, safety reports, lost and
   found, in-cinema help.
8. **Privacy**: per-purpose consent, append-only consent log, rights requests, parent consent,
   "my data" download.
9. **Account**: My Max profile, points, gift cards, Max Pass, referrals, waitlist, push.
10. **Administer**: staff sign-in with two-step, roles, audit, inbox, catalogue, pricing, offers,
    policy, bot settings, analytics, alerts, A/B tests, campaigns.
11. **Automate**: scheduled jobs for holds, reminders, escalation, refund retries, monitoring, reports,
    log retention and AI drafts.

### 2.3 User classes and characteristics

| User class | Description | Access and identity | Technical skill |
| --- | --- | --- | --- |
| Guest customer | Anyone using the site or chat without signing in | Anonymous `ivl_sid` cookie; owns holds and chats in this browser; manages bookings through a signed link or code plus phone/email | Low to medium; mobile-first |
| My Max member | Customer who verified a mobile number by OTP in this browser | OTP-verified phone bound to `ivl_sid` for 30 days, or Better Auth phone/email OTP | Low to medium |
| Kiosk user | Walk-in customer at a lobby touch screen | Anonymous; session wiped after 90 s idle plus 15 s warning | Low; touch only |
| WhatsApp user | Customer messaging the official WhatsApp number | Sender's WhatsApp number counts as a verified mobile | Low; buttons and lists, no seat map |
| Box office staff (`box_office`) | Counter and floor staff at one cinema | Email + password + TOTP; scoped to their cinema | Medium |
| Manager (`manager`) | Cinema manager | As above; own cinema; shows, offers, refunds, campaigns | Medium |
| Analyst (`analyst`) | Read-only reporting user | As above; all cinemas, read-only | Medium to high |
| Super admin (`super_admin`) | Head office administrator | All permissions: pricing, policy, bot, staff, audit, security, brand | High |
| Razorpay | Payment gateway | Server API keys; signed webhooks | External system |
| Google Gemini | LLM, STT and TTS provider | API key; receives masked text only | External system |
| WhatsApp Cloud API (Meta) | Messaging channel | Token, phone number id; signed webhooks | External system |
| Resend | Email delivery | API key | External system |
| TMDB | Film data and posters | API key for the snapshot script; images loaded from `image.tmdb.org` | External system |
| MSG91 or Twilio | Backup SMS; Twilio also carries the phone line | API keys; DLT template IDs for SMS; Twilio signature on the voice webhook | External system |
| Cron (Vercel Cron, GitHub Actions) | Scheduler for background jobs: Vercel Cron for the two daily jobs, GitHub Actions for the 5, 10 and 15-minute jobs | `Authorization: Bearer CRON_SECRET` | External system |

### 2.4 Operating environment

| Layer | Environment |
| --- | --- |
| Hosting | Vercel (Node.js functions, CDN, Vercel Cron for daily jobs); GitHub Actions for the frequent crons; region matched to the database (for example `sin1`) |
| Database | Neon Postgres in production (pooled and direct URLs); `postgres:17-alpine` in Docker locally; CI on `postgres:16-alpine` |
| Framework | Next.js 16.5 (App Router, `cacheComponents`, `proxy.ts`), React 19.3, TypeScript (strict), Tailwind CSS 4.3 |
| Libraries | Drizzle ORM, postgres.js, Better Auth, `@google/genai`, `razorpay`, `resend`, Zod 4, date-fns(-tz), `qrcode`, `jspdf`, `motion`, `sharp`, `@vercel/analytics`, `@vercel/speed-insights` |
| Customer clients | Current mobile and desktop browsers (Android, iOS, Windows, macOS); installable PWA; WhatsApp app |
| Kiosk | Touch-screen device running a current browser, full screen on `/[locale]/kiosk` |
| Staff clients | Desktop or phone browser; admin installable as its own PWA; camera with `BarcodeDetector` for QR check-in (typing the code is the fallback) |
| Package manager | pnpm 10.20 |

### 2.5 Design and implementation constraints

- **Single booking engine.** All channels must call `src/lib/booking`; prices are computed only on
  the server.
- **Money as integer paise**; times stored as `timestamptz` in UTC and shown in IST.
- **Serverless**: no long-lived in-memory state; rate limits, AI budgets and PoW counters live in
  Postgres (`rate_limits`). Realtime uses Postgres `LISTEN/NOTIFY` over a direct (unpooled)
  connection, because Neon's pooler cannot hold `LISTEN`.
- **Next.js 16 conventions** (`proxy.ts`, `after()`, `"use cache"`); the CSP keeps
  `'unsafe-inline'` scripts because nonces would make every cached page dynamic.
- **Vercel plan**: Hobby allows only daily Vercel crons, so the 5, 10 and 15-minute jobs run from
  GitHub Actions (`.github/workflows/cron.yml`) and only the two daily jobs are in `vercel.json`.
- **Guarded state changes**: every status column that matters changes only through `move()` in
  `src/lib/states.ts`, a conditional update from the allowed previous states.
- **WhatsApp rules**: outside Meta's 24-hour window only approved templates may be sent.
- **Razorpay minimums**: payment links need at least 15 minutes of validity; at least ₹1 must be
  charged (`MIN_PAY_PAISE = 100`).
- **Legal**: Consumer Protection (E-Commerce) Rules 2020 timelines (acknowledge 48 h, resolve within
  one month); DPDP-style consent per purpose; GST rules for tickets (12% up to ₹100, else 18%), food
  (5%) and fees (18%).
- **Design system**: "Nightshow" tokens and components; banned fonts and patterns
  apply to all new screens.
- **Code style**: strict TypeScript, ESLint and Prettier; Zod validation of every request body,
  tool argument and webhook payload.

### 2.6 Assumptions and dependencies

- Payments run on the built-in test gateway until the owner adds Razorpay keys
  (`ALLOW_TEST_GATEWAY=1` on the demo). No real money moves in the current build.
- Without WhatsApp keys, OTPs cannot be delivered on a deploy, so My Max sign-in is unavailable and
  checkout skips the phone-code step, unless `DEMO_MODE=1`, which shows the code on screen.
- SMS goes out only with MSG91 or Twilio keys and a DLT-approved template ID for each message kind.
- Without `GEMINI_API_KEY`, Maxi runs in guided mode, voice is off and brain jobs use rules.
- Without `RESEND_API_KEY`, emails are stored in the `notifications` outbox as `sink`.
- Complaint photo storage needs `CARE_STORAGE=s3` (or `local` off Vercel); the Vercel default is
  `none`, which refuses uploads.
- Film data comes from a committed TMDB snapshot (`scripts/films.snapshot.json`); refreshing it
  needs `TMDB_API_KEY`.
- Production boot requires `DATABASE_URL`, `BETTER_AUTH_SECRET`, `TICKET_SIGNING_SECRET`,
  `NEXT_PUBLIC_APP_URL` (secrets, and `CRON_SECRET` when set, at least 32 characters and not a
  placeholder), and refuses a partial set of the three Razorpay keys. `FIELD_ENCRYPTION_KEY` and
  `CRON_SECRET` are needed for encrypted data and crons.
- The frequent crons need the GitHub repository secrets `APP_URL` and `CRON_SECRET`.
- Client IPs are trusted only from Vercel's `x-real-ip`; hosted elsewhere, IP limits share one bucket.
- Languages other than English, Hindi and Gujarati are machine-drafted and stay in draft (English
  replies) until a native reviewer signs them off.

---

## 3. Specific requirements

### 3.1 Functional requirements

Priority scale (from the client's tiers in the client feature list): **High** = Demo or Launch, **Medium** =
Phase 1.1, **Low** = Phase 2 or Phase 3. Items without a client tier are rated by their role in the
system. "Partial" means part of the feature is built; the gap is named.

#### 3.1.1 Catalogue and discovery (CAT)

| ID | Requirement | Inputs | Processing | Outputs | Priority |
| --- | --- | --- | --- | --- | --- |
| FR-CAT-01 | Show films now showing and coming soon, with a 7-day date strip and Now/Coming soon tabs. | Locale, city, date | Read films through cached helpers (`"use cache"`, tag `films`); admin changes revalidate | Poster rails and grids with TMDB art; "notify me" on coming-soon films | High |
| FR-CAT-02 | List show times by film, city and date with language, format, certificate and running time. | Film, city, date, filter chips (language, format, time of day, price) | `getShowtimes()` reads shows, booked and held counts and price rules, always fresh | Showtime chips with lowest price, availability bar, "fast filling" / "sold out" / "80% booked" tags | High |
| FR-CAT-03 | Show a film detail sheet. | Film slug | Load film, languages, formats; tint page from backdrop; Hindi and Gujarati synopses come from TMDB's translations and fall back to English where TMDB has none | Poster, trailer (youtube-nocookie), cast, certificate, languages, formats, rating, short summary in en/hi/gu | Medium |
| FR-CAT-04 | Search films across scripts and by star or director. | Query text | Fuzzy match on English, Gujarati and Devanagari titles and aliases, with transliteration | Ranked film list | Medium |
| FR-CAT-05 | Show cinemas with details and a map. | City, optional customer location | Read cinemas, screens, amenities, accessibility; compute distance | Address, phone, screens, facilities, parking, family information, map link, map view with distance | High |
| FR-CAT-06 | Show current offers on the site and in chat. | Locale | Read active offers inside their validity dates | Offer cards (benefit shown large) | High |
| FR-CAT-07 | Show approved FAQs in three languages. | Locale, topic | Read active FAQs | Expandable FAQ list on `/help` and in chat | High |
| FR-CAT-08 | Let customers sign up for "bookings open" and re-release alerts. | Film, verified mobile, consent | Store `site_alerts` only for a verified mobile; account cron sends the alert; the film snapshot includes six re-release classics, some playing now and some returning soon | Confirmation; later WhatsApp alert | Low |
| FR-CAT-09 | Recommend films ("Help me choose") and build an evening plan ("Plan my evening"). | Mood, genre, language, format, price; or one free-text question | Rank films and shows from catalogue data; pick seats and a combo | Suggestions with show, seats and combo | Medium |
| FR-CAT-10 | Provide special line-ups and filters: festivals (Navratri, Diwali, Uttarayan, Eid), events (cricket, concerts, comedy, gaming), family and regional filters, accessibility filters. | Filter choice | Filter shows by `show_events`, film flags, certificate, runtime, language, seat types, audio description flag | Filtered film and show lists | Medium |
| FR-CAT-11 | Accept verified viewer reviews. | Rating, text, booking access | Allow one review per booking, only for ticket holders after the show ends | Stored review shown on the film | Low |

#### 3.1.2 Seat selection and booking (BOOK)

| ID | Requirement | Inputs | Processing | Outputs | Priority |
| --- | --- | --- | --- | --- | --- |
| FR-BOOK-01 | Show a live seat map for a show. | Show id, session id | `getSeatMap()` releases expired holds for the show, then returns every seat with state (`available`, `held`, `booked`, `mine`) and price after any deal; client subscribes to `/api/shows/[id]/live` (SSE) | Seat map that updates without reload | High |
| FR-BOOK-02 | Hold selected seats for the session, all or nothing. | Show id, seat ids | Refuse a cancelled show; one transaction; unique index `(show_id, seat_id)` decides races; refuse seats in active `booking_seats`; max 10 seats per session per show; one shared expiry (default 8 min); publish `show:<id>` | `200 {ok, expiresAt}` or `409 SEAT_UNAVAILABLE` with seat labels | High |
| FR-BOOK-03 | Release seats when the customer removes them or the hold expires. | Seat ids, or time | Delete holds; expired holds are cleared on every seat-map read and by the maintenance cron; broadcast freed seats | Seats return to `available` for everyone | High |
| FR-BOOK-04 | Provide seat-picking aids. | Taps, keys, seat count, price limit | Best available, tap a row letter for best seats together, undo and clear, price filter, pinch to zoom, hall mini-map, seat details on tap, special seat icons (wheelchair, companion, couple, recliner), arrow keys, light vibration on phones, view from seat | Selected seats | High |
| FR-BOOK-05 | Remember seat preferences and offer "same seats as last time". | Verified phone, preferences (aisle, middle, away from front, near exit) | Store in profile prefs; `/api/me/repeat` finds the previous seats | Pre-selected seats | Low |
| FR-BOOK-06 | Show booking progress and the hold countdown. | Booking step, hold expiry | Steps Seats, Details, Pay, Ticket; draining timer (amber under 2 min, coral under 30 s) | Progress bar and "Seats held for m:ss" | High |
| FR-BOOK-07 | Collect customer details and terms acceptance. | Name, mobile, optional email, terms tick, saved-details consent | Validate; prefill for returning customers only with `saved_details` consent; "Book now" disabled until terms are ticked | Contact block for checkout | High |
| FR-BOOK-08 | Verify a new mobile number by OTP before checkout. | Phone, 6-digit code | If a phone is given and `otpRequired` is on: send code on WhatsApp, valid 5 min, 5 attempts, stored as HMAC; skip if the signed-in account already owns that verified number, or if no channel can deliver codes | Verified flag for this `ivl_sid` (30 days) | High |
| FR-BOOK-09 | Quote the order on the server. | Held seats, food, offer code, credits | `quoteOrder()`: price rules, deal, food, one offer, fee and GST, credits; the client never sends a price | Price breakdown | High |
| FR-BOOK-10 | Create a booking and a payment order. | Show id, contact, food, offer code, pay mode, credits | `createBooking()`: refuse a cancelled show, re-quote from live holds, expire older pending booking for this session and show, insert `pending` booking with frozen breakdown, extend holds to the payment grace (8 min), reserve credits, create gateway order and `payments` row. Limits: 6 bookings per mobile per hour, checkout 10/min per session and 20/hour per mobile | `{bookingId, orderId, keyId, accessToken}` | High |
| FR-BOOK-11 | Allow "reserve now, pay at counter". | `payMode: "counter"`, mobile | Needs a mobile; hold 30 min but never later than 60 min before the show; refused if under 10 min remain; works without an online gateway | Pending booking with `counter_` order; staff later marks it paid | Low |
| FR-BOOK-12 | Allow group booking with split payment. | `payMode: "split"`, number of shares, mobile | One gateway order per share (`floor(total/n)`, share 1 takes the remainder), 30 min; booking is paid when all shares are paid; unpaid shares are voided if the organiser pays in full; paid extra shares are refunded by the sweep | Share links for friends (UPI) | Low |
| FR-BOOK-13 | Pre-order food and order interval snacks. | Items and quantities (1 to 20 per line), pick-up time | Food priced from active `fnb_items`; interval snacks are a separate paid order (`booking_orders.kind = snacks`) | Food on the booking or a snack order | Medium |
| FR-BOOK-14 | Offer upgrades at checkout. | Booking context | `/api/checkout/upgrades` offers recliner upgrade and quieter-show discount | Upgrade choices | Low |
| FR-BOOK-15 | Keep a waitlist for sold-out shows. | Show, own verified mobile | Accept a join only when the show can't seat the party (otherwise `409`, and WhatsApp offers a "pick seats" button); store `waitlist`; account cron tells waiting customers when seats free up; rejoining starts a fresh notice | Waitlist confirmation; alert later | Medium |
| FR-BOOK-16 | Take private screening, party, school and corporate bulk enquiries. | Enquiry form | Store `sales_enquiries`; notify sales | Enquiry reference | Low |

#### 3.1.3 Payments and pricing (PAY)

| ID | Requirement | Inputs | Processing | Outputs | Priority |
| --- | --- | --- | --- | --- | --- |
| FR-PAY-01 | Price each seat from configurable rules. | Show (cinema, format, IST day, IST start minute), seat category | `priceSeat()`: one `set` base chosen by priority then specificity, add every matching `add`, apply `percent` rules in order, round to whole rupees; wheelchair and companion seats priced as Classic | Seat price in paise | High |
| FR-PAY-02 | Apply last-minute and quiet-show deals when switched on. | Show start, occupancy, booking settings | Last-minute: within 120 min, 20% off; quiet show: within 36 h and occupancy under 0.2, 10% off; last-minute wins; both off by default | Discounted seat price | Low |
| FR-PAY-03 | Apply one offer code per booking with rules and clear reasons. | Code, booking context, mobile | `evaluateOffer()` checks active, dates, usage and per-user limits, new customers, channel, ticket counts, day, time, format, cinema, category, card BIN, work email domain, student/senior declaration, minimum subtotal; benefit types `percent`, `flat`, `bogo`, `seat_price`, `fnb_combo`; needs a mobile; at most 6 redemptions per mobile per 30 days | Discount or a reason it does not apply | High |
| FR-PAY-04 | Show the full price, with taxes and fees, before payment. | Breakdown | GST is inside ticket (12% up to ₹100, else 18%) and food (5%) prices; convenience fee ₹30 per ticket plus 18% GST is added on top; rates editable in `booking.taxes` | Itemised summary (sticky on scroll) | High |
| FR-PAY-05 | Apply customer credits. | Max Pass, gift card code, points to use, wallet | In order Pass, gift card, points, wallet; each clamped so ₹1 is left to pay; reserved under an advisory lock per balance. Chat and WhatsApp bookings do not use credits | Reduced total; ledger debits | Low |
| FR-PAY-06 | Choose the payment gateway. | Environment keys, `ALLOW_TEST_GATEWAY`, `NODE_ENV` | Razorpay when both key id and secret are set; any Razorpay key turns the test gateway off, so a half-set pair refuses online payment (and production refuses to start without all three Razorpay keys once one is set); otherwise the test gateway if enabled; otherwise refuse online payment and point to the box office; pay at counter works either way | Gateway name | High |
| FR-PAY-07 | Verify Razorpay Checkout results. | `order_id`, `payment_id`, `signature` | HMAC-SHA256(`order_id|payment_id`, key secret), constant-time compare; ask Razorpay whether the payment is captured; fulfil only a captured payment, otherwise answer `processing` and let the webhook fulfil it; a `{failed: true}` report is recorded only for someone who can pay the order | `{status: fulfilled, accessToken}` or `{status: processing}` | High |
| FR-PAY-08 | Accept payment and refund webhooks safely. | Raw body, `x-razorpay-signature`, `x-razorpay-event-id` | HMAC over the raw body with `RAZORPAY_WEBHOOK_SECRET`; insert event id into `webhook_events` (duplicate stops); handle `payment.captured`, `order.paid`, `payment_link.paid`, `qr_code.credited`, `payment.failed`, `refund.processed`, `refund.failed`; refund events update full refunds, change and goodwill refunds, each part of a split refund and stray-capture refunds; if handling fails, the event row is removed so the provider's retry runs | `{ok}` or `{ok, duplicate}`; 400 without secret or header | High |
| FR-PAY-09 | Turn a captured payment into a ticket exactly once. | Order id from verify, webhook, link callback, counter settle or split completion | `fulfilPayment()`: lock payment and booking `FOR UPDATE` and the show `FOR SHARE`; if already captured return `already` (a different payment id is a second payment, see FR-PAY-14); delete session holds; check no other hold or active seat; insert `booking_seats` (partial unique index is the last guard); set `paid`; record offer redemption; after commit publish seats, send ticket, earn points. Mark `failed` and refund 100% if the seats were lost, the show was cancelled, the booking was closed, or an expired booking's credits were already given back | Paid booking or failed booking with refund | High |
| FR-PAY-10 | Offer UPI payment. | Order | Mobile: one-tap UPI intent (GPay, PhonePe, Paytm). Desktop: single-use, fixed-amount Razorpay QR that closes after 15 min, confirmed by the `qr_code.credited` webhook while the browser polls. The test gateway shows no scannable UPI code | Paid order | High |
| FR-PAY-11 | Show a clear payment result. | Payment outcome | Map to success, pending or failed | Status screen with retry | High |
| FR-PAY-12 | Provide a GST invoice. | Booking access, optional business GSTIN | `cgst = floor(gst/2)`, `sgst = gst - cgst`; legal name, GSTIN, SAC codes from `booking.invoice` | Invoice download from My bookings | Low |
| FR-PAY-13 | Provide a built-in test gateway for demos. | Order `order_test_*`, outcome Pay or Decline | Page `/[locale]/pay/test/[reference]` (random 128-bit reference) and `/api/payments/test/complete`, which returns 404 unless the test gateway is enabled; test signatures are rejected when it is off; test refunds return `rfnd_test_*` processed; with `DEMO_MODE=1` checkout shows a "no real payments" notice | Fulfilled or failed demo payment | High |
| FR-PAY-14 | Refund a second payment on the same order automatically. | A capture whose payment id differs from the one already recorded on a paid booking, extra order (change, snacks, share), voided order or gift card / Pass order | Record it in `stray_captures` (unique payment id, so once only) and refund it in full; failed refunds retried by the sweep (FR-CAN-10); cash and split ids skipped | Refunded second payment | High |
| FR-PAY-15 | Change money states only along allowed paths. | Any status change on bookings, payments, refunds, change refunds, stray captures, orders, account orders and shows | `move()` in `src/lib/states.ts`: one transition map per machine and a conditional `UPDATE … WHERE status IN (allowed from-states) RETURNING`; an illegal move or a lost race returns no row and the caller stops; `CHECK` constraints on order, change-refund and stray-capture statuses | Consistent status; no double step | High |

#### 3.1.4 Tickets and entry (TKT)

| ID | Requirement | Inputs | Processing | Outputs | Priority |
| --- | --- | --- | --- | --- | --- |
| FR-TKT-01 | Sign tickets and booking links. | Booking id, code | HMAC with `TICKET_SIGNING_SECRET`: QR `IVL1.<bookingId>.<code>.<hmac>`; access token (full control, 30 days); view token (read-only, 30 days) | QR payload and links | High |
| FR-TKT-02 | Restrict booking access. | Session, token, signed-in user | `canAccessBooking()` allows the booking session, a valid access token, the signed-in owner, or a signed-in user whose verified phone matches; the read-only view link hides payment, order and GSTIN details; staff use admin routes only | Allow or 401/404 | High |
| FR-TKT-03 | Show the ticket screen with extras. | Booking access | Big QR with screen wake lock, PDF (`jspdf`), `.ics` calendar file, share card image, directions, pre-show checklist (ID for A films, 3D glasses, arrival, parking) | Ticket page and downloads | Medium |
| FR-TKT-04 | Offer Apple and Google Wallet passes. Partial: built and tested (signed Google JWT, signed `.pkpass`); needs the Wallet issuer credentials, otherwise not offered. | Booking access, wallet keys | Build pass when every key for that wallet is configured | Wallet pass | Low |
| FR-TKT-05 | Let guests look up a booking. | Booking code and phone or email | Match both; 10 tries per 10 min per code and per contact, shared by web, chat and WhatsApp | Booking page link | High |
| FR-TKT-06 | List my bookings and resend the ticket. | Session or verified phone | Read upcoming bookings; resend through the notification outbox | Booking list; ticket re-sent | High |
| FR-TKT-07 | Check tickets in at the door. | QR scan (camera) or typed code; staff session with `checkin` | Verify HMAC; same cinema as the staff member; booking `paid`; doors open 3 h before and show not ended; conditional update to `checked_in`; audit `booking.checkin` | Admitted, already admitted, or refused (with reason) | High |
| FR-TKT-08 | Let anyone verify a ticket before buying it second-hand. | Ticket or booking id | Validate signature and status without exposing personal data | Valid or not | Medium |
| FR-TKT-09 | Send tickets to a friend's WhatsApp. | Friend's number, booking access | Send a read-only view link, never the owner's access token | Ticket message to the friend | Low |

#### 3.1.5 Cancellation, change and refunds (CAN)

| ID | Requirement | Inputs | Processing | Outputs | Priority |
| --- | --- | --- | --- | --- | --- |
| FR-CAN-01 | Quote a cancellation before confirming. | Booking, seats to cancel, time to show | Policy (editable): 4 h or more 100% minus ₹20 per ticket; 1 to 4 h 50%; under 1 h not allowed; fee and its GST kept; food refunded only if all seats are cancelled; `refund = clamp(round(refundable × pct/100) - fee × seats - credits back, 0, paid - refunded so far)`, where on a full cancel the gift card, points and wallet credit that goes back to the ledger (credit × pct) is taken off the cash refund so the fee applies once; allowed when cash or credits come back; only `paid` bookings unless staff override | Cancel pop-up with tier, time left and refund breakdown | High |
| FR-CAN-02 | Cancel a whole booking. | `confirm: true` | Lock booking, re-quote, set `cancelled`, release seats (`released_at`), give credits back by the refund percent in the same transaction, insert `refunds` row, claim it (`requested` → `processing`) and call the gateway refund | Cancelled booking; refund reference | High |
| FR-CAN-03 | Cancel some seats and keep the rest. | Seat ids | `cancelSeats()`; record `booking_changes`; all seats means a full cancel | Updated booking; partial refund | High |
| FR-CAN-04 | Change to another show or seats under the same policy. | New show and seats | The new show must not be cancelled; change fee = cancellation fee per seat; dearer change creates a change order to pay; cheaper change refunds the difference; if the new seats are lost while paying, the change order payment is refunded in full | Moved booking | High |
| FR-CAN-05 | Refund to the Max Cinema wallet instead of the bank. | Booking, signed-in phone that matches | Policy check under the booking lock; credit at once; 10 per hour per phone | Wallet credit | Low |
| FR-CAN-06 | Refund everyone when the cinema cancels a show. | Admin `cancelShow` or POS webhook | `cancelShowAndRefund()` once: show `scheduled` → `cancelled` (never back), holds deleted, pending bookings expired, every paid or checked-in booking cancelled and refunded in full, fee included, at once; `bookingSweep()` (every 5 min) repeats the refund step as a backstop | Full refunds; notices | High |
| FR-CAN-07 | Send refunds to the right place. | Latest captured payment | Razorpay `payments.refund` (normal speed); split shares refunded one by one; counter bookings marked for cash return; test payments return a fake processed refund; webhooks update `refunds`, change refunds and each part of a split refund (closed when every part is processed); a gateway error sets status `failed` | Refund status `processing` or `processed` (booking becomes `refunded`) | High |
| FR-CAN-08 | Track a refund from raised to credited. | Booking access or reference | Read refund status and timeline | Refund tracker | Medium |
| FR-CAN-09 | Apply policy-based refund checks in the bot. | Cancel request in chat or WhatsApp | `assessRefund`: hand to a human if over ₹3,000, checked in, or more than 2 cancellations in 30 days; clear cases approved by rules | Cancel or hand-off | High |
| FR-CAN-10 | Retry failed refunds and close cash refunds. | Failed or stuck refunds, change refunds and stray-capture refunds; staff action | Maintenance sweep retries each up to 3 times (stuck `requested` rows after 10 min too); what still fails raises the "Refunds are stuck" alert and shows **Retry refund** on the admin booking page; a pay-at-counter refund closes when staff press **Cash handed back**; both actions need `bookings.manage` and are audited | Refund `processed`, or an alert for staff | High |

#### 3.1.6 Maxi assistant (CHAT)

| ID | Requirement | Inputs | Processing | Outputs | Priority |
| --- | --- | --- | --- | --- | --- |
| FR-CHAT-01 | Show the Maxi widget on every page. | Page, locale | Launcher bubble opens the chat; window controls (expand, minimise, end); "Maxi is an AI assistant" label; quick buttons (Book tickets, Offers, FAQ, My bookings, Chat with agent); suggested questions | Chat panel | High |
| FR-CHAT-02 | Stream each chat turn. | `{message (max 2,000 chars), conversationId, lang, page}` or a button action | `POST /api/chat`; rate limit 40/min per session and 150/min per IP; `runTurn()` streams NDJSON events `meta`, `thinking`, `token`, `card`, `quick_replies`, `done`, `error` | Streamed reply | High |
| FR-CHAT-03 | Decide how to answer, in a fixed order. | Conversation state, message | First match wins: with a human (store, notify inbox); button or `/command` action; start over, OTP during OTP step, injection pattern (refused), callback number; care intents, refund disputes, "talk to a person", two upset messages; yes/no to a pending confirmation; exact FAQ; else AI mode if allowed, else guided mode | One reply path | High |
| FR-CHAT-04 | Answer in AI mode with booking tools. | Masked history, summary, tool declarations | Gemini function calling (default `gemini-flash-latest`, 20 s timeout); 27 tools (catalogue, seats, holds, offers, food, payment prepare, booking, cancel quote and cancel, hand-off, complaints, privacy, recommendations, FAQ); at most 10 tool calls and 5 rounds per turn; per-tool caps (`create_payment` 1, `hold_seats` 2, `cancel_booking` 1); tool errors returned as data | Grounded reply, cards | High |
| FR-CHAT-05 | Answer in guided mode without AI. | Message or button | Rule-based state machine reads dates, times, counts, money, phones and booking codes in English, Hindi, Gujarati and romanised forms, plus word lists (native script and romanised) for Marathi, Tamil, Telugu, Kannada, Malayalam, Bengali, Punjabi, Odia, Urdu and Assamese and shorter lists for Nepali, Konkani, Maithili, Dogri, Kashmiri and Sanskrit, with every Indic digit set; used when no key, kill switch on, budget used up, or the model fails mid-turn (said once) | Buttons and fixed answers that complete bookings | High |
| FR-CHAT-06 | Require explicit confirmation for money actions. | User "yes" | Payment and cancellation only start on the user's yes; the model can only prepare them; read-back of show, seats and total before charging; a pending prompt older than the previous turn, or left from before a staff hand-off or a reopened chat, is dropped | Payment card or cancellation | High |
| FR-CHAT-07 | Keep replies grounded and safe. | Draft reply, tool data | Every time and rupee amount must appear in tool data, cards or the user's words, else the sentence is dropped; prompt-leak canary and 8-word instruction overlap check; plain text only (no markup, foreign links, card or OTP-shaped data); unsure twice in a row hands off | Safe reply or fallback | High |
| FR-CHAT-08 | Mask personal data before any model call. | User text | `maskPII()` swaps phones and emails for numbered tokens (restored in tool arguments and replies); removes card, Aadhaar, PAN and UPI ids for good | Masked prompt | High |
| FR-CHAT-09 | Limit booking tools to bookings the user owns. | Booking reference | Allowed only if looked up with code and phone, made in this chat, or the WhatsApp sender's own | Booking data or refusal | High |
| FR-CHAT-10 | Use rich, guided UI in the chat. | Stream events | Typing dots, ticket and offer cards, FAQ list, film carousel, mini seat preview, date strip and time chips, 2 to 3 smart reply chips, tap to copy, source and freshness tags, mascot moods, confetti on a confirmed booking (off for reduced motion) | Chat UI | High |
| FR-CHAT-11 | Detect and switch languages. | Message text, language menu | Script first, then word lists for shared scripts and romanised text; short Latin messages keep the previous language; replies in a language only when it is live (en, hi, gu, Hinglish, Gujlish); others answer in English. Partial: 30 more languages (Indian phase 2 and 3, international) are machine-drafted, awaiting native review; guided mode reads booking messages in 16 of the Indian ones (FR-CHAT-05), while Bodo, Manipuri, Santali and Sindhi need AI mode | Reply language; RTL layout for Urdu, Kashmiri, Sindhi, Arabic | High |
| FR-CHAT-12 | Support voice in and out. | Audio (up to 2.5 MB) or text to speak | `/api/voice/transcribe` (Gemini STT, browser Web Speech as live backup); `/api/voice/speak` (Gemini TTS, WAV, cached in memory); Text or Voice mode, mute, stop; needs a Gemini key | Transcript; spoken reply | High |
| FR-CHAT-13 | Hand the chat to a person. | Request, upset mood twice, refund dispute, unsure twice, `request_human_handoff` | In working hours (default 09:00 to 23:00): conversation `waiting_human`, `handoffs` row, notify inbox; route first to agents who speak the language, to everyone after 120 s; only one agent can accept (a second gets `409`); a bot turn never undoes a staff takeover; returning to the bot clears pending prompts; out of hours: take a callback number and give the box office number | Waiting status; staff joins with name and "Max Cinema staff" badge | High |
| FR-CHAT-14 | Collect answer feedback. | Thumbs up/down, reason, note | Store `chat_feedback`; staff reply from answer reports (target 24 h) | Acknowledgement | High |
| FR-CHAT-15 | Send a chat transcript. | Email or WhatsApp destination | Limited to 3 per recipient per day and 20 per network per hour; WhatsApp only to the chat's own verified number | Transcript copy | Medium |
| FR-CHAT-16 | Keep chat history and continuity. | Conversation id | History endpoint; resume banner; search in chat; long chats keep the last 12 messages and fold older ones into a masked summary after 24; reset; continue on WhatsApp through a signed resume link (24 h) | Restored chat | Medium |
| FR-CHAT-17 | Enforce AI budgets and a kill switch. | Token use | Per conversation 60,000 tokens (admin setting); 2,000,000 per day site-wide and 150,000 per session per day (`rate_limits`); voice, quality judging and drafts also count toward the site-wide cap; on-call staff are alerted once a day when it is reached; kill switch sets budget to 0 | Guided mode when over budget | High |
| FR-CHAT-18 | Help friends decide together. | Poll of 2 to 3 shows; shared plan | Watch-party poll shared to a WhatsApp group (winner opens for booking); shared plan link with film, show and held seats; limited per session and per IP | Poll and plan links | Low |
| FR-CHAT-19 | Adapt the chat display. | User preferences, network | Five text sizes (A−/A+), senior, easy-read, high contrast and lite modes (lite offered on slow networks); dark mode follows the phone; offline banner with retry; proactive hello after 20 s on a booking page | Adjusted chat | High |

#### 3.1.7 WhatsApp bot (WA)

| ID | Requirement | Inputs | Processing | Outputs | Priority |
| --- | --- | --- | --- | --- | --- |
| FR-WA-01 | Verify and acknowledge Meta webhooks. | `GET` handshake with verify token; `POST` body with `X-Hub-Signature-256` | Constant-time HMAC over the raw body with `WHATSAPP_APP_SECRET`; answer 200 at once; process in `after()` | 200 OK; 401/403 when unsigned | High |
| FR-WA-02 | Process each message once and in order. | Message list | De-duplicate by `wa:<messageId>` in `webhook_events`; upsert conversation by sender; open the 24-hour window; mark as read | Conversation updated | High |
| FR-WA-03 | Run the same Maxi engine on WhatsApp. | Text or button reply | `runTurn(channel whatsapp)`; map events to text, reply buttons, lists, CTA links and images; buttons carry encoded actions decoded into the same actions as the web | WhatsApp messages | High |
| FR-WA-04 | Understand voice notes. | Audio message | Download media; transcribe with Gemini | Text turn | Medium |
| FR-WA-05 | Book without a seat map. | Show, seat count | Offer best-available seats | Held seats | High |
| FR-WA-06 | Take payment by payment link. | Booking | Razorpay payment link (test link on this site in demo mode); expiry is the later of booking expiry and now + 16 min; confirm via `/api/payments/link-callback` (signature over `plink_id|reference_id|status|payment_id`) or `payment_link.paid` webhook | Ticket on WhatsApp; redirect to ticket with `from=whatsapp` | High |
| FR-WA-07 | Treat the sender's number as verified. | Sender number | Use it as the booking mobile; booking look-ups use the sender's number only | Owned bookings | High |
| FR-WA-08 | Respect the 24-hour window. | Message time | Outside the window send only approved templates (ticket, OTP authentication, `ops_update` and others in `TEMPLATE_NAMES`) | Template or free-form message | High |
| FR-WA-09 | Handle account replies and opt-out before the bot. | Text | Ratings, balances, waitlist and resume links answered directly; "STOP" (also Hindi and Gujarati forms) records `marketing: false` consent and clears alert consent | Account reply or "stopped" confirmation | Medium |
| FR-WA-10 | Provide a WhatsApp simulator for staff. | Staff with `inbox`; numbers `+91 90000 xxxxx` | Push fake inbound messages through the real pipeline; replies stored in `webhook_events` (source `wa-sim`), never sent; simulated payment audited | Simulated conversation | High |

#### 3.1.8 Kiosk (KIOSK)

| ID | Requirement | Inputs | Processing | Outputs | Priority |
| --- | --- | --- | --- | --- | --- |
| FR-KIOSK-01 | Run Maxi full screen on a lobby touch screen. | Touch, voice | `/[locale]/kiosk` renders the chat full screen with large touch targets; uses the same `/api/chat` | Kiosk chat | Low |
| FR-KIOSK-02 | Wipe the session between guests. | Idle time | After 90 s without input show a 15 s warning; then clear chat storage, delete the session cookie and any sign-in cookies (`endKioskSession`), reload | Clean kiosk for the next guest | Low |

#### 3.1.9 Embeddable widget (EMB)

| ID | Requirement | Inputs | Processing | Outputs | Priority |
| --- | --- | --- | --- | --- | --- |
| FR-EMB-01 | Install Maxi on any website with one script tag. | `<script src=".../maxi.js" async>`; optional `data-lang` (`auto`, `en`, `hi`, `gu`), `data-theme` (`auto`, `dark`, `light`), `data-side` (`right`, `left`) | `public/maxi.js` adds a fixed iframe to `/embed/chat?lang=..&theme=..&host=..`; `auto` language reads the page, then the browser; the page can call `Maxi.open()`, `Maxi.open(question)` and `Maxi.close()`; file cached 1 h | Launcher on the host page | High |
| FR-EMB-02 | Resize the iframe safely. | `postMessage` events | The frame stays hidden until the chat says it is ready; starts as a 104 px launcher, grows when opened (full screen with the page scroll locked on phones); `maxi.js` accepts messages only from the app origin and its own frame, and the frame posts only to its approved parent origin | Resized widget | High |
| FR-EMB-03 | Keep sessions working inside third-party pages, on approved sites only. | Embed requests | `ivl_sid` set `SameSite=None; Secure; Partitioned` under `/embed/`; the embed's `frame-ancestors` is `'self'` plus the allowed sites, and the chat renders only for those; HumanCheck solves PoW inside the embed | Holds and chats work in the iframe | High |
| FR-EMB-04 | Keep the widget light. | First load | Under 150 KB at first load; seat map loads only when opened | Fast launcher | High |
| FR-EMB-05 | Let staff choose which sites may show Maxi. | Site addresses, widget options | **Admin → Website widget** (`/admin/embed`; view with `analytics.read`, save with `brand.write`, audited): `https` origins only (`localhost` allowed for testing), saved in the `embed` setting and applied within about 15 s; writes the install line for the chosen options; `/embed-test.html` is a stand-in partner page | Allowed sites; install snippet | High |

#### 3.1.10 My Max account (ACC)

| ID | Requirement | Inputs | Processing | Outputs | Priority |
| --- | --- | --- | --- | --- | --- |
| FR-ACC-01 | Sign in with a mobile OTP, no password. | Phone, code | Same OTP as checkout (`/api/booking-otp/send`, `/verify`); PoW after 4 sends per IP, 3 per phone per 10 min; 30 code guesses a day per mobile or email, shared by every code path; binds the phone to `ivl_sid` for 30 days; also Better Auth phone or email OTP on "My bookings"; `DELETE /api/me/session` signs out; with `DEMO_MODE=1` and no WhatsApp the code is shown on screen | Signed-in My Max | Medium |
| FR-ACC-02 | Show the My Max page. | Verified phone | Bookings, preferences, consent, points, balances in one place | My Max overview | Low |
| FR-ACC-03 | Keep a customer profile. | Name, email, language, birthday, prefs | Keyed by a blind index of the phone; phone and email encrypted | Profile | Low |
| FR-ACC-04 | Run Max Club points. | Paid bookings, birthday | Earn 5 points per ₹100 paid (once per booking); 150 birthday points once a year; spend at checkout (1 point = ₹1); take back on cancel | Points balance | Low |
| FR-ACC-05 | Sell and redeem gift cards. | Amount ₹250 to ₹10,000 (whole rupees), recipient | Signed-in phone; 10 per hour; code `MAXG-XXXX-XXXX-XXXX` issued only on capture; a second capture on the same order is refunded; sent to recipient and buyer (the outbox keeps only a hash and the last four characters); balance check limited per browser and IP; redeem with code at checkout (20 tries per 10 min per IP); partial use leaves a balance | Gift card code; balance | Low |
| FR-ACC-06 | Sell the Max Pass. | Purchase, stop renewal | ₹499 for 30 days (stacked on unexpired time); 4 films per IST month; 20% off, cap ₹200 per booking; `DELETE /api/me/pass` stops renewal; expiry sweep that never expires a pass renewed in the meantime | Active pass | Low |
| FR-ACC-07 | Run referrals. | Friend's code | Link before the friend's first paid booking (not own code, once); pay ₹100 credit to both only when that first booking is paid or checked in and its show has ended | Credit codes | Low |
| FR-ACC-08 | Keep a wallet. | Refund to wallet | Filled only by refund to wallet; spent at checkout; no cash-out | Wallet balance | Low |
| FR-ACC-09 | Offer personal extras. | Follows, history | Follow a star (alert on new film), monthly film diary with loyalty nudge, "paper tickets saved" counter | Alerts and diary | Low |
| FR-ACC-10 | Send browser push notifications. | Push subscription, VAPID keys | Accept only `https` endpoints on public hosts (no SSRF); used for reminders and waitlist alerts | Push messages | Low |

#### 3.1.11 Notifications (NOTIF)

| ID | Requirement | Inputs | Processing | Outputs | Priority |
| --- | --- | --- | --- | --- | --- |
| FR-NOTIF-01 | Send every customer message through one outbox, at most once. | Message key, channels | `notify()` writes one `notifications` row per key with each channel's result (`sent`, `sink`, `failed`); phone numbers and gift card codes are hashed in the key; failed channels are logged to `error_log` | Delivered or recorded message | High |
| FR-NOTIF-02 | Confirm bookings. | Paid booking | Email with inline QR (Resend); WhatsApp ticket (template outside 24 h) with PDF; push; backup SMS through MSG91 or Twilio (`SMS_PROVIDER`), sent only to Indian mobiles and only for message kinds mapped to a DLT-approved template ID, otherwise recorded as `sink` | Ticket messages | High |
| FR-NOTIF-03 | Remind before the show. | Upcoming bookings | Account cron sends a reminder 3 h before | Reminder | High |
| FR-NOTIF-04 | Tell customers about cancellations and refunds. | Cancel or refund event | Amount, date and reference | Notice | High |
| FR-NOTIF-05 | Alert ticket holders about show changes. | POS webhook (time, screen, status) | Message each holder once per change | Change alert | High |
| FR-NOTIF-06 | Send consented follow-ups. | Consent, booking history | Unfinished-booking recovery, post-show rating poll with Google review link, win-back after 60 days, monthly diary, birthdays, Pass expiry, followed stars; marketing types only with consent | Follow-up messages | Medium |
| FR-NOTIF-07 | Send offer and release campaigns. | Campaign, audience | Only to customers with `marketing` consent; role-checked (managers cannot message other cinemas' customers) | Campaign messages | Low |
| FR-NOTIF-08 | Nudge customers to leave in time. | Browser location, cinema, show time | Travel time estimated from distance; "leave now" nudge on the ticket and visit pages | Nudge | Low |

#### 3.1.12 Complaints and care (CARE)

| ID | Requirement | Inputs | Processing | Outputs | Priority |
| --- | --- | --- | --- | --- | --- |
| FR-CARE-01 | Let customers raise a complaint from the web form, chat or WhatsApp. | Category (booking, refund, payment, staff, cleanliness, food, sound or picture, safety, privacy, accessibility, other), description, contact, optional booking | `createComplaint()`; PoW after 3 per 10 min per IP; language detected | Complaint record | High |
| FR-CARE-02 | Accept evidence photos privately. | Up to 3 photos, 5 MB each | Check type by bytes (JPEG, PNG, WebP only); strip EXIF and metadata; store on local disk or S3 (SigV4); served to staff only with `nosniff` | Stored evidence | High |
| FR-CARE-03 | Issue a reference at once. | New complaint | Reference like `MC-2612-K7Q3PA`; encrypt phone and email with a blind index for look-ups | Reference and tracking link on WhatsApp and email | High |
| FR-CARE-04 | Route and set deadlines. | Category | Team: finance (payment, refund), food team, privacy officer, senior management (safety), else cinema manager. Acknowledge target 1 h (safety at once), legal 48 h; resolve 24 h (payment, refund), 48 h (others), safety at once; legal 1 month | Team and SLA timestamps | High |
| FR-CARE-05 | Escalate automatically. | Time, deadlines | Care cron every 15 min: level 0 cinema manager, 1 regional head, 2 grievance officer as deadlines near; safety starts at 2; reopened at least 1; add event and email the next level | Raised level | High |
| FR-CARE-06 | Let staff acknowledge, reply and add notes. | Staff action | Reply translated to the customer's language when the AI is on; Gujarati and Hindi complaints auto-translated for staff | Timeline events; customer messages | High |
| FR-CARE-07 | Resolve with manager approval. | Proposal: refund, rebooking, goodwill coupon or apology, amount | Propose with `inbox` (refused once resolved); approve with `bookings.refund_override`; the approval is claimed once with a conditional update and undone if the refund fails; a refund is a goodwill refund (`booking_changes` kind `goodwill`) capped at what is left to refund, which keeps the booking and its seats; coupon `SORRY<ref>` single use, 90 days | Status `resolved` | High |
| FR-CARE-08 | Let customers track and reopen. | Signed link, or reference plus phone or email | `/[locale]/track`, rate-limited per IP and per reference; "Was this resolved?" yes closes, no reopens, raises the level and clears the old resolution so a new one can be proposed | Status, timeline, expected date | High |
| FR-CARE-09 | Take safety and harassment reports, optionally anonymous. | Report | No session or chat id stored when anonymous; visible to super admin (senior management) only | Safety complaint | Low |
| FR-CARE-10 | Show grievance officer and outside help. | Locale | Officer name, designation and contact; National Consumer Helpline 1915 or WhatsApp 8800001915; Data Protection Board for privacy. Note: designation and hours are English data on hi/gu pages | Help information in chat and site | High |
| FR-CARE-11 | Provide a complaints desk and monthly report. | Staff filters, month | Open and overdue by category and cinema, on-time %; monthly CSV without personal details (audited) | Desk view; CSV | High |
| FR-CARE-12 | Receive NCH complaints. Partial: signed webhook stub with docket de-duplication; the NCH convergence programme is not joined. | Signed NCH payload | Constant-time HMAC with `NCH_WEBHOOK_SECRET`; create complaint | Complaint or 401 | Low |
| FR-CARE-13 | Run lost and found. | Item report; reference plus mobile | Store `site_lost_items`; staff states reported, searching, found, returned, closed (cinema-scoped) | Case reference and status | Low |
| FR-CARE-14 | Take in-cinema help requests from a seat. | Booking, request (AC, sound, usher, order) | Store `site_cinema_alerts`; staff handle in `/admin/in-cinema` (cinema-scoped) | Request status | Low |

#### 3.1.13 Privacy and consent (PRIV)

| ID | Requirement | Inputs | Processing | Outputs | Priority |
| --- | --- | --- | --- | --- | --- |
| FR-PRIV-01 | Ask consent per purpose, nothing optional pre-ticked. | Choices for booking, whatsapp, marketing, personalisation, analytics, saved_details | Record each choice with notice version and source | Consent pop-up result | High |
| FR-PRIV-02 | Keep an append-only consent log. | Consent change | Insert into `consent_records` (subject encrypted); a database trigger refuses `UPDATE` and `DELETE`; latest row per subject and purpose is current | Log row | High |
| FR-PRIV-03 | Let customers withdraw any purpose at any time. | Privacy centre choice, or WhatsApp STOP | Insert a withdrawal row | Updated choices | High |
| FR-PRIV-04 | Handle data rights requests. | Kind: access, correct, delete, nominate, grievance; verified mobile | Store `rights_requests` with a 90-day due date; statuses open, in progress, done, rejected; handled in the privacy desk | Request reference and response | High |
| FR-PRIV-05 | Show "my data" and a downloadable copy. | Verified mobile sign-in | Collect stored data for the subject | `/[locale]/my-data` page and download | Medium |
| FR-PRIV-06 | Get parent consent for under-18 customers. | Self-declared age, parent's mobile, OTP | Parent OTP limited per session, per number and per IP; record `minor` and encrypted guardian | Consent with guardian | High |
| FR-PRIV-07 | Provide a privacy desk for staff. | Super admin | View consent records and rights requests; respond within due date | Desk view | High |
| FR-PRIV-08 | Use data for marketing and personalisation only with consent. | Consent state | Campaigns, recovery, win-back and personal offers check `marketing` or `personalisation` consent | Filtered audience | High |

#### 3.1.14 Staff admin (ADM)

| ID | Requirement | Inputs | Processing | Outputs | Priority |
| --- | --- | --- | --- | --- | --- |
| FR-ADM-01 | Sign staff in with email and password only. | Email, password (10+ chars, bounded) | Better Auth; sign-up disabled; email-OTP and phone-code sign-in, verify and reset refused for staff, and a staff session can't attach a phone number; per-IP and per-email limits; staff checks bypass the cookie cache; signed-out `/admin` requests are redirected to sign-in at the edge | Staff session | High |
| FR-ADM-02 | Require a two-step code. | 6-digit TOTP | Secret encrypted in `staff_two_step`; required by default in production unless `DEMO_MODE=1` (editable); enrol on first sign-in; 6 guesses per 5 min and 20 a day (turning two-step off is limited to 6 per 5 min too); one code accepted once across sessions; sessions owing the code cannot change account settings | Session marked as passed | High |
| FR-ADM-03 | Enforce roles and cinema scope. | Staff role, permission, record | `PERMISSIONS` table for `super_admin`, `manager`, `box_office`, `analyst`; every page, route and server action checks one; managers and box office limited to their cinema; nav filtered by role | Allowed action or 403 | High |
| FR-ADM-04 | Audit every staff change. | Admin action | `audit()` writes actor, role, action, entity, before and after, and the caller's IP (about 90 action types, including exports, conversation views, refund retries and cash refunds); staff password sign-ins and failed sign-ins are recorded too | `/admin/audit` (super admin) | High |
| FR-ADM-05 | Run the live support inbox. | Waiting chats | SSE inbox stream; sound and badge for new waiting chats; accept, reply, return to bot, close; customer side panel (bookings, language, consent); canned replies in three languages; agent assist (summary and suggested replies) | Staff replies in the customer's chat or WhatsApp | High |
| FR-ADM-06 | Manage bookings. | Filters, booking | List and detail (payment, refund timeline, changes); resend; cancel within policy (`bookings.manage`); manual refund override (`bookings.refund_override`); "Mark paid" for counter bookings (cinema-scoped); "Retry refund" for a failed refund and "Cash handed back" for a counter refund (`bookings.manage`); CSV/XLSX export with formula defusing, audited | Booking views and exports | High |
| FR-ADM-07 | Manage the catalogue. | Films, cinemas, screens, layouts, shows | Managers edit only films playing at their own cinema; cinema hours and holiday notices; layout JSON validated (size, duplicates, grid); bulk scheduling stops at 600 shows; cancelling a show is one guarded step that refunds every ticket at once and can't be undone (FR-CAN-06) | Updated catalogue; site revalidated | High |
| FR-ADM-08 | Edit price rules. | Rule fields | Super admin only (`pricing.write`); prices clamp at ₹0 | Price rules | High |
| FR-ADM-09 | Manage offers and coupons. | Offer fields | Add, edit, delete, rules, limits, active switch, scheduled start and stop dates, drag to reorder, three-language preview | Offers | High |
| FR-ADM-10 | Edit the cancellation policy with versions. | Tiers, percentages, fees | Super admin (`policy.write`); save history in `policy_versions` | Active policy | High |
| FR-ADM-11 | Edit bot settings and FAQs. | Greeting, working hours, hand-off, token budget, AI switch, FAQ text in en/hi/gu | Super admin (`bot.write`); kill switch keeps guided mode | Bot behaviour | High |
| FR-ADM-12 | Show the analytics dashboard. | Date range, cinema | Net takings (gross = tickets plus paid snack and change orders, plus gift card and Max Pass sales in the chain-wide view; refunds = full, partial, change and goodwill refunds, leaving out refunds of payments that never became a booking), tickets, AOV (tickets only), F&B attach and takings (including interval snacks), occupancy (by cinema, screen, weekday and hour), top films, cancellations and refunds; visit-to-paid funnel from live page events; assistant figures (conversations, conversion, containment, hand-off wait, voice share, ratings, AI cost including voice, quality judging and drafts, bookings by source, languages, top questions, failed intents); CSV export | Dashboard | High |
| FR-ADM-13 | Show live occupancy and agent performance. | Day; agents | Seat heatmap (sold, held, capacity per show); per-agent hand-offs, wait, first reply, rating | Heatmap; agent table | Medium |
| FR-ADM-14 | Search and replay conversations with PII masked. | Search text | Search masked text; replay with intent, failed flag, tokens and tool calls with timings; opening one is audited | Conversation replay | High |
| FR-ADM-15 | Configure security and alerts. | Two-step policy, fraud limits, thresholds, on-call contacts | Super admin writes, manager reads; test alert; last 12 alerts; last 30 server errors | Security page | High |
| FR-ADM-16 | Preview and send the manager daily report. | Report list | Build yesterday's takings, tickets, refunds, chats, hand-offs, top film, payment failures; preview and last 10 sent | Report on WhatsApp or email at 08:30 IST | Low |
| FR-ADM-17 | Edit the brand. | Colours, logo, greeting, mascot on or off | Super admin; hex and URL validated | Updated site theme | Low |
| FR-ADM-18 | Run A/B tests on greeting or offer. | Variants | Super admin; exposures recorded; conversions marked by the monitor cron; keep the winner | Experiment results | Low |
| FR-ADM-19 | Switch chat languages live. | Language, checklist | Glossary review, 100-question automated test run, native reviewer sign-off; draft to live | Live language | Low |
| FR-ADM-20 | Manage staff accounts. | Email, role, cinema, active | Super admin (`staff.write`); managers cannot create or promote super admins or edit their own role | Staff list | High |
| FR-ADM-21 | Publish notices and a status incident. | Notice text; incident parts | Role-checked (site-wide notices and chain-wide incidents are not open to single-cinema managers) | Public notice; status override | Low |
| FR-ADM-22 | Provide an internal staff assistant. | Staff question | Answers only from policies, procedures and FAQs | Answer | Low |
| FR-ADM-23 | Work on phones and at night. | Device | Admin usable on a phone and installable as a PWA; admin dark mode | Mobile admin | Low |
| FR-ADM-24 | Configure the website widget. | Allowed sites, language, theme, side | See FR-EMB-05 | Allowed sites list and install line | High |

#### 3.1.15 AI automation, the "brain" (AI)

| ID | Requirement | Inputs | Processing | Outputs | Priority |
| --- | --- | --- | --- | --- | --- |
| FR-AI-01 | Score chat quality daily. | Yesterday's chats | Brain cron (09:00 IST): a second AI (or rules when AI is off) scores accuracy, tone, resolution | `quality_scores`; `/admin/quality` (14 days, chats under 70) | Medium |
| FR-AI-02 | Learn FAQ drafts from unanswered questions. | Failed or unanswered messages | Group questions; draft FAQs with phones, cards, Aadhaar, PAN, UPI and email masked | `brain_drafts` awaiting approval | Medium |
| FR-AI-03 | Draft translations and film copy. | New FAQs, offers, films | Hindi and Gujarati drafts; film summaries and captions | Drafts awaiting approval | Medium |
| FR-AI-04 | Forecast demand and suggest coupons. | Bookings history | 7-day demand forecast by city, film and language; coupons for shows forecast to be half empty | `brain_reports`; `/admin/insights` | Low |
| FR-AI-05 | Report complaint themes weekly. | Complaints and reviews | Mondays: top problems by cinema | Weekly report | Low |
| FR-AI-06 | Offer personal suggestions with consent. | Verified identity, booking history, consent | `personal_offers` uses only the verified identity, never a number typed into chat | Suggestions | Low |
| FR-AI-07 | Detect mood and route intent. | Message | Every message gets an intent and mood; two upset messages hand off sooner | Routing decision | High |
| FR-AI-08 | Test the bot against attacks before release. | Attack prompt suite | `tests/bot` attack tests run in CI | Pass or fail | High |

#### 3.1.16 Operations and scheduled jobs (OPS)

| ID | Requirement | Inputs | Processing | Outputs | Priority |
| --- | --- | --- | --- | --- | --- |
| FR-OPS-01 | Authenticate cron calls. | `Authorization: Bearer` header | Constant-time compare with `CRON_SECRET`; without a secret crons run only outside production | Job result or 401 | High |
| FR-OPS-02 | Run maintenance every 5 minutes. | Time | Release expired holds (broadcast), expire stale pending bookings, prune rate-limit windows older than a day, `bookingSweep()` refunds (cancelled shows, split shares) and refund retries (FR-CAN-10) | JSON summary | High |
| FR-OPS-03 | Run account jobs every 10 minutes. | Time | Ledger settle, show reminders, refund notices, waitlist, recovery, ratings, followed stars, site alerts, win-back, diary, birthdays, Pass expiry, referrals | Outbox messages | High |
| FR-OPS-04 | Detect anomalies and alert on-call staff. | Counts | Every 5 min: server errors in 5 min (10), failed payments in 15 min (5), refund-dispute hand-offs in an hour (5), any refund still failed after the retries, and the site-wide AI token cap (alerted once per budget day); 30-min cooldown; WhatsApp `ops_update`, email, or `log` | `ops_alerts` rows; alerts | High |
| FR-OPS-05 | Publish a service status page. | Last 60 min data | Booking, Payments and Maxi rated OK, degraded (15%+ failed) or down (40%+), fewer than 5 events shows OK; manual incident overrides | `/[locale]/status` | Low |
| FR-OPS-06 | Log server errors and check configuration at boot. | Errors, env | `logError()` to console and `error_log` with parameters stripped, from unhandled request errors, routes, admin actions, the bot turn, WhatsApp, each notification channel, voice and brain cron steps; production refuses to start without required secrets, with a short or placeholder `CRON_SECRET`, or with only some of the three Razorpay keys | Error rows; clear boot failure | High |
| FR-OPS-07 | Answer a health check. | `GET /api/health` | Run `select 1`; never cached; no other details | `200 {ok, db: "up"}` or `503` | High |
| FR-OPS-08 | Report browser errors and funnel events. | Page views, browser errors | Global error page, locale error page and window error listeners post to `/api/client-error` (10 an hour per session, 300 an hour site-wide) into `error_log`; pages send `visit`, `showtime_view`, `seat_map_view`, `checkout_start` and the chat sends `chat_hello`, `chat_end` to `/api/track`; Vercel Analytics and Speed Insights on Vercel deploys | Error rows; live funnel | Medium |
| FR-OPS-09 | Keep log tables bounded. | Time | Daily-report cron deletes `error_log` rows after 90 days, `notifications` after 180 and `analytics_events` after 400 | Pruned row counts | Medium |
| FR-OPS-10 | Offer a demo mode for keyless deploys. | `DEMO_MODE=1` | Off whenever any Razorpay key is set; two-step optional by default; booking and consent codes shown on screen when WhatsApp can't send them; checkout notice "no real payments" in en/hi/gu | Demo deploy anyone can try | Medium |
| FR-OPS-11 | Run each scheduled job from one place. | Schedules | `vercel.json`: daily report (03:00 UTC) and brain (03:30 UTC); `.github/workflows/cron.yml`: maintenance and monitor every 5 min, account every 10, care every 15, plus a manual run; all with `Bearer CRON_SECRET` | Jobs run once each | High |

#### 3.1.17 Other channels (CHN)

| ID | Requirement | Inputs | Processing | Outputs | Priority |
| --- | --- | --- | --- | --- | --- |
| FR-CHN-01 | Offer a read-only MCP server for AI assistants. Partial: built; ChatGPT app registration needs an OpenAI account. | JSON-RPC calls (60/min per IP, up to 10 per batch) | Films, show times, cinemas and offers only; never books, holds or reads personal data | Data and a booking link | Low |
| FR-CHN-02 | Answer Instagram direct messages. Partial: webhook built, needs Meta app review. | Signed Instagram webhook | Same engine; replies recorded until approved | Recorded replies | Low |
| FR-CHN-03 | Answer RCS business messages. Partial: webhook built, needs Google RBM agent launch. | RCS webhook with client token | Same engine; replies recorded | Recorded replies | Low |
| FR-CHN-04 | Receive show changes from the box-office POS. | Signed POS webhook | Constant-time HMAC with `POS_WEBHOOK_SECRET`; update show time or screen; message ticket holders once per change; a cancellation runs the same one-step cancel and refund as the admin (FR-CAN-06) and can't be undone from the POS; an event for an unknown show is released so it can be retried | Updated show; alerts | High |
| FR-CHN-05 | Install the site as an app. | Browser | `manifest.webmanifest` and `sw.js` | Home-screen app | Low |
| FR-CHN-06 | Answer the "Call Maxi" phone line. | Twilio voice webhook (`POST /api/webhooks/voice`), key press | Twilio signature (HMAC-SHA1) checked, rate-limited; menu in English, Hindi and Gujarati: 1 sends a booking link on WhatsApp (SMS as backup) to an Indian mobile, 2 rings the box office (`BOX_OFFICE_PHONE`) or says it is closed | Spoken menu; booking link message | Low |

### 3.2 External interface requirements

#### 3.2.1 User interfaces

- **Public site** (`/[locale]/...`, locales `en`, `gu`, `hi`): home, movies, cinemas, seat page
  (`book/[showId]`), checkout, bookings (ticket, change, invoice, look-up), My Max (`me`),
  complaints, track, my-data, privacy, help, offers, gift cards, pass, club, refer, festivals,
  events, family, status, trust and "How Maxi works".
- **Design system** "Nightshow": warm near-black canvas, film art as the light source, one amber
  accent (`#F3B65B`), Mona Sans with Anek Gujarati and Anek Devanagari, pill controls, motion
  presets with reduced-motion support. Screens are checked at 375, 768, 1440 and 1920 px in all
  three languages.
- **Chat widget**: launcher, panel with header (language menu, text size, window controls), message
  list with cards, composer with mic, quick replies; AI label always visible.
- **Kiosk**: full-screen chat with large touch targets and an idle countdown.
- **Admin panel** (`/admin`): sign-in, two-step, and role-filtered pages (dashboard, inbox,
  conversations, bookings, check-in, complaints, privacy, shows, films, cinemas, pricing, offers,
  campaigns, policy, bot, canned replies, A/B tests, WhatsApp simulator, FAQ learning, quality,
  insights, languages, notices, brand, website widget, staff, security, audit). A booking with a
  failed or cash refund shows a **Retry refund** or **Cash handed back** panel.
- **Errors**: every API error uses one JSON shape `{ error: { code, message, details? } }`; pages
  show translated, plain messages and a retry; a crash in the root layout shows a last-resort error
  page (`global-error.tsx`).

#### 3.2.2 Hardware interfaces

| Device | Interface |
| --- | --- |
| Lobby kiosk | Touch screen running a browser full screen; optional microphone for voice |
| Staff check-in device | Phone or tablet camera through `getUserMedia` and `BarcodeDetector` (QR); vibration feedback; typed code as fallback |
| Customer phone | Microphone (voice input), vibration (seat taps), screen wake lock (ticket QR), location (distance to cinemas, allowed only for the site's own origin) |

No dedicated hardware (printers, turnstiles) is driven by the software.

#### 3.2.3 Software interfaces

| System | Direction | Interface | Used for |
| --- | --- | --- | --- |
| Postgres (Neon) | Read/write | postgres.js + Drizzle ORM; `LISTEN/NOTIFY` on channel `interval_rt` | All data; realtime fan-out |
| Razorpay | Out and in | Orders, Payment Links, QR Codes, Refunds APIs; Checkout.js in the browser; webhooks to `/api/webhooks/razorpay` | Payments and refunds |
| Google Gemini (`@google/genai`) | Out | Chat with function calling, STT, TTS | Maxi AI mode, voice, brain jobs |
| WhatsApp Cloud API (Graph `v23.0` default) | Out and in | Send messages and templates, mark read, download media; webhook `/api/whatsapp/webhook` | WhatsApp bot, OTPs, tickets, alerts |
| Resend | Out | Email API | Tickets, OTPs, transcripts, care and alert mail |
| MSG91 or Twilio SMS | Out | MSG91 `v2/sendsms` with `DLT_TE_ID`, or Twilio Messages API | Backup SMS for message kinds with a DLT-approved template |
| Twilio Voice | In | Signed webhook `POST /api/webhooks/voice`, TwiML replies | "Call Maxi" phone menu |
| Vercel Analytics and Speed Insights | Out | Vercel's own scripts, only on Vercel deploys | Page views, Core Web Vitals |
| TMDB | Out | REST API (script) and `image.tmdb.org` images | Film data snapshot, posters |
| Web Push services | Out | VAPID-signed push | Browser notifications |
| Google and Apple Wallet | Out | Pass APIs (when configured) | Wallet tickets |
| S3-compatible storage | Out | SigV4 REST client | Complaint evidence |
| POS, NCH, Instagram, RCS | In | Signed webhooks under `/api/webhooks/*` | Show changes, external complaints, extra channels |
| Uptime monitors | In | `GET /api/health` | Database reachability |
| AI assistants | In | `POST /api/mcp` (read-only) | Catalogue access |

#### 3.2.4 Communication interfaces

- HTTPS only in production (HSTS); JSON request and response bodies validated with Zod.
- Chat replies stream as NDJSON over HTTP; seat maps, chat status and the staff inbox use
  Server-Sent Events (`maxDuration` 300 s, browser reconnects).
- Cross-frame messaging for the embed uses `postMessage` with a named target origin and origin and
  source checks on both sides.
- Webhooks are authenticated by HMAC signatures over the raw body (the phone line by Twilio's
  signature); crons by a bearer secret.
- Email via Resend; WhatsApp via Meta Graph API; SMS via MSG91 or Twilio when configured.

### 3.3 Non-functional requirements

#### 3.3.1 Performance (PERF)

| ID | Requirement | How it is met / measured |
| --- | --- | --- |
| NFR-PERF-01 | Catalogue pages shall load from cache and stream live parts. | `"use cache"` with `cacheLife` and tags; showtimes in `Suspense` with skeletons |
| NFR-PERF-02 | Layout shift shall stay below CLS 0.05. | Fixed-size skeletons for every streamed section (DESIGN quality bar) |
| NFR-PERF-03 | The chat widget shall be under 150 KB at first load. | Seat map and heavy parts load on demand |
| NFR-PERF-04 | Seat changes shall reach other open seat maps without reload. | `NOTIFY show:<id>` to SSE, about one second in practice |
| NFR-PERF-05 | Webhooks shall be acknowledged at once. | WhatsApp answers 200 and processes in `after()` |
| NFR-PERF-06 | A model call shall not hang a turn. | 20 s Gemini timeout; guided fallback |
| NFR-PERF-07 | Price rules shall not be re-read on every quote. | Rules cached 30 s |

#### 3.3.2 Security (SEC)

| ID | Requirement | How it is met |
| --- | --- | --- |
| NFR-SEC-01 | Unsafe API calls shall be same-origin. | `proxy.ts` Origin check on POST/PUT/PATCH/DELETE to `/api/*` (webhooks, auth, cron and MCP exempt and self-authenticated) |
| NFR-SEC-02 | Abuse-prone endpoints shall resist bots without a third-party CAPTCHA. | Proof-of-work after free allowances (holds 40, OTP sends 4, complaints 3 per 10 min per IP); single-use solutions |
| NFR-SEC-03 | Rate limits shall hold across serverless instances. | Fixed windows in `rate_limits` keyed by session, phone, code or IP (`x-real-ip` only); public seat map 240/min and live stream 60/min per IP |
| NFR-SEC-04 | Prices and money state shall be decided only on the server. | Server re-quote, frozen breakdown, HMAC checks, idempotent `FOR UPDATE` fulfilment |
| NFR-SEC-05 | Tickets and links shall be tamper-proof. | HMAC tokens with expiry, constant-time compare |
| NFR-SEC-06 | Staff access shall need password plus TOTP and match a role. | FR-ADM-01 to FR-ADM-03; staff sessions checked against the database on every request |
| NFR-SEC-07 | Responses shall carry security headers. | Strict CSP (scripts from self and Razorpay), `frame-ancestors 'none'` except `/embed`, which allows only Max Cinema and the sites saved in Website widget; `X-Frame-Options: DENY`, `nosniff`, Referrer-Policy, Permissions-Policy, COOP, HSTS |
| NFR-SEC-08 | Uploads shall be safe. | Magic-byte sniffing, metadata stripped, size caps (voice 2.5 MB, photos 5 MB × 3), private serving |
| NFR-SEC-09 | The AI shall follow OWASP LLM controls. | FR-CHAT-04 to FR-CHAT-09, FR-CHAT-17 (including the on-call alert when the AI token cap is hit); attack suite in CI |
| NFR-SEC-10 | Card and UPI data shall never touch the app. | Razorpay Checkout, links and QR; the bot refuses card/OTP-shaped data; "We will never ask" banner |
| NFR-SEC-11 | Exports shall not enable formula injection. | Cells starting with `=`, `+`, `-`, `@`, tab or CR prefixed with `'` |
| NFR-SEC-12 | Sign-in codes shall resist guessing. | One budget of 30 code guesses a day per mobile or email, shared by the booking code and every Better Auth code path, on top of the per-15-minute limits; staff password sign-in is not counted |
| NFR-SEC-13 | Staff actions and sign-ins shall be traceable. | `audit_log` with before and after and the caller's IP; staff sign-ins and failed sign-ins recorded |

#### 3.3.3 Privacy and DPDP consent (PRIV)

| ID | Requirement | How it is met |
| --- | --- | --- |
| NFR-PRIV-01 | Personal data shall be processed only for consented purposes. | Per-purpose consent (FR-PRIV-01), checks before marketing and personalisation (FR-PRIV-08) |
| NFR-PRIV-02 | Consent history shall be tamper-evident. | Insert-only table enforced by a database trigger |
| NFR-PRIV-03 | Phones and emails shall be encrypted at rest. Partial: AES-256-GCM field encryption covers the newer tables (accounts, care, consent, alert contacts, two-step secrets); core booking contacts are not encrypted, and data residency in AWS Mumbai is not set up. | `lib/fieldcrypt.ts`, blind index for look-ups, key rotation through `FIELD_ENCRYPTION_KEY_PREVIOUS` |
| NFR-PRIV-04 | No personal data shall be sent to the AI provider in clear. | `maskPII()` before every model call; chats are not used for training |
| NFR-PRIV-05 | Logs shall not leak personal data. | Query parameters stripped from error text; phones masked in logs; analytics and staff search show masked text |
| NFR-PRIV-06 | Data rights shall be answered within 90 days. | `rights_requests.due_at`; privacy desk |
| NFR-PRIV-07 | Anonymous safety reports shall stay anonymous. | No session or chat id stored; photo metadata stripped |

#### 3.3.4 Reliability (REL)

| ID | Requirement | How it is met |
| --- | --- | --- |
| NFR-REL-01 | A seat shall never be sold twice. | Unique hold index; partial unique index on active `booking_seats` |
| NFR-REL-02 | Each payment shall be fulfilled at most once, whichever path arrives first. | Row locks, `already` early return, webhook de-duplication |
| NFR-REL-03 | Each ledger movement and notification shall happen at most once. | Unique `account_ledger.key`; unique outbox key |
| NFR-REL-04 | The assistant shall keep working when the AI fails. | Guided mode fallback; FAQ answers; budgets |
| NFR-REL-05 | Missing optional services shall degrade, not break. | Test gateway, guided bot, `sink` outbox, snapshot catalogue |
| NFR-REL-06 | Holds shall expire even without crons. | Expired holds cleared on every seat-map read |
| NFR-REL-07 | Two writers shall never move a record through the same step twice. | `move()` conditional updates for every money, show, complaint, conversation and hand-off status; refunds and approvals claimed before paying (FR-PAY-15) |
| NFR-REL-08 | Money owed to a customer shall not be forgotten. | Refund retries (3 tries), "Refunds are stuck" alert, admin Retry refund and Cash handed back; second payments refunded automatically |
| NFR-REL-09 | A webhook that fails half-way shall be processed again. | Razorpay and POS handlers release the claimed event so the provider's retry runs |

#### 3.3.5 Availability (AVL)

| ID | Requirement | How it is met / status |
| --- | --- | --- |
| NFR-AVL-01 | The service shall run on managed, auto-scaling hosting. | Vercel functions and CDN; Neon Postgres |
| NFR-AVL-02 | Staff shall be alerted within 5 minutes of a spike in errors, payment failures or refund disputes, and of stuck refunds or the AI cap. | Monitor cron every 5 min from GitHub Actions |
| NFR-AVL-03 | Customers shall see service health. | Public status page (FR-OPS-05) |
| NFR-AVL-04 | The service shall offer a health check and bounded logs. Partial: `/api/health` (database probe) and daily pruning of log tables (FR-OPS-07, FR-OPS-09) are built; external uptime monitors, cron heartbeats and a log drain for long-term function logs are not set up. | Health route and retention in the app; monitors and log drain to be added outside it |

#### 3.3.6 Accessibility (ACC)

| ID | Requirement | How it is met |
| --- | --- | --- |
| NFR-ACC-01 | Text shall meet AA contrast on the canvas and over images. | Token palette and scrims (DESIGN quality bar) |
| NFR-ACC-02 | Every function shall work by keyboard and screen reader. | Skip link, focus trap in sheets, Esc closes overlays, seat map arrow keys, `seatAriaLabel()` for every seat, labelled icon buttons, `role=timer` and `role=alert` |
| NFR-ACC-03 | Colour shall never be the only signal. | Seat icons and labels with colour |
| NFR-ACC-04 | Users shall be able to reduce motion and increase readability. | `prefers-reduced-motion` and a "Still" toggle; high contrast; easy-read; senior mode; five chat text sizes; lite mode |
| NFR-ACC-05 | Accessible seating and information shall be available. | Wheelchair and companion seats priced as Classic; per-cinema accessibility list; audio description flag |

#### 3.3.7 Internationalisation (I18N)

| ID | Requirement | How it is met |
| --- | --- | --- |
| NFR-I18N-01 | The site shall be fully available in English, Gujarati and Hindi. | URL locale prefix; message catalogues per area; catalogue text stored as `{en, hi, gu}` |
| NFR-I18N-02 | Maxi shall understand Hinglish and Gujlish and reply in the same style. | Language detection and guided parser for romanised text |
| NFR-I18N-03 | New chat languages shall go live only after review. Partial: 30 drafted languages are waiting for native review. | Draft/live status, checklist, sign-off |
| NFR-I18N-04 | Money, dates and times shall use Indian formats in every language. | ₹1,250, 20 Dec, 8:00 pm; IST conversion in `lib/time.ts` |
| NFR-I18N-05 | Right-to-left scripts shall lay out correctly. | `dir="rtl"` for Urdu, Kashmiri, Sindhi, Arabic |

#### 3.3.8 Scalability (SCAL)

| ID | Requirement | How it is met / limit |
| --- | --- | --- |
| NFR-SCAL-01 | The app shall be stateless between requests. | All shared state in Postgres; serverless instances scale out |
| NFR-SCAL-02 | Database connections shall be pooled. | Neon pooler, `DB_POOL_MAX` (default 10) per instance; one direct `LISTEN` connection per instance with open streams |
| NFR-SCAL-03 | Realtime shall fan out across instances. | `LISTEN/NOTIFY`; payloads over about 8 KB stay on the publishing instance |
| NFR-SCAL-04 | Admin bulk work shall be bounded. | Bulk scheduling stops at 600 shows; Zod bounds on every action |
| NFR-SCAL-05 | AI cost shall be bounded. | Per-conversation, per-session and site-wide daily token caps |

#### 3.3.9 Maintainability (MNT)

| ID | Requirement | How it is met |
| --- | --- | --- |
| NFR-MNT-01 | Business rules shall live in one place. | Booking engine in `lib/booking`; bot tools call it |
| NFR-MNT-02 | Business settings shall change without a deploy. | `settings` table: taxes, invoice, holds, deals, policy, bot, languages, security, account |
| NFR-MNT-03 | Schema changes shall be versioned. | Drizzle migrations `0000` to `0012` |
| NFR-MNT-04 | Changes shall pass automated checks. | CI: migrate, seed, typecheck, lint, Vitest (booking, bot, WhatsApp, care, account, admin, security, realtime) and Playwright e2e; smoke script for deploys |
| NFR-MNT-05 | The LLM shall be swappable. | Small `LLM` interface in `lib/ai/gemini.ts`; fake injected in tests |
| NFR-MNT-06 | Code shall be typed and formatted. | Strict TypeScript, ESLint, Prettier |

---

## 4. System models (diagrams)

### 4.1 Use case diagrams

#### 4.1.1 Customer use cases

```mermaid
flowchart LR
  GC(["Guest customer"])
  MM(["My Max member"])
  KU(["Kiosk user"])
  WU(["WhatsApp user"])
  PC(["Phone caller"])
  subgraph SYS["Max Cinema system"]
    UC01("Browse films, cinemas and showtimes")
    UC02("Select and hold seats")
    UC03("Verify mobile by OTP")
    UC04("Check out and pay")
    UC05("Receive e-ticket")
    UC06("Look up or manage a booking")
    UC07("Cancel, partly cancel or change")
    UC08("Chat with Maxi")
    UC09("Talk to a staff agent")
    UC10("Raise and track a complaint")
    UC11("Manage consent and data rights")
    UC12("Use points, wallet, gift cards and Max Pass")
    UC13("Join waitlist, follow stars, refer a friend")
    UC14("Pay by WhatsApp payment link")
    UC15("Get a booking link from the phone line")
  end
  RZ(("Razorpay"))
  GM(("Gemini"))
  WAPI(("WhatsApp Cloud API"))
  MM -->|"specialises"| GC
  GC --- UC01
  GC --- UC02
  GC --- UC04
  GC --- UC06
  GC --- UC07
  GC --- UC08
  GC --- UC10
  GC --- UC11
  MM --- UC12
  MM --- UC13
  KU --- UC08
  WU --- UC08
  WU --- UC14
  UC08 --- UC09
  UC04 -.->|"include"| UC02
  UC04 -.->|"include"| UC03
  UC04 -.->|"include"| UC05
  UC14 -.->|"extend"| UC04
  UC04 --- RZ
  UC14 --- RZ
  UC08 --- GM
  UC14 --- WAPI
  UC03 --- WAPI
  PC --- UC15
  UC15 --- WAPI
```

#### 4.1.2 Staff use cases

```mermaid
flowchart LR
  BO(["Box office staff"])
  MG(["Manager"])
  AN(["Analyst"])
  SA(["Super admin"])
  subgraph ADMIN["Max Cinema admin panel"]
    S01("Sign in with password and two-step code")
    S02("Check tickets in at the door")
    S03("Answer chats in the inbox")
    S04("View and manage bookings")
    S05("Mark counter booking paid")
    S06("Handle complaints")
    S07("Approve refund or resolution")
    S08("Manage films, screens and shows")
    S09("Manage offers and campaigns")
    S10("View dashboard and reports")
    S11("Replay conversations")
    S12("Edit prices, policy, bot and brand")
    S13("Manage staff, security and audit log")
    S14("Run privacy desk")
    S15("Use WhatsApp simulator")
    S16("Retry a failed refund or record a cash refund")
    S17("Allow sites for the website widget")
  end
  RZ(("Razorpay"))
  WAPI(("WhatsApp Cloud API"))
  MG -->|"specialises"| BO
  SA -->|"specialises"| MG
  BO --- S01
  AN --- S01
  BO --- S02
  BO --- S03
  BO --- S04
  BO --- S05
  BO --- S06
  BO --- S15
  MG --- S07
  MG --- S08
  MG --- S09
  MG --- S10
  AN --- S10
  AN --- S11
  MG --- S11
  SA --- S12
  SA --- S13
  SA --- S14
  BO --- S16
  SA --- S17
  S07 -.->|"include"| S06
  S07 --- RZ
  S16 --- RZ
  S03 --- WAPI
```

Note: "specialises" means the role has every permission of the role it points to, plus its own. The
analyst is read-only and does not inherit from box office.

### 4.2 Data flow diagrams

#### 4.2.1 DFD Level 0 (context diagram)

```mermaid
flowchart LR
  CUS["Customer: web, kiosk, embed"]
  WAU["WhatsApp user"]
  STF["Staff"]
  RZ["Razorpay"]
  GEM["Google Gemini"]
  WAC["WhatsApp Cloud API"]
  RS["Resend"]
  TM["TMDB"]
  SMS["MSG91 or Twilio"]
  CRN["Cron scheduler"]
  P0(("0 Max Cinema System"))
  CUS -->|"seat picks, contact, chat text, complaints, consent"| P0
  P0 -->|"showtimes, quotes, tickets, replies, statuses"| CUS
  WAU -->|"messages, voice notes"| WAC
  WAC -->|"signed message webhooks"| P0
  P0 -->|"replies, tickets, OTPs, templates"| WAC
  WAC -->|"delivered messages"| WAU
  STF -->|"credentials, edits, replies, decisions"| P0
  P0 -->|"dashboards, inbox, alerts, exports"| STF
  P0 -->|"orders, payment links, refunds"| RZ
  RZ -->|"signed payment and refund events"| P0
  P0 -->|"masked prompts, audio"| GEM
  GEM -->|"text, tool calls, transcripts, speech"| P0
  P0 -->|"ticket, OTP, care and alert emails"| RS
  TM -->|"film data snapshot, poster images"| P0
  P0 -->|"backup SMS"| SMS
  SMS -->|"signed phone-line webhook"| P0
  CRN -->|"authorised job calls"| P0
```

#### 4.2.2 DFD Level 1

```mermaid
flowchart TB
  CUS["Customer"]
  WAC["WhatsApp Cloud API"]
  STF["Staff"]
  RZ["Razorpay"]
  GEM["Gemini"]
  RS["Resend"]
  CRN["Cron scheduler"]

  P1(("1.0 Browse catalogue"))
  P2(("2.0 Hold seats and book"))
  P3(("3.0 Process payment"))
  P4(("4.0 Issue and check tickets"))
  P5(("5.0 Cancel and refund"))
  P6(("6.0 Converse with Maxi"))
  P7(("7.0 Handle care and privacy"))
  P8(("8.0 Manage My Max account"))
  P9(("9.0 Administer"))
  P10(("10.0 Run scheduled jobs"))

  D1[("D1 Catalogue: films, cinemas, screens, seats, shows, price rules, offers, FAQs")]
  D2[("D2 Seat holds")]
  D3[("D3 Bookings, booking seats, payments, refunds, orders")]
  D4[("D4 Conversations, messages, hand-offs")]
  D5[("D5 Complaints, consent, rights requests")]
  D6[("D6 Profiles and account ledger")]
  D7[("D7 Settings")]
  D8[("D8 Audit log, error log, analytics")]
  D9[("D9 Notifications outbox, webhook events")]

  CUS -->|"filters, search"| P1
  D1 -->|"films, showtimes"| P1
  P1 -->|"listings"| CUS
  CUS -->|"seat ids, contact, OTP"| P2
  P6 -->|"tool calls"| P2
  D1 -->|"seats, price rules"| P2
  D7 -->|"hold time, taxes"| P2
  P2 <-->|"holds"| D2
  P2 -->|"pending booking"| D3
  P2 -->|"order request"| P3
  P3 -->|"create order"| RZ
  RZ -->|"signed events"| P3
  CUS -->|"checkout signature"| P3
  P3 -->|"paid status, seats"| D3
  P3 -->|"event ids"| D9
  P3 -->|"paid booking"| P4
  P4 -->|"ticket messages"| D9
  P4 -->|"QR ticket"| CUS
  STF -->|"QR scan"| P4
  P4 -->|"checked in"| D3
  CUS -->|"cancel request"| P5
  D7 -->|"policy"| P5
  P5 <-->|"booking, refund"| D3
  P5 -->|"refund request"| RZ
  CUS -->|"chat text"| P6
  WAC -->|"messages"| P6
  P6 <-->|"history"| D4
  P6 -->|"masked prompt"| GEM
  GEM -->|"reply, tool calls"| P6
  P6 -->|"replies"| WAC
  P6 -->|"replies"| CUS
  CUS -->|"complaint, consent, rights request"| P7
  P7 <-->|"records"| D5
  STF -->|"replies, resolutions"| P7
  CUS -->|"OTP, profile, gift card, pass"| P8
  P8 <-->|"balances"| D6
  P8 -->|"orders"| P3
  STF -->|"catalogue, prices, settings, inbox replies"| P9
  P9 -->|"updates"| D1
  P9 -->|"updates"| D7
  P9 -->|"changes"| D8
  P9 -->|"staff messages"| D4
  P9 -->|"dashboards"| STF
  CRN -->|"job call"| P10
  P10 -->|"expire holds"| D2
  P10 -->|"expire, sweep refunds"| D3
  P10 -->|"refund retries"| RZ
  P10 -->|"escalations"| D5
  P10 -->|"messages"| D9
  D9 -->|"emails"| RS
  D9 -->|"WhatsApp sends"| WAC
```

#### 4.2.3 DFD Level 2: booking and payment (processes 2.0 and 3.0)

```mermaid
flowchart TB
  CUS["Customer"]
  RZ["Razorpay or test gateway"]
  WAC["WhatsApp Cloud API"]

  P21(("2.1 Load seat map"))
  P22(("2.2 Hold seats"))
  P23(("2.3 Verify mobile OTP"))
  P24(("2.4 Quote order"))
  P25(("2.5 Create booking"))
  P31(("3.1 Create gateway order"))
  P32(("3.2 Verify checkout signature"))
  P33(("3.3 Receive payment webhook"))
  P34(("3.4 Fulfil payment"))
  P35(("3.5 Send ticket"))

  D1[("D1 Catalogue and price rules")]
  D2[("D2 Seat holds")]
  D3a[("D3a Bookings and booking seats")]
  D3b[("D3b Payments and refunds")]
  D6[("D6 Account ledger")]
  D9[("D9 Webhook events and outbox")]
  D10[("D10 Booking OTPs")]

  CUS -->|"show id"| P21
  D1 -->|"seats, layout"| P21
  D2 -->|"current holds"| P21
  D3a -->|"sold seats"| P21
  P21 -->|"seat states and prices"| CUS
  CUS -->|"seat ids"| P22
  P22 -->|"insert holds"| D2
  P22 -->|"expiry or seat conflict"| CUS
  CUS -->|"phone, code"| P23
  P23 <-->|"code hash, verified at"| D10
  P23 -->|"OTP message"| WAC
  CUS -->|"food, offer, credits"| P24
  D2 -->|"held seats"| P24
  D1 -->|"rules, offers, food"| P24
  P24 -->|"breakdown"| CUS
  P24 -->|"breakdown"| P25
  D10 -->|"verified phone"| P25
  P25 -->|"pending booking"| D3a
  P25 -->|"extend holds"| D2
  P25 -->|"reserve credits"| D6
  P25 -->|"amount"| P31
  P31 -->|"order"| RZ
  P31 -->|"payment created"| D3b
  P31 -->|"order id, key id"| CUS
  CUS -->|"order id, payment id, signature"| P32
  P32 -->|"is it captured?"| RZ
  RZ -->|"signed captured event"| P33
  P33 -->|"event id"| D9
  P32 -->|"order id"| P34
  P33 -->|"order id"| P34
  P34 <-->|"lock, captured"| D3b
  P34 <-->|"paid, booking seats"| D3a
  P34 -->|"delete holds"| D2
  P34 -->|"seat lost, cancelled show or second payment refund"| RZ
  P34 -->|"paid booking"| P35
  P35 -->|"ticket messages"| D9
  P35 -->|"signed QR ticket"| CUS
```

### 4.3 ER diagram (core entities)

```mermaid
erDiagram
  cities ||--o{ cinemas : has
  cinemas ||--o{ screens : has
  screens ||--o{ seats : has
  films ||--o{ shows : "screened as"
  screens ||--o{ shows : hosts
  cinemas ||--o{ shows : runs
  cinemas |o--o{ price_rules : scopes
  shows ||--o{ seat_holds : has
  seats ||--o{ seat_holds : "held in"
  shows ||--o{ bookings : has
  user |o--o{ bookings : owns
  bookings ||--|{ booking_seats : contains
  seats ||--o{ booking_seats : "sold as"
  bookings ||--o{ payments : "paid by"
  bookings ||--o| refunds : "refunded by"
  payments ||--o{ refunds : funds
  bookings ||--o{ booking_orders : "extra orders"
  bookings ||--o{ booking_changes : "partial cancels, changes, goodwill"
  offers ||--o{ offer_redemptions : "redeemed in"
  bookings ||--o{ offer_redemptions : uses
  user ||--o| staff : "is staff"
  cinemas |o--o{ staff : "home cinema"
  conversations ||--o{ messages : contains
  conversations ||--o{ handoffs : raises
  bookings |o--o{ complaints : about
  cinemas |o--o{ complaints : "at"
  complaints ||--o{ complaint_events : timeline
  customer_profiles ||--o{ account_ledger : "owns by phone_key"

  cities {
    uuid id PK
    text slug UK
    jsonb name
  }
  cinemas {
    uuid id PK
    uuid city_id FK
    text name
    text short_code UK
    jsonb accessibility
    jsonb opening_hours
  }
  screens {
    uuid id PK
    uuid cinema_id FK
    smallint number
    jsonb formats
    jsonb layout
    int capacity
  }
  seats {
    uuid id PK
    uuid screen_id FK
    text label
    seat_category category
    boolean blocked
  }
  films {
    uuid id PK
    text slug UK
    text title
    certificate certificate
    smallint runtime_min
    film_status status
  }
  shows {
    uuid id PK
    uuid film_id FK
    uuid screen_id FK
    uuid cinema_id FK
    timestamptz starts_at
    text language
    film_format format
    text status
  }
  price_rules {
    uuid id PK
    uuid cinema_id FK
    seat_category category
    text mode "set, add or percent"
    int amount_paise
    smallint priority
  }
  offers {
    uuid id PK
    text code UK
    offer_kind kind
    jsonb benefit
    jsonb eligibility
    int usage_limit
    int used_count
  }
  offer_redemptions {
    uuid id PK
    uuid offer_id FK
    uuid booking_id FK
    int discount_paise
  }
  seat_holds {
    uuid id PK
    uuid show_id FK "unique with seat_id"
    uuid seat_id FK
    text session_id
    timestamptz expires_at
  }
  bookings {
    uuid id PK
    text code UK
    uuid show_id FK
    text user_id FK
    text session_id
    booking_status status
    channel channel
    jsonb breakdown "frozen price"
    int total_paise
    timestamptz expires_at
  }
  booking_seats {
    uuid id PK
    uuid booking_id FK
    uuid seat_id FK
    int price_paise
    timestamptz released_at "active when null"
  }
  payments {
    uuid id PK
    uuid booking_id FK
    text provider "razorpay, test, counter"
    text provider_order_id UK
    int amount_paise
    payment_status status
  }
  refunds {
    uuid id PK
    uuid booking_id FK "unique"
    uuid payment_id FK
    int amount_paise
    refund_status status
    text initiated_by
  }
  booking_orders {
    uuid id PK
    uuid booking_id FK
    text kind "change, snacks, share"
    int amount_paise
    text status
  }
  booking_changes {
    uuid id PK
    uuid booking_id FK
    text kind "partial_cancel, change, goodwill"
    int refund_paise
    text refund_status
    smallint refund_attempts
  }
  user {
    text id PK
    text email UK
    text phone_number UK
  }
  staff {
    text user_id PK
    staff_role role
    uuid cinema_id FK
    boolean active
  }
  conversations {
    uuid id PK
    channel channel
    conversation_status status
    jsonb context
    int tokens_used
  }
  messages {
    uuid id PK
    uuid conversation_id FK
    message_role role
    text content
    jsonb tool_calls
  }
  handoffs {
    uuid id PK
    uuid conversation_id FK
    text trigger
    text status
  }
  complaints {
    uuid id PK
    text ref UK
    text category
    text status
    smallint level
    uuid booking_id FK
    uuid cinema_id FK
    timestamptz ack_due_at
    timestamptz resolve_due_at
  }
  complaint_events {
    uuid id PK
    uuid complaint_id FK
    text kind
    text actor
  }
  customer_profiles {
    text phone_key PK "blind index"
    text phone_enc
    text referral_code UK
    jsonb pass
  }
  account_ledger {
    uuid id PK
    text phone_key
    text kind
    int delta
    text key UK
  }
```

Stand-alone tables used with these: `consent_records` (keyed by subject hash, append-only),
`rights_requests`, `settings`, `audit_log`, `webhook_events`, `notifications`, `rate_limits`, and
`stray_captures` (second payments on an already paid order, keyed by the gateway payment id).
The full list of 72 tables is in ARCHITECTURE.md section 6.

### 4.4 Class diagram (main domain objects)

```mermaid
classDiagram
  class Film {
    +uuid id
    +string slug
    +string title
    +Certificate certificate
    +int runtimeMin
    +FilmStatus status
  }
  class Cinema {
    +uuid id
    +string name
    +string shortCode
    +string[] accessibility
  }
  class Screen {
    +uuid id
    +int number
    +ScreenLayout layout
    +int capacity
  }
  class Seat {
    +uuid id
    +string label
    +SeatCategory category
    +bool blocked
  }
  class Show {
    +uuid id
    +Date startsAt
    +string language
    +FilmFormat format
    +string status
  }
  class SeatHold {
    +uuid showId
    +uuid seatId
    +string sessionId
    +Date expiresAt
  }
  class Booking {
    +uuid id
    +string code
    +BookingStatus status
    +Channel channel
    +PriceBreakdown breakdown
    +int totalPaise
  }
  class BookingSeat {
    +uuid seatId
    +int pricePaise
    +Date releasedAt
  }
  class Payment {
    +string provider
    +string providerOrderId
    +int amountPaise
    +PaymentStatus status
  }
  class Refund {
    +int amountPaise
    +int percent
    +RefundStatus status
    +string initiatedBy
  }
  class Offer {
    +string code
    +OfferBenefit benefit
    +OfferEligibility eligibility
    +evaluate(ctx) OfferResult
  }
  class BookingEngine {
    +getSeatMap(showId, sessionId) SeatMap
    +holdSeats(showId, seatIds, sessionId) HoldResult
    +quoteOrder(input) PriceBreakdown
    +createBooking(input) CheckoutResult
    +fulfilPayment(orderId) FulfilResult
    +cancelBooking(input) Refund
    +cancelSeats(input) BookingChange
    +changeBooking(input) BookingChange
    +goodwillRefund(bookingId, amount) BookingChange
    +cancelShowAndRefund(showId) Result
    +retryRefunds() int
    +refundStrayCapture(capture) void
  }
  class States {
    <<utility>>
    +BOOKING Machine
    +PAYMENT Machine
    +REFUND Machine
    +move(table, machine, where, to) Row[]
  }
  class Gateway {
    +gatewayName() string
    +createOrder(amount) Order
    +createPaymentLink(order) Link
    +upiIntent(order) Upi
    +refundPayment(paymentId, amount) RefundResult
  }
  class Conversation {
    +uuid id
    +Channel channel
    +ConversationStatus status
    +int tokensUsed
  }
  class Message {
    +MessageRole role
    +string content
    +ToolCall[] toolCalls
  }
  class Handoff {
    +string reason
    +string trigger
    +string status
  }
  class BotEngine {
    +runTurn(input) ChatStreamEvent[]
  }
  class LLM {
    <<interface>>
    +generate(system, messages, tools) LLMResult
  }
  class GeminiLLM {
    +string model
    +generate(system, messages, tools) LLMResult
  }
  class ToolRegistry {
    +callTool(name, args) ToolResult
  }
  class Complaint {
    +string ref
    +string category
    +string status
    +int level
    +Date ackDueAt
    +Date resolveDueAt
  }
  class CustomerProfile {
    +string phoneKey
    +string phoneEnc
    +PassState pass
  }
  class LedgerEntry {
    +string kind
    +int delta
    +string key
  }
  class Staff {
    +StaffRole role
    +uuid cinemaId
    +bool active
  }
  class BookingStatus {
    <<enumeration>>
    pending
    paid
    checked_in
    cancelled
    refunded
    expired
    failed
  }

  Cinema "1" *-- "many" Screen : has
  Screen "1" *-- "many" Seat : has
  Film "1" --> "many" Show : screened as
  Screen "1" --> "many" Show : hosts
  Show "1" --> "many" SeatHold : has
  Show "1" --> "many" Booking : has
  Booking "1" *-- "1..*" BookingSeat : contains
  Booking "1" --> "many" Payment : paid by
  Booking "1" --> "0..1" Refund : refunded by
  Booking --> BookingStatus
  Offer "0..1" <-- "many" Booking : applies
  BookingEngine ..> SeatHold : manages
  BookingEngine ..> Booking : manages
  BookingEngine --> Gateway : uses
  BookingEngine --> States : moves status with
  Conversation "1" *-- "many" Message : contains
  Conversation "1" --> "many" Handoff : raises
  BotEngine --> LLM : uses
  GeminiLLM ..|> LLM
  BotEngine --> ToolRegistry : calls
  ToolRegistry --> BookingEngine : calls
  Complaint "many" --> "0..1" Booking : about
  CustomerProfile "1" --> "many" LedgerEntry : owns
  Staff "many" --> "0..1" Cinema : scoped to
```

### 4.5 Activity diagrams

#### 4.5.1 Book a ticket (website)

```mermaid
flowchart TD
  A(("Start")) --> B["Choose film, city and date"]
  B --> C["Pick a show time"]
  C --> D["Open live seat map"]
  D --> E["Select seats"]
  E --> F{"All seats free?"}
  F -->|"No"| G["Show taken seats, refresh map"]
  G --> E
  F -->|"Yes"| H["Hold seats for 8 minutes"]
  H --> I["Enter name, mobile, email, food, offer"]
  I --> J{"Mobile needs OTP?"}
  J -->|"Yes"| K["Send code on WhatsApp and verify"]
  K --> L{"Code correct?"}
  L -->|"No, attempts left"| K
  L -->|"No, attempts used"| Z1(("Stop"))
  L -->|"Yes"| M["Server quotes price"]
  J -->|"No"| M
  M --> N["Review summary and tick terms"]
  N --> O["Create pending booking and gateway order"]
  O --> P["Pay with Checkout, UPI or test gateway"]
  P --> Q{"Payment captured?"}
  Q -->|"No"| R["Show failed screen with retry"]
  R --> S{"Retry before hold ends?"}
  S -->|"Yes"| P
  S -->|"No"| T["Booking expires, seats released"]
  T --> Z1
  Q -->|"Yes"| U{"Seats still free?"}
  U -->|"No"| V["Mark failed and refund in full"]
  V --> Z1
  U -->|"Yes"| W["Mark paid and insert booking seats"]
  W --> X["Send ticket by email and WhatsApp"]
  X --> Y["Show ticket with QR"]
  Y --> Z2(("End"))
```

#### 4.5.2 Chat with Maxi

```mermaid
flowchart TD
  A(("Start")) --> B["Customer sends text, voice or taps a button"]
  B --> C{"Voice?"}
  C -->|"Yes"| D["Transcribe with Gemini"]
  C -->|"No"| E["Detect language, mood and intent"]
  D --> E
  E --> F{"Chat is with a human?"}
  F -->|"Yes"| G["Store message and notify inbox"]
  G --> Z(("End of turn"))
  F -->|"No"| H{"Button action or command?"}
  H -->|"Yes"| I["Run guided action"]
  H -->|"No"| J{"Injection pattern?"}
  J -->|"Yes"| K["Refuse safely"]
  J -->|"No"| L{"Care, refund dispute or asks for a person?"}
  L -->|"Yes"| M["Start care flow or hand-off"]
  L -->|"No"| N{"Answer to a pending confirmation?"}
  N -->|"Yes"| O["Pay or cancel only on yes"]
  N -->|"No"| P{"Exact FAQ match?"}
  P -->|"Yes"| Q["Send vetted FAQ answer"]
  P -->|"No"| R{"AI allowed: key, switch on, within budget?"}
  R -->|"No"| S["Guided mode reply with buttons"]
  R -->|"Yes"| T["Mask PII and call Gemini with tools"]
  T --> U{"Model failed?"}
  U -->|"Yes"| S
  U -->|"No"| V["Run tools against booking engine, max 5 rounds"]
  V --> W["Sanitise, leak check, grounding check"]
  W --> X{"Unsure twice?"}
  X -->|"Yes"| M
  X -->|"No"| Y["Stream reply, cards and quick replies"]
  I --> Y
  K --> Y
  M --> Y
  O --> Y
  Q --> Y
  S --> Y
  Y --> Y2["Store messages, tool calls and tokens"]
  Y2 --> Z
```

#### 4.5.3 Cancel and refund

```mermaid
flowchart TD
  A(("Start")) --> B["Open booking with link, session, sign-in or code plus contact"]
  B --> C{"Booking paid?"}
  C -->|"No"| X1["Not cancellable"]
  X1 --> Z(("End"))
  C -->|"Yes"| D["Choose all seats or some seats"]
  D --> E["Quote by policy tier and time left"]
  E --> F{"Less than 1 hour or show started?"}
  F -->|"Yes"| X2["Cancellation not allowed"]
  X2 --> Z
  F -->|"No"| G["Show refund breakdown"]
  G --> H{"Customer confirms?"}
  H -->|"No"| Z
  H -->|"Yes"| I{"Via chat or WhatsApp?"}
  I -->|"Yes"| J{"Over 3000 rupees, checked in, or many cancels?"}
  J -->|"Yes"| K["Hand to a human"]
  K --> Z
  J -->|"No"| L["Lock booking and re-quote"]
  I -->|"No"| L
  L --> M["Release seats and record refund"]
  M --> N{"Refund to wallet chosen?"}
  N -->|"Yes"| O["Credit wallet at once"]
  N -->|"No"| P["Call gateway refund"]
  P --> Q{"Gateway accepted?"}
  Q -->|"No"| R["Refund marked failed"]
  R --> R1["Sweep retries, up to 3 tries"]
  R1 --> R2{"Accepted now?"}
  R2 -->|"Yes"| S
  R2 -->|"No"| R3["Stuck-refund alert, staff press Retry refund"]
  Q -->|"Yes"| S["Refund processing"]
  S --> T["Webhook refund processed, or cash handed back at the counter"]
  T --> U["Booking refunded"]
  O --> U
  U --> V["Send refund notice"]
  R3 --> V
  V --> Z
```

#### 4.5.4 Raise a complaint

```mermaid
flowchart TD
  A(("Start")) --> B["Customer opens form, chat or WhatsApp"]
  B --> C["Pick category and describe the problem"]
  C --> D{"Photos attached?"}
  D -->|"Yes"| E["Check type by bytes, strip metadata, store privately"]
  D -->|"No"| F["Create complaint"]
  E --> F
  F --> G["Encrypt contact, assign team, set SLA deadlines"]
  G --> H["Send reference on WhatsApp and email"]
  H --> I{"Acknowledged before target?"}
  I -->|"No"| J["Care cron escalates level"]
  J --> I
  I -->|"Yes"| K["Staff reply, translated if needed"]
  K --> L["Staff propose resolution"]
  L --> M{"Manager approves?"}
  M -->|"No"| L
  M -->|"Yes"| N["Goodwill refund (booking kept) or coupon, mark resolved"]
  N --> O{"Customer says resolved?"}
  O -->|"Yes"| P["Close complaint"]
  O -->|"No"| Q["Reopen, clear the resolution, raise level"]
  Q --> K
  P --> Z(("End"))
```

### 4.6 Sequence diagrams

#### 4.6.1 Checkout with payment

```mermaid
sequenceDiagram
  autonumber
  actor C as Customer browser
  participant PX as proxy.ts
  participant CO as POST /api/checkout
  participant BK as lib/booking
  participant GW as gateway.ts
  participant RZ as Razorpay
  participant VF as POST /api/payments/verify
  participant WH as POST /api/webhooks/razorpay
  participant DB as Postgres
  participant NT as notify outbox

  C->>PX: POST checkout with showId, contact, food, offer
  PX->>PX: CSRF origin check, session cookie
  PX->>CO: forward with x-ivl-sid
  CO->>CO: rate limits and OTP check for the phone
  CO->>BK: createBooking()
  BK->>DB: expire older pending, insert pending booking, extend holds
  BK->>DB: reserve credits under advisory lock
  BK->>GW: createOrder(totalPaise)
  GW->>RZ: orders.create
  RZ-->>GW: order id
  BK->>DB: insert payments row, status created
  CO-->>C: bookingId, orderId, keyId, accessToken
  C->>RZ: pay in Checkout
  RZ-->>C: order_id, payment_id, signature
  C->>VF: signature
  VF->>VF: HMAC check of order_id and payment_id
  VF->>GW: paymentCaptured(paymentId)
  GW->>RZ: fetch payment
  alt only authorised
    VF-->>C: processing, the webhook will issue the ticket
  else captured
    VF->>BK: fulfilPayment(orderId)
    BK->>DB: lock payment and booking FOR UPDATE, show FOR SHARE
    alt seats still free and show open
      BK->>DB: insert booking_seats, booking paid
      BK->>NT: ticket email and WhatsApp
      VF-->>C: fulfilled with accessToken
    else seats lost or show cancelled
      BK->>DB: booking failed
      BK->>GW: refund 100 percent
      VF-->>C: failed, refund started
    end
  end
  RZ->>WH: payment.captured
  WH->>WH: HMAC over raw body
  WH->>DB: insert webhook_events id
  alt duplicate event
    WH-->>RZ: ok, duplicate
  else new event
    WH->>BK: fulfilPayment(orderId)
    BK-->>WH: already fulfilled, no-op
    WH-->>RZ: ok
  end
  Note over WH,DB: if handling throws, the event row is deleted so Razorpay's retry runs
```

#### 4.6.2 WhatsApp message

```mermaid
sequenceDiagram
  autonumber
  actor U as WhatsApp user
  participant M as WhatsApp Cloud API
  participant WH as /api/whatsapp/webhook
  participant PL as whatsapp pipeline
  participant AC as whatsapp account replies
  participant VO as voice STT
  participant EN as bot engine runTurn
  participant OUT as whatsapp outbound
  participant DB as Postgres

  U->>M: message or voice note
  M->>WH: POST signed webhook
  WH->>WH: verify X-Hub-Signature-256 over raw body
  WH-->>M: 200 OK at once
  WH->>PL: after() processWebhook
  loop each message in order
    PL->>DB: insert webhook_events wa id
    alt already seen
      PL->>PL: skip duplicate
    else new message
      PL->>DB: upsert conversation by sender, open 24h window
      PL->>M: mark as read
      PL->>AC: STOP, ratings, balances, waitlist, resume?
      alt account reply
        AC-->>OUT: reply messages
      else normal turn
        opt voice note
          PL->>M: download media
          PL->>VO: transcribe audio
        end
        PL->>EN: runTurn with channel whatsapp and sender phone
        EN-->>PL: stream events
        PL->>PL: map to text, buttons, lists, links
      end
      PL->>OUT: deliver to phone
      OUT->>M: Graph API send, template if outside 24h
      M-->>U: reply
    end
  end
```

#### 4.6.3 Staff hand-off

```mermaid
sequenceDiagram
  autonumber
  actor CU as Customer
  participant EN as bot engine
  participant HO as bot handoff
  participant DB as Postgres
  participant BUS as realtime bus
  actor ST as Staff in /admin/inbox
  participant API as /api/admin/inbox/id
  participant WA as WhatsApp Cloud API

  CU->>EN: asks for a person
  EN->>HO: requestHandoff(reason, trigger)
  HO->>HO: hand-off on and within working hours?
  alt in hours
    HO->>DB: handoffs waiting, conversation waiting_human
    HO->>BUS: notify conv and inbox
    BUS-->>ST: SSE new waiting chat, sound and badge
    BUS-->>CU: status waiting for an agent
    Note over HO,ST: Agents who speak the language first, everyone after 120 seconds
    ST->>API: accept
    API->>HO: acceptHandoff, guarded waiting to active
    Note over API,HO: a second agent accepting the same chat gets 409
    HO->>DB: conversation human
    HO->>BUS: staff joined notice
    BUS-->>CU: named agent with staff badge
    opt WhatsApp chat
      HO->>WA: same notice to the customer
    end
    CU->>EN: message
    EN->>DB: store, no bot reply
    EN->>BUS: notify inbox
    ST->>API: reply text
    API->>DB: message role staff, audit handoff.reply
    API->>BUS: notify conv
    BUS-->>CU: staff message
    ST->>API: return to bot or close
    API->>DB: handoff returned or closed, pending pay or cancel prompt cleared
  else out of hours
    HO->>DB: handoffs callback with phone
    HO-->>CU: we will call back, box office number
  end
```

### 4.7 State diagrams

#### 4.7.1 Booking

The moves below are the `BOOKING` map in `src/lib/states.ts`; no other move is possible (FR-PAY-15).

```mermaid
stateDiagram-v2
  [*] --> pending : checkout creates booking
  pending --> paid : payment fulfilled and seats free
  pending --> expired : grace time passed, newer checkout, or show cancelled
  pending --> failed : payment captured but seats taken or show cancelled
  expired --> paid : late payment, seats still free, credits not yet returned
  expired --> failed : late payment, seats taken or credits already returned
  failed --> refunded : automatic full refund processed
  paid --> paid : partial cancel, change of show or seats, or goodwill refund
  paid --> checked_in : QR scanned at the door
  paid --> cancelled : customer, staff or show cancellation
  checked_in --> cancelled : staff override or show cancelled
  cancelled --> refunded : gateway refund processed, cash handed back, or wallet refund
  expired --> [*]
  checked_in --> [*]
  refunded --> [*]
```

#### 4.7.2 Complaint

```mermaid
stateDiagram-v2
  [*] --> open : complaint created with reference and deadlines
  open --> acknowledged : staff acknowledges or replies
  open --> resolved : manager approves a resolution
  acknowledged --> resolved : manager approves a resolution
  resolved --> closed : customer says resolved
  resolved --> reopened : customer says not resolved
  reopened --> resolved : new resolution approved
  closed --> [*]
  note right of open : care cron raises the level from 0 to 2 as deadlines near
```

#### 4.7.3 Seat (hold life cycle for one show)

```mermaid
stateDiagram-v2
  [*] --> available
  available --> held : holdSeats wins the unique index
  held --> held : more seats added, shared expiry realigned
  held --> available : released by the customer
  held --> available : hold expired, cleared on read or by cron
  held --> payment_grace : checkout extends the hold
  payment_grace --> booked : fulfilPayment inserts booking seat
  payment_grace --> available : grace ended without payment
  available --> booked : late payment while seat still free
  booked --> available : cancel or change releases the seat
  booked --> [*] : show ends
```

#### 4.7.4 Refund

The `REFUND` map in `src/lib/states.ts`. Change, goodwill and stray-capture refunds follow the same
pattern (`CHANGE_REFUND`, `STRAY`).

```mermaid
stateDiagram-v2
  [*] --> requested : cancellation records the refund
  requested --> processing : sendRefund claims it
  requested --> failed : gateway error
  processing --> processed : gateway done, webhook, or cash handed back
  processing --> failed : gateway error or refund.failed webhook
  failed --> processing : sweep retry (3 tries) or staff Retry refund
  processed --> [*]
  note right of failed : still failed after the retries raises an on-call alert
```

### 4.8 Deployment diagram

```mermaid
flowchart TB
  subgraph Clients["Client devices"]
    BR["Customer browser and PWA"]
    KI["Lobby kiosk browser"]
    TP["Third-party site with maxi.js"]
    SB["Staff browser and admin PWA"]
    PH["Customer phone with WhatsApp"]
  end
  subgraph Vercel["Vercel"]
    CDN["CDN: static assets, maxi.js, cached pages"]
    FN["Node.js functions: proxy, pages, route handlers, server actions"]
    VCR["Vercel Cron: 2 daily jobs"]
  end
  subgraph Neon["Neon Postgres"]
    POOL["Pooled endpoint: DATABASE_URL"]
    DIRECT["Direct endpoint: DATABASE_URL_UNPOOLED"]
    PG[("Postgres database, 72 tables")]
  end
  subgraph GitHub["GitHub"]
    CI["Actions CI: migrate, seed, typecheck, lint, tests"]
    GCR["Actions cron: maintenance, monitor, account, care"]
  end
  RZ["Razorpay"]
  GEM["Google Gemini"]
  WAC["Meta WhatsApp Cloud API"]
  RS["Resend"]
  TMDB["TMDB image CDN"]
  S3["S3-compatible storage"]
  TW["MSG91 or Twilio"]
  UP["Uptime monitor"]
  BR -->|"HTTPS"| CDN
  KI -->|"HTTPS"| CDN
  TP -->|"iframe /embed/chat"| CDN
  SB -->|"HTTPS"| CDN
  CDN --> FN
  PH --> WAC
  WAC -->|"signed webhook"| FN
  FN -->|"queries"| POOL
  FN -->|"LISTEN and migrations"| DIRECT
  POOL --> PG
  DIRECT --> PG
  VCR -->|"Bearer CRON_SECRET"| FN
  GCR -->|"Bearer CRON_SECRET"| FN
  FN --> RZ
  RZ -->|"signed webhook"| FN
  FN --> GEM
  FN --> WAC
  FN --> RS
  FN --> S3
  FN -->|"backup SMS"| TW
  TW -->|"signed phone-line webhook"| FN
  UP -->|"GET /api/health"| FN
  BR -->|"poster images"| TMDB
  CI -->|"deploy on push"| Vercel
```

---

## 5. Appendix

### 5.1 Traceability matrix

Paths are relative to `src/`. `app/api/...` entries are route handlers; `app/[locale]/...` and
`app/admin/...` are pages (with their server actions).

| Requirement | Code module | Route or page |
| --- | --- | --- |
| FR-CAT-01 | `components/site/data.ts`, `lib/catalog` | `app/[locale]/page.tsx`, `/movies` |
| FR-CAT-02 | `lib/catalog/index.ts` (`getShowtimes`) | `/movies/[slug]` |
| FR-CAT-03 | `lib/catalog`, `components/site/film/*`, `components/site/trailer.tsx` | `/movies/[slug]` |
| FR-CAT-04 | `lib/catalog/search.ts` | `/movies`, chat `search_movies` |
| FR-CAT-05 | `lib/catalog/geo.ts`, `components/site/*` | `/cinemas`, `/family` |
| FR-CAT-06 | `lib/booking/offers.ts`, `components/site/data.ts` | `/offers` |
| FR-CAT-07 | `faqs` table, `components/site/data.ts` | `/help`, `GET /api/chat/faqs` |
| FR-CAT-08 | `components/site/actions.ts` (`subscribeAlert`), `lib/account/site-alerts.ts`, `scripts/tmdb.ts` (`CLASSICS`) | `/calendar`, film pages |
| FR-CAT-09 | `lib/ai/recommend.ts`, `lib/bot/choose.ts` | chat tools `help_me_choose`, `plan_my_evening` |
| FR-CAT-10 | `lib/booking/events.ts`, `lib/catalog/site-rules.ts` | `/festivals`, `/events`, `/book/events`, `/family` |
| FR-CAT-11 | `components/site/actions.ts` (`postReview`) | film pages |
| FR-BOOK-01 | `lib/booking/holds.ts` (`getSeatMap`), `lib/realtime/bus.ts`, `components/seat-map` | `GET /api/shows/[showId]/seats`, `/api/shows/[showId]/live`, `/book/[showId]` |
| FR-BOOK-02 | `lib/booking/holds.ts` (`holdSeats`, `getOpenShow`) | `POST /api/holds` |
| FR-BOOK-03 | `lib/booking/holds.ts` | `DELETE /api/holds`, `/api/cron/maintenance` |
| FR-BOOK-04 | `components/seat-map/*`, `lib/booking/seat-rules.ts` | `/book/[showId]` |
| FR-BOOK-05 | `lib/account/seat-prefs.ts` | `/api/me/repeat`, `/api/me/profile` |
| FR-BOOK-06 | `components/booking/*`, `components/ui` (`FrameCounter`, `ReelTimer`) | `/book/[showId]/checkout` |
| FR-BOOK-07 | `components/booking/*`, `lib/care/consent.ts` | `/book/[showId]/checkout` |
| FR-BOOK-08 | `lib/booking/otp.ts`, `lib/whatsapp/otp.ts` | `/api/booking-otp/send`, `/api/booking-otp/verify` |
| FR-BOOK-09 | `lib/booking/checkout.ts` (`quoteOrder`), `pricing.ts` | `POST /api/checkout/quote` |
| FR-BOOK-10 | `lib/booking/checkout.ts` (`createBooking`), `gateway.ts` | `POST /api/checkout` |
| FR-BOOK-11 | `lib/booking/checkout.ts`, `orders.ts` | `POST /api/checkout`, `/api/payments/counter/settle` |
| FR-BOOK-12 | `lib/booking/orders.ts` | `/api/bookings/[bookingId]/split`, `/api/payments/shares/[shareId]` |
| FR-BOOK-13 | `lib/booking/checkout.ts`, `orders.ts` | `POST /api/checkout`, `/api/bookings/[bookingId]/snacks` |
| FR-BOOK-14 | `lib/booking/upgrades.ts` | `/api/checkout/upgrades` |
| FR-BOOK-15 | `lib/account/bookings.ts`, `lib/account/jobs.ts` | `/api/me/waitlist` |
| FR-BOOK-16 | `lib/booking/enquiries.ts` | `/api/booking-enquiries`, `/private-screenings`, `/book/private` |
| FR-PAY-01 | `lib/booking/pricing.ts` (`priceSeat`) | all quote paths |
| FR-PAY-02 | `lib/booking/holds.ts` (`dealFor`, `currentDeal`) | `/book/deals` |
| FR-PAY-03 | `lib/booking/offers.ts` (`evaluateOffer`) | `/api/checkout/quote`, chat `apply_offer` |
| FR-PAY-04 | `lib/booking/checkout.ts` (`buildBreakdown`), `lib/money.ts` | checkout summary |
| FR-PAY-05 | `lib/account/credits.ts`, `lib/account/ledger.ts` | `POST /api/checkout` |
| FR-PAY-06 | `lib/booking/gateway.ts` (`gatewayName`, `testGatewayEnabled`) | all payment routes |
| FR-PAY-07 | `lib/booking/gateway.ts` (`paymentCaptured`), `fulfil.ts`, `access.ts` (`canPayOrder`) | `POST /api/payments/verify` |
| FR-PAY-08 | `lib/booking/fulfil.ts`, `refunds.ts` | `POST /api/webhooks/razorpay` |
| FR-PAY-09 | `lib/booking/fulfil.ts` (`fulfilPayment`) | verify, webhook, link-callback, counter settle |
| FR-PAY-10 | `lib/booking/gateway.ts` (`upiIntent`) | `POST /api/payments/upi` |
| FR-PAY-11 | `components/booking/*` | `/book/[showId]/checkout`, `/bookings/[bookingId]` |
| FR-PAY-12 | `lib/booking/invoice.ts` | `/api/bookings/[bookingId]/invoice` |
| FR-PAY-13 | `lib/booking/gateway.ts` | `/pay/test/[reference]`, `/api/payments/test/complete` |
| FR-PAY-14 | `lib/booking/refunds.ts` (`refundStrayCapture`), `fulfil.ts`, `orders.ts`, `lib/account/orders.ts`, `stray_captures` table | verify, webhook, `/api/me/pay` |
| FR-PAY-15 | `lib/states.ts` (`move`), `drizzle/0012_hard_hellion.sql` | every status change |
| FR-TKT-01 | `lib/booking/tickets.ts` | all ticket links |
| FR-TKT-02 | `lib/booking/access.ts` (`canAccessBooking`) | `/api/bookings/[bookingId]/*`, `/api/tickets/*` |
| FR-TKT-03 | `components/booking/ticket-extras.tsx`, `lib/booking/tickets.ts` | `/bookings/[bookingId]`, `/api/tickets/[bookingId]/pdf`, `/ics` |
| FR-TKT-04 | `lib/account/wallet-pass.ts` | ticket page |
| FR-TKT-05 | `lib/booking/lookup.ts` | `/api/bookings/lookup`, `/bookings/lookup` |
| FR-TKT-06 | `lib/account/bookings.ts`, `lib/notify` | `/api/bookings/mine`, `/api/bookings/[bookingId]/resend`, `/bookings` |
| FR-TKT-07 | `components/admin/checkin-scanner.tsx`, `lib/booking/tickets.ts` | `/admin/check-in`, `POST /api/admin/check-in` |
| FR-TKT-08 | `lib/care/trackers.ts` (`ticketVerdict`) | `/ticket-check`, `/api/track/ticket` |
| FR-TKT-09 | `lib/notify/account.ts` | `/api/me/bookings/[bookingId]/send` |
| FR-CAN-01 | `lib/booking/cancellation.ts` (`quoteCancellation`) | `/api/bookings/[bookingId]/cancel/quote` |
| FR-CAN-02 | `lib/booking/refunds.ts` (`cancelBooking`, `sendRefund`) | `POST /api/bookings/[bookingId]/cancel` |
| FR-CAN-03 | `lib/booking/changes.ts` (`cancelSeats`) | `POST /api/bookings/[bookingId]/cancel` |
| FR-CAN-04 | `lib/booking/changes.ts` (`changeBooking`) | `/api/bookings/[bookingId]/change` |
| FR-CAN-05 | `lib/account/ledger.ts`, `lib/booking/refunds.ts` | `/api/me/bookings/[bookingId]/wallet-refund` |
| FR-CAN-06 | `lib/booking/orders.ts` (`cancelShowAndRefund`, `bookingSweep`) | admin `shows` actions, `/api/webhooks/pos`, `/api/cron/maintenance` |
| FR-CAN-07 | `lib/booking/refunds.ts` (`gatewayRefund`, `applyRefundWebhook`), `gateway.ts` | `/api/webhooks/razorpay` |
| FR-CAN-08 | `lib/care/trackers.ts` | `/api/track/refund`, `/track` |
| FR-CAN-09 | `lib/ai/refund-policy.ts`, `lib/bot/flow.ts` | `/api/chat`, WhatsApp |
| FR-CAN-10 | `lib/booking/refunds.ts` (`retryRefunds`, `markCashRefunded`), `lib/admin/ops.ts`, admin `bookings` actions (`settleRefund`) | `/api/cron/maintenance`, `/admin/bookings/[id]` |
| FR-CHAT-01 | `components/chat/*` | all pages |
| FR-CHAT-02 | `lib/bot/engine.ts` | `POST /api/chat` |
| FR-CHAT-03 | `lib/bot/engine.ts`, `flow.ts`, `lib/ai/intent.ts` | `POST /api/chat` |
| FR-CHAT-04 | `lib/bot/llm.ts`, `tools.ts`, `lib/ai/gemini.ts`, `lib/ai/guard.ts` | `POST /api/chat` |
| FR-CHAT-05 | `lib/bot/flow.ts`, `parse.ts`, `lexicon.ts` | `POST /api/chat` |
| FR-CHAT-06 | `lib/bot/flow.ts`, `engine.ts` | `POST /api/chat` |
| FR-CHAT-07 | `lib/ai/guard.ts`, `grounding.ts` | `POST /api/chat` |
| FR-CHAT-08 | `lib/ai/pii.ts` | every model call |
| FR-CHAT-09 | `lib/bot/tools.ts` | `POST /api/chat` |
| FR-CHAT-10 | `components/chat/cards/*`, `lib/bot/cards.ts` | chat widget |
| FR-CHAT-11 | `lib/bot/language.ts`, `lib/i18n/languages.ts`, `lib/i18n/status.ts` | chat widget |
| FR-CHAT-12 | `lib/voice/*` | `/api/voice/transcribe`, `/api/voice/speak` |
| FR-CHAT-13 | `lib/bot/handoff.ts`, `lib/admin/routing.ts` | `/api/chat/[conversationId]/handoff`, `/live` |
| FR-CHAT-14 | `chat_feedback` table | `/api/chat/[conversationId]/feedback`, `/admin/reports` |
| FR-CHAT-15 | `lib/notify/transcript.ts` | `/api/chat/[conversationId]/transcript` |
| FR-CHAT-16 | `lib/bot/engine.ts`, `lib/account/resume.ts` | `GET /api/chat/[conversationId]`, `/reset`, `/api/me/resume` |
| FR-CHAT-17 | `lib/ai/budget.ts` (`recordAiUsage`), `lib/settings.ts`, `lib/admin/ops.ts` | `GET /api/chat/config`, `/api/cron/monitor` |
| FR-CHAT-18 | `watch_polls`, `shared_plans` tables | `/api/chat/polls`, `/api/chat/plans`, `/poll/[id]`, `/plan/[id]` |
| FR-CHAT-19 | `components/chat/prefs.ts` | chat widget |
| FR-WA-01 | `lib/whatsapp/inbound.ts` | `GET/POST /api/whatsapp/webhook` |
| FR-WA-02 | `lib/whatsapp/pipeline.ts` | `/api/whatsapp/webhook` |
| FR-WA-03 | `lib/whatsapp/pipeline.ts`, `payloads.ts`, `outbound.ts` | `/api/whatsapp/webhook` |
| FR-WA-04 | `lib/whatsapp/pipeline.ts`, `lib/voice/server.ts` | `/api/whatsapp/webhook` |
| FR-WA-05 | `lib/bot/flow.ts` | WhatsApp |
| FR-WA-06 | `lib/booking/gateway.ts` (`createPaymentLink`), `lib/bot/flow.ts` | `/api/payments/link-callback` |
| FR-WA-07 | `lib/whatsapp/pipeline.ts`, `lib/bot/tools.ts` | WhatsApp |
| FR-WA-08 | `lib/whatsapp/payloads.ts` (`TEMPLATE_NAMES`), `client.ts` | outbound sends |
| FR-WA-09 | `lib/whatsapp/account.ts` | `/api/whatsapp/webhook` |
| FR-WA-10 | `lib/whatsapp/simulator.ts` | `/admin/whatsapp`, `/api/whatsapp/simulate`, `/api/whatsapp/simulate/pay` |
| FR-KIOSK-01 | `components/site/kiosk.tsx` | `/[locale]/kiosk` |
| FR-KIOSK-02 | `components/site/kiosk.tsx`, `components/site/actions.ts` (`endKioskSession`) | `/[locale]/kiosk` |
| FR-EMB-01 | `public/maxi.js` | `/maxi.js`, `/embed/chat` |
| FR-EMB-02 | `public/maxi.js`, `app/embed` | `/embed/chat` |
| FR-EMB-03 | `proxy.ts`, `lib/embed.ts`, `lib/csp.ts`, `next.config.ts` | `/embed/*` |
| FR-EMB-04 | `components/chat/*`, `public/maxi.js` | `/embed/chat` |
| FR-EMB-05 | `lib/embed.ts`, `components/admin/embed-settings.tsx`, `public/embed-test.html` | `/admin/embed`, `/embed-test.html` |
| FR-ACC-01 | `lib/account/session.ts`, `lib/booking/otp.ts`, `lib/auth.ts` (`capCodeGuessesPerDay`), `lib/demo.ts` | `/me`, `/api/booking-otp/*`, `/api/me/session`, `/api/auth/[...all]` |
| FR-ACC-02 | `lib/account/overview.ts` | `/me` |
| FR-ACC-03 | `lib/account/profile.ts` | `/api/me/profile` |
| FR-ACC-04 | `lib/account/ledger.ts`, `jobs.ts` | `/club`, `/api/me/balances` |
| FR-ACC-05 | `lib/account/orders.ts`, `codes.ts` | `/gift-cards`, `/api/me/gift-cards`, `/api/me/gift-cards/balance`, `/api/me/pay` |
| FR-ACC-06 | `lib/account/orders.ts`, `credits.ts` | `/pass`, `/api/me/pass` |
| FR-ACC-07 | `lib/account/referral.ts` | `/refer`, `/api/me/refer` |
| FR-ACC-08 | `lib/account/ledger.ts` | `/api/me/balances` |
| FR-ACC-09 | `lib/account/diary.ts`, `jobs.ts` | `/me/diary`, `/api/me/stars` |
| FR-ACC-10 | `lib/notify/push.ts` | `/api/me/push`, `public/sw.js` |
| FR-NOTIF-01 | `lib/notify/send.ts` | all senders |
| FR-NOTIF-02 | `lib/notify/index.ts`, `email.ts`, `account.ts`, `sms.ts` | after fulfilment |
| FR-NOTIF-03 | `lib/notify/account.ts`, `lib/account/jobs.ts` | `/api/cron/account` |
| FR-NOTIF-04 | `lib/notify/account.ts` | `/api/cron/account` |
| FR-NOTIF-05 | `lib/notify/account.ts` | `/api/webhooks/pos` |
| FR-NOTIF-06 | `lib/account/jobs.ts` | `/api/cron/account` |
| FR-NOTIF-07 | `lib/notify`, admin campaigns actions | `/admin/campaigns` |
| FR-NOTIF-08 | `components/site/visit.tsx`, `lib/catalog/geo.ts` | `/bookings/[bookingId]`, `/help/visit/[bookingId]` |
| FR-CARE-01 | `lib/care/complaints.ts`, `lib/care/bot.ts` | `/complaints`, `POST /api/complaints`, chat `raise_complaint` |
| FR-CARE-02 | `lib/care/storage.ts` | `POST /api/complaints`, `/api/complaints/[ref]/evidence/[key]` |
| FR-CARE-03 | `lib/care/complaints.ts`, `lib/care/pii.ts`, `lib/care/notify.ts` | `POST /api/complaints` |
| FR-CARE-04 | `lib/care/rules.ts` (`routeFor`, `slaFor`) | `POST /api/complaints` |
| FR-CARE-05 | `lib/care/complaints.ts` (`runEscalation`) | `/api/cron/care` |
| FR-CARE-06 | `lib/care/complaints.ts`, `translate.ts` | `/admin/complaints/[id]` |
| FR-CARE-07 | `lib/care/complaints.ts` (`proposeResolution`, `approveResolution`), `lib/booking/refunds.ts` (`goodwillRefund`) | `/admin/complaints/[id]` |
| FR-CARE-08 | `lib/care/complaints.ts` (`giveFeedback`), `trackers.ts` | `/track`, `/api/track/complaint`, `/api/complaints/[ref]/feedback` |
| FR-CARE-09 | `lib/care/complaints.ts` (`staffCanSee`) | `/safety`, `POST /api/complaints` |
| FR-CARE-10 | `lib/care/settings.ts` | `/help`, `/complaints`, chat |
| FR-CARE-11 | `lib/care/complaints.ts` (`deskRows`) | `/admin/complaints`, `/api/complaints/report` |
| FR-CARE-12 | `lib/care/nch.ts` | `/api/webhooks/nch` |
| FR-CARE-13 | `components/site/actions.ts` (`reportLost`, `trackLost`) | `/lost-found`, `/admin/in-cinema` |
| FR-CARE-14 | `components/site/actions.ts` (`raiseCinemaAlert`) | `/bookings/[bookingId]`, `/admin/in-cinema` |
| FR-PRIV-01 | `lib/care/consent.ts` | `POST /api/consent`, `/privacy` |
| FR-PRIV-02 | `lib/care/consent.ts`, `drizzle/0009_consent_append_only.sql` | `/api/consent` |
| FR-PRIV-03 | `lib/care/consent.ts`, `lib/whatsapp/account.ts` | `/privacy`, WhatsApp STOP |
| FR-PRIV-04 | `lib/care/privacy.ts` | `/api/privacy/requests`, `/privacy` |
| FR-PRIV-05 | `lib/care/privacy.ts` | `/my-data`, `/api/privacy/my-data` |
| FR-PRIV-06 | `lib/care/consent.ts` | `/api/consent/parent` |
| FR-PRIV-07 | `lib/care/privacy.ts` | `/admin/privacy` |
| FR-PRIV-08 | `lib/care/consent.ts`, `lib/account/jobs.ts` | campaigns, account cron |
| FR-ADM-01 | `lib/auth.ts` | `/admin/sign-in`, `/api/auth/[...all]` |
| FR-ADM-02 | `lib/admin/totp.ts`, `lib/staff.ts` | `/admin/two-step` |
| FR-ADM-03 | `lib/staff.ts` (`PERMISSIONS`), `lib/admin/guard.ts`, `nav.ts` | every admin page and `/api/admin/*` |
| FR-ADM-04 | `lib/staff.ts` (`audit`), `lib/auth.ts` (sign-in hook) | `/admin/audit` |
| FR-ADM-05 | `lib/bot/handoff.ts`, `lib/admin/live.ts`, `canned.ts`, `customer.ts`, `lib/ai/assist.ts` | `/admin/inbox`, `/api/admin/inbox/*`, `/admin/canned`, `/admin/assist` |
| FR-ADM-06 | `lib/admin/csv.ts`, `xlsx.ts`, `lib/booking/refunds.ts`, `components/admin/booking-actions.tsx` | `/admin/bookings`, `/admin/bookings/[id]`, `/api/admin/bookings/export` |
| FR-ADM-07 | `app/admin/(panel)/shows/actions.ts`, `lib/admin/schedule.ts`, `lib/booking/orders.ts` | `/admin/films`, `/admin/cinemas`, `/admin/shows` |
| FR-ADM-08 | `lib/booking/pricing.ts` | `/admin/pricing` |
| FR-ADM-09 | `lib/booking/offers.ts` | `/admin/offers` |
| FR-ADM-10 | `lib/booking/cancellation.ts`, `policy_versions` | `/admin/policy` |
| FR-ADM-11 | `lib/settings.ts` | `/admin/bot` |
| FR-ADM-12 | `lib/admin/analytics.ts` | `/admin`, `/api/admin/analytics/export` |
| FR-ADM-13 | `lib/admin/analytics.ts` | `/admin/heatmap`, `/admin/agents` |
| FR-ADM-14 | `lib/admin/conversations.ts` | `/admin/conversations`, `/admin/conversations/[id]` |
| FR-ADM-15 | `lib/admin/ops.ts`, `lib/settings.ts` | `/admin/security` |
| FR-ADM-16 | `lib/admin/ops.ts` (`sendDailyReport`) | `/admin/daily-report`, `/api/cron/daily-report` |
| FR-ADM-17 | `lib/admin/site-settings.ts` | `/admin/brand` |
| FR-ADM-18 | `lib/admin/experiments.ts` | `/admin/experiments`, `/api/experiments` |
| FR-ADM-19 | `lib/i18n/checklist.ts`, `status.ts` | `/admin/languages` |
| FR-ADM-20 | `lib/staff.ts` | `/admin/staff` |
| FR-ADM-21 | `lib/admin/site-settings.ts` | `/admin/notices`, `/admin/in-cinema/status` |
| FR-ADM-22 | `lib/ai/assist.ts` | `/admin/staff-assistant` |
| FR-ADM-23 | `app/admin` manifest and icons | `/admin` |
| FR-ADM-24 | `lib/embed.ts`, `app/admin/(panel)/embed` | `/admin/embed` |
| FR-AI-01 | `lib/ai/quality.ts` | `/api/cron/brain`, `/admin/quality` |
| FR-AI-02 | `lib/ai/drafts.ts` | `/api/cron/brain`, `/admin/faq-learning` |
| FR-AI-03 | `lib/ai/drafts.ts` | `/api/cron/brain`, `/admin/insights` |
| FR-AI-04 | `lib/ai/forecast.ts`, `insights.ts` | `/api/cron/brain`, `/admin/insights` |
| FR-AI-05 | `lib/ai/analysis.ts` | `/api/cron/brain` |
| FR-AI-06 | `lib/bot/choose.ts` (`personalOffers`), `lib/bot/tools.ts` | chat `personal_offers` |
| FR-AI-07 | `lib/ai/intent.ts`, `mood.ts` | `POST /api/chat` |
| FR-AI-08 | `tests/bot` | CI (`.github/workflows/ci.yml`) |
| FR-OPS-01 | cron route handlers | `/api/cron/*` |
| FR-OPS-02 | `lib/booking/holds.ts`, `orders.ts`, `refunds.ts`, `lib/http.ts` | `/api/cron/maintenance` |
| FR-OPS-03 | `lib/account/jobs.ts` | `/api/cron/account` |
| FR-OPS-04 | `lib/admin/ops.ts` (`detectAnomalies`, `currentCounts`) | `/api/cron/monitor`, `.github/workflows/cron.yml` |
| FR-OPS-05 | `components/site/extras.ts` (`serviceStatus`) | `/[locale]/status` |
| FR-OPS-06 | `lib/http.ts` (`logError`), `instrumentation.ts` | all routes |
| FR-OPS-07 | health route handler | `GET /api/health` |
| FR-OPS-08 | `components/site/telemetry.tsx`, `app/global-error.tsx` | `/api/client-error`, `/api/track` |
| FR-OPS-09 | `lib/admin/ops.ts` (`pruneOldRows`) | `/api/cron/daily-report` |
| FR-OPS-10 | `lib/demo.ts`, `lib/settings.ts`, `lib/booking/otp.ts` | checkout, `/api/booking-otp/send` |
| FR-OPS-11 | `vercel.json`, `.github/workflows/cron.yml` | `/api/cron/*` |
| FR-CHN-01 | MCP route handler | `POST /api/mcp` |
| FR-CHN-02 | Instagram route handler, `lib/bot/engine.ts` | `/api/webhooks/instagram` |
| FR-CHN-03 | RCS route handler, `lib/bot/engine.ts` | `/api/webhooks/rcs` |
| FR-CHN-04 | POS route handler, `lib/notify/account.ts` | `/api/webhooks/pos` |
| FR-CHN-05 | `public/manifest.webmanifest`, `public/sw.js` | site |
| FR-CHN-06 | `lib/voice-call.ts`, `lib/notify/send.ts` | `POST /api/webhooks/voice` |
| NFR-SEC-01 to 03 | `proxy.ts`, `lib/pow.ts`, `lib/http.ts`, `components/human-check.tsx` | all `/api/*` |
| NFR-SEC-07 | `next.config.ts`, `lib/csp.ts`, `proxy.ts` | all responses |
| NFR-SEC-12 to 13 | `lib/auth.ts`, `lib/staff.ts` | `/api/auth/*`, `/api/booking-otp/verify`, admin actions |
| NFR-PRIV-02 to 03 | `lib/fieldcrypt.ts`, `lib/care/consent.ts`, migration `0009` | |
| NFR-REL-01 to 03 | `db/schema.ts` indexes, `lib/booking/fulfil.ts`, `lib/account/ledger.ts` | |
| NFR-REL-07 to 09 | `lib/states.ts`, `lib/booking/refunds.ts`, `lib/admin/ops.ts`, webhook route handlers | `/api/webhooks/razorpay`, `/api/webhooks/pos` |
| NFR-MNT-04 | `tests/`, `e2e/`, `.github/workflows/ci.yml`, `scripts/smoke.ts` | |

### 5.2 Glossary

| Term | Meaning |
| --- | --- |
| Access token | Signed link parameter (`?t=`) giving full control of one booking for 30 days |
| Advisory lock | Postgres lock per balance used so two checkouts cannot spend one gift card twice |
| Blind index | Keyed HMAC of a phone or email, used to look up encrypted values without decrypting |
| Booking code | Short public booking reference such as `IV7K3QPA` |
| Booking sweep | Maintenance step that refunds cancelled shows, settles split shares and retries failed refunds |
| Canary | Hidden marker in the system prompt; a reply that repeats it is replaced |
| Containment | Share of chats finished without a human hand-off |
| Convenience fee | Per-ticket fee added on top of GST-inclusive prices |
| Demo mode | `DEMO_MODE=1`: codes on screen, two-step optional and a "no real payments" notice; off whenever a Razorpay key is set |
| DLT template | Message template registered with Indian telecoms; SMS that doesn't match one is dropped |
| Escalation level | 0 cinema manager, 1 regional head, 2 grievance officer |
| Goodwill refund | Complaint refund that keeps the booking and its seats (`booking_changes` kind `goodwill`) |
| Grace time | Minutes a held seat stays locked while the customer pays (default 8) |
| Grounding | Check that every time and amount in a reply comes from tool data or the user |
| Guarded move | Status change done as a conditional update from the allowed previous states (`move()` in `lib/states.ts`) |
| Guided mode | Rule-based chat used without AI |
| HumanCheck | Browser helper that solves the proof-of-work puzzle and retries the request |
| Kill switch | Admin switch that turns the AI off and keeps guided mode |
| Ledger | `account_ledger`: every points, wallet, gift-card and Pass movement, each with a unique key |
| Outbox | `notifications` table; each message is sent at most once per key |
| Partitioned cookie | Cookie stored per top-level site so the embed works inside other websites |
| Payment link | Razorpay hosted payment page used by the WhatsApp bot |
| Proof-of-work | Small computing puzzle the browser solves after a free allowance |
| Quiet show | Show likely to be under 20% full, eligible for a discount when enabled |
| Sink | Placeholder delivery result when a channel has no provider configured |
| Stray capture | A second payment on an order that was already paid or voided; refunded automatically |
| Test gateway | Built-in demo payment provider used when Razorpay keys are blank |
| View token | Signed read-only ticket link for sharing |
| 24-hour window | WhatsApp rule: free-form replies only within 24 h of the customer's last message |
