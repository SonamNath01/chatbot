# Interval demo script

About 12 minutes. Run it on the deployed URL, or locally with `pnpm dev`. Use a fresh private
window so the opening sequence and the chat greeting both play.

## Before you start

- Open `/admin` in a second window and sign in as `priya@interval.test` (password
  `interval-demo-2026`). Leave the Inbox open with sound on.
- With no Razorpay keys, payments use the built-in test checkout. No money moves.
- Box-office hours are 09:00–23:00 IST. Outside them, the hand-off collects a callback instead.

## 1. The website (4 min)

1. **Opening.** Load the home page. The projector flickers, the countdown leader runs 3-2-1, and
   the brand is revealed. It plays once per session; any key skips it.
2. **Browse.** Scroll the "Now showing" reel. On `/movies`, type a misspelt title or the same
   title in Gujarati script: the results still find it.
3. **Film page.** Open a film. Show the trailer, cast and crew, and the showtimes matrix. Every
   chip has a live availability bar, and "Fast filling" chips pulse.
4. **House lights.** Tap a showtime. The page dims to the auditorium and the screen sits at the
   top of the seat map. Tap "Best available", then try the arrow keys and Space on the map.
5. **Live seats.** Open the same show in a second window and take a seat. The first window fades
   it to taken and shows "Seat … was just booked".
6. **Checkout.** Add a combo, try promo code `FIRSTSHOW`, and point out the convenience fee and GST
   lines. Pay with the test card.
7. **Lights up.** The lights rise and the ticket stub tears off. Show the QR, the PDF, the
   calendar file and the WhatsApp share.
8. **Cancel.** Open the booking, tap Cancel, and show the exact refund before confirming. The
   stub is stamped CANCELLED and the refund timeline appears.

## 2. The Interval Assistant (5 min)

1. **Page awareness.** On any show page, open the chat. It asks "Want seats for this show?".
   Tap it and the booking starts on that show.
2. **Gujarati by text.** Start over and type `kal raat ni show ma 2 recliner seats che?`. The
   assistant replies in Gujlish, shows showtime chips and a compact seat map in the chat. Tap
   seats, add a phone number, confirm, and pay inside the panel. The e-ticket arrives with its QR.
3. **Voice.** Turn on "Read replies aloud", tap the mic and ask in Gujarati or Hindi. Edit the
   transcript before sending. The reply is spoken in the same language.
4. **Help page.** On `/help`, open any question and tap "Ask the assistant": the chat opens with
   the same answer.
5. **Cancel by chat.** Type "cancel my booking", give the booking ID and phone. The refund
   calculator card shows the amount; confirm to cancel.
6. **Hand-off.** Tap the person icon in the chat header. In the admin window the Inbox chimes.
   Accept: the customer sees "Priya from Box Office joined". Reply with a canned message, then
   hand the chat back to the bot.

## 3. WhatsApp and admin (3 min)

1. **WhatsApp simulator.** `/admin/whatsapp`: book with list and button messages, pay with the
   payment link, and receive the ticket image. These are the exact payloads sent to Meta.
2. **Analytics.** `/admin`: the bookings you just made appear in revenue, occupancy and the
   funnel. The chatbot panel shows bot bookings, containment, hand-offs and the language split.
   Export any view as CSV.
3. **Operations.** Show the seat-layout editor, the show scheduler with clash detection and bulk
   create, the cancellation-policy editor and QR check-in from a phone camera.
