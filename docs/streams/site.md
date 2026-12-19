# Stream: site (paused 20 Dec 2026)

Branch `mc/site`, worktree `mc-site`, port 3206. Main merged twice (chat, then admin + booking).
Migration: `drizzle/0005_colossal_wolf_cub.sql` (5 site tables). Typecheck clean at pause.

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
- "Leave now" nudge: **partial**. It estimates from distance at 22 km/h average (`geo.ts travelMinutes`); a real traffic API would replace that one function. It is on the visit page only. **TODO:** booking should mount `<LeaveNow>` from `components/site/visit.tsx` on the ticket.

### At the cinema
- Directions, parking, ride links (Google Maps, Uber, Ola): **done** on the cinema page.
- Lost and found: **done**. `/lost-found` reports an item; tracking needs the reference plus the mobile number.
- In-cinema help: **partial**. The ticket-scoped page `/help/visit/[bookingId]?t=` creates `site_cinema_alerts` and links to the snack order on the ticket. **TODO:** the admin list at `src/app/admin/in-cinema/**` and its nav entry.
- Family information: **done**. Per-cinema data in `site-rules.ts FAMILY`, plus a `/family` page.
- Lobby kiosk: **todo**.

### Events and enquiries
- Events listing and private screening enquiry: **todo**. Booking has merged `/book/events`, `/book/private`, `listEventShows()` and `EnquiryForm`. Plan: build `/events` and `/private-screenings` as site pages that reuse them.

### Trust pages
- How Maxi works: **todo**. Copy is in `more-en.ts howMaxi`. Then change the chat link in `src/components/chat/header.tsx:310` from `/help` to `/how-maxi-works`.
- Service status: **todo** (page only). Logic is done: `serviceStatus()` in `extras.ts` with the `site.incident` override, and `health()` is unit-tested.
- Security badges (pending): **todo**. Copy is ready (`trust`).
- Official WhatsApp and "Official links only" in the footer: **todo**. Data is `trustSettings()` (`site.official` setting).
- Grievance officer block in the footer and help: **todo**. It reads `grievance.officer`, with a placeholder fallback (`trustSettings()`).
- Verified viewer reviews: **done**. Ticket holders only, after the show, one per booking; shown on the film page with a verified badge.

### Accessibility and inclusion
- Indian formats: **done** on site pages (`lib/catalog/format.ts`, tested): ₹1,250, 20 Dec, 8:00 pm. Booking, chat and the PDF keep their own formatters, which belong to their streams.
- High contrast, easy read, keyboard shortcuts (`?`), RTL `dir`: **todo**. `dirOf()` helper exists.

## Routes added
`/calendar`, `/festivals`, `/festivals/[slug]`, `/family`, `/lost-found`, `/help/visit/[bookingId]`.

## Settings keys
`site.official`, `site.incident` (written by the admin status override, todo); `grievance.officer` is read only (care owns it).

## Tables (`src/db/tables/site.ts`)
`site_alerts`, `site_film_flags`, `site_lost_items`, `site_cinema_alerts`, `site_reviews`.

## Edits outside my folders
- `scripts/seed.ts`: 2 lines (import and call `seedSite`). New file `scripts/seed-site.ts`.
- `drizzle/` regenerated (0005).
- Deleted `components/site/home/notify-form.tsx` and the `notifyMe` action. Notify me now uses `AlertForm` (mobile + consent) into `site_alerts`.

## Resume here
1. **Translate** `src/messages/site/more-gu.ts` and `more-hi.ts`. They currently re-export English as placeholders.
2. Build the trust pages: `/how-maxi-works`, `/status`, `/trust`. Then update the footer (WhatsApp number, official-links notice, grievance block, Display toggles) and add a grievance block and links on `/help`. Change the chat link (`header.tsx:310`).
3. Build `/events` and `/private-screenings`, reusing booking's `listEventShows` and `EnquiryForm`.
4. Build the admin pages `src/app/admin/in-cinema/page.tsx` (alerts and lost-item cases, `requireStaff` + `audit`) and `src/app/admin/in-cinema/status/page.tsx` (incident override → `site.incident`), and add the nav entry in `components/admin/shell.tsx`.
5. Build `/kiosk`: a large touch layout that dispatches `interval:chat {open:true}`, plus CSS `html[data-kiosk] .ivl-chat {inset:0}` and an idle reset that clears the `ivl:chat:*` storage keys and reloads.
6. Add the Display settings: `data-contrast=high` / `data-read=easy` in the boot script and `site.css`, the `?` shortcuts sheet, and `dir={dirOf(locale)}` in `[locale]/layout.tsx` (keep admin's `SiteExtras`).
7. Write e2e `e2e/site/features.spec.ts` (tabs/strip/filters, calendar alert, lost-found report+track, visit page, map). Then run `pnpm lint` and `pnpm test`. Screenshot at 375, 768 and 1440 in en, gu and hi.
