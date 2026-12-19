# HANDOFF — START HERE

Read this first in every new session. Then read `DESIGN.md` and `ARCHITECTURE.md`. The full product
spec is `../leads/interval-cinema-chatbot-PROMPT.md`.

## Status (20 Dec 2026)

The first 80 commits (by Sonam) built:

- the schema, seed and booking engine (holds, pricing, offers, checkout, fulfilment, refunds, tickets);
- the public booking APIs, the CSRF/session proxy and rate limits;
- the UI kit, seat map, posters and ticket stub;
- the chat widget shell (running on mock data), voice STT/TTS;
- the bot language and parse helpers, the hand-off library;
- the admin shell, analytics queries and staff sign-in.

All feature work is merged into `main` (333 commits, 310 non-merge). Typecheck passes, lint has 0
errors, 358 unit tests pass and the full e2e passes.

| Branch           | Scope                                                                                            |
| ---------------- | ------------------------------------------------------------------------------------------------ |
| `feat/bot`       | Gemini brain, tools, guided fallback, `/api/chat/*`, live widget, 64 scripted conversation tests |
| `feat/whatsapp`  | Cloud API adapter, signed webhook, templates, `/admin/whatsapp` simulator, ticket PNG            |
| `feat/site`      | shell, opening sequence, home, movies, film, cinemas, offers, help                               |
| `feat/booking`   | seat selection (house lights), checkout, e-ticket, look-up, cancel                               |
| `feat/admin`     | all admin screens, inbox, layout editor, scheduler, check-in, analytics                          |
| `feat/security`  | pentest of the public, chat and WhatsApp surfaces: 16 findings fixed, see `SECURITY.md`          |
| `feat/secadmin`  | pentest of admin and staff auth: 9 findings fixed                                                |
| `feat/audit`     | spec audit against the prompt, see `AUDIT.md` (73 done / 4 partial / 1 missing = deploy)         |
| `feat/tmdb`      | 22 real TMDB films (16 now showing, 6 coming soon) from `scripts/films.snapshot.json`            |
| `feat/deploy`    | production build, env check, smoke script (42/42), `DEPLOY.md`                                   |
| `feat/concepts*` | three redesign prototypes in `design/concepts/` (gallery `index.html`)                           |

The worktrees live under `../interval-cinema-wt/`. The agent rules are in
`../interval-cinema-wt/TEAM-BRIEF.md` and `REDESIGN-BRIEF.md`.

TMDB: `api.themoviedb.org` is blocked on this network, so use `TMDB_API_BASE=https://api.tmdb.org/3`.
`pnpm films:sync` refreshes the snapshot.

## Redesign (20 Dec 2026)

The user rejected the v1 UI as "AI-ish" and liked **A (Palette)** and **B (Dark cinematic,
"Nightshow")** from the concepts. Both are being built fully so the user can choose one.

| Design           | Parts (worktree, branch)                                               | Integration           | State                                  |
| ---------------- | ---------------------------------------------------------------------- | --------------------- | -------------------------------------- |
| B Dark cinematic | `db-site`, `db-book`, `db-chat` (branches `design-b-{site,book,chat}`) | `design-b` (worktree) | **done**, 45 commits, merged           |
| A Palette        | `da-site`, `da-book`, `da-chat` (branches `design-a-{site,book,chat}`) | `design-a`            | **paused** about 60% (Mac was lagging) |

**Design B** (`../interval-cinema-wt/design-b`, runs on port 3302):

- site, booking flow, chat and admin are all restyled, with Mona Sans and Anek fonts;
- typecheck passes, 358/358 unit tests pass, and every e2e spec passes run one file at a time;
- screenshots are in `db-site/.shots/` and `db-book/.shots/`.

Known nits in B:

- the hall-plan dots render large on small screens;
- on mobile film pages the "Ask Interval" bar sits close under Book and Trailer until you scroll;
- guided mode never shows the cinemas card;
- STT unavailable shows a misleading "Microphone access is blocked" message.

**Design A** was stopped mid-work: `da-site` (11 commits), `da-book` (22), `da-chat` (17). `da-chat`
and `da-site` have uncommitted files; commit or check them before resuming.

Next:

1. The user picks A or B. If B, merge `design-b` into `main` and fix the nits above.
2. Rerun the full gates, e2e, Lighthouse and security headers.
3. Delete the unused design's branches only when the user says so.

The machine is weak: run e2e one spec file at a time and keep three agents at most.

## Blocked on the user

- **Push:** `UdayPandey01` has no write access to `SonamNath01/chatbot`. Sonam must add the
  collaborator, or push to a fork.
- **Deploy** (see `DEPLOY.md`): Vercel and Neon; Razorpay test keys and webhook; Meta WhatsApp
  Cloud API (token, phone number id, app secret, verify token) with template approval and a public
  URL; Resend. Vercel Hobby needs the daily cron `0 3 * * *`.

## Run locally

```bash
pnpm install && pnpm db:up && pnpm db:migrate && pnpm db:seed && pnpm dev
```

The admin is at `/admin`, login `admin@interval.test` / `interval-demo-2026`. With GEMINI_API_KEY set (it is in the
local `.env`), the bot runs in AI mode. Leave it blank and the guided mode runs instead. Tests
always use a stubbed LLM. Ask before any paid batch runs. Set `ALLOW_TEST_GATEWAY=1` to keep the
built-in test payments on a production demo deploy that has no Razorpay keys.

## Known issues and residual risks

See `SECURITY.md`. In short:

- the CSP allows inline scripts (nonces don't work with `cacheComponents`);
- bots can hold seats (add Vercel BotID on holds);
- bank-offer card numbers and student/senior claims are trusted as entered;
- the chat token budget is per conversation only.
