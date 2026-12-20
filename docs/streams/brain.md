# Brain stream (mc/brain) — status

All translations are machine-quality drafts (`status: "draft"` in the `languages` setting) until a native
reviewer signs them off in `/admin/languages`. English, Hindi and Gujarati start live.

Gates on 20 Dec: `pnpm typecheck` clean, `pnpm lint` 0 errors, `pnpm test` 777/777 (66 files), after merging main (site).
Screenshots of every new admin page at 375/768/1440 in `.shots/`, no console errors.

## Chat and languages

- Ten more Indian languages (mr ta te kn ml bn pa or ur as): **done** (drafts). Chat UI strings
  (`src/messages/chat/<code>.ts`), bot replies + quick help (`src/messages/bot/<code>.ts`), language pack
  (25-term glossary, 20 test-question templates, intent keywords) and a romanised pack (`<code>-latn.ts`).
- All 22 official languages (adds brx doi ks kok mai mni ne sa sat sd): **done** (drafts; Manipuri, Kashmiri,
  Santali and Bodo are the lowest confidence).
- Ten international languages (ar fr de es pt ru ja zh ko si): **done** (drafts, no romanised pack).
- Script-based detection and RTL (ur ar sd ks): **done** — `src/lib/i18n/script.ts`, `src/lib/i18n/languages.ts`
  (`dirOf`, `rtl`, `bcp47`), `detectChatLang` in `src/lib/bot/language.ts`; `meta.dir` tells the chat UI.
- Mixed-language and English-letter typing: **done** — romanised lexicons from every `-latn` pack plus the
  Hinglish/Gujlish maps; replies come back in the same style. Tests: `tests/bot/languages.test.ts`.
- Language switch-on checklist: **done** — `/admin/languages`: glossary review, 100 generated test questions
  (20 templates × 5 fills, plus the 20 romanised ones) run through the detector and intent router, native
  reviewer sign-off (needs ≥ 85% recognised; romanised Urdu counts as Hinglish, which is written the same way). Only live languages are answered in their own language
  (`gateLanguage`); the rest get English.
- Voice in more languages: **done** — `bcp47For` in `src/lib/voice/text.ts` for Web Speech STT/TTS; the server
  voice is used only for en/hi/gu/Hinglish/Gujlish; no browser voice → nothing spoken (text only). `canSpeak(lang)`
  in `src/lib/voice/player.ts` lets the chat UI hide the speaker button.
- ChatGPT / AI-assistant app: **done** (read-only part) — `POST /api/mcp` (JSON-RPC MCP: initialize, tools/list,
  tools/call; list_films, get_showtimes, list_cinemas, list_offers, booking_link). Registering it as a ChatGPT
  app needs the public URL and an OpenAI developer account. Phone voice bot: **not code** (needs a telephony
  provider and number; the bot engine is channel-agnostic, like WhatsApp).

## AI automation

- Intent routing: **done** — `src/lib/ai/intent.ts` (keyword lexicons from every pack, model fallback).
- Grounding checks: **done** — `src/lib/ai/grounding.ts`; model text is buffered and sentences with times or ₹
  amounts not in tool data, recent cards or the user's words are dropped (or the reply replaced).
- Policy-based refund approval: **done** — `src/lib/ai/refund-policy.ts` in `executeCancel`; flagged → staff.
- Attack testing: **done** — `tests/bot/attacks.test.ts` + `tests/bot/attacks.corpus.ts`, `pnpm test:attacks`.
- FAQ learning: **done** — nightly `learnFaqs` clusters unanswered questions; `/admin/faq-learning` approves.
- Auto-translation to hi/gu as drafts: **done** — `draftTranslations`; approved on `/admin/faq-learning`.
- Daily quality scoring: **done** — cron `scoreDay` (AI judge or rules) → `quality_scores`; `/admin/quality`.
- Personal offers with consent: **done** — `personal_offers` tool; consent via `/personal yes` or the action.
- Empty-show coupons: **done** — nightly drafts; `/admin/insights` → "Create offer" makes a one-show promo.
- Weekly complaints by cinema: **done** — Monday cron + refresh on `/admin/insights`.
- Content drafting: **done** — film summary + caption in en/hi/gu (template, or AI when on); `/admin/insights`.
- Demand forecasting: **done** — `src/lib/ai/forecast.ts` (recency-weighted occupancy, film → slot → city).
- Help me choose / Plan my evening: **done** — tools `help_me_choose`, `plan_my_evening` (`src/lib/bot/choose.ts`).
- Mood detection: **done** — upset → apology, "Talk to a person" first chip, `done.mood = "upset"`; the second
  upset turn hands off.
- Agent assist: **done** — panel at the top of the inbox customer aside (summary + replies → composer).
- Staff assistant: **done** — `/admin/staff-assistant` answers only from policies, refund rules, procedures, FAQs.
- ISL slot: **done** (slot only) — `/admin/languages#isl` saves an HTTPS video per top FAQ (setting `faq_isl`);
  the chat FAQ card shows a player and `get_faq` returns `signLanguageVideo`. **The videos still need filming.**
- Kill switch: every AI path goes through `activeLLM()` / `getBotSettings()` and does rules-only when
  `aiEnabled` is false.

## Chat booking security

- Chat bookings now need a verified mobile before payment, using the booking stream's OTP
  (`sendBookingOtp` / `verifyBookingOtp` / `isPhoneVerified`, same browser session, same `otpRequired` setting and
  rate limits as web checkout). The gate sits in `executePayment` (`src/lib/bot/otp.ts`), the only place chat
  creates a booking. A verified account mobile or the WhatsApp sender's own number counts as verified.
  The typed code is checked before the model sees it and saved as `••••••`. Quick replies: `/otp resend`,
  `/otp change`. Strings: `src/messages/bot/otp.ts` (en/hi/gu/Hinglish/Gujlish; other languages use English
  until translated).

## OWASP LLM Top 10 (gaps from docs/LLM-GUARDRAILS.md)

- LLM01 prompt injection: multilingual input filter + attack suite. LLM02 sensitive info: summaries, digests,
  drafts and complaint examples masked with `maskPII`; replies stripped of card/UPI/OTP. LLM03 supply chain:
  set `GEMINI_MODEL` to a dated model in production (**config, not code**). LLM04 poisoning: FAQ, translation,
  coupon and content drafts never go live without staff approval (audited). LLM05 output handling:
  `sanitiseReply` (no markup, only allow-listed links) + grounding. LLM06 excessive agency: per-turn tool
  limits, refunds decided by code rules. LLM07 prompt leakage: canary + 8-word overlap check. LLM08 n/a (no
  vector store). LLM09 misinformation: grounding + `unsure` flag. LLM10 unbounded consumption: daily site and
  per-session token caps (`src/lib/ai/budget.ts`); an on-call alert at the cap is **todo**.

## Stream flags (`meta` / `done` events)

`meta.lang`, `meta.dir`; `done.lang`, `done.unsure`, `done.mood = "upset"`, `done.source` + `done.asOf`.
The chat stream should build its language menu from `liveLanguages()` and send `lang` in the turn input.

## Tool-call shape (conversation replay)

`ChatToolCall` = `{ name, args, ok, ms, error?, result?, by?: "model" | "rules" }`. `args` and `result` are
masked, size-capped digests. Guardrails are recorded as pseudo-calls: `check:grounding`
(`result: { action: "repaired" | "blocked", unsupported }`), `check:prompt_leak`, `refund_rules`
(`result: { decision, reasons }`). Calls stopped by limits have `error: "limit"`.
`src/lib/admin/conversations.ts` (admin stream) maps name/args/ok/ms/error only; add `result` to show it.

## Routes, settings, tables

- Routes: `POST /api/mcp`; `GET /api/cron/brain` (daily 03:30 UTC in `vercel.json`, Bearer `CRON_SECRET`).
- Admin: `/admin/languages`, `/admin/faq-learning`, `/admin/quality`, `/admin/insights`,
  `/admin/staff-assistant`; assist panel inside `/admin/inbox`.
- Settings keys: `languages`, `faq_isl`. AI token counters in `rate_limits` (`ai-tokens:all`, `ai-tokens:<sid>`).
- Tables (`src/db/tables/brain.ts`): `brain_drafts`, `quality_scores`, `brain_reports`; migration
  `drizzle/0006_empty_zarek.sql` (regenerated on top of main's 0005).

## Edits outside my folders

- `src/lib/types/index.ts`: `ChatToolCall.result/by`, `meta.lang/dir`, `done.lang`, faq card `isl?` (additive).
- `src/proxy.ts`: `/api/mcp` in `CSRF_EXEMPT` (read-only, rate-limited).
- `vercel.json`: brain cron. `package.json`: `test:attacks` script.
- `tests/bot/helpers.ts`: `lang: "en"` in the tool context.
- `src/lib/admin/nav.ts`: five Assistant entries. `src/components/admin/inbox.tsx`: mounts `AssistPanel`.
- `src/app/api/chat/faqs/route.ts`, `src/components/chat/cards/index.tsx`, `src/components/chat/chat.css`:
  ISL video on FAQ items.
