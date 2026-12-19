# HANDOFF — START HERE

Read this first in every new session. Then read `DESIGN.md` and `ARCHITECTURE.md`. The full product
spec is `../leads/interval-cinema-chatbot-PROMPT.md`.

## Status (19 Dec 2026)

The first 80 commits (by Sonam) built:

- the schema, seed and booking engine (holds, pricing, offers, checkout, fulfilment, refunds, tickets);
- the public booking APIs, the CSRF/session proxy and rate limits;
- the UI kit, seat map, posters and ticket stub;
- the chat widget shell (running on mock data), voice STT/TTS;
- the bot language and parse helpers, the hand-off library;
- the admin shell, analytics queries and staff sign-in.

The public pages, bot brain, WhatsApp and admin screens were missing.

Merged into `main`, with typecheck passing and 314 tests passing:

| Branch          | Scope                                                                                            | State                       |
| --------------- | ------------------------------------------------------------------------------------------------ | --------------------------- |
| `feat/bot`      | Gemini brain, tools, guided fallback, `/api/chat/*`, live widget, 64 scripted conversation tests | merged                      |
| `feat/whatsapp` | Cloud API adapter, signed webhook, templates, `/admin/whatsapp` simulator                        | merged                      |
| `feat/site`     | shell, opening sequence, home, movies, film, cinemas, offers, help                               | merged                      |
| `feat/booking`  | seat selection (house lights), checkout, e-ticket, look-up, cancel                               | merged                      |
| `feat/security` | pentest of the public, chat and WhatsApp surfaces: 16 findings fixed, see `SECURITY.md`          | merged                      |
| `feat/admin`    | all admin screens, inbox, layout editor, scheduler, check-in, analytics                          | **in progress** (port 3105) |

The worktrees live under `../interval-cinema-wt/`. The rules agents follow are in
`../interval-cinema-wt/TEAM-BRIEF.md`.

Lead fixes on `main` after merging:

- Suspense around the pathname-aware chrome (the `/book` prerender error);
- a single toaster on booking routes;
- the Indic `.micro` labels;
- the WhatsApp hand-off outbound hook now loads on demand;
- the `/pay/test/[ref]` page for test payment links;
- no opening animation or chat greeting on the booking and payment pages.

## Paused 19 Dec 2026 (resume around 8–8:30 pm)

Everything above is merged into `main`. Typecheck passes, lint has 0 errors, and 323 unit tests
pass. The e2e run on desktop and mobile: 34 passed, 10 skipped, 2 failed. The 2 failures are the
staff sign-in limiter tripping during the full run; both pass when run alone.

Two agents were stopped mid-task. Their worktrees and branches are kept, so resume them:

| Branch / worktree                                  | Port | State when paused                                                                                                                                                                         |
| -------------------------------------------------- | ---- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `feat/secadmin` (`../interval-cinema-wt/secadmin`) | 3107 | Admin security pentest: 1 commit, 2 uncommitted files (it was writing the auth-matrix and IDOR test). It must also make the staff sign-in limiter honour `RATE_LIMIT_DISABLED=1` for e2e. |
| `feat/audit` (`../interval-cinema-wt/audit`)       | 3108 | Spec audit (`AUDIT.md`), Lighthouse on a prod build, 4-width screenshots, chat widget polish: had just started, no commits yet.                                                           |

Then:

1. Merge both branches.
2. Rerun the full e2e with the dev server started with `GEMINI_API_KEY= RATE_LIMIT_DISABLED=1`.
3. Update this file.

**Push is blocked.** GitHub user `UdayPandey01` has no write access to `SonamNath01/chatbot`:
either add them as a collaborator, or we push to a fork.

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
