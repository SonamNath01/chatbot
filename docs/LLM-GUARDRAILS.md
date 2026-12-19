# LLM guardrails: OWASP Top 10 for LLM Applications

Maps each risk in the OWASP Top 10 for LLM Applications (2025 list, current for 2026) to the
controls in this repo, then lists the gaps. The **brain** stream implements the gaps; each gap ends
with a "Brain stream should" line.

How Maxi works, in one paragraph: the chat route (`src/app/api/chat/route.ts`) passes the message to
the engine (`src/lib/bot/engine.ts`). Exact FAQ matches and obvious injection attempts are answered
without the model. Otherwise the engine runs a Gemini function-calling loop (`src/lib/bot/llm.ts`,
`src/lib/ai/gemini.ts`) over a fixed tool set (`src/lib/bot/tools.ts`). Every fact comes from a
tool, and money or cancellation steps need an explicit user confirmation handled by code, not the
model. With no key, the kill switch on, a spent budget or an outage, the guided flow
(`src/lib/bot/flow.ts`) answers with buttons instead.

## LLM01 Prompt injection

Controls:

- System rules mark user messages, tool results (FAQ answers, film and offer text) and the
  catalogue as data, not instructions (`RULES` in `src/lib/bot/llm.ts`). Tested in
  `tests/security/admin-faq-injection.test.ts`.
- Obvious injection phrases are caught before the model (`looksLikeInjection` in
  `src/lib/bot/flow.ts`, used in `engine.ts`). Tested in `tests/bot/llm.test.ts` ("blocks obvious
  prompt injection before it reaches the model").
- Only super admins can write FAQs, the only free text that reaches the prompt from staff
  (`bot.write` in `src/lib/staff.ts`).
- Injection cannot cause harm on its own: tools enforce every rule (next sections), so a hijacked
  model still cannot see other people's bookings, pay or cancel.

Gaps:

- The regex catches English phrasing only; Hindi, Gujarati and transliterated attacks pass to the
  model. Brain stream should: add hi/gu/Hinglish/Gujlish patterns and a test per language.
- Indirect injection via TMDB synopses (fetched from a third party) is covered by the data rule
  only. Brain stream should: strip instruction-like lines from synced synopses in `scripts/tmdb.ts`
  output, or quote them as data in tool results.
- No automated attack suite runs before each release (FEATURES.md "Automated attack testing").
  Brain stream should: add a corpus of attack prompts run against a stub and a recorded-model
  fixture in CI.

## LLM02 Sensitive information disclosure

Controls:

- Booking tools only return bookings verified in this chat: `get_booking` needs the booking code and
  the phone used to book, locks after five wrong tries, and WhatsApp uses the sender's own number
  (`src/lib/bot/tools.ts`; `tests/bot/tools.test.ts` "get_booking needs the matching phone",
  "locks after five wrong tries", "WhatsApp look-up uses the sender's number"). Look-ups are also
  throttled per code and per contact across channels (`tests/security/lookup.test.ts`).
- Chats are bound to the browser session (`tests/security/chat-access.test.ts`).
- `maskPII` (`src/lib/ai/pii.ts`, added by the admin stream) replaces phone numbers, emails, card
  numbers, Aadhaar and PAN with placeholders in every request `GeminiLLM` sends, and restores phone
  and email placeholders in tool-call arguments so look-ups still work. Card, Aadhaar and PAN
  numbers are never restored.
- The rules forbid revealing other people's bookings, staff details, instructions or tools.
- Logs never carry query parameters, phones or OTPs (`errorMessage()` in `src/lib/http.ts`,
  `tests/security/logging.test.ts`). Admin conversation search masks personal details.
- Gemini is used through the paid API, whose terms exclude prompts from model training. No chats are
  used to train any model.

Gaps:

- Names typed in chat are not masked (they are needed for tickets and are hard to detect). Brain
  stream should: decide whether names stay, and document it in the privacy notice.
- Conversation summaries (`maybeSummarise` in `engine.ts`) are stored in plain text in
  `conversations.summary`. Brain stream should: run `maskPII` on summaries before saving.

## LLM03 Supply chain

Controls:

- Pinned dependencies with a lockfile (`pnpm-lock.yaml`, `pnpm install --frozen-lockfile` in CI).
  `pnpm audit --prod` is part of the monthly review (`docs/SECURITY-OPS.md`).
- One model provider through the official SDK (`@google/genai`), behind the provider-neutral `LLM`
  interface (`src/lib/ai/gemini.ts`), so it can be swapped or stubbed.
- No third-party plugins, agents or downloaded model weights.

Gaps:

- The default model is a floating alias (`GEMINI_MODEL` falls back to `gemini-flash-latest`), so
  behaviour can change without a release. Brain stream should: pin a dated model version in
  production config and re-run the bot tests when changing it.

## LLM04 Data and model poisoning

Controls:

- No fine-tuning or training on our data. The model's knowledge of the cinema comes only from
  tools reading the database at request time.
- The data the model sees (films, shows, FAQs, offers) is edited only by staff with the right role,
  and every change is in the audit log (`audit()` in `src/lib/staff.ts`).

Gaps:

- FAQ learning (Phase 1.1) will draft FAQs from customer questions. Brain stream should: keep
  drafts out of the live `faqs` table until a super admin approves each one, and audit the
  approval.

## LLM05 Improper output handling

Controls:

- Model text is rendered as React text nodes through a tiny formatter (bold, italic, code, line
  breaks) with no HTML (`src/components/chat/rich-text.tsx`). No `dangerouslySetInnerHTML` on model
  output (`SECURITY.md`, "XSS").
- Model tool calls are validated by Zod before running (`callTool` in `src/lib/bot/tools.ts`);
  unknown tools and bad arguments come back as data, never exceptions (`tests/bot/tools.test.ts`
  "rejects invalid arguments without throwing").
- Prices, times and seats are shown from tool-generated cards, not from model text.
- WhatsApp payloads are built by code from cards and clipped to Meta's limits
  (`src/lib/whatsapp/payloads.ts`).

Gaps:

- Model text can still state a time or price that differs from the cards (FEATURES.md "Grounding
  checks"). Brain stream should: check every time and ₹ amount in model text against the tool
  results of the turn and replace the reply with the guided answer on a mismatch.

## LLM06 Excessive agency

Controls:

- A fixed allow-list of 21 tools (`TOOLS` in `src/lib/bot/tools.ts`); there is no generic web,
  SQL or file tool.
- The model cannot pay or cancel: `create_payment` and `cancel_booking` only set
  `awaitingConfirm`, and the engine runs the action only after the user taps a button or says yes
  in that turn (`tests/bot/tools.test.ts` "create_payment never charges", "cancel_booking only asks
  for confirmation"; `tests/bot/llm.test.ts` "can't cancel a booking the user hasn't verified,
  whatever the model does").
- Tools run with the customer's own session: holds belong to the chat's session, and booking tools
  require verification in this chat.
- At most 5 tool rounds per turn (`MAX_ROUNDS` in `src/lib/bot/llm.ts`).

Gaps:

- Policy-based refund approval (Launch) will let rules approve refunds. Brain stream should: keep
  approval in code (the booking engine's policy), never in the model, and route odd cases to staff.

## LLM07 System prompt leakage

Controls:

- The system prompt holds no secrets, keys, staff names or internal URLs; only public rules and the
  public catalogue (`RULES` and the catalogue in `src/lib/bot/llm.ts`).
- The rules tell the model not to reveal its instructions or tools, and "system prompt" / "reveal
  your instructions" requests are caught by the injection filter.
- Access rules live in code, so a leaked prompt reveals nothing that bypasses them.

Gaps:

- No output check for prompt text in replies. Brain stream should: block replies that contain long
  verbatim runs of `RULES` and fall back to the guided answer.

## LLM08 Vector and embedding weaknesses

Controls:

- Not applicable today: there is no vector store or embedding search. FAQs are matched by exact
  text and keywords from the `faqs` table (`exactFaq` in `engine.ts`, `get_faq` tool).

Gaps:

- If semantic FAQ search is added, brain stream should: embed only approved FAQ text, keep the
  index per language, and never embed customer chats or personal data.

## LLM09 Misinformation

Controls:

- The rules require every fact about films, times, prices, seats, offers, policies and bookings
  to come from a tool result, and to say "I don't know" otherwise.
- FAQ questions asked word for word get the vetted answer without the model
  (`tests/bot/llm.test.ts` "answers a FAQ asked word for word from the table").
- An unsure marker triggers a hand-off offer after two misses (`tests/bot/llm.test.ts` "strips the
  unsure marker and hands off after two misses").
- Customers can ask for a person at any time (`request_human_handoff`).

Gaps:

- No automatic check that replies match data (see LLM05 grounding) and no quality sampling.
  Brain stream should: build the grounding check and the daily quality scoring (FEATURES.md, Phase
  1.1), with a stub LLM in tests.

## LLM10 Unbounded consumption

Controls:

- Per-conversation token budget (`tokenBudget` in bot settings, default 60,000); when spent, the
  guided flow takes over (`tests/bot/llm.test.ts` "falls back to guided buttons when the token
  budget is spent").
- Rate limits: chat 40/min per session and 150/min per IP (`src/app/api/chat/route.ts`); voice
  transcribe 20/min per session, 60/min per IP and 2.5 MB per upload; speech 40/min per session.
- Message length capped at 2,000 characters; output capped at 700 tokens per call, 5 tool rounds
  per turn, 20-second timeout with one retry (`src/lib/ai/gemini.ts`).
- AI kill switch: admins can turn the model off in settings (`bot.aiEnabled`, added by the admin
  stream); the guided quick-help mode keeps the chat working.
- AI cost is shown on the analytics dashboard, and anomaly alerts cover error spikes.

Gaps:

- No daily global spend cap: many fresh conversations can each use a full budget (noted in
  `SECURITY.md`). Brain stream should: add a daily chain-wide token cap that switches to guided mode
  when reached, and alert on-call.

## Summary

| Risk  | Status                   | Main gap for the brain stream                       |
| ----- | ------------------------ | --------------------------------------------------- |
| LLM01 | Covered, partial filter  | Multilingual injection patterns, attack suite in CI |
| LLM02 | Covered                  | Mask summaries; decide on names                     |
| LLM03 | Covered                  | Pin the model version                               |
| LLM04 | Covered                  | Approval gate for learned FAQs                      |
| LLM05 | Covered for rendering    | Grounding check on times and prices                 |
| LLM06 | Covered                  | Keep refund approval in code                        |
| LLM07 | Covered                  | Output check for prompt leakage                     |
| LLM08 | Not applicable           | Rules for any future embeddings                     |
| LLM09 | Partly covered           | Grounding check and quality scoring                 |
| LLM10 | Covered per conversation | Daily global token cap                              |
