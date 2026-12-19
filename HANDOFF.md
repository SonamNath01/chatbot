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

Work in progress: 5 parallel agents, each in its own git worktree under `../interval-cinema-wt/`.

| Branch          | Scope                                                                                  | Port |
| --------------- | -------------------------------------------------------------------------------------- | ---- |
| `feat/bot`      | Gemini brain, tools, guided fallback, `/api/chat/*`, widget integration, 40+ bot tests | 3101 |
| `feat/whatsapp` | Cloud API adapter, webhook, templates, admin simulator                                 | 3102 |
| `feat/site`     | shell, opening sequence, home, movies, film, cinemas, offers, help                     | 3103 |
| `feat/booking`  | seat selection (house lights), checkout, e-ticket, look-up, cancel                     | 3104 |
| `feat/admin`    | all admin screens, inbox, layout editor, scheduler, check-in, analytics                | 3105 |

The rules all agents follow are in `../interval-cinema-wt/TEAM-BRIEF.md`.

## Next steps (lead)

1. Merge the `feat/*` branches into `main`, then run typecheck, lint and tests after each merge.
2. Audit against the spec's definition of done (§11).
3. Security testing: CSRF, IDOR on bookings and chat, rate limits, webhook signatures, the test
   gateway in production, prompt injection, XSS in chat and admin, and authorisation per staff role.
4. Run e2e on desktop and mobile, then push to `origin` (SonamNath01/chatbot).

## Run locally

```bash
pnpm install && pnpm db:up && pnpm db:migrate && pnpm db:seed && pnpm dev
```

The admin is at `/admin`, login `admin@interval.test` / `interval-demo-2026`. GEMINI_API_KEY is
blank, so the bot runs its guided mode. Add a key to switch on the AI mode (ask before any paid
batch runs).

## Known issues found so far

- `/api/payments/test/complete` lets anyone complete a test-gateway order. It does not check
  session ownership, and it stays enabled in production while the Razorpay keys are blank.
- `clientIp()` trusts the first `x-forwarded-for` value. That is fine on Vercel, but spoofable
  behind other proxies.
