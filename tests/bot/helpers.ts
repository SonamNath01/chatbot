import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { setLLMForTesting, type LLM, type LLMFunctionCall, type LLMRequest } from "@/lib/ai/gemini";
import { fulfilPayment, markPaymentFailed } from "@/lib/booking/fulfil";
import { runTurn, type TurnInput } from "@/lib/bot/engine";
import type { BotContext, ToolContext } from "@/lib/bot/types";
import { putSetting } from "@/lib/settings";
import { addDaysKey, fromIST, istDateKey } from "@/lib/time";
import type { ChatCard, Language, QuickReply } from "@/lib/types";
import { resetFixtures } from "../helpers/fixtures";

export type Fx = Awaited<ReturnType<typeof setup>>;

/** Base fixtures plus a second city, Gujarati/Hindi film titles and a 9 pm show tomorrow. */
export async function setup() {
  const fx = await resetFixtures();
  await db
    .update(schema.films)
    .set({
      titleLocal: { gu: "ટેસ્ટ ફિલ્મ", hi: "टेस्ट फ़िल्म" },
      aliases: ["test picture"],
      status: "now_showing",
    })
    .where(eq(schema.films.id, fx.film.id));
  await db
    .insert(schema.cities)
    .values({
      slug: "surat",
      name: { en: "Surat", hi: "सूरत", gu: "સુરત" },
      lat: "21",
      lng: "72",
      sort: 2,
    });
  const startsAt = fromIST(addDaysKey(istDateKey(), 1), "21:00");
  const [night] = await db
    .insert(schema.shows)
    .values({
      filmId: fx.film.id,
      screenId: fx.screen.id,
      cinemaId: fx.cinema.id,
      startsAt,
      endsAt: new Date(startsAt.getTime() + 2.5 * 3600_000),
      language: "Hindi",
      format: "2d",
    })
    .returning();
  await db
    .insert(schema.faqs)
    .values({
      topic: "parking",
      keywords: ["parking", "park", "car"],
      question: { en: "Is there parking?", hi: "क्या पार्किंग है?", gu: "પાર્કિંગ છે?" },
      answer: {
        en: "Yes, free parking for 3 hours.",
        hi: "हाँ, 3 घंटे फ्री पार्किंग।",
        gu: "હા, 3 કલાક ફ્રી પાર્કિંગ.",
      },
    });
  const now = new Date();
  await db.insert(schema.offers).values({
    code: "FLAT50",
    kind: "promo",
    title: { en: "₹50 off", hi: "₹50 की छूट", gu: "₹50ની છૂટ" },
    description: { en: "Flat ₹50 off tickets", hi: "टिकट पर ₹50 की छूट", gu: "ટિકિટ પર ₹50ની છૂટ" },
    benefit: { type: "flat", amountPaise: 5000, appliesTo: "tickets" },
    validFrom: new Date(now.getTime() - 86400_000),
    validTo: new Date(now.getTime() + 30 * 86400_000),
  } as typeof schema.offers.$inferInsert);
  await openBoxOffice(true);
  setLLMForTesting(null);
  return { ...fx, night };
}

export const openBoxOffice = (open: boolean) =>
  putSetting("bot", {
    workingHours: { open: "00:00", close: "23:59", days: open ? [0, 1, 2, 3, 4, 5, 6] : [] },
  });

export interface Turn {
  text: string;
  cards: ChatCard[];
  replies: QuickReply[];
  language: Language;
  fallback: boolean;
  status: string;
  error: boolean;
}

/** A scripted chat client that talks to runTurn exactly like the widget does. */
export function chat(
  opts: {
    channel?: "web" | "whatsapp";
    sessionId?: string;
    waPhone?: string;
    language?: Language;
  } = {},
) {
  const channel = opts.channel ?? "web";
  const sessionId = channel === "web" ? (opts.sessionId ?? `test-${randomUUID()}`) : undefined;
  let conversationId: string | undefined;
  let language: Language | undefined = opts.language;
  let last: Turn | null = null;

  async function send(input: Partial<TurnInput>): Promise<Turn> {
    const t: Turn = {
      text: "",
      cards: [],
      replies: [],
      language: "en",
      fallback: false,
      status: "bot",
      error: false,
    };
    for await (const e of runTurn({
      channel,
      sessionId,
      waPhone: opts.waPhone,
      conversationId,
      language,
      ...input,
    })) {
      if (e.type === "meta") [conversationId, t.status] = [e.conversationId, e.status];
      if (e.type === "token") t.text += e.text;
      if (e.type === "card") t.cards.push(e.card);
      if (e.type === "quick_replies") t.replies = e.replies;
      if (e.type === "done")
        [t.language, t.fallback, language] = [e.language, !!e.fallback, e.language];
      if (e.type === "error") t.error = true;
    }
    last = t;
    return t;
  }

  return {
    sessionId,
    get id() {
      return conversationId!;
    },
    get last() {
      return last!;
    },
    say: (message: string, extra: Partial<TurnInput> = {}) => send({ message, ...extra }),
    act: (type: string, payload: Record<string, unknown> = {}) =>
      send({ message: type, action: { type, payload } }),
    /** Taps a quick reply whose value starts with `prefix` (or whose label matches). */
    tap(prefix: string) {
      const r = last?.replies.find((x) => x.value.startsWith(prefix) || x.label === prefix);
      if (!r) throw new Error(`No quick reply ${prefix} in ${JSON.stringify(last?.replies)}`);
      return send({ message: r.value, display: r.label });
    },
    card<K extends ChatCard["kind"]>(kind: K) {
      const c = last?.cards.find((x) => x.kind === kind);
      if (!c)
        throw new Error(`No ${kind} card in ${JSON.stringify(last?.cards.map((x) => x.kind))}`);
      return c as Extract<ChatCard, { kind: K }>;
    },
    async ctx() {
      const c = await db.query.conversations.findFirst({
        where: eq(schema.conversations.id, conversationId!),
      });
      return { conv: c!, ctx: c!.context as unknown as BotContext };
    },
  };
}

export type Chat = ReturnType<typeof chat>;

/** Settles the pending payment as the test gateway would. */
export async function pay(c: Chat, outcome: "success" | "failure" = "success") {
  const p = c.card("payment");
  if (outcome === "success")
    await fulfilPayment({
      orderId: p.orderId,
      providerPaymentId: `pay_test_${randomUUID().slice(0, 8)}`,
      method: "test",
    });
  else await markPaymentFailed(p.orderId, "Test card declined");
  return c.act("payment_result", {
    bookingId: p.bookingId,
    orderId: p.orderId,
    status: outcome === "success" ? "success" : "failed",
  });
}

/** Button-only booking from the first message to a paid ticket. */
export async function bookByButtons(
  c: Chat,
  fx: Fx,
  opts: { count?: number; category?: string; phone?: string } = {},
) {
  await c.say("Book tickets");
  await c.tap("/city ahmedabad");
  await c.act("select_film", { filmId: fx.film.id });
  await c.act("select_show", { showId: fx.show.id });
  await c.tap(`/count ${opts.count ?? 2}`);
  if (c.last.replies.some((r) => r.value.startsWith("/cat")))
    await c.tap(`/cat ${opts.category ?? "prime"}`);
  await c.tap("/hold");
  if (!c.last.cards.some((x) => x.kind === "confirm")) await c.say(opts.phone ?? "98765 43210");
  await c.tap("/pay");
  return pay(c);
}

/** A tool context backed by a real conversation row. */
export async function toolContext(
  over: Partial<ToolContext> & { ctx?: BotContext } = {},
): Promise<ToolContext> {
  const sessionId = over.sessionId ?? `tool-${randomUUID()}`;
  const [conv] = await db
    .insert(schema.conversations)
    .values({
      channel: over.channel ?? "web",
      sessionId,
      externalId: over.conv?.externalId ?? null,
    })
    .returning();
  return {
    conv,
    ctx: over.ctx ?? { turn: 1 },
    sessionId,
    channel: "web",
    language: "en",
    userText: "",
    baseUrl: "http://localhost:3000",
    ...over,
    ...(over.conv ? {} : { conv }),
  };
}

export type StubTurn = { text?: string; calls?: LLMFunctionCall[] } | Error;

/** A fake LLM driven by a script: receives each request (with the round number) and returns text and/or tool calls. */
export function stubLLM(
  script: (req: LLMRequest, round: number) => StubTurn,
): LLM & { requests: LLMRequest[] } {
  const requests: LLMRequest[] = [];
  return {
    name: "stub",
    requests,
    async generate(req, onText) {
      requests.push(structuredClone({ ...req, signal: undefined }));
      const r = script(req, requests.length - 1);
      if (r instanceof Error) throw r;
      const text = r.text ?? "";
      for (const piece of text.match(/[\s\S]{1,5}/g) ?? []) onText?.(piece);
      const calls = r.calls ?? [];
      return {
        text,
        calls,
        parts: [...(text ? [{ text }] : []), ...calls.map((functionCall) => ({ functionCall }))],
        usage: { input: 400, output: 40, total: 440 },
      };
    },
  };
}

/** The latest user text or tool results the stub is answering. */
export function lastUser(req: LLMRequest) {
  const m = req.messages[req.messages.length - 1];
  const p = m.parts[0];
  if ("text" in p) return { text: p.text, results: null };
  return {
    text: null,
    results: m.parts
      .map((x) => ("functionResponse" in x ? x.functionResponse : null))
      .filter(Boolean) as { name: string; response: Record<string, unknown> }[],
  };
}
