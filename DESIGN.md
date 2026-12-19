# Interval — Design System

Interval is a premium cinema chain built around one idea from Indian cinema: **the interval**.
The pause in the middle of the film, when the lights come up, people stretch, the samosa queue forms.
Every design decision comes from the physical cinema: paper stubs, projector light, the house lights,
the countdown leader, the splice in a reel. We never borrow from tech trends.

> If a screen could belong to any other product, it is not finished.

---

## 1. Principles

1. **Paper by day, auditorium by night.** The site is bright white paper. Only seat selection goes dark,
   because that is where you are "inside the hall". The contrast is the story.
2. **One accent, used with intent.** Exit-sign red marks the single most important thing on a screen:
   the primary action, a selected seat, a live state. Never decoration.
3. **Hairlines, not boxes.** Structure comes from 1px rules and whitespace. Cards are rare; when used
   they are flat paper with a hairline, lifted by shadow only on interaction.
4. **Type does the work.** Big serif display headlines, quiet sans body, mono for anything printed on a
   ticket (codes, times, seats, money in summaries).
5. **Motion explains, then gets out of the way.** Every animation answers "where did this come from"
   or "what just changed". Nothing loops for attention except "fast filling" and the launcher idle.

**Banned:** gradients, glows, glassmorphism, blurred blobs, neon, emoji as UI, stock 3D, purple,
generic spinners on their own, centred-everything hero layouts, rounded-2xl pill cards everywhere.

---

## 2. Colour

All tokens live in `src/app/globals.css` (`@theme`). Use the token names, never raw hex.

| Token | Value | Use |
| --- | --- | --- |
| `paper` | `#FFFFFF` | Main surface |
| `paper-2` | `#F7F6F3` | Off-white bands, inputs, skeletons |
| `paper-3` | `#EFEDE8` | Pressed, hover fill |
| `ink` | `#111110` | Primary text, icons |
| `ink-2` | `#3D3C39` | Secondary text |
| `ink-3` | `#6E6C67` | Tertiary text, captions (AA on paper) |
| `rule` | `#E4E2DC` | Hairlines |
| `rule-strong` | `#CFCCC4` | Input borders, perforations |
| `exit` | `#C8231B` | The accent: exit-sign red (5.6:1 on white) |
| `exit-ink` | `#A51C15` | Accent text on paper-2, pressed accent |
| `exit-wash` | `#FBEAE8` | Accent tint for selected backgrounds only |
| `go` | `#1E7A46` | Success, available, refunds completed |
| `caution` | `#A86200` | Fast filling, warnings |
| `house` | `#0E0D0C` | Auditorium (lights down) background |
| `house-2` | `#1A1917` | Auditorium raised surfaces |
| `house-ink` | `#F2EFE9` | Text on house |
| `house-ink-3` | `#9C988F` | Secondary text on house |
| `screen-light` | `#FFF7E6` | The projection screen, warm white |

Seat states (on `house`):

| State | Fill | Stroke | Pattern |
| --- | --- | --- | --- |
| Available | `house-2` | category colour, 1.5px | — |
| Selected | `exit` | `exit` | seat number in white mono |
| Held by others | `house-2` | `house-ink-3` dashed | — |
| Booked | `#2A2926` | none | small × |
| Blocked | none | `#2A2926` | diagonal hatch |
| Wheelchair | available style | `go` | ♿ glyph (SVG) |
| Companion | available style | `go` dashed | — |

Category strokes: Classic `#9C988F`, Prime `#E2B65C`, Recliner `#D88A7E`, Wheelchair `go`.
Colour is never the only signal: every state also differs by shape or pattern, plus the aria-label.

---

## 3. Typography

| Role | Latin | Gujarati | Devanagari |
| --- | --- | --- | --- |
| Display | Instrument Serif 400 / italic | Noto Serif Gujarati 500 | Noto Serif Devanagari 500 |
| Text | Instrument Sans 400–600 | Hind Vadodara 400–600 | Hind 400–600 |
| Mono | JetBrains Mono 400–600 | (Latin codes only) | (Latin codes only) |

CSS variables: `--font-display`, `--font-sans`, `--font-mono`. The `html[lang]` attribute swaps the
Indic families into the same variables so components never branch on language.
Indic line-height is +0.15 relative to Latin (`:lang(gu)`, `:lang(hi)` rules in globals.css).

Scale (fluid, `clamp`): `display-xl` 64→144px / 0.92, `display-l` 44→88 / 0.95, `display-m` 32→56 / 1,
`title` 22→28 / 1.15, `body-l` 18 / 1.5, `body` 16 / 1.55, `small` 14 / 1.45, `micro` 12 / 1.3
uppercase mono, letter-spacing 0.08em, for labels like `SCREEN 3 · RECLINER`.

Rules: display is always serif, mostly sentence case, with the occasional *italic* word for voice.
Numbers in tickets, prices in summaries, times and seat codes are mono with `tabular-nums`.

---

## 4. Space, grid, shape

- 4px base. Spacing steps: 4, 8, 12, 16, 24, 32, 48, 64, 96, 128, 192.
- 12-column grid, 24px gutters on desktop, 16px on mobile, max content width 1440px, 64px side
  margins on desktop and 20px on mobile.
- Radius: `0` for layout and stubs, `2px` (`rounded-xs`) for inputs and chips, `999px` only for the
  chat launcher and avatar dots.
- Shadows only on interaction or floating layers:
  `--shadow-lift: 0 1px 0 rgba(17,17,16,.04), 0 12px 32px -12px rgba(17,17,16,.18)`;
  `--shadow-float: 0 24px 64px -24px rgba(17,17,16,.35)` (chat panel, popovers).

---

## 5. Motion

Library: **Motion** (`motion/react`) for component motion and layout or shared-element transitions,
**GSAP + ScrollTrigger** for pinned scroll scenes only, and **Lenis** for smooth scroll (home and
marketing pages only, never inside the seat map, chat or admin).

### Curves and durations (`src/lib/motion.ts`)

| Name | Value | Use |
| --- | --- | --- |
| `ease.out` | `cubic-bezier(.2,.7,.1,1)` | Entrances |
| `ease.inOut` | `cubic-bezier(.65,0,.35,1)` | Page-level moves, house lights |
| `ease.reel` | `cubic-bezier(.7,0,.2,1)` | Splice / interval transitions |
| `spring.press` | `{ stiffness: 600, damping: 30 }` | Buttons, steppers |
| `spring.seat` | `{ stiffness: 500, damping: 18 }` | Seat hover pop |
| `spring.panel` | `{ stiffness: 380, damping: 34 }` | Chat panel, sheets |
| `dur.xs/s/m/l/xl` | 120 / 200 / 320 / 560 / 900 ms | |

Rules: animate only `transform` and `opacity` (and `clip-path` for reveals). Never animate layout
properties in loops. Stagger lists at 40ms, max 8 items, after which they appear together.

### Reduced motion
`prefers-reduced-motion: reduce` (or the in-site toggle) switches to the **still cut**: every
transition becomes a 120ms opacity cross-fade. The opening sequence becomes a static title card,
house lights change instantly, the stub tear becomes a clean split, and the odometer swaps numbers
directly. Every reduced-motion state must still look composed, not "broken animation".

---

## 6. Signature moments

### 6.1 The opening (first visit per session, ≤2.8s, skippable with any key or click)
1. 0–600ms: black frame, projector flicker (2 opacity dips), sprocket noise texture (SVG, not video).
2. 600–1800ms: countdown leader: circle sweep 3 → 2 → 1 in Instrument Serif, crosshair hairlines.
3. 1800–2800ms: the white screen "opens" (clip-path from a horizontal slit to full), and the wordmark
   *Interval* sets in, letter by letter, with `ease.out`.
Stored in `sessionStorage['interval:opened']`. Never blocks LCP: the page renders beneath the overlay.

### 6.2 House lights (`<HouseLights>` provider)
Entering seat selection sets `data-house="down"` on `<html>`. Background tweens paper → house over
900ms with `ease.inOut`, text colours follow, and the screen arc at the top of the seat map fades up
with a soft warm projection (a flat `screen-light` arc with a trapezoid "beam" at 6% opacity:
flat colour, no gradient). Payment success sets `data-house="up"`: lights rise over 1200ms.
The header keeps its layout; only colour changes, so there's no shift.

### 6.3 The ticket stub (`<TicketStub>`)
- Two parts, *main* and *counterfoil*, divided by a perforation (a row of 6px circles cut with an
  SVG mask) and notches on both edges.
- Mono serial `IVL·AMD·2412·004217`, seat codes, screen, time, and the QR on the counterfoil.
- **Tear:** on confirmation the counterfoil rotates 4° and drops 12px along the perforation with a
  paper-fibre edge (an SVG path), and the main stub settles with a spring.
- **Void:** on cancellation, a red rubber stamp `CANCELLED · REFUND ₹X` lands at −8° with a
  scale 1.4 → 1 spring and 2px ink spread, and the stub desaturates to 60%.

### 6.4 The interval card (`<IntervalCard>`)
The universal loader and route-transition curtain: a black card with *Interval* in serif italic,
two hairlines, and a tiny frame counter `00:00:04:12` in mono. Route transitions play as a "splice":
an 80ms black frame, a 1-frame white flash at 30% opacity, then the new page. Used for page
transitions and loading.tsx files, never for sub-second in-page fetches (use skeletons).

### 6.5 Film-strip motifs (sparingly)
- Horizontal scrollers ("Now showing") get sprocket perforation edges top and bottom (CSS mask).
- Hero media is revealed by a projector beam: a trapezoid clip-path that widens from the top centre.
- Progress through booking (Show → Seats → Snacks → Pay) is a **frame counter**: `FR 02 / 04`,
  with a strip of 4 frames that fill in, instead of a progress bar.
- The hold timer is a reel: a circle with 6 spokes that rotates once per minute, with mono
  `06:42` beside it, turning `caution` under 2 minutes and `exit` under 30s.

---

## 7. Components (shared, in `src/components/ui`)

`Button` (primary = ink fill; accent = exit fill, used once per screen; ghost; link), with a press
spring, a loading state that morphs the label into a 3-dot reel and then a success tick, and a
magnetic hover on primary CTAs (`useMagnetic`, max 6px, desktop pointer only).
`Chip`, `ShowtimeChip` (time in mono, format micro-label, 2px fill bar at the bottom showing
occupancy, `caution` pulse when ≥80%, struck through and disabled when sold out), `Stepper`, `Field`,
`Select`, `Sheet` (mobile bottom sheet), `Dialog`, `Toast` (bottom-left, mono timestamp), `Skeleton`
(same shape as the content), `EmptyState` (line illustration + one sentence + one action),
`Odometer`, `FrameCounter`, `ReelTimer`, `Poster`, `TicketStub`, `IntervalCard`.

Focus: 2px `ink` outline, 2px offset; on `house`, 2px `house-ink`. Always visible on keyboard focus
(`:focus-visible`). Hit targets ≥ 44×44 on touch.

---

## 8. Posters

Every film has a typographic poster generated as SVG from data (`src/lib/posters`), so it's crisp,
original and consistent. It's a 2:3 frame with a flat colour field (from the film's `palette`: one
ground and one ink), a single bold graphic motif chosen per film (circle, horizon, grid, figure
silhouette, stripes or a type stack), the title in a display face set huge, a credit block in
condensed sans at the bottom (the "billing block"), and the certificate and language in mono.
Same grid, same billing block, every time: that's the system.

---

## 9. Voice & copy

Warm, quick, a little filmy. Short sentences. Indian English. Never "Oops!".
- Empty: "Nothing playing here yet. The projector's warming up."
- Error: "That didn't go through. Your seats are still held for 05:12."
- Sold out chip label: "Housefull".
- Success: "Lights up. Enjoy the show."
Gujarati and Hindi copy is written natively, not translated word-for-word.

---

## 10. Responsive & quality bars

Breakpoints: 375, 768, 1024, 1440, 1920. Mobile-first. The seat map gets full-screen on mobile with
pinch-zoom, pan and a tap magnifier. Lighthouse 95+, CLS < 0.05, LCP < 2.0s on 4G, WCAG 2.2 AA.
Every screen is screenshot-checked at 375 / 768 / 1440 / 1920 before it's called done.
