# Stream: booking

Seats, checkout, payments, tickets, cancellations, changes and food orders.

## FEATURES.md items

### Seats and booking
- Live seat availability: done (existing, SSE live map)
- Seat pop-up: done (existing)
- Row pick and seat count: done. Tap a row letter: best N seats together in that row
- Seat suggestions: done (existing best-available)
- Customer details: done
- Mobile OTP: done. `POST /api/booking-otp/send`, `/verify`; hashed, 5-minute expiry, 5 tries, rate-limited; WhatsApp when configured, else dev console + test-mode hint. Enforced on web `/api/checkout` only (`booking.otpRequired`); signed-in verified phones skip it
- 8-minute seat hold: done (`booking.holdMinutes`)
- Terms acceptance: done (Pay blocked until ticked)
- E-ticket, My bookings: done (existing) + invoice link
- Group booking with split payment: done. Review sheet "Split with friends" → `booking_orders` shares, links `/[locale]/book/share/[shareId]?t=`, UPI or card per friend; confirmed when all paid, refunded by the sweep if time runs out. `GET /api/bookings/[id]/split`, `GET /api/payments/shares/[shareId]`
- Corporate bookings: done. Company + GSTIN at checkout (stored in `booking_extras.business`), "Corporate bulk tickets" enquiry (>10 guests)
- Private screenings and parties: done. `/[locale]/book/private` → `POST /api/booking-enquiries` → `sales_enquiries` + email to `booking.salesEmail` (Resend when keyed, else dev log of the reference only)
- Events: done. `show_events` table, seed adds cricket/concert/comedy/gaming shows, `/[locale]/book/events`, badge on tickets
- View from seat: done. Computed CSS 3D view from seat position (`viewFromSeat`), no photos
- Last-minute deals: done. `booking.lastMinute` (+ `booking.quietShow`), banner on the seat map, `/[locale]/book/deals`
- Pinch to zoom: done (existing) + hall mini-map while zoomed
- Seat details on tap: done (class, price, hints: great view / close to screen / aisle / back row / side)
- Best available: done
- Special seat icons: done (wheelchair, companion, couple, recliner in map and legend)
- Undo and clear: done
- Price filter: done ("Up to ₹X" chips dim dearer seats and steer best-available)
- Hall overview: done (mini-map, tap to jump)
- Keyboard: arrows move, Space picks, Enter continues; haptic taps via `navigator.vibrate`
- Waitlist, seat preferences, repeat booking, book for someone else: not code (account stream)

### Payments, pricing and coupons
- Online payment: done (existing Razorpay, test gateway without keys)
- Coupon codes: done; bank BINs, college code `CAMPUS15`, corporate code `TEAMMAX` (work-email domains, `eligibility.emailDomains`), per-mobile coupon limit
- Price summary: done. GST on tickets 12% up to ₹100 / 18% above, F&B 5%, fee + 18% GST; rates in `booking.taxes`
- Upgrades at checkout: done. Recliner upgrade (swaps holds) and quieter-show suggestion. `POST /api/checkout/upgrades`
- GST invoice download: done. `/[locale]/bookings/[id]/invoice` (print / save as PDF), `GET /api/bookings/[id]/invoice`; supplier details in `booking.invoice`
- Bank and partner offers: done (see coupons)
- One-tap UPI: done. `POST /api/payments/upi` (Razorpay UPI QR when keyed, else `upi://pay`), GPay/PhonePe/Paytm links on phones; webhook `qr_code.credited`
- UPI QR on desktop: done (same endpoint, SVG QR, live status polling)
- Reserve now, pay at counter: done. `booking.payAtCounter`; box office settles via `POST /api/payments/counter/settle` (`bookings.manage`, audited). No admin button yet (admin stream)
- Saved details: done (only with the "Remember my details" tick, this browser only)
- Sticky summary: done (existing dock + sticky aside)
- Payment status screen: done (read-back sheet shows failed state with hold timer and retry; UPI pending state; success → ticket)
- Ticket screen: done. Full-screen white QR with wake lock, calendar, share (Web Share/copy), directions, express badge
- Gift cards, Max Club, wallet, My Max: not code (account stream). Hook: `creditsFor()` in `src/lib/booking/credits.ts` returns `breakdown.credits` lines; `quoteOrder`/`createBooking` accept `redeem`, summary and invoice already render credits
- Read-back before booking, "Secure payment by Razorpay", "We will never ask" banner, progress bar Seats → Details → Pay → Ticket, "Seats held for 7:42": done

### Cancellation and refunds
- Cancel pop-up: done (tiers, time left in the current tier, breakdown). `POST /api/bookings/[id]/cancel/quote`
- Partial cancellation: done. `POST /api/bookings/[id]/cancel` with `seatIds`; recorded in `booking_changes`
- Change show or seats: done. Ticket → seat map in change mode → `/[locale]/bookings/[id]/change`; `POST /api/bookings/[id]/change` (quote, then confirm; pays or refunds the difference)
- Automatic refunds: done, gateway reference shown on the ticket
- Cinema-cancelled shows: done. `bookingSweep()` in the maintenance cron refunds everything incl. fee

### At the cinema
- Food pre-order with pick-up time: done (arrival or interval, computed from runtime; `booking_extras.fnbPickup`)
- Interval snack ordering: done. Ticket panel → `POST /api/bookings/[id]/snacks`, closes `booking.intervalOrderCutoffMinutes` before the interval
- Express QR entry: done. Web/WhatsApp tickets flagged `express`, shown on ticket, door mode and admin check-in

### Fraud limits
- `booking.maxSeatsPerBooking`, `booking.limits` (holds per hour per IP/session, bookings per hour per mobile, coupon uses per mobile per 30 days)

## Settings key
`booking` (JSON, merged onto `DEFAULT_BOOKING_SETTINGS` in `src/lib/booking/config.ts`). Seed switches deals on.

## Tables
`src/db/tables/booking.ts`: `booking_otps`, `booking_extras`, `booking_orders`, `booking_changes`, `show_events`, `sales_enquiries` (migration `drizzle/0003_peaceful_shaman.sql`).

## Notes for the lead
- `refunds` is one row per booking, so partial-cancel and change refunds live in `booking_changes` with their own reference.
- Extra payments (change difference, snacks, split shares) are `booking_orders`, fulfilled through `fulfilPayment`.

## Shared-file edits
- `src/lib/types/index.ts`: additive fields on PriceBreakdown, SeatMapData, OfferEligibility, CancellationQuote
- `src/app/api/webhooks/razorpay/route.ts`: `qr_code.credited` case
- `src/app/api/cron/maintenance/route.ts`: calls `bookingSweep()`
- `src/app/api/admin/check-in/route.ts` + `src/components/admin/checkin-scanner.tsx`: `express` flag and "Express lane" label
- `scripts/seed.ts`, `scripts/seed-data.ts`: events, two offers, `booking` settings row

## Checks
- `pnpm typecheck` clean, `pnpm lint` 0 errors, `pnpm test` 46 files / 412 tests pass.
- e2e (one file at a time, port 3201): `e2e/booking/booking.spec.ts` 6/6 desktop, `e2e/booking/stream.spec.ts` 4/4 desktop and mobile, chat booking tests 2/2.
- The phone-OTP sign-in test needs `BETTER_AUTH_URL` to match the dev port (Better Auth rejects other origins).
