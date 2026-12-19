# Chat stream: Maxi widget, trust, friends, live support

Branch `mc/chat`. Widget code in `src/components/chat/`, copy in `src/messages/chat/{en,gu,hi}.ts` under `mx` and `friends`.

## Chat and languages

- Maxi bubble on every page: done (site launcher plus the `/embed/chat` iframe)
- Language menu: done (EN / ગુ / हि in the header; switches the copy and the bot's reply language)
- Animated Maxi: done (`mascot.tsx`, SVG + CSS: blinks, waves on open, talks while streaming; static under reduced motion)
- Mascot moods: done (happy on a paid ticket, thinking while loading, sorry on errors; `flow.ts mascotMood`)
- Voice input / spoken replies: done (Text/Voice switch, mute, stop; reuses `src/lib/voice`; senior mode speaks slower)
- Suggested questions: done ("Ask me things like", per language)
- Quick buttons: done (Book tickets, Offers, FAQ, My bookings, Chat with agent)
- Rich messages: done (typing dots, ticket/offer cards, new `faq` card from `/api/chat/faqs`)
- Window controls: done (expand on desktop, minimise, End chat with transcript offer)
- Quick-help mode UI: done (chip in the bar and banner when AI is off)
- Accessibility: done (keyboard, Escape closes panels, live regions, 44px targets in senior/easy, checked at 320px)
- Booking progress bar: done (Seats → Details → Pay → Ticket)
- Seat-hold countdown: done (under the progress bar and on the order card)
- Smart reply chips: done (fallback next steps when the brain sends none; none under a question)
- Date strip and time chips: done
- Tap to copy: done (booking ID, cinema address, share links)
- Resume banner: done (after 10 minutes away)
- Proactive hello: done (launcher wiggles after 20 s on a booking page, once per session)
- Network indicator: done (offline banner, queued messages, retry, auto-send on reconnect)
- Loading placeholders: done (skeletons for seat preview, cards)
- Dark mode / light theme: done (follows the OS)
- Text size control: done (A− / A+, five steps)
- Success celebration: done (canvas confetti + two-note cheer, no library; off for reduced motion and lite)
- Film carousel: done (poster rail in the showtimes card)
- Mini seat preview: done (dot map before the full seat map, which is lazy-loaded)
- Search in chat: done (booking IDs, addresses, films, codes)
- Haptic taps: done (seat and time taps, off for reduced motion)
- Phone voice bot: not code (brain / telephony decision)
- Booking inside AI assistants: not code (brain)
- Extra languages, mixed-language and transliteration: brain stream

## Trust

- Clear AI label: done ("AI assistant ⓘ" opens the limits list)
- Human one tap away: done (Agent button always in the header)
- Verified staff badge: done ("Max Cinema staff" plus the agent's name)
- Honest "I don't know": done in the UI (`done.unsure` shows a notice and "Ask a person"); partial overall, the brain must set `unsure`
- Report a wrong answer: done (thumbs down → reason + note → `chat_feedback`; staff list at `/admin/reports`; a reply lands in the customer's chat)
- "How Maxi works" page: partial (the link points to `/help`; the page itself belongs to the site stream)
- Source and freshness tags: done (derived from the cards, or from `done.source`/`asOf` once the brain sends them)
- Chat transcript: done (email via Resend when `RESEND_API_KEY` is set; WhatsApp only inside the 24 h window; download fallback)
- Price promise: done as a notice on the order card; the promise itself is a business decision
- Senior-friendly, easy-read, high-contrast modes: done
- Lite mode: done (text only, no images or motion; suggested once on `saveData` or 2g)

## Deciding with friends

- Watch-party poll: done (pick 2–3 shows in the showtimes card → link + wa.me; `/[locale]/poll/[id]` vote page; the winner opens booking)
- Shared plan link: done (from the order card while seats are held; `/[locale]/plan/[id]` shows the seats, who's in, and lets friends join)

## Live support

- Hand-off with history and reason: done (reason picker before connecting)
- Out-of-hours: done (box-office phone numbers and opening time in the picker; existing callback flow kept)
- Mood detection: partial (UI offers a person when `done.mood === "upset"`; the brain must detect it)

## Light, fast widget

Measured from a production build (gzip, modern browsers) on `/embed/chat`, which has no site chrome:

- Whole page first load ≈ 138 KB, of which ≈ 125 KB is the React/Next runtime shared with every page.
- Maxi's own code before opening: ≈ 3 KB (loader).
- On open: ≈ 20 KB chat app + the motion chunk. Seat map, payment card, voice recording, confetti and the seat preview load only when used.

Measured once before the "no builds" rule; the coordinator will re-measure after merge.

## One-line install

```html
<script src="https://maxcinema.in/maxi.js" data-lang="gu" data-side="right" async></script>
```

`data-lang` is `en`, `gu` or `hi`; `data-side` is `left` or `right`. The script adds an iframe to `/embed/chat`, sized to the launcher when closed, full screen on phones, and a 420 × 760 panel on desktop. The iframe tells the parent page to resize through `postMessage({ maxi: "open" | "close" })`. Sessions use a partitioned (CHIPS) cookie so the chat works on third-party sites.

## Routes added

- `GET /api/chat/faqs?lang=`
- `POST /api/chat/[conversationId]/feedback`
- `POST /api/chat/[conversationId]/transcript`
- `POST /api/chat/polls`, `POST /api/chat/polls/[id]/vote`
- `POST /api/chat/plans`, `POST /api/chat/plans/[id]/join`
- Pages: `/[locale]/poll/[id]`, `/[locale]/plan/[id]`, `/embed/chat`, `/admin/reports`
- Static: `/maxi.js`

## Tables

`chat_feedback`, `watch_polls`, `watch_poll_votes`, `shared_plans`, `shared_plan_joins` in `src/db/tables/chat.ts` (migration `drizzle/0002_complex_shocker.sql`).

## Settings keys

None. Browser-only keys: `ivl:chat:prefs`, `ivl:chat:hello`, `ivl:chat:resumed`, `ivl:chat:lite-asked`.

## Message shape

`en.ts` gained two blocks, `mx` and `friends`; nothing was renamed. Extra-language files must include both.

## Edits outside my folders

- `src/lib/types/index.ts`: `faq` chat card; optional `unsure`, `mood`, `source`, `asOf` on the `done` event
- `src/lib/whatsapp/payloads.ts`: `faq` case (needed for the exhaustive switch)
- `src/lib/voice/client.ts` → split: playback moved to new `src/lib/voice/player.ts` so recording can lazy-load; `player.rate` added
- `src/lib/notify/transcript.ts`: new file
- `src/lib/admin/nav.ts`: "Answer reports" link
- `src/proxy.ts`: `/embed` and `/maxi.js` unlocalised; partitioned cookie for embed sessions
- `next.config.ts`: `/embed` may be framed; `/maxi.js` cache header
- `tests/security/headers.test.ts`: follows the new header rule, adds an embed check

## Tests

- Unit: `tests/chat/flow.test.ts`, `tests/chat/friends.test.ts`
- e2e: `e2e/chat/chat.spec.ts` (updated), `e2e/chat/maxi.spec.ts` (new), each passing on desktop and mobile
