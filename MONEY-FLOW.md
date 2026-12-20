# Max Cinema — Money flow

How money enters, moves through and leaves the app: website checkout, Maxi chat, the WhatsApp bot
and the staff admin. Everything here was read from the code on 20 Dec 2026. File paths are relative to
the repo root.

Related docs, not repeated here:

- [ARCHITECTURE.md](ARCHITECTURE.md): system layout and request flow.

Current state: **demo payments**. No Razorpay keys are set, so the built-in test gateway takes the
place of Razorpay and no real money moves. That is the owner's choice for now; switching to Razorpay is a deploy step kept
with the private ops notes.

---

## 1. Overview

```mermaid
flowchart LR
  subgraph IN["Money in"]
    W["Web checkout<br/>Razorpay Checkout or UPI QR"]
    M["Maxi web chat<br/>payment card"]
    WA["WhatsApp bot<br/>Razorpay payment link"]
    CT["Pay at counter<br/>cash, staff marks paid"]
    SP["Split payment<br/>one order per friend"]
    CH["Seat or show change<br/>pay the difference"]
    SN["Interval snacks<br/>separate order"]
    GC["Gift card purchase"]
    PS["Max Pass month"]
  end

  subgraph CORE["Server"]
    GW["lib/booking/gateway.ts<br/>razorpay or test"]
    FU["fulfilPayment<br/>lib/booking/fulfil.ts"]
    AO["completeOrder<br/>lib/account/orders.ts"]
    LG[("account_ledger<br/>gift card, wallet,<br/>points, pass")]
  end

  subgraph OUT["Money out"]
    R1["Customer cancel<br/>full or some seats"]
    R2["Cheaper change refund"]
    R3["Seat lost after payment<br/>auto 100%"]
    R4["Show cancelled<br/>auto 100% incl. fee"]
    R5["Split share refunds"]
    R6["Staff manual refund"]
    R7["Complaint goodwill refund<br/>booking kept"]
    R8["Change failed refund"]
    R9["Second payment on one order<br/>auto 100%"]
  end

  W & M & WA & SP & CH & SN --> GW --> FU
  CT --> FU
  GC & PS --> GW --> AO --> LG
  LG -- "credits reduce the total" --> W
  FU --> OUT
  R1 -- "refund to wallet option" --> LG
```

Credits that are not cash but lower what a customer pays: gift card balance, referral credit codes,
wallet balance (from refund-to-wallet), Max Club points, Max Pass member price, goodwill coupons from
complaints, offer codes and automatic deals.

| Path                       | Entry point                                    | Gateway call                         | Where it is recorded                                           |
| -------------------------- | ---------------------------------------------- | ------------------------------------ | -------------------------------------------------------------- |
| Ticket booking (web, chat) | `POST /api/checkout` → `createBooking`         | `createOrder`                        | `bookings`, `payments`                                         |
| Ticket booking (WhatsApp)  | bot `executePayment` (`lib/bot/flow.ts`)       | `createOrder` + `createPaymentLink`  | `bookings`, `payments.payment_link_*`                          |
| UPI QR for any order       | `POST /api/payments/upi`                       | `upiIntent` (Razorpay single-use QR) | same order row                                                 |
| Pay at counter             | `POST /api/checkout` with `payMode: "counter"` | none (`counter_…` id)                | `payments.provider = 'counter'`                                |
| Split                      | `POST /api/checkout` with `payMode: "split"`   | one `createOrder` per share          | `booking_orders.kind = 'share'`                                |
| Change charge              | `POST /api/bookings/[id]/change`               | `createOrder`                        | `booking_orders.kind = 'change'`                               |
| Interval snacks            | `POST /api/bookings/[id]/snacks`               | `createOrder`                        | `booking_orders.kind = 'snacks'`                               |
| Gift card, Max Pass        | `POST /api/me/gift-cards`, `POST /api/me/pass` | `createOrder`                        | `account_orders`, then `gift_cards` / `customer_profiles.pass` |

---

## 2. How amounts are stored

Source: `src/lib/money.ts`, `src/lib/booking/pricing.ts`, `src/lib/booking/config.ts`.

- **All money is integer paise** (`integer` columns named `*_paise` / `*Paise`). ₹1 = 100 paise.
  The only conversions are `rupees(p) = p / 100` and `paise(r) = Math.round(r * 100)` in
  `lib/money.ts`; admin forms take rupees and do `Math.round(amountRupees * 100)`.
- **Display**: `formatINR` shows whole rupees when the amount has no paise, otherwise 2 decimals
  (`en-IN`, INR).
- **Prices are GST-inclusive** for tickets and food. GST is worked out _inside_ the price, not added.
  The **convenience fee is added on top**, with GST on top of the fee.
- **Points** are integers in the ledger; 1 point = `club.pointValuePaise` (100 paise by default).

Rounding rules, exactly as coded:

| Thing                                     | Rule                                                                                                                                           |
| ----------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Seat price after price rules              | `max(0, round(price / 100) * 100)`: whole rupees                                                                                               |
| `percent` price rule                      | `amountPaise` is in basis points: 1000 = +10%, -2000 = -20%. `price += round(price * bp / 10000)`                                              |
| Last-minute / quiet-show deal             | `round(price * (100 - pct) / 10000) * 100`: whole rupees                                                                                       |
| Offer `percent`                           | `round(base * pct / 100)`, then capped at `maxPaise`                                                                                           |
| Offer `flat`                              | `min(amount, base)`                                                                                                                            |
| Any offer discount                        | capped at tickets + food subtotal                                                                                                              |
| Convenience fee                           | `seats × convenienceFeePerTicketPaise` (default 3000 = ₹30)                                                                                    |
| GST on fee                                | `round(fee × 18 / 100)` (₹5.40 per ticket)                                                                                                     |
| GST inside a ticket                       | per seat, on the seat price minus its equal share of the ticket discount: `round(p − p / (1 + rate))`. Rate 12% if that price ≤ ₹100, else 18% |
| GST inside food                           | `round(net − net / 1.05)` on food minus its share of the discount                                                                              |
| Discount split tickets vs food            | pro rata by subtotal: `ticketDiscount = round(discount × tickets / (tickets + food))`                                                          |
| Credits (pass, gift card, points, wallet) | applied after the gross total, each clamped to what is left; always leave ₹1 (`MIN_PAY_PAISE = 100`) to pay                                    |
| Split shares                              | `floor(total / n)` each; share 1 takes the remainder                                                                                           |
| Cancellation refund                       | `round(refundable × pct / 100) − fee − credits coming back`, clamped to `[0, paid − already refunded]` (section 5.1)                           |
| Points earned                             | `floor(paidPaise × earnPer100 / 10000)` (default 5 points per ₹100 paid)                                                                       |
| Invoice CGST / SGST                       | `cgst = floor(gst / 2)`, `sgst = gst − cgst` (`lib/booking/invoice.ts`)                                                                        |

Tax and fee rates live in the `settings` row `booking` → `taxes`, editable without a deploy
(defaults in `DEFAULT_TAX_RATES`): fee ₹30/ticket, fee GST 18%, ticket GST 12% / 18% with the
threshold at ₹100, food GST 5%. Invoices use GSTIN, legal name and SAC codes from
`booking.invoice` (seed values are placeholders: "Max Cinema Private Limited", `24AAKCM4821F1Z6`).

---

## 3. Price calculation

### 3.1 Order of operations

```mermaid
flowchart TD
  A["price_rules for the show<br/>cinema, format, IST day, IST start minute"] --> B["Seat price per category<br/>priceSeat()"]
  B --> C["Deal: last-minute or quiet show<br/>applyDeal()"]
  C --> D["Tickets + food subtotal"]
  D --> E["One offer code<br/>evaluateOffer()"]
  E --> F["+ convenience fee + fee GST<br/>= gross"]
  F --> G["Credits in order: Max Pass,<br/>gift card, points, wallet"]
  G --> H["totalPaise<br/>(what the gateway charges)"]
```

All of this runs on the server in `quoteOrder` (`lib/booking/checkout.ts`). The client never sends a
price; `createBooking` re-quotes from the session's live seat holds.

**Step 1, seat price** (`priceSeat`, `lib/booking/pricing.ts`). Rules come from `price_rules`
(cached 30 s). A rule matches on optional cinema, category, format, IST day of week and IST start
minute window.

1. Pick one `set` rule as the base. The code sorts by **priority first, then specificity**
   (cinema 8, format 4, days 2, time 1). The doc comment says the reverse; the code wins.
2. Add every matching `add` rule.
3. Apply every matching `percent` rule in priority order, each on the running price.
4. Round to whole rupees. Wheelchair and companion seats are always priced as Classic.

Seeded rules (`scripts/seed.ts`):

| Rule                                        | Mode    | Value                       |
| ------------------------------------------- | ------- | --------------------------- |
| Classic base                                | set     | ₹180                        |
| Prime base                                  | set     | ₹250                        |
| Recliner base                               | set     | ₹520                        |
| Ahmedabad Prime (priority 1)                | set     | ₹280                        |
| Vistara / Rumble / Laser / 3D               | add     | +₹150 / +₹250 / +₹40 / +₹60 |
| Weekend evenings (Fri, Sat, Sun from 17:00) | percent | +10%                        |
| Weekday mornings (Mon–Thu before 12:00)     | percent | −20%                        |

**Step 2, deals** (`dealFor`, `currentDeal` in `lib/booking/holds.ts`). Both are **off by default**
in `booking` settings:

- Last-minute: show starts within `minutesBefore` (120) → `percent` (20%) off every seat.
- Quiet show: starts within `withinHours` (36) and occupancy (booked + held seats ÷ active seats)
  below `maxOccupancy` (0.2) → `percent` (10%) off.
- Last-minute wins if both match.

**Step 3, food** (`fnb_items`). Unit price × quantity (1–20 per line at checkout). Combos are normal
items with `isCombo`. Inactive items are dropped silently.

**Step 4, offer code** (`evaluateOffer`, `lib/booking/offers.ts`). One code per booking. Checks in
order: active, dates, `usageLimit`, `perUserLimit` (by phone, or email if no phone), new-customers-only,
channel, min/max tickets, show day, show time, format, cinema, seat category, card BIN, work email
domain, student/senior declaration, minimum subtotal. Then the benefit:

| Benefit type | Discount                                        |
| ------------ | ----------------------------------------------- |
| `percent`    | % of tickets, food or total, optional cap       |
| `flat`       | fixed amount off tickets, food or total         |
| `bogo`       | cheapest half of eligible seats free            |
| `seat_price` | each eligible seat down to a fixed price        |
| `fnb_combo`  | named food item down to a fixed price, per unit |

Extra limits in `quoteOrder` / `createBooking`: an offer needs a mobile number; a mobile can use at
most `couponUsesPerMobilePer30Days` (6) offer redemptions in 30 days. The `autoApply` flag on offers
is shown on the offers page and admin only; nothing applies an offer automatically.

Seeded offers (`scripts/seed-data.ts`): `NARMADA20` (bank, 20% tickets up to ₹200, BIN 411111 or
524242, min 2 tickets), `TUESDAY99` (Classic ₹99 Tuesdays), `STUDENT` (25% up to ₹150), `SENIOR`
(30%), `COMBO249` (Interval Combo ₹249), `FIRSTSHOW` (₹150 off, first booking), `RECLINE2` (BOGO
recliners Wednesdays), `CAMPUS15`, `TEAMMAX` (12% total for listed work email domains).

**Step 5, fee and taxes** (`buildBreakdown`). See section 2.

**Step 6, credits** (`accountCredits`, `lib/account/credits.ts`), in this order, each clamped so ₹1 is
left to pay:

| Credit                           | Needs                                                                                   | Amount                                                         |
| -------------------------------- | --------------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| Max Pass member price            | signed-in verified phone, active or cancelled-but-unexpired pass, films left this month | 20% of gross, cap ₹200 (uses 1 of 4 monthly films per booking) |
| Gift card / referral credit code | just the code                                                                           | the code's ledger balance                                      |
| Max Club points                  | signed-in phone, customer chooses how many                                              | points × ₹1                                                    |
| Wallet                           | signed-in phone                                                                         | whole wallet balance                                           |

The bot (`lib/bot/flow.ts`) does not pass credits, so chat and WhatsApp bookings never use them.

### 3.2 Worked example (seed data)

Ahmedabad, a 2D show on **Saturday at 19:00 IST**, 2 Prime seats, 1 Interval Combo, code `COMBO249`,
no deal running, guest checkout.

| Step                 | Calculation                         | Paise               |
| -------------------- | ----------------------------------- | ------------------- |
| Prime base           | "Ahmedabad Prime" wins (priority 1) | 28000               |
| Weekend evening +10% | 28000 + round(28000 × 1000 / 10000) | 30800 per seat      |
| Tickets              | 2 × 30800                           | 61600               |
| Food                 | Interval Combo 42000 × 1            | 42000               |
| Offer `COMBO249`     | (42000 − 24900) × 1                 | −17100              |
| Convenience fee      | 2 × 3000                            | 6000                |
| GST on fee           | round(6000 × 0.18)                  | 1080                |
| **Total charged**    | 61600 + 42000 − 17100 + 6000 + 1080 | **93580 (₹935.80)** |

GST shown inside the price: the discount is split pro rata, so tickets carry
round(17100 × 61600 / 103600) = 10168 of it. Each seat is taxed on 30800 − 5084 = 25716 at 18% →
3923 per seat, 7846 for both. Food is taxed on 42000 − 6932 = 35068 at 5% → 1670. Included GST
= 9516.

Max Club points if a signed-in phone made the booking: floor(93580 × 5 / 10000) = 46.

Cancelling this booking under the default policy (section 5): refundable = ticket net 51432 + food
net 35068 = 86500.

- 5 hours before: 100% − ₹20 × 2 = **82500 (₹825)**. The ₹60 fee + ₹10.80 GST and ₹40 cancellation
  fee are kept.
- 2 hours before: 50%, no fee = **43250 (₹432.50)**.
- 45 minutes before: not allowed.

---

## 4. Booking and payment lifecycle

### 4.1 States

`bookings.status`: `pending`, `paid`, `checked_in`, `cancelled`, `refunded`, `expired`, `failed`.
Seat holds are rows in `seat_holds`, not a booking state. Every status change goes through `move()` in
`src/lib/states.ts`, a conditional update that only succeeds from an allowed state, so the arrows below
are the only moves the code can make.

```mermaid
stateDiagram-v2
  [*] --> Held: POST /api/holds
  Held --> [*]: hold expires (8 min) or released
  Held --> pending: POST /api/checkout
  pending --> paid: fulfilPayment, seats free
  pending --> expired: cron after expiresAt, new checkout in same session, or show cancelled
  expired --> paid: late payment, seats still free, no credits given back
  pending --> failed: payment arrives but seats taken or show cancelled
  expired --> failed: late payment, seats taken or credits already given back
  failed --> refunded: automatic 100% refund processed
  paid --> paid: partial cancel, show/seat change or goodwill refund
  paid --> checked_in: QR scanned at the door
  paid --> cancelled: cancelBooking or show cancelled
  checked_in --> cancelled: staff override or show cancelled
  cancelled --> refunded: gateway refund processed or refund to wallet
  refunded --> [*]
```

`payments.status`: `created` → `captured` or `failed`; a `failed` row still moves to `captured` if a
later attempt succeeds. The enum also has `authorized` and `refunded`, but no code sets them: a
refunded payment stays `captured` and the refund lives in `refunds`. Extra orders (`booking_orders`)
go `created`/`failed` → `paid`, `failed` or `void`, a voided split share can still be paid, and a paid one
can become `refunded`. Gift card and Pass orders (`account_orders`) go `created`/`failed` → `paid`.

Timers (`booking` settings, `lib/booking/pricing.ts`):

| Timer                                  | Default                                                                                                     |
| -------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| Seat hold while picking                | 8 min (`holdMinutes`)                                                                                       |
| Pending online booking, after checkout | 8 min (`PAYMENT_GRACE_MINUTES`); holds are extended to match                                                |
| Pay at counter                         | 30 min, but never later than 60 min before the show; refused if that leaves under 10 min                    |
| Split                                  | 30 min                                                                                                      |
| WhatsApp payment link expiry           | the later of booking expiry and now + 16 min (Razorpay needs at least 15)                                   |
| Razorpay UPI QR                        | closes after 15 min                                                                                         |
| Cron `/api/cron/maintenance`           | every 5 min (GitHub Actions): release holds, expire pending bookings, `bookingSweep` (incl. refund retries) |
| Cron `/api/cron/account`               | every 10 min (GitHub Actions): `settleLedger`, Pass expiry, referrals, birthday points                      |

### 4.2 Checkout with Razorpay

```mermaid
sequenceDiagram
  participant U as Browser
  participant API as Next.js API
  participant DB as Postgres
  participant RZ as Razorpay

  U->>API: POST /api/holds (seatIds)
  API->>DB: insert seat_holds (unique show+seat)
  U->>API: POST /api/checkout/quote
  API-->>U: breakdown (server-priced)
  U->>API: POST /api/checkout (contact, food, offer, redeem)
  API->>API: OTP check, rate limits, re-quote
  API->>DB: tx: expire older pending, insert booking (pending), extend holds
  API->>DB: reserveCredits (ledger debits under advisory lock)
  API->>RZ: orders.create(amount = totalPaise, receipt = code)
  API->>DB: insert payments (created, providerOrderId)
  API-->>U: orderId, keyId, accessToken
  U->>RZ: Checkout.js pays
  RZ-->>U: order_id, payment_id, signature
  U->>API: POST /api/payments/verify
  API->>API: HMAC-SHA256(order_id|payment_id, KEY_SECRET)
  API->>RZ: payments.fetch(payment_id): captured?
  alt only authorised
    API-->>U: processing (the webhook issues the ticket)
  else captured
    API->>DB: fulfilPayment (lock payment + booking + show)
    API-->>U: fulfilled, accessToken
  end
  RZ->>API: POST /api/webhooks/razorpay (payment.captured, order.paid)
  API->>API: HMAC-SHA256(raw body, WEBHOOK_SECRET)
  API->>DB: insert webhook_events(id) or stop as duplicate
  API->>DB: fulfilPayment again: already fulfilled, no-op
```

WhatsApp uses the same booking and order, plus a Razorpay **payment link**. Payment confirms
through `GET /api/payments/link-callback` (signature HMAC of
`plink_id|reference_id|status|payment_id`) and the `payment_link.paid` webhook. The desktop **UPI QR**
(`POST /api/payments/upi`) creates a single-use fixed-amount Razorpay QR with the order id in its
notes; it confirms only through the `qr_code.credited` webhook while the browser polls.

### 4.3 Checkout with the built-in test gateway

Used when `RAZORPAY_KEY_ID` or `RAZORPAY_KEY_SECRET` is blank (`gatewayName()` returns `"test"`).
Whether it may run is `testGatewayEnabled()`:

| Razorpay keys | `ALLOW_TEST_GATEWAY` | `NODE_ENV`  | Result                                                                              |
| ------------- | -------------------- | ----------- | ----------------------------------------------------------------------------------- |
| both set      | anything             | anything    | Razorpay; test gateway off                                                          |
| only one set  | anything             | anything    | off: online payments refused, test signatures rejected; production refuses to start |
| blank         | `1`                  | any         | test gateway on                                                                     |
| blank         | `0`                  | any         | off: online payments refused ("book at the box office")                             |
| blank         | unset                | development | on                                                                                  |
| blank         | unset                | production  | off                                                                                 |

```mermaid
sequenceDiagram
  participant U as Browser
  participant API as Next.js API
  participant DB as Postgres

  U->>API: POST /api/checkout
  API->>DB: booking pending, payments(provider test)
  API-->>U: orderId order_test_xxx
  U->>U: test gateway screen: Pay or Decline
  U->>API: POST /api/payments/test/complete {orderId, outcome}
  API->>API: 404 unless testGatewayEnabled()
  API->>DB: fulfilPayment(providerPaymentId pay_test_xxx, method test)
  API-->>U: fulfilled, accessToken
```

- WhatsApp in demo mode: the "payment link" is `/[locale]/pay/test/plink_test_…` on this site, and staff
  can pay from the simulator via `POST /api/whatsapp/simulate/pay` (staff `inbox` permission, simulator
  chats only, audit-logged).
- Gift cards and Max Pass in demo mode: `POST /api/me/pay` with `{orderId: "order_test_…", outcome}`.
- UPI in demo mode: the test gateway shows no scannable UPI code at all (`upiIntent` returns nothing),
  so nobody can send real money to a demo; the panel's "simulate" button calls the test complete endpoint.
- `DEMO_MODE=1` puts a "Demo — no real payments" notice on checkout (en/hi/gu). It switches itself off
  whenever any Razorpay key is set.
- `refundPayment` returns a fake `rfnd_test_…` "processed" refund for any `pay_test_` payment, even
  after Razorpay keys are added.

### 4.4 Webhook signature and idempotency

`POST /api/webhooks/razorpay`:

1. Reads the raw body and checks `x-razorpay-signature` = HMAC-SHA256(raw body,
   `RAZORPAY_WEBHOOK_SECRET`) with a constant-time compare. Missing secret or header → 400.
2. De-duplicates by `x-razorpay-event-id`: inserts into `webhook_events` with `ON CONFLICT DO
NOTHING`; a repeat returns `{ok: true, duplicate: true}`. Without the header there is no
   de-dup, but step 3 is idempotent anyway.
3. Handles `payment.captured`, `order.paid`, `payment_link.paid`, `qr_code.credited` (fulfil),
   `payment.failed` (mark failed), `refund.processed`, `refund.failed` (section 5.3).
4. If handling throws, the `webhook_events` row is deleted again, so Razorpay's retry of the same event
   is processed instead of being dropped as a duplicate.

`fulfilPayment` is the single place a payment becomes a ticket. It is safe to call from the browser
verify, the webhook, the link callback, the counter settle and split completion at the same time:

- `SELECT … FOR UPDATE` on the `payments` row (by `providerOrderId`) and then the booking, and
  `FOR SHARE` on the show, so a show cancel can't run in between.
- If the payment is already `captured` → return `already: true`. When the new capture has a
  **different** payment id, it is a second payment on the same order (for example a UPI QR and a card):
  it is recorded in `stray_captures` and refunded in full (`refundStrayCapture`), once per payment id.
- Otherwise mark captured. If the booking can no longer become `paid`, the show is cancelled, or the
  booking `expired` after its credits (gift card, points, wallet) were already given back, the booking
  becomes `failed` and the payment is refunded in full.
- Then delete this session's holds (and expired holds) for the seats, and check that no other live
  hold and no unreleased `booking_seats` row has those seats.
- Insert `booking_seats`. The partial unique index `(show_id, seat_id) WHERE released_at IS NULL`
  is the last guard; a unique violation is caught and treated as "seat lost".
- Set booking `paid`, record the offer redemption and bump `offers.used_count`, add an
  `analytics_events` row `booking_paid`. After commit: realtime seat update, ticket notifications,
  Max Club points (`earnPoints`, once per booking by ledger key).

Extra orders (`booking_orders`: share, change, snacks) are handled first by `fulfilExtraOrder`, which
flips `created`/`failed` (and voided shares) to `paid` in one conditional update. Gift card and Pass
orders go through `completeOrder` the same way. A capture on a voided change or snack order, or a
second capture with a different payment id, is refunded as a stray capture.

The browser verify route issues a ticket only for a **captured** payment: it asks Razorpay first
(`paymentCaptured()`), and a payment that is only authorised gets `processing` until the webhook
arrives. A `{failed: true}` report from the browser is recorded only for someone who can pay that
order (the booking's session or token, or the buyer's verified phone).

### 4.5 Edge cases

| Case                                                               | What the code does                                                                                                                                                                                                     |
| ------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Payment succeeds after the hold expired                            | Still fulfilled if no one else holds or owns the seats, even if the booking was already marked `expired`, unless its credits were already given back: then the booking is `failed` and the payment is refunded in full |
| Payment succeeds, seats now taken                                  | Booking `failed`, automatic 100% refund through the gateway, `refunds` row `initiatedBy: system`                                                                                                                       |
| Payment after the show was cancelled                               | Booking `failed`, refunded in full at once. A cancelled show also can't be held, booked or changed into                                                                                                                |
| Customer pays twice on one order (e.g. QR and card)                | The second capture is recorded in `stray_captures` and refunded in full automatically; the same applies to change, snack, gift card and Pass orders                                                                    |
| Signed checkout payment that is only authorised                    | Verify answers `processing`; the ticket waits for the capture webhook                                                                                                                                                  |
| Organiser pays in full while friends pay shares                    | Unpaid shares voided; any share paid anyway is refunded by `bookingSweep`                                                                                                                                              |
| Split never completes                                              | Booking expires; paid shares refunded by `bookingSweep` (`split_incomplete`)                                                                                                                                           |
| Change paid, but the new seats went meanwhile                      | Change order refunded in full as a stray capture (retried like any refund), marked `refunded`                                                                                                                          |
| `payment.failed`                                                   | Payment row `failed` (attempts +1); booking stays `pending` until expiry; a later capture still wins                                                                                                                   |
| `{failed: true}` posted to `/api/payments/verify` or `/api/me/pay` | Recorded only for someone who can pay that order; a capture still wins                                                                                                                                                 |
| Webhook handling fails half-way                                    | Its `webhook_events` row is removed, so Razorpay's retry runs                                                                                                                                                          |

---

## 5. Refunds and cancellations

### 5.1 Policy

`settings` row `cancellation_policy`, edited at `/admin/policy` (default in
`lib/booking/cancellation.ts`):

| Time before show           | Refund      | Fee                      |
| -------------------------- | ----------- | ------------------------ |
| 4 h or more                | 100%        | ₹20 per cancelled ticket |
| 1 h to 4 h                 | 50%         | none                     |
| under 1 h, or show started | not allowed |                          |

`refundConvenienceFee: false` (fee and its GST are kept), `refundFnb: true` (food refunded only when
every seat is cancelled).

`quoteCancellation` computes:

```
refundable = Σ seatNet(cancelled seats)
           + (all seats ? food net : 0)
           + (refundConvenienceFee ? fee share : 0)
due        = round(refundable × tier% / 100) − tierFee × seats
credits    = all seats ? Σ round(credit × tier% / 100) over gift card, points and wallet : 0
refund     = clamp( due − credits ,  0,  paid − refundedSoFar )
```

`seatNet` = seat price minus its share of the ticket discount, split by price. `refundedSoFar` sums
`booking_changes.refund_paise` (earlier partial cancels, cheaper changes and goodwill refunds). Only
`paid` bookings qualify (not `checked_in`) unless a staff override is used.

`credits` is the part of the gift card, points and wallet credit that goes back to the ledger on a full
cancel (section 5.4). Taking it off the cash refund means the fee and the tier apply once across cash
and credits together. Example: 2 seats at ₹308, total ₹686.80 of which ₹500 came from a gift card,
cancelled 5 hours before: policy refund ₹576, ₹500 goes back to the card and ₹76 to the bank. A
cancellation is allowed when either cash or credits come back. Max Pass films are always given back
in full and are not part of `credits`.

### 5.2 Who can trigger a refund

| Trigger                                | Entry                                                                                                   | Policy                                 | Amount                                                                                                      |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------- | -------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| Customer, whole booking                | `POST /api/bookings/[id]/cancel` (`confirm: true`)                                                      | yes                                    | quote                                                                                                       |
| Customer, some seats                   | same with `seatIds` → `cancelSeats`                                                                     | yes                                    | quote for those seats; all seats = full cancel                                                              |
| Customer, refund to wallet             | `POST /api/me/bookings/[id]/wallet-refund` (signed-in phone must match)                                 | yes                                    | quote, credited to wallet at once, nothing sent to the gateway                                              |
| Customer, change to cheaper seats/show | `POST /api/bookings/[id]/change`                                                                        | change fee = cancellation fee per seat | difference                                                                                                  |
| Maxi / WhatsApp bot                    | `executeCancel` in `lib/bot/flow.ts`                                                                    | yes, plus `assessRefund`               | quote; flags to a human if over ₹3,000, checked in, or more than 2 cancellations in 30 days                 |
| Box office / manager, within policy    | admin `cancelWithinPolicy` (`bookings.manage`)                                                          | yes                                    | quote                                                                                                       |
| Manager / super admin, manual          | admin `manualRefund` (`bookings.refund_override`)                                                       | no                                     | any amount up to what is left to refund; also cancels the booking                                           |
| Complaint                              | `approveResolution` in `lib/care/complaints.ts` (propose: `inbox`; approve: `bookings.refund_override`) | no                                     | proposed amount as a goodwill refund (`goodwillRefund`), capped at what is left; the booking stays as it is |
| Show cancelled (admin or POS webhook)  | `cancelShowAndRefund` at once; `bookingSweep` as a backstop                                             | no                                     | everything not yet refunded, fee included                                                                   |
| Second payment on one order            | `fulfilPayment`, `fulfilExtraOrder`, `completeOrder` → `refundStrayCapture`                             | no                                     | 100% of the second payment                                                                                  |
| Seat lost after payment                | `fulfilPayment`                                                                                         | no                                     | 100% of the payment                                                                                         |

The web cancel route does not run `assessRefund`; only the bot does.

### 5.3 How a refund reaches the gateway

```mermaid
sequenceDiagram
  participant C as Caller
  participant RF as cancelBooking
  participant SR as sendRefund
  participant DB as Postgres
  participant GR as gatewayRefund
  participant RZ as Razorpay

  C->>RF: bookingId, initiatedBy, reason, override?
  RF->>DB: tx: lock booking, quote, status cancelled, release seats
  RF->>DB: insert refunds (requested), restore credits, analytics booking_cancelled
  RF->>SR: refund id
  SR->>DB: claim: requested or failed to processing (one caller wins)
  SR->>GR: amount
  GR->>DB: latest captured payment for the booking
  alt pay_xxx (Razorpay)
    GR->>RZ: payments.refund(amount, speed normal)
  else split_xxx
    GR->>RZ: refund each paid share in turn, ids stored comma-joined
  else cash_xxx (counter)
    GR-->>SR: counter_xxx, processing (staff hands back cash)
  else pay_test_xxx
    GR-->>SR: rfnd_test_xxx, processed
  end
  alt gateway error
    SR->>DB: refunds failed, error in timeline
  else accepted
    SR->>DB: refunds providerRefundId, processed closes it and marks the booking refunded
  end
  RZ->>DB: later, refund.processed or refund.failed webhook via applyRefundWebhook
  Note over DB: each refund part is remembered in webhook_events, a split refund closes when every part is processed
```

`sendRefund` claims the row with a guarded move before paying, so two callers can never pay the same
refund twice. If the gateway call throws, the `refunds` row is set to `failed` with the error in its
timeline. The booking stays `cancelled` and the seats are already released.

**Retries and follow-up.** Every 5 minutes `bookingSweep()` calls `retryRefunds()`: `failed` refunds,
`requested` refunds stuck for over 10 minutes, failed or stuck change refunds and failed stray-capture
refunds are sent again, up to **three attempts** each. What still fails after that:

- shows on the booking's admin page with a **Retry refund** button (`bookings.manage`, audited as
  `refund.retry`);
- counts toward the monitor's "Refunds are stuck" alert to on-call contacts.

A pay-at-counter refund (`counter_…`) stays `processing` until the box office hands the cash back and
presses **Cash handed back** on the booking page (audited as `refund.cash`); that closes the refund
and marks the booking `refunded`.

```mermaid
stateDiagram-v2
  [*] --> requested: cancelBooking
  requested --> processing: sendRefund claims it
  processing --> processed: gateway done, webhook, or cash handed back
  processing --> failed: gateway error or refund.failed
  requested --> failed: gateway error
  failed --> processing: sweep retry (3 tries) or admin Retry refund
  processed --> [*]
```

Partial cancels, change refunds and goodwill refunds go through the same `gatewayRefund` but are
recorded on `booking_changes` (`refund_status`, `provider_refund_id`, `refund_attempts`), not in
`refunds`. They follow the same claim (`none`/`failed` → `processing`), webhook and retry rules.
`refunds` has a unique index on `booking_id`: one refund row per booking.

### 5.4 Credits on cancellation

`cancelBooking` gives credits back in the same transaction as the cancel: every gift card, points and
wallet credit the booking used × the refund percent (the override's share of what was left, for staff
overrides and cancelled shows), and a Pass film always in full. Refund to wallet goes through the same
`cancelBooking`, so it restores credits the same way.

`settleLedger` (account cron, idempotent by ledger key) is the backstop:

- Booking `expired` or `failed` → every credit it reserved is put back in full.
- Booking `cancelled`/`refunded` with a `refunds` row → credits put back × `max(refunds.percent)`,
  with the same keys as `cancelBooking`, so nothing is given back twice; a Pass film is always given back.
- Points earned on a `cancelled`/`refunded`/`failed` booking are taken back (`unearn`).

---

## 6. Gift cards, Max Club, Max Pass, referrals, wallet

All balances are sums over `account_ledger` (`lib/account/ledger.ts`). Each row has a unique `key`
(`gc-issue:<code>`, `redeem:<kind>:<bookingId>`, `restore:<ledgerId>`, `earn:<bookingId>`, …), so each
movement happens at most once. Gift-card rows are owned by `ref` (the code); the rest by
`phone_key` (keyed hash of the phone).

Default settings (`settings` row `account`, `lib/account/config.ts`):

| Setting              | Default                        |
| -------------------- | ------------------------------ |
| Points earned        | 5 per ₹100 paid (`earnPer100`) |
| Point value          | ₹1 (`pointValuePaise: 100`)    |
| Birthday points      | 150, once a year               |
| Referral reward      | ₹100 credit code to each side  |
| Max Pass price       | ₹499 for 30 days               |
| Pass films per month | 4 (IST calendar month)         |
| Pass member discount | 20%, cap ₹200 per booking      |

```mermaid
flowchart LR
  subgraph Issue
    B1["Buy gift card<br/>₹250 to ₹10,000"] -->|"paid order"| L
    RE["Referral reward<br/>after friend watches first show"] --> L
    BD["Birthday points"] --> L
    EP["Points on paid booking"] --> L
    WR["Refund to wallet"] --> L
    PP["Buy Max Pass"] --> PR["customer_profiles.pass<br/>renewsAt + 30 days"]
  end
  L[("account_ledger")]
  subgraph Spend
    L -->|"reserveCredits<br/>advisory lock per balance"| CK["Checkout total"]
    PR --> CK
  end
  subgraph Return
    CK -->|"expired / failed: 100%"| L
    CK -->|"cancelled: x refund %"| L
  end
```

**Gift cards** (`lib/account/orders.ts`, `codes.ts`)

- Buy: signed-in phone, `POST /api/me/gift-cards`, whole rupees, ₹250–₹10,000, 10 per hour per phone.
  An `account_orders` row is created with a gateway order; the code is issued only on capture
  (`completeOrder`, via `/api/me/pay` or the webhook). A capture after a failed attempt still counts; a
  second capture on an order that is already paid is refunded as a stray capture.
- Code: `MAXG-XXXX-XXXX-XXXX`, 12 random characters (~60 bits). Ledger `+amount` with reason `issue`;
  row in `gift_cards`. Sent to the recipient (WhatsApp / SMS / email) and the buyer. The notifications
  outbox keeps only a hash of the code in its key and the last four characters in its preview.
- Balance: `POST /api/me/gift-cards/balance`, 10 per 10 min per browser, 30 per 10 min per IP.
- Redeem at checkout: only the code is needed (bearer). Limited to 20 tries per 10 min per IP.
  Partial use leaves a balance. No expiry in code.
- Two checkouts racing on one card: `pg_advisory_xact_lock` per `kind:who`; the loser gets "Your
  balance changed while you were paying".

**Max Club points**: earned after payment (`earnPoints`), birthday bonus, spent at checkout (signed-in
phone only), taken back on cancel. No expiry in code.

**Max Pass**: `POST /api/me/pass` opens a ₹499 order; on capture `activatePass` adds 30 days (stacked
onto any unexpired period). No auto-renew mandate; `DELETE /api/me/pass` stops renewal and the
discount runs to `renewsAt`. Each discounted booking writes a `pass` ledger row of −1 (one film);
`sweepPasses` sets `expired` after `renewsAt`, and only if `renewsAt` hasn't changed since it read it,
so a renewal in the same moment is never expired.

**Referrals** (`lib/account/referral.ts`): `POST /api/me/refer` links a friend's code before the
friend's first paid booking (not your own code, only once). `sweepReferrals` pays both sides a ₹100
credit code (a `gift_card` ledger row with an HMAC-derived code) only when the friend's **first**
booking is `paid`/`checked_in` and its show has ended. A cancelled first booking earns nothing.

**Wallet**: only filled by refund-to-wallet. Spent at checkout. No cash-out path exists.

Fraud limits (from `booking` settings and route `rateLimit` calls):

| Limit                                     | Value                                                                     |
| ----------------------------------------- | ------------------------------------------------------------------------- |
| Bookings per mobile per hour (any status) | 6                                                                         |
| Offer redemptions per mobile per 30 days  | 6                                                                         |
| Checkout                                  | 10/min per session; 20/hour per mobile                                    |
| Holds                                     | 60/min per session, 120/min per IP, 120/hour per session, 300/hour per IP |
| Max seats per booking                     | 10                                                                        |
| Mobile OTP before checkout with a phone   | on (`otpRequired`) when SMS/WhatsApp can deliver                          |
| Pay-at-counter and split                  | need a mobile number                                                      |
| Offer codes                               | need a mobile number                                                      |
| Verify / test-complete / me-pay           | 20/min per IP                                                             |
| Customer cancel                           | 5/min per IP; wallet refund 10/hour per phone                             |

---

## 7. Where money is recorded

| Table               | Holds                                                                                                                                                                                                                   | Written by                                                       |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| `bookings`          | `breakdown` (full JSON price breakdown), `total_paise`, status, `paid_at`, `cancelled_at`                                                                                                                               | checkout, fulfil, cancel, change                                 |
| `booking_seats`     | price per seat, `released_at` on cancel/change                                                                                                                                                                          | fulfil, change, cancel                                           |
| `payments`          | one gateway order per booking: provider, order id, payment id, link id/url, amount, status, method, raw                                                                                                                 | checkout, fulfil, webhook                                        |
| `booking_orders`    | change charges, interval snacks, split shares, with their own status and refunds in `payload`                                                                                                                           | changes, snacks, split, `bookingSweep`                           |
| `stray_captures`    | second payments on an already paid or voided order: payment id (unique), order id, source, amount, refund id, status, attempts                                                                                          | fulfil, `completeOrder`, refund retries                          |
| `booking_extras`    | pay mode, business GSTIN for invoices                                                                                                                                                                                   | checkout                                                         |
| `booking_changes`   | partial cancels, changes and goodwill refunds: fee, charge, refund, refund status, refund attempts                                                                                                                      | `cancelSeats`, `changeBooking`, `goodwillRefund`, refund retries |
| `refunds`           | one per booking: amount, percent, reason, initiatedBy, status, timeline                                                                                                                                                 | cancel, seat lost, refund retries, admin retry and cash actions  |
| `offer_redemptions` | offer, booking, contact, discount (unique per booking + offer)                                                                                                                                                          | fulfil                                                           |
| `account_orders`    | gift card and Pass purchases                                                                                                                                                                                            | `startOrder`, `completeOrder`                                    |
| `gift_cards`        | issued codes (buyer, recipient, amount)                                                                                                                                                                                 | `issueGiftCard`                                                  |
| `account_ledger`    | every points, wallet, gift-card and Pass movement                                                                                                                                                                       | ledger functions                                                 |
| `webhook_events`    | Razorpay event ids for de-dup, with payload; one `refund:<id>` row per refund part with its latest status                                                                                                               | webhook                                                          |
| `audit_log`         | staff actions: `booking.cancel`, `booking.refund_override`, `booking.counter_paid`, `refund.retry`, `refund.cash`, `show.cancel`, `price_rule.*`, `offer.*`, `policy.*`, `complaint.approve`, `whatsapp.simulate.pay_*` | admin actions                                                    |
| `analytics_events`  | `booking_paid`, `booking_cancelled`, `booking_partial_cancel`                                                                                                                                                           | fulfil, cancel                                                   |

**What admins see** (`lib/admin/analytics.ts`, dashboard at `/admin`):

- Gross = sum of `bookings.total_paise` for bookings `paid`, `checked_in`, `cancelled` or `refunded`,
  by `paid_at`, plus paid interval snack and change orders, plus (chain-wide view only, since they
  belong to no cinema) paid gift card and Max Pass orders. Optionally per cinema.
- Refunds = full-cancel refunds (`refunds`, status `processed` or `processing`) plus partial-cancel,
  change and goodwill refunds (`booking_changes`), by refund date. Refunds of payments that never
  became a booking (seat lost) are left out, because that money never entered gross.
- Net = gross − refunds. Also orders, tickets, AOV (tickets only), food attach rate, food takings
  (including interval snacks), top films by gross, daily series, refunds by status.
- Daily report email/WhatsApp at 08:30 IST (`sendDailyReport`, `lib/admin/ops.ts`): takings, refunds,
  cancellations, top film.
- Booking detail page: payment (provider, order id, payment id, status), refund and its timeline,
  changes; "Mark paid" for counter bookings; **Retry refund** for a failed refund and **Cash handed
  back** for a counter refund.
- Monitor alert "Refunds are stuck" when refunds, change refunds or stray-capture refunds are still
  failed after the automatic retries.
- Exports: `/api/admin/bookings/export` and `/api/admin/analytics/export` (CSV / XLSX).

Not in these numbers: split-share refunds and stray-capture refunds (that money never entered gross).
There is **no reconciliation** with Razorpay settlements anywhere in the code; the only payment look-up
is `paymentCaptured()` in `gateway.ts`, which checks a single payment at verify time.
