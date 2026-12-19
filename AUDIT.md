# Spec audit

The audit checks each requirement in spec §2, §5, §6, §7, §8 and §11
(`../leads/interval-cinema-chatbot-PROMPT.md`). It was run on 19 Dec 2026 against the running app
(`pnpm dev` and `pnpm build && pnpm start` on :3108), after admin, admin security and TMDB films
were merged. Each row was checked in the browser or through the API, then traced to code and tests.
The AI path was checked with 4 live Gemini turns; everything else ran in guided mode
(`GEMINI_API_KEY=` blank).

§4 (visual design), Lighthouse, CLS and screenshot polish are deferred to the redesign, which is in
progress on other branches.

## Summary

| Status   | Before | After |
| -------- | -----: | ----: |
| done     |     68 |    73 |
| partial  |      8 |     4 |
| missing  |      2 |     1 |
| deferred |      3 |     3 |
| total    |     81 |    81 |

Fixed in this pass, in order of client impact:

1. **Page awareness** (7.9, 7.5): on a film, show or cinema page, the chat asks "Want seats for this
   show?" (or showtimes / what's on). It also asks in an ongoing conversation, after every
   navigation, until the customer replies there. Tapping it starts the booking on that page.
2. **Box-office join notice** (7.24): when staff accepted, "Priya from Box Office joined" appeared
   twice. The waiting notice was also doubled, and the transcript changed after a reload. The
   status event now only updates the header, and the server's own messages are the single source,
   so live and reloaded transcripts match.
3. **FAQs from /help** (5.11): "Ask the assistant" sent the question, but the guided flow read
   "Can I cancel my tickets?" as a cancel request and asked for a booking ID. A FAQ question sent
   word for word now gets its vetted answer before any intent parsing or model call, in every
   language.
4. **Signed-in bookings** (5.8): the "My bookings" page and API supported signed-in customers, but
   there was no way to sign in. Phone or email OTP sign-in was added (Better Auth). Bookings made
   with that phone or email then appear on the page.
5. **DEMO.md** (11.11): the client demo script, in order of the key moments.
6. **Started shows**: picking a show that started more than 15 minutes ago silently restarted the
   flow at "Which city?". The assistant now says the show has started (in all five language modes).
7. **Panel lost on reload**: if the chat was opened before the widget bundle loaded (an early tap
   on the launcher, or "Ask the assistant" on /help), a reload closed it. Opening is now remembered
   on every path. The hand-off e2e caught this.

## §2 Client requirements

| #   | Requirement                                    | Status | Evidence                                                                                                                                                                                              |
| --- | ---------------------------------------------- | ------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2.1 | Web chat widget and WhatsApp on one brain      | done   | `lib/bot/engine.ts` `runTurn({ channel })`; `e2e/chat/chat.spec.ts`; `e2e/whatsapp/simulator.spec.ts`                                                                                                 |
| 2.2 | Cinemas, films, showtimes, prices, offers      | done   | `/cinemas`, `/movies`, `/movies/{slug}`, `/offers`; `e2e/site/site.spec.ts`                                                                                                                           |
| 2.3 | Live seat map on the site and in the chat      | done   | `/book/{id}`; SSE `/api/shows/{id}/live`; `e2e/booking` "hold contention"; chat `cards/seat-map.tsx` (see 6.7)                                                                                        |
| 2.4 | Booking, payment, e-ticket QR, look-up         | done   | `e2e/booking` full booking (desktop + mobile) and look-up; chat booking e2e in EN, GU and Hinglish                                                                                                    |
| 2.5 | Cancellation and refund within policy          | done   | `e2e/booking` cancel; `lib/booking/cancellation.test.ts`; chat "looks up a booking and cancels it"                                                                                                    |
| 2.6 | Hand-off to box-office staff, live             | done   | `e2e/admin/inbox.spec.ts`; `e2e/chat` "hand-off round trip" (customer side, added)                                                                                                                    |
| 2.7 | Voice input and spoken replies                 | done   | `chat/composer.tsx`, `lib/voice/*`, `/api/voice/{transcribe,speak}`. Auto-speak checked live: it speaks after each reply and stops when toggled off. The mic can't be exercised in headless Chromium. |
| 2.8 | Admin panel and analytics                      | done   | `/admin/*`; `e2e/admin/*`                                                                                                                                                                             |
| 2.9 | Gujarati, Hindi, English, Hinglish and Gujlish | done   | `tests/bot/conversations.test.ts` (all modes); `e2e/chat` GU and Hinglish bookings; site in `/en`, `/gu`, `/hi`                                                                                       |

## §5 Website pages and flows

| #    | Requirement                                                                                                   | Status             | Evidence                                                                                                                                |
| ---- | ------------------------------------------------------------------------------------------------------------- | ------------------ | --------------------------------------------------------------------------------------------------------------------------------------- |
| 5.1a | Home: opening sequence, Now showing reel, Coming soon + Notify me, offers, near you, formats                  | done               | `site/opening.tsx`, `site/home/*` (`near-you.tsx` uses geolocation with a city picker fallback, `notify-form.tsx`)                      |
| 5.1b | Home: autoplaying cinematic video hero                                                                        | partial            | The hero is a coded projector animation (`motion/projector.tsx`). No licensed video loop ships. Left to the redesign.                   |
| 5.2  | Movies: filters (language, genre, format, date, cinema, price, accessibility), tolerant search                | done               | `site/films/browser.tsx`; `catalog/search.test.ts`; e2e "search tolerates typos and transliteration"                                    |
| 5.3  | Movie page: trailer, synopsis, cast, meta, showtimes matrix with live chips                                   | done               | `/movies/{slug}`; `site/film/*`; e2e "home → film → showtime chip"                                                                      |
| 5.4  | Cinemas: map, amenities, directions; per-cinema schedule                                                      | done               | `/cinemas` (`gujarat-map.tsx`), `/cinemas/{slug}`                                                                                       |
| 5.5  | Seat selection: house lights, categories, live, 7-min reel timer, max 10, single-seat warning, best available | done               | `booking/seat-picker.tsx`, `seat-map/*`, `seat-rules.test.ts`; e2e keyboard seat map and "Continue anyway" dialog                       |
| 5.6  | Checkout: F&B steppers, promo validation, fee + GST, Razorpay, guest checkout                                 | done               | `booking/checkout.tsx`; `pricing.test.ts`, `offers.test.ts`; e2e full booking                                                           |
| 5.7a | Confirmation: lights up, stub tear, QR, PDF, WhatsApp share, automatic email + WhatsApp                       | done               | `booking/ticket-view.tsx`; `/api/tickets/{id}/{pdf,ics}`; `notify.afterBookingPaid` from `fulfil.ts`                                    |
| 5.7b | Add to Google/Apple Wallet                                                                                    | partial            | A calendar file (`.ics`) ships instead. A wallet pass needs an Apple Pass Type certificate or a Google Wallet issuer account.           |
| 5.8  | My bookings: look-up by ID + phone, **or by logged-in account**; view, resend, cancel, refund timeline        | done (was missing) | Sign-in added to `/bookings` (`booking/lookup.tsx` `SignInForm`); e2e "signing in with a phone OTP lists the bookings"                  |
| 5.9  | Cancellation: configurable policy, exact refund shown first, Razorpay refund + status                         | done               | `lib/booking/refunds.ts`, `/admin/policy`; e2e cancel                                                                                   |
| 5.10 | Offers page with server-side eligibility                                                                      | done               | `/offers`; `lib/booking/offers.ts` + tests                                                                                              |
| 5.11 | Help/FAQ: every answer can be asked of the chatbot                                                            | done (was partial) | `exactFaq` in `lib/bot/flow.ts`, used before the model in `engine.ts`; checked live for all 12 FAQs in EN and GU; `tests/bot` FAQ cases |
| 5.12 | Language switch, remembered, chatbot follows and auto-detects                                                 | done               | `proxy.ts` `ivl_lang`; e2e "language switch keeps the page and persists"; `bot/language.ts`                                             |

## §6 Live seat map

| #   | Requirement                                                                    | Status  | Evidence                                                                                                                                               |
| --- | ------------------------------------------------------------------------------ | ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 6.1 | Layout stored as data, editable without code                                   | done    | `screens.layout` JSON, `lib/layouts.ts`, `/admin/cinemas/{id}/screens/{screenId}` editor                                                               |
| 6.2 | SVG, crisp at any zoom, virtualised for 400+ seats                             | done    | `seat-map/seat-map.tsx` (viewport culling, pinch, wheel and keyboard zoom)                                                                             |
| 6.3 | Seat states: available, selected, held, booked, blocked, wheelchair, companion | done    | `seat-map.tsx`, `DESIGN.md` §2                                                                                                                         |
| 6.4 | DB transaction + unique constraint; 20 parallel holds → 1 winner               | done    | `tests/booking/concurrency.test.ts`                                                                                                                    |
| 6.5 | Holds expire, released by a scheduled job and on read                          | done    | `/api/cron/maintenance`, `vercel.json` (every 5 min needs a Vercel Pro plan; Hobby runs crons daily). Release on read is in `getSeatMap`.              |
| 6.6 | Live updates to every open map in under 1 s                                    | done    | `lib/realtime/bus.ts` (LISTEN/NOTIFY → SSE); e2e "a second browser sees the seat taken live"                                                           |
| 6.7 | Compact mode of the same component in chat; WhatsApp best available + link     | partial | The chat map is its own SVG component (`chat/cards/seat-map.tsx`) that shares the seat rules and live SSE, not the site component. WhatsApp part done. |

## §7 The chatbot

| #    | Requirement                                                                                                             | Status             | Evidence                                                                                                                                                             |
| ---- | ----------------------------------------------------------------------------------------------------------------------- | ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 7.1  | Launcher with idle animation; dismissible greeting bubble on first visit                                                | done               | `chat/loader.tsx`, `chat-app.tsx`                                                                                                                                    |
| 7.2  | Spring + shared-element open; 420×680 desktop; full-screen mobile with drag handle                                      | done               | `chat-app.tsx` (`layoutId`, `drag="y"`); panel measured 420×680 at 1440 and full-screen at 412                                                                       |
| 7.3  | Smooth token streaming; film-reel typing indicator                                                                      | done               | `chat/stream.ts` `TokenSmoother`, `chat/reel.tsx`                                                                                                                    |
| 7.4  | Rich cards: film, showtimes, cinema + map, seat map, order stub, payment, e-ticket QR, refund, look-up, offers carousel | done               | `chat/cards/*`; chat booking and cancel e2e                                                                                                                          |
| 7.5  | Quick replies change with context                                                                                       | done               | Per-step replies from `engine.ts` `contextReplies`; page chip from `quick-replies.tsx` `pageReply`                                                                   |
| 7.6  | Mic with live waveform; editable transcript; per-message play/pause; auto-speak; reply in the spoken language           | done               | `composer.tsx` (canvas waveform), `messages.tsx` `PlayButton`, `chat-app.tsx` `onAssistantDone`; auto-speak probed live                                              |
| 7.7  | Conversation persists across navigation and reloads                                                                     | done               | Probed: same conversation id and transcript after navigation and reload; the panel reopens (fixed for early opens); hand-off e2e reloads mid-chat                    |
| 7.8  | "Start over" always available                                                                                           | done               | Header button + confirm; chat cancel e2e uses it                                                                                                                     |
| 7.9  | Knows the page ("Want seats for this show?")                                                                            | done (was partial) | Before: a chip only on an empty chat, with no prompt. Now `pageReply` + prompt on every page change; e2e "knows the page"; AI path resolved "this one" from the page |
| 7.10 | Keyboard and screen-reader friendly; Escape closes                                                                      | done               | Focus trap, `role="log"`, polite live region; probed: Escape closes and focus returns to the opener                                                                  |
| 7.11 | WhatsApp: same brain and tools; interactive lists and buttons                                                           | done               | `lib/whatsapp/payloads.ts`, `pipeline.ts`; `tests/whatsapp`                                                                                                          |
| 7.12 | WhatsApp payment link                                                                                                   | done               | `gateway.createPaymentLink`; simulator e2e                                                                                                                           |
| 7.13 | WhatsApp e-ticket image or PDF with QR                                                                                  | done               | `/api/whatsapp/ticket/{id}`                                                                                                                                          |
| 7.14 | WhatsApp look-up and cancel by booking ID                                                                               | done               | `tests/whatsapp/pipeline.test.ts`                                                                                                                                    |
| 7.15 | 24-hour window and templates                                                                                            | done               | `lib/whatsapp/outbound.ts`, `TEMPLATES.md`                                                                                                                           |
| 7.16 | WhatsApp simulator in admin with exact payloads                                                                         | done               | `/admin/whatsapp`; `e2e/whatsapp/simulator.spec.ts`                                                                                                                  |
| 7.17 | Gemini function calling; facts only from tools                                                                          | done               | `lib/bot/llm.ts`; live turns returned showtime and seat-map cards from tools                                                                                         |
| 7.18 | Typed, Zod-validated, unit-tested tools (full list)                                                                     | done               | `lib/bot/tools.ts`; `tests/bot/tools.test.ts`                                                                                                                        |
| 7.19 | Language and script detection, reply in kind, Indian dates, times and money                                             | done               | `bot/language.ts`, `bot/parse.ts`; `language.test.ts`, `parse.test.ts`; live Gujlish turn replied in Gujlish                                                         |
| 7.20 | Safety: confirm before pay/cancel; no other people's bookings; injection; off-topic                                     | done               | `llm.test.ts`, `conversations.test.ts`, `tests/security`                                                                                                             |
| 7.21 | Retry once, then a guided buttons-only fallback that still books                                                        | done               | `llm.test.ts` "still completes a booking through the guided fallback", "retries a failed call once"                                                                  |
| 7.22 | Cost control: cached context, rolling summary, token budget                                                             | done               | `llm.test.ts` summary and budget cases                                                                                                                               |
| 7.23 | Hand-off triggers: asked, unsure twice, payment fails twice, refund dispute                                             | done               | `conversations.test.ts`, `llm.test.ts`                                                                                                                               |
| 7.24 | Live take-over: transcript in inbox, "Priya from Box Office joined", hand back                                          | done (was partial) | Before: the join and waiting notices showed twice and the transcript changed on reload. Now one notice each; e2e "hand-off round trip"                               |
| 7.25 | Out of hours: callback request                                                                                          | done               | `bot/handoff.ts`, `chat/cards/handoff.tsx` `CallbackForm`                                                                                                            |
| 7.26 | Staff sound and desktop notification, SLA timer                                                                         | done               | `components/admin/alerts.ts`, `inbox.tsx` SLA ring                                                                                                                   |

## §8 Admin and analytics

| #    | Requirement                                                                                                    | Status | Evidence                                                                            |
| ---- | -------------------------------------------------------------------------------------------------------------- | ------ | ----------------------------------------------------------------------------------- |
| 8.1  | Four roles; every change audit-logged                                                                          | done   | `lib/staff.ts`; `e2e/admin/roles.spec.ts`; `/admin/audit`; `SECURITY.md`            |
| 8.2  | Cinemas and screens with a visual drag seat-layout editor                                                      | done   | `admin/layout-editor.tsx`                                                           |
| 8.3  | Films: posters, trailers, languages, formats, certificates, cast                                               | done   | `admin/film-form.tsx`                                                               |
| 8.4  | Shows: per-screen scheduler, clash detection, bulk create                                                      | done   | `admin/show-scheduler.tsx`, `lib/admin/schedule.test.ts`, `e2e/admin/shows.spec.ts` |
| 8.5  | Pricing by category, day, time, format; surge and weekday rules                                                | done   | `admin/pricing-manager.tsx`, `price_rules`                                          |
| 8.6  | Offers and coupons: limits, eligibility, validity                                                              | done   | `admin/offer-manager.tsx`                                                           |
| 8.7  | Cancellation policy editor                                                                                     | done   | `admin/policy-editor.tsx`                                                           |
| 8.8  | Bookings: search, view, resend, cancel, manual refund, QR check-in by camera                                   | done   | `/admin/bookings`, `admin/booking-actions.tsx`, `admin/checkin-scanner.tsx`         |
| 8.9  | Staff inbox with canned replies                                                                                | done   | `admin/inbox.tsx`; `e2e/admin/inbox.spec.ts`                                        |
| 8.10 | Bot settings: greeting per language, FAQ base, working hours, voice toggle                                     | done   | `admin/bot-settings.tsx`, `faq-manager.tsx`                                         |
| 8.11 | Analytics: revenue, tickets, AOV, F&B attach, occupancy heatmap, top films, funnel, refunds                    | done   | `/admin`, `lib/admin/analytics.ts`, `admin/charts.tsx`                              |
| 8.12 | Chatbot analytics: bot vs site, conversion, containment, hand-offs, languages, voice, top and failed questions | done   | `/admin`, `lib/admin/analytics.ts`                                                  |
| 8.13 | Live, filterable by date and cinema, CSV export                                                                | done   | `admin/dashboard-controls.tsx`, `/api/admin/{analytics,bookings}/export`            |

## §11 Quality, testing and definition of done

| #     | Requirement                                                                                                                     | Status             | Evidence                                                                                                                           |
| ----- | ------------------------------------------------------------------------------------------------------------------------------- | ------------------ | ---------------------------------------------------------------------------------------------------------------------------------- |
| 11.1  | Unit tests: pricing, offers, policy maths, hold expiry, language detection, every bot tool                                      | done               | `pnpm test`                                                                                                                        |
| 11.2  | Concurrency: 20 parallel holds → 1; double webhook + callback → 1 booking                                                       | done               | `tests/booking/concurrency.test.ts`                                                                                                |
| 11.3  | E2E: booking on desktop and mobile, cancel and refund, look-up, admin show → site, hand-off round trip                          | done               | Full Playwright suite on both projects                                                                                             |
| 11.4  | ≥40 scripted bot conversations; 4 language modes, mixed, chat booking, chat cancel, injection, outage                           | done               | 43 in `conversations.test.ts` + 12 in `llm.test.ts`                                                                                |
| 11.5  | Lighthouse 95+                                                                                                                  | deferred           | Not measured: the visual redesign replaces these pages                                                                             |
| 11.6  | WCAG 2.2 AA                                                                                                                     | partial            | Seat-map keyboard + labels (e2e), chat focus trap, Escape and live region. No full audit; redo it after the redesign.              |
| 11.7  | Zero console errors                                                                                                             | done               | 11 public pages at 375, 768, 1440 and 1920 on the production build: none (the 404 page logs its own 404). Chat flows probed: none. |
| 11.8  | No layout shift                                                                                                                 | deferred           | Measure after the redesign                                                                                                         |
| 11.9  | Every screen screenshot-checked at 375, 768, 1440 and 1920                                                                      | deferred           | Redo after the redesign. No horizontal overflow at 375 or 768 on any public page, in `/en`, `/gu` and `/hi`.                       |
| 11.10 | Security: rate limits, CSRF, signed QR, webhook signatures, no secrets, admin authorisation                                     | done               | `SECURITY.md`, `tests/security`                                                                                                    |
| 11.11 | Docs: README, ARCHITECTURE.md, DEMO.md                                                                                          | done (was partial) | `DEMO.md` added                                                                                                                    |
| 11.12 | Done means: booking by site, chat (text + voice in Gujarati) and WhatsApp simulator, seen in analytics, **on the deployed URL** | missing            | Every path works locally. Nothing is deployed yet: the push to GitHub is blocked (`HANDOFF.md`).                                   |

## Remaining

- **Deployment** (11.12): needs repo access, then Vercel + Neon + `ALLOW_TEST_GATEWAY=1` or Razorpay
  test keys. Crons every 5 minutes need Vercel Pro; on Hobby, holds still release on read.
- **Wallet pass** (5.7b): needs an Apple Pass Type ID certificate or a Google Wallet issuer account.
- **Hero video** (5.1b) and **one shared seat-map component in chat** (6.7): left to the redesign.
- **Lighthouse, CLS, WCAG audit, screenshots** (11.5, 11.6, 11.8, 11.9): run them on the
  redesigned pages.
- While a page is scrolling at 375 and 768, the fixed chat launcher can pass over an inline link
  for a moment (home "Notify me", the Gujarati "all films" link). Scrolling reveals it again, so
  nothing becomes unreachable. Keep the launcher clear in the redesign.
