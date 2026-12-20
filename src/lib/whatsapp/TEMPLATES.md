# WhatsApp message templates

WhatsApp only allows free-form messages within 24 hours of the customer's last message (the
customer-service window). Outside it, Max Cinema sends one of these pre-approved templates.
The bot tracks the window with `conversations.last_user_message_at` (`inWindow()` in `outbound.ts`).

Create each template in **WhatsApp Manager → Message templates** with the exact name, category and
body below, in **English (`en`), Hindi (`hi`) and Gujarati (`gu`)**. The bot picks the language from
the conversation (Hinglish and Gujlish use `en`). Payload builders live in `payloads.ts`.

URL buttons use a dynamic suffix. Set the button URL to `https://maxcinema.in/{{1}}`; the bot passes
`<locale>/bookings/<bookingId>?t=<signed token>`.

## `interval_eticket` (Utility)

Sent after payment when the customer is outside the 24-hour window (inside it, the bot sends the
ticket image, caption and an "Open e-ticket" button instead).

- **Header:** Image (sample: any ticket PNG). The bot sends `/api/whatsapp/ticket/<id>?t=<token>`.
- **Body (en):**
  ```
  Lights down soon. Your tickets for {{1}} are confirmed.
  {{2}} at {{3}}
  Seats: {{4}}
  Booking ID: {{5}}
  Show the QR above at the door.
  ```
- **Body (hi):**
  ```
  शो जल्द शुरू होगा। {{1}} के आपके टिकट पक्के हो गए हैं।
  {{2}}, {{3}}
  सीटें: {{4}}
  बुकिंग ID: {{5}}
  गेट पर ऊपर वाला QR दिखाएँ।
  ```
- **Body (gu):**
  ```
  શો જલ્દી શરૂ થશે. {{1}} માટેની તમારી ટિકિટ કન્ફર્મ છે.
  {{2}}, {{3}}
  સીટો: {{4}}
  બુકિંગ ID: {{5}}
  દરવાજે ઉપરનો QR બતાવો.
  ```
- **Button:** Visit website, label `Open e-ticket` / `ई-टिकट खोलें` / `ઈ-ટિકિટ ખોલો`, dynamic URL.
- **Parameters:** `{{1}}` film, `{{2}}` date and time (e.g. "Sat 20 Dec, 9:30 PM"), `{{3}}` cinema,
  `{{4}}` seats, `{{5}}` booking ID.

## `interval_show_reminder` (Utility)

A nudge before the show, sent by `sendReminderOnWhatsApp(view)` in `notify.ts` (call it from the
maintenance cron, e.g. 3 hours before `startsAt`).

- **Body (en):**
  ```
  Max Cinema reminder: {{1}} starts at {{2}} today at {{3}}.
  Seats {{4}} · Booking ID {{5}}
  Doors open 20 minutes before. See you inside.
  ```
- **Body (hi):**
  ```
  याद दिला दें: {{1}} आज {{2}} बजे {{3}} में है।
  सीटें {{4}} · बुकिंग ID {{5}}
  दरवाज़े 20 मिनट पहले खुलते हैं। मिलते हैं अंदर।
  ```
- **Body (gu):**
  ```
  યાદ અપાવીએ: {{1}} આજે {{2}} વાગ્યે {{3}} માં છે.
  સીટો {{4}} · બુકિંગ ID {{5}}
  દરવાજા 20 મિનિટ પહેલાં ખૂલે છે. અંદર મળીએ.
  ```
- **Button:** Visit website, label `View ticket` / `टिकट देखें` / `ટિકિટ જુઓ`, dynamic URL.
- **Parameters:** `{{1}}` film, `{{2}}` time (e.g. "9:30 PM"), `{{3}}` cinema, `{{4}}` seats,
  `{{5}}` booking ID.

## `interval_staff_reply` (Utility)

Delivers a box-office reply from the staff inbox when the customer has gone quiet for over 24 hours.

- **Body (en):** `{{1}} from Max Cinema Box Office replied: {{2}}`
- **Body (hi):** `मैक्स सिनेमा बॉक्स ऑफ़िस से {{1}} का जवाब: {{2}}`
- **Body (gu):** `મેક્સ સિનેમા બૉક્સ ઑફિસથી {{1}} નો જવાબ: {{2}}`
- **Parameters:** `{{1}}` staff name, `{{2}}` message (up to 900 characters).

## `interval_login_otp` (Authentication)

Phone sign-in codes (`otp.ts`). Use Meta's authentication template with a **Copy code** button,
English only; the bot passes the code as the body parameter and the button parameter.

- **Body (fixed by Meta):** `{{1}} is your verification code. For your security, do not share this code.`
- **Code expiry:** 10 minutes.

## Account templates (My Max, Max Club, gift cards)

Sent by `src/lib/notify/send.ts` when the customer is outside the 24-hour window. Inside it the
free-form version goes instead. The Hindi and Gujarati bodies are the matching lines in
`src/lib/notify/copy.ts`; submit all three languages. Every template below has one URL button,
`https://maxcinema.in/{{1}}`, and the bot passes the path.

| Name | Category | Body variables | Button path |
| --- | --- | --- | --- |
| `maxcinema_booking_update` | Utility | `{{1}}` the full update (reminder, cancellation, refund, show delay or change) | `<locale>/bookings/<id>?t=…` |
| `maxcinema_ticket_for_you` | Utility | `{{1}}` sender, `{{2}}` film, `{{3}}` date and time, `{{4}}` cinema | `<locale>/bookings/<id>?t=…` |
| `maxcinema_waitlist` | Utility | `{{1}}` film, `{{2}}` time, `{{3}}` cinema | `<locale>/book/<showId>` |
| `maxcinema_gift_card` | Utility | `{{1}}` sender, `{{2}}` amount, `{{3}}` gift code | `<locale>/gift-cards?code=…` |
| `maxcinema_seats_waiting` | Marketing | `{{1}}` the reminder text (needs "unfinished bookings" consent) | `<locale>/book/<showId>` |
| `maxcinema_offer` | Marketing | `{{1}}` title, `{{2}}` message (needs "offers" consent) | any site path |
| `maxcinema_star_alert` | Marketing | `{{1}}` star, `{{2}}` film (needs "picks for you" consent) | `<locale>/movies/<slug>` |
| `maxcinema_winback` | Marketing | `{{1}}` film, `{{2}}` cinema (needs "picks for you" consent) | `<locale>/movies/<slug>` |
| `maxcinema_bookings_open` | Marketing | `{{1}}` film (site's "notify me" and re-release sign-ups, consent stored by site) | `<locale>/movies/<slug>` |
| `maxcinema_birthday` | Marketing | `{{1}}` bonus points | `<locale>/club` |

Sample English bodies:

- `maxcinema_booking_update`: `{{1}}`
- `maxcinema_ticket_for_you`: `{{1}} booked you a seat: {{2}}, {{3}} at {{4}}. Your ticket and QR are below.`
- `maxcinema_waitlist`: `Seats just opened for {{1}} at {{2}}, {{3}}. First come, first served.`
- `maxcinema_gift_card`: `{{1}} sent you a Max Cinema gift card worth {{2}}. Your code: {{3}}`
- `maxcinema_seats_waiting`: `{{1}}`
- `maxcinema_offer`: `{{1}}. {{2}}`
- `maxcinema_star_alert`: `{{1}} is back on the big screen in {{2}}. Shows are open now.`
- `maxcinema_winback`: `It's been a while. {{1}} is playing at {{2}} this week.`
- `maxcinema_bookings_open`: `Bookings are open for {{1}} at Max Cinema. Pick your seats before they go.`
- `maxcinema_birthday`: `Happy birthday from Max Cinema. {{1}} bonus points are in your Max Club account.`
