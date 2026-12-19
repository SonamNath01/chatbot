# Brain stream (mc/brain) — status

Paused mid-build on 20 Dec 2026. Code typechecks except for the language files still missing (below).
**Tests have not been run since the engine changes**: run them first when resuming.

## Chat and languages

- Ten more Indian languages (mr ta te kn ml bn pa or ur as): **done** (drafts). Chat UI + bot strings + language pack
  (glossary, 20 test-question templates, intent keywords) + romanised pack committed for all ten.
- All 22 official languages (brx doi ks kok mai mni ne sa sat sd): **partial**. Done: ks kok mai ne sa sd.
  Missing: **brx doi mni sat**.
- Ten international languages (ar fr de es pt ru ja zh ko si): **done** (drafts).
- Script-based detection + RTL flag (ur ar sd ks): **done** in `src/lib/i18n/script.ts`, `src/lib/i18n/languages.ts`
  (`dirOf`, `rtl`), `detectChatLang` in `src/lib/bot/language.ts`. Unit tests: **todo**.
- Mixed-language / typing in English letters: **partial**. Romanised lexicons built from each `-latn` pack's
  `romanWords` plus the Hinglish/Gujlish maps; replies use the `X-Latn` bot strings and a model instruction. Heavy
  detector tests: **todo**.
- Language switch-on checklist (`/admin/languages`): **partial**. Settings key `languages` and `getLanguageStates`,
  `liveLanguages`, `gateLanguage` in `src/lib/i18n/status.ts` (draft languages are answered in English). Admin page
  (glossary view, 100 generated questions + run, reviewer sign-off): **todo**.
- Voice in more languages: **partial**. `bcp47Of()` in `languages.ts`. Wiring `src/lib/voice/client.ts` to it with a
  "no browser voice → text only" check: **todo**.
- Phone voice bot: **not code** (needs a telephony provider and number). ChatGPT/AI-assistant app: **partial**,
  `/api/mcp` read-only MCP server (list_films, get_showtimes, list_cinemas, list_offers, booking_link). Tests: todo.

## AI automation

- Intent routing: **done** (`src/lib/ai/intent.ts`: keyword lexicons from every language pack, model fallback
  `classifyIntentWithModel`; engine passes the guess as a hint and routes choose/plan in guided mode). Tests: todo.
- Grounding checks: **done** (`src/lib/ai/grounding.ts`; `llmTurn` now buffers model text and repairs/blocks
  replies whose times or ₹ amounts aren't in this turn's tool data, the recent cards or the user's words). Tests: todo.
- Policy-based refund approval: **done** (`src/lib/ai/refund-policy.ts`, used in `executeCancel`; flagged cases
  hand off to staff). Tests: todo.
- Automated attack testing: **todo** (`tests/bot/attacks.test.ts` corpus + `pnpm test:attacks` script).
  Multilingual injection patterns are in `src/lib/ai/guard.ts`.
- FAQ learning: **partial** — `learnFaqs` drafts into `brain_drafts`; admin page `/admin/faq-learning` todo.
- Auto-translation (hi/gu drafts of FAQs and offers): **partial** — `draftTranslations`; approval UI todo.
- Daily quality scoring: **partial** — `scoreDay` (AI judge or rules judge) in the daily cron; `/admin/quality` todo.
- Personal offers with consent: **done** in bot (`personal_offers` tool, `/personal yes` consent in chat context).
- Empty-show coupons: **partial** — `suggestEmptyShowCoupons` drafts; approve → create offer UI todo.
- Weekly complaint analysis by cinema: **partial** — `complaintReport` saved weekly; `/admin/insights` todo.
- Content drafting (summaries + captions, 3 languages): **partial** — `draftFilmContent`; UI todo.
- Demand forecasting: **partial** — `src/lib/ai/forecast.ts` (weighted, no ML) + `demandForecast`; UI + tests todo.
- Help me choose / Plan my evening: **done** as tools `help_me_choose`, `plan_my_evening` (`src/lib/bot/choose.ts`).
- Mood detection: **done** (`src/lib/ai/mood.ts`; upset → apology + "Talk to a person" chip, `done.mood="upset"`;
  second upset turn hands off).
- Agent assist: **partial** — `assistFor()` in `src/lib/ai/assist.ts`; inbox side-panel component todo.
- Staff assistant: **partial** — `answerStaffQuestion()`; `/admin/staff-assistant` page todo.
- OWASP LLM gaps (docs/LLM-GUARDRAILS.md): LLM01 multilingual filter **done**, attack suite todo; LLM02 summaries
  masked **done**; LLM03 pin model **todo** (set `GEMINI_MODEL` to a dated version in prod); LLM04 FAQ drafts
  never reach `faqs` without approval **done** (approval UI todo); LLM05 grounding + `sanitiseReply` **done**;
  LLM06 per-turn tool limits (`TOOL_LIMITS`) + refund rules in code **done**; LLM07 canary + 8-word overlap leak
  check **done**; LLM10 daily site-wide and per-session token caps (`src/lib/ai/budget.ts`) **done**, on-call alert todo.
- ISL slot: **todo** (settings key `faq_isl` {faqId: url} + `<video>` player under /admin/languages).

## Stream flags emitted (`done` event)

`unsure`, `mood: "upset"`, `source` + `asOf`, plus `lang` on `meta`/`done` and `dir` on `meta`.

## Tool-call shape (conversation replay)

`ChatToolCall` = `{ name, args, ok, ms, error?, result?, by?: "model" | "rules" }`. `result` is a masked digest
of the tool's data. Guardrail checks are recorded as pseudo-calls: `check:grounding`
(`result: { action: "repaired" | "blocked", unsupported: [...] }`), `check:prompt_leak`, and `refund_rules`
(`result: { decision, reasons }`). Tool calls stopped by limits have `error: "limit"`.
`src/lib/admin/conversations.ts` maps only name/args/ok/ms/error today; add `result` there to show it.

## Routes, settings, tables

- Routes: `POST /api/mcp`, `GET /api/cron/brain` (daily 03:30 UTC in `vercel.json`).
- Settings keys: `languages`. Token counters live in `rate_limits` (`ai-tokens:all`, `ai-tokens:<session>`).
- Tables (`src/db/tables/brain.ts`): `brain_drafts`, `quality_scores`, `brain_reports`; migration `drizzle/0005_*`.

## Edits outside my folders

- `src/lib/types/index.ts`: `ChatToolCall.result/by`; `meta.lang/dir`; `done.lang` (additive).
- `src/proxy.ts`: `/api/mcp` added to `CSRF_EXEMPT` (read-only endpoint, rate-limited).
- `vercel.json`: brain cron.
- `tests/bot/helpers.ts`: `lang: "en"` in the tool context.
- `src/lib/ai/pii.ts`: took main's version on merge (admin owns it).

## Resume here

1. Finish missing language files: **brx, doi, mni, sat**. Manipuri has a full romanised draft (chat, bot,
   pack, loanword table) in `docs/streams/brain-mni-draft.mjs`: convert it to Meetei Mayek for chat/bot, strip
   the "aa" and "+" markers for `mni-latn`, then delete the draft. Low confidence; needs a native check. (chat/X.ts, bot/X.ts, bot/X-latn.ts), using
   the brief at `../FEATURES-BRIEF.md` + the translation brief rules (keys must match en, incl. chat `mx`/`friends`
   and the new bot keys). Until they exist `src/messages/bot/index.ts` and `src/messages/chat/languages.ts`
   fail to import them: either write them or temporarily drop those entries.
2. `pnpm typecheck && pnpm test:bot` and fix regressions from the engine changes (buffered LLM text, refund rules
   in `executeCancel`, language gating, mood).
3. Tests: detector (native + romanised, using every pack's testQuestions plus hand-written sentences), intent,
   grounding, refund rules, forecast, clustering (watch shared romanised words such as "illa" in ta/kn/ml-Latn, and check `holdEndsIn` reads as a countdown in Tamil), mood, guard (leak, sanitise, limits), MCP route, chat-pack
   completeness (every en key present in each chat/X.ts).
4. `tests/bot/attacks.test.ts` + `attacks` corpus and `"test:attacks": "vitest run tests/bot/attacks.test.ts"`.
5. Admin pages under `src/app/admin/(panel)/`: languages (+ISL), faq-learning, quality, insights, assist,
   staff-assistant; nav entries in `src/lib/admin/nav.ts`; mount the assist panel in the inbox aside.
6. Voice client: use `bcp47Of`, fall back to text when no browser voice.
7. Screenshots at 375/768/1440 of the new admin pages; write the final report.
