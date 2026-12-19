# Max Cinema — Design System ("Nightshow")

The whole site is the auditorium after the lights go down. **The film is the light source**: every
page is a warm near-black canvas lit by real film stills, and the film page takes its tint from the
film's own backdrop. Chrome stays quiet so the pictures can be loud.

Prototype (source of truth for anything not written here): `design/concepts/b/`.

> If a screen could belong to any other product, it is not finished. If it reads as a template, it
> is not finished either.

---

## 1. Principles

1. **Pictures first.** Full-bleed backdrops, big posters, real TMDB art. UI sits on top in small,
   calm pieces. No decorative illustration where a still can do the job.
2. **One accent.** Amber `#F3B65B` (tungsten light) is the only colour that is not the film's own.
   It marks ratings, "filling fast", your selected city, focus of attention. Never decoration.
3. **Material only where things float.** Translucent blur is for the top bar once scrolled, sheets,
   popovers, chips over images and the trailer close button. Content surfaces are solid.
4. **Wide, heavy titles; quiet text.** Mona Sans at 125% width and 800 weight for titles. Everything
   else is normal width, 430–620 weight.
5. **Motion is light moving.** Stills push in slowly and crossfade, posters lean toward the pointer,
   things rise into place. Nothing bounces for attention.

**Banned (AI tells):** serif italic display, tiny letter-spaced UPPERCASE mono eyebrows, hairline
editorial grids, film-pun chrome ("REEL 01", "FR 02 / 04", splice cards, countdown leaders),
Instrument Serif, Inter, Geist, JetBrains Mono, purple, emoji as UI, generic spinners.

---

## 2. Colour

Tokens live in `src/app/globals.css` (`@theme`). Use token utilities (`bg-bg-1`, `text-fg-2`,
`text-amber`), never raw hex in components.

| Token             | Value                                        | Use                                                       |
| ----------------- | -------------------------------------------- | --------------------------------------------------------- |
| `bg`              | `#0A0A09`                                    | Page canvas                                               |
| `bg-1`            | `#131311`                                    | Cards (cinema, offers, info tiles)                        |
| `bg-2`            | `#1C1B19`                                    | Hover on cards, image placeholders                        |
| `bg-3`            | `#282724`                                    | Raised controls on cards                                  |
| `fg`              | `#F4F1EA`                                    | Warm white text, primary button fill                      |
| `fg-2`            | `fg` at 70%                                  | Secondary text                                            |
| `fg-3`            | `fg` at 52%                                  | Captions, labels (AA on `bg`)                             |
| `line` / `line-2` | `fg` at 9% / 17%                             | Rims and separators (as inset box-shadows)                |
| `amber`           | `#F3B65B`                                    | The accent; text on it is `amber-ink` `#1D1407`           |
| `sage`            | `#A6D3A0`                                    | Available, success, auto-applied                          |
| `coral`           | `#FF8F6E`                                    | Almost full, errors                                       |
| `--spill`         | sampled                                      | Film page tint, from the backdrop (`site/film/spill.tsx`) |
| `--material`      | `rgb(22 21 19 / .64)` + blur 28 saturate 1.5 | `material` utility                                        |

Legacy names (`paper*`, `ink*`, `rule*`, `exit*`, `go`, `caution`, `house*`) are mapped onto the
Nightshow palette so older screens render dark. New code uses the names above.

Seat categories (seat map): Classic `#8A8884`, Prime amber, Recliner coral, wheelchair/companion
sage. Colour is never the only signal.

**Lights dim further:** `html[data-house="down"]` (seat selection) drops the canvas to `#060605`
over 1.2s. Everything else is already dark.

---

## 3. Typography

| Role       | Latin                               | Gujarati               | Devanagari               |
| ---------- | ----------------------------------- | ---------------------- | ------------------------ |
| Everything | Mona Sans (variable, `wdth` 75–125) | Anek Gujarati (`wdth`) | Anek Devanagari (`wdth`) |

Loaded with `next/font/google` in `src/app/fonts.ts`; one stack, `--font-sans`, falls through to the
right script. `--font-display` and `--font-mono` point at the same stack (`font-mono` only adds
tabular numerals).

| Style                                      | Spec                                                                              |
| ------------------------------------------ | --------------------------------------------------------------------------------- |
| Hero / film title                          | 800, `font-stretch:125%`, `-0.04em`, line-height .92, `clamp(40px, 5.6vw, 104px)` |
| Page title (`font-display text-display-l`) | 800, 125%, `-0.035em`, `clamp(38px, 4.8vw, 88px)`                                 |
| Section title (`.h2`)                      | 680, 112%, `-0.02em`, `clamp(21px, 1.7vw, 30px)`                                  |
| Card title                                 | 600–760, 108–118%                                                                 |
| Body                                       | 430, 16px / 1.5                                                                   |
| Labels                                     | 13–14.5px, 560–620, sentence case                                                 |

Gujarati and Hindi: headings drop to 700 / 112% width with no negative tracking and line-height
1.2. Body line-height 1.65. Film titles stay Latin.

---

## 4. Space, shape, layout

- Gutter `--gutter: clamp(20px, 4.6vw, 88px)` (`gutter` utility). Content runs edge to edge on wide
  screens; rails bleed off the right edge on purpose.
- Section rhythm: `pt-[clamp(40px,5vw,72px)]`, heading block then content.
- Radii: controls are pills (`rounded-full`); posters and stills `14px`; cards and sheets `22px`;
  inputs `14px`; date tiles `18px`.
- Rims, not borders: `rim` = `inset 0 0 0 1px var(--line)`.
- Top bar: fixed, 60px (mobile) / 68px, transparent with a top fade over heroes, `material` once
  scrolled. On booking routes it is sticky and always solid. Non-hero pages pad by the bar height
  (`<Page>`); hero pages use `<Page bleed>`.

---

## 5. Motion

Presets in `src/lib/motion.ts` and CSS vars.

| Name                      | Value                          | Use                             |
| ------------------------- | ------------------------------ | ------------------------------- |
| `--ease-out` / `ease.out` | `cubic-bezier(.16,1,.3,1)`     | Nearly everything               |
| `--ease-spring`           | `cubic-bezier(.34,1.56,.64,1)` | Small confirmations (bell ring) |
| `spring.press`            | stiffness 600, damping 30      | Press feedback                  |
| `spring.panel`            | stiffness 380, damping 34      | Sheets                          |

- **Press:** buttons scale to .96, icon buttons .9, cards .985.
- **Lift** (`poster/lift.tsx` + `.lift` in `site.css`): ±3.5° tilt toward a mouse, scale 1.035 and a
  deeper shadow on hover. Touch and reduced motion get no tilt.
- **Hero:** active still pushes in from 1.09 over 12s; stills crossfade 1.4s; copy steps out in
  .25s and back in with 60ms stagger; pager bar fills over 8s and pauses on hover. Swipe on touch.
- **Film page:** backdrop settles from 1.06 over 2.4s; `--spill` transitions 1.4s; venue rows rise
  with a 60ms stagger and each time's availability bar grows in.
- **Page change:** React `<ViewTransition>` "page" class: old fades 180ms, new fades and rises 10px
  over 520ms. Posters morph between rail and film page (`poster-<slug>`).
- `prefers-reduced-motion` or the footer "Still" toggle (`html[data-motion=reduced]`): no autoplay,
  no tilt, all transitions cut to 120ms.

---

## 6. Signature pieces

| Piece          | Where                         | Notes                                                                                                                       |
| -------------- | ----------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| The pause mark | `site/wordmark.tsx`           | Rounded square with two bars: the interval itself                                                                           |
| Backdrop hero  | `site/home/hero.tsx`          | Top-rated now-showing films; next show streamed in                                                                          |
| Spill          | `site/film/spill.tsx`         | Samples a 12×7 thumbnail of the backdrop (same-origin via `/_next/image`), caps saturation, sets `--spill` at 14% lightness |
| Starting soon  | `site/home/starting-soon.tsx` | Live "in 23 min" countdown, your city first, availability dot                                                               |
| Hall plan      | `site/hall-plan.tsx`          | Dot print of a real screen layout; recliner rows glow amber on hover                                                        |
| Showtime chip  | `ui/showtime-chip.tsx`        | Time, quiet line, availability bar (sage / amber)                                                                           |
| Trailer sheet  | `site/trailer.tsx`            | youtube-nocookie, centred 16:9, close fixed top right                                                                       |
| Offer card     | home + `/offers`              | Benefit as a giant wide numeral in the card's own tone                                                                      |

---

## 7. Components (`src/components/ui`)

Exports are stable; restyled for Nightshow.

| Component                           | Notes                                                                                                           |
| ----------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| `Button`, `ButtonLink`              | Pills. `primary` warm white, `accent` amber, `ghost` glass, `outline` rim, `link`. `state` idle/loading/success |
| `Chip`                              | Pill toggle; selected = warm white                                                                              |
| `Field`                             | Filled 48px input with rim; focus ring in `fg`, errors in coral with `role=alert`                               |
| `Dialog`, `Sheet`                   | Dialog solid `bg-1`; Sheet is `material`, bottom sheet on mobile, floating card from `md`                       |
| `ShowtimeChip`                      | See above; `delay` staggers the bar                                                                             |
| `FrameCounter`                      | Step segments + label (name kept for compatibility)                                                             |
| `ReelTimer`                         | Draining ring, amber under 2 min, coral under 30s, `role=timer`                                                 |
| `IntervalCard`                      | Loader: the pause mark breathing over an amber sweep                                                            |
| `Toast`                             | `material` card with tone dot                                                                                   |
| `Skeleton`                          | Shimmer between `bg-1` and `bg-2`                                                                               |
| `Stepper`, `Odometer`, `EmptyState` | Round controls, rolling digits, icon in a ringed circle                                                         |

Site pieces (`src/components/site`): `Rail` (heading + snap rail + arrows), `Icon`, `CinemaCard`,
`HallPlan`, `TrailerButton`, `RemindButton`, `Page` / `Container` / `PageHead`.

---

## 8. Images

Posters, backdrops and trailers come from TMDB via the DB (`posterUrl`, `backdropUrl`,
`trailerUrl`). Always `next/image`; heroes request `original` and let the optimiser size them.
Generated SVG posters remain the fallback. The TMDB credit sits in the footer on every page.

---

## 9. Voice & copy

Plain, warm, short. Say what happens: "Starting soon in Surat", "Remind me", "Try again". No cinema
puns in UI chrome. Every string exists in `en`, `gu` and `hi` (`src/messages/site`).

---

## 10. Quality bars

- Screens checked at 375, 768, 1440 and 1920, in all three languages; long titles
  ("Ramayana: Rise of a Legend", "The Hunger Games: Sunrise on the Reaping") wrap with balance.
- Zero console errors; CLS < 0.05 (fixed-size skeletons for every streamed section).
- Every control has hover, press, focus-visible and disabled states; icon buttons have labels.
- Keyboard: skip link, focus trapped in sheets and the menu, Esc closes overlays.
- AA contrast for text on `bg` and over scrims.
