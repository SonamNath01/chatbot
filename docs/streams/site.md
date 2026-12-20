# Stream: site (paused again 20 Dec 2026, nearly done)

Branch `mc/site`, worktree `mc-site`, port 3206. Main merged twice (chat, then admin + booking).
Main merged three times (chat, admin + booking, then handoff docs). Migration: `drizzle/0005_colossal_wolf_cub.sql` (5 site tables). At this pause typecheck is clean, `pnpm lint` has 0 errors, and `pnpm test` passes 462/462.

## FEATURES.md items

### Finding films and cinemas
- Cinema locator, films/showtimes, prices, offers, FAQs: **done** (existing). Offers now use admin `sortOffers()`.
- Accessibility filters (wheelchair, subtitles, audio description, hearing loop): **done**. Audio description comes from `site_film_flags`.
- Family and regional filters (kid-friendly, Gujarati, under 2 hours): **done**.
- Trailers and summaries in three languages: **done**. Short en/hi/gu summaries are seeded in `scripts/seed-site.ts`. The film page and quick look use them. The TMDB Gujarati synopsis is still English.
- Release calendar + "tell me when bookings open": **done**. `/calendar` and `site_alerts` store the mobile, consent and its wording. The account stream sends them.
- Trending / filling fast: **done**. `filmTags()` gives "80% booked", "Most booked in {city} today" and "Trending", on cards and the film page.
- Festival specials: **done**. `/festivals` and `/festivals/[slug]`. 4 festival offers are seeded (PATANG15, EID2027, GARBA20, DIWALI25).
- Search by star or director: **done**. People search in the film browser. Cast links go to `/movies?q=`.
- Re-release and classic alerts: **partial**. The section and alert sign-up work, but no re-release film is in the snapshot, so the list is empty.
- 7-day strip, filter bar (language, format, time of day, price), Now showing / Coming soon tabs with notify me: **done**.
- Film detail sheet: **done** (quick look on each card). The film page also shows verified reviews.
- Cinema map view with distance: **done**. SVG Gujarat map, browser geolocation and haversine distance (`cinema-finder.tsx`).

### Getting ready and travel
- Add to calendar: **done**. Linked from the visit page to the existing `/api/tickets/{id}/ics`.
- Pre-show checklist: **done** (`checklist()` on the visit page).
- "Leave now" nudge: **done**. It estimates from distance at 22 km/h average (`geo.ts travelMinutes`); a real traffic API would replace that one function. It shows on the visit page and on the ticket (`TicketLeave`).

### At the cinema
- Directions, parking, ride links (Google Maps, Uber, Ola): **done** on the cinema page.
- Lost and found: **done**. `/lost-found` reports an item; tracking needs the reference plus the mobile number.
- In-cinema help: **done**. The ticket-scoped page `/help/visit/[bookingId]?t=` creates `site_cinema_alerts`. Staff work the alerts and lost-item cases at `/admin/in-cinema` (scoped to their cinema; `checkin` permission plus `audit`), and the nav entry is under Box office.
- Family information: **done**. Per-cinema data in `site-rules.ts FAMILY`, plus a `/family` page.
- Lobby kiosk: **done**. `/{locale}/kiosk` has big touch targets, the chat full screen through CSS only, and an idle reset (90 s, then a 15 s warning) that clears the `ivl:chat:*` keys.

### Events and enquiries
- Events listing and private screening enquiry: **done**. `/events` uses `listEventShows()` and `/private-screenings` uses booking's `EnquiryForm`.

### Trust pages
- How Maxi works: **done**. The chat link now points to it.
- Service status: **done**. `/status`, with a manual incident switch at `/admin/in-cinema/status` (`site.incident`).
- Security badges (pending): **done** on `/trust`.
- Official WhatsApp and "Official links only" in the footer: **done**.
- Grievance officer block: **done** in the footer, on help, on how-maxi-works and on trust.
- Verified viewer reviews: **done**. Ticket holders only, after the show, one per booking; shown on the film page with a verified badge.

### Accessibility and inclusion
- Indian formats: **done** on site pages (`lib/catalog/format.ts`, tested): ₹1,250, 20 Dec, 8:00 pm. Booking, chat and the PDF keep their own formatters, which belong to their streams.
- High contrast, easy read, keyboard shortcuts (`?`), RTL `dir`: **done**. The toggles are in the footer and persist in localStorage; the boot script applies them before paint.

## Routes added
`/calendar`, `/festivals`, `/festivals/[slug]`, `/family`, `/lost-found`, `/help/visit/[bookingId]`, `/how-maxi-works`, `/status`, `/trust`, `/events`, `/private-screenings`, `/kiosk`. Admin: `/admin/in-cinema`, `/admin/in-cinema/status`.

## Settings keys
`site.official`, `site.incident` (written by the admin status override); `grievance.officer` is read only (care owns it).

## Tables (`src/db/tables/site.ts`)
`site_alerts`, `site_film_flags`, `site_lost_items`, `site_cinema_alerts`, `site_reviews`.

## Edits outside my folders
- `scripts/seed.ts`: 2 lines (import and call `seedSite`). New file `scripts/seed-site.ts`.
- `drizzle/` regenerated (0005).
- `src/components/chat/header.tsx:310`: the "How Maxi works" link goes to `/{locale}/how-maxi-works` (1 line).
- `src/components/booking/ticket-view.tsx`: an optional `visit` prop plus a `<TicketLeave>` mount for paid tickets. `src/app/[locale]/bookings/[bookingId]/page.tsx` passes the site `visit` strings.
- `src/app/[locale]/layout.tsx`: adds `dir={dirOf(locale)}` on `<html>` (`SiteExtras` kept).
- `src/components/site/header.tsx`: adds a `data-site-header` attribute (`HumanCheck` kept).
- `src/lib/admin/nav.ts`: one "In-cinema help" entry under Box office.
- Deleted `components/site/home/notify-form.tsx` and the `notifyMe` action. Notify me now uses `AlertForm` (mobile + consent) into `site_alerts`.

## Resume here
Everything is built and translated (`more-hi.ts` and `more-gu.ts` are real now). What's left is verification only:
1. Start the dev server: `RATE_LIMIT_DISABLED=1 pnpm exec next dev --port 3206`.
2. Run `E2E_BASE_URL=http://localhost:3206 pnpm exec playwright test e2e/site/features.spec.ts`. The last run had 3 failures, and all have fixes committed but not yet re-run:
   - people search for "directed by" (`FILLER` regex)
   - the lost-and-found track form selector
   - the `f` shortcut, which was blocked by the chat greeting's `role=dialog` (it now checks `aria-modal`)
3. Then run `e2e/site/site.spec.ts` on its own.
4. Take screenshots that haven't been reviewed yet, with `node .shots/bin/shot.mjs http://localhost:3206 .shots "<path>@375,768,1440@name"`:
   - ticket page leave card (needs a paid booking with a token)
   - `/admin/in-cinema` (staff password is in the seed output)
   - high contrast and easy read
   - `/hi/how-maxi-works` and `/gu/events`

   Already reviewed: how-maxi-works, status, trust (gu), events, kiosk (hi), plus the earlier pages.
5. Run the final gates (`pnpm typecheck`, `pnpm lint`, `pnpm test`), stop the dev server, and write the final report.
