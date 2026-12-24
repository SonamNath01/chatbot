import "server-only";
import { and, count, eq, gt, inArray } from "drizzle-orm";
import { db, schema } from "@/db";
import { getCinema, getFilm, getShow, listCities, listFaqs } from "@/lib/catalog";
import { createBooking, normalisePhone } from "@/lib/booking/checkout";
import { isBookingError } from "@/lib/booking/errors";
import { createPaymentLink } from "@/lib/booking/gateway";
import { getSeatMap, getSessionHolds } from "@/lib/booking/holds";
import { getBookingView } from "@/lib/booking/lookup";
import { HOLD_MINUTES } from "@/lib/booking/pricing";
import { cancelBooking, cancelMessage, quoteBookingCancellation } from "@/lib/booking/refunds";
import { assessRefund } from "@/lib/ai/refund-policy";
import { fmt } from "@/lib/i18n";
import { addDaysKey, istDateKey } from "@/lib/time";
import type {
  CancellationQuote,
  ChatCard,
  ChatToolCall,
  QuickReply,
  SeatCategory,
} from "@/lib/types";
import type { BotMessages } from "@/messages/bot";
import { bookingCard, ticketCard } from "./cards";
import { localeOf } from "./language";
import {
  isAffirmative,
  isNegative,
  parseBookingCode,
  parseCategory,
  parseCity,
  parseCount,
  parseDate,
  parseEmail,
  parseFormat,
  parsePhone,
  parseTime,
  wantsCancellation,
  saysAny,
  numberWord,
  normaliseDigits,
} from "./parse";
import { suggestBestSeats } from "@/lib/booking/seat-rules";
import { careIntent } from "@/lib/care/intent";
import { digest, looksLikeInjection } from "@/lib/ai/guard";
import { requireVerifiedMobile, sendOtp, submitOtp } from "./otp";
import { callTool, filmsInText, ownedBooking, rupees, type ToolName } from "./tools";
import { answerMessages } from "@/messages/bot/answers";
import { answer, askCityText, isQuestion, withTimes } from "./answers";
import type { BotContext, Emit, PageContext, ToolContext } from "./types";

export interface TurnState {
  tc: ToolContext;
  t: BotMessages;
  emit: Emit;
  text: string[];
  cards: ChatCard[];
  replies: QuickReply[] | null;
  failed: boolean;
  intent: string | null;
  toolCalls: ChatToolCall[];
  page?: PageContext;
  intentHint?: string;
}

export function say(s: TurnState, text: string) {
  if (!text) return;
  s.emit({ type: "token", text: s.text.length ? ` ${text}` : text });
  s.text.push(text);
}

export function card(s: TurnState, c: ChatCard) {
  s.cards.push(c);
  s.emit({ type: "card", card: c });
}

export async function runTool(
  s: TurnState,
  name: ToolName,
  args: Record<string, unknown>,
  showCards = true,
) {
  const t0 = Date.now();
  const r = await callTool(name, args, s.tc);
  s.toolCalls.push({
    name,
    args,
    ok: r.ok,
    ms: Date.now() - t0,
    error: r.error,
    result: digest(r.data),
    by: "rules",
  });
  if (showCards) for (const c of r.cards ?? []) card(s, c);
  return r;
}

const reply = (label: string, value: string): QuickReply => ({ label, value });

export function menuReplies(t: BotMessages): QuickReply[] {
  return [
    reply(t.qr.book, "/book"),
    reply(t.qr.findBooking, "/lookup"),
    reply(t.qr.offers, "/offers"),
    reply(t.qr.human, "/human"),
  ];
}

/** Suggestions that fit where the conversation is, for turns the model answered. */
export async function contextReplies(s: TurnState): Promise<QuickReply[]> {
  const { ctx } = s.tc;
  const t = s.t;
  if (s.tc.conv.status !== "bot") return [];
  const web = s.tc.channel === "web";
  if (ctx.pendingBookingId && ctx.flow === "awaiting_payment")
    return [reply(t.qr.retryPay, "/paid")];
  if (ctx.awaitingConfirm?.action === "pay")
    return [
      ...(web ? [] : [reply(fmt(t.qr.pay, { total: "" }).trim(), "/pay")]),
      reply(t.qr.changeSeats, "/seats"),
    ];
  if (ctx.awaitingConfirm?.action === "cancel")
    return web ? [] : [reply(t.qr.yesCancel, "/confirm-cancel"), reply(t.qr.keep, "/keep")];
  if (ctx.showId && ctx.heldSeatIds?.length) return [];
  if (ctx.showId && ctx.suggestedSeatIds?.length)
    return [reply(t.qr.bookThese, "/hold"), reply(t.qr.otherSeats, "/seats")];
  if (ctx.lastBookingId && !ctx.intent)
    return [
      reply(t.qr.resend, "/resend"),
      reply(t.qr.cancelMyBooking, "/cancel"),
      reply(t.qr.book, "/book"),
    ];
  if (ctx.filmId || ctx.cityId) return [...dateReplies(t), reply(t.qr.offers, "/offers")];
  return menuReplies(t);
}

function dateReplies(t: BotMessages): QuickReply[] {
  const today = istDateKey();
  return [
    reply(t.qr.today, `/date ${today}`),
    reply(t.qr.tomorrow, `/date ${addDaysKey(today, 1)}`),
    reply(t.qr.dayAfter, `/date ${addDaysKey(today, 2)}`),
  ];
}

function resetBooking(ctx: BotContext) {
  for (const k of [
    "filmId",
    "cityId",
    "cinemaId",
    "date",
    "fromMinute",
    "toMinute",
    "sort",
    "showId",
    "count",
    "category",
    "suggestedSeatIds",
    "heldSeatIds",
    "fnb",
    "offerCode",
    "pendingBookingId",
    "awaitingConfirm",
    "flow",
  ] as const)
    delete ctx[k];
}

/* ---------- Booking ---------- */

/** Moves the booking forward to the next missing piece, asking for it with buttons. */
export async function advanceBooking(s: TurnState): Promise<void> {
  const { ctx } = s.tc;
  const t = s.t;
  s.intent ??= "book";
  ctx.intent = "book";

  if (!ctx.showId) {
    if (!ctx.cityId && !ctx.cinemaId) {
      ctx.flow = "city";
      const cities = await listCities();
      say(s, askCityText(s, ctx.filmId ? (await getFilm(ctx.filmId))?.title : undefined));
      s.replies = cities.map((c) =>
        reply(c.name[localeOf(s.tc.language)] ?? c.name.en, `/city ${c.slug}`),
      );
      return;
    }
    if (!ctx.filmId && ctx.sort === "price") {
      ctx.flow = "show";
      const r = await runTool(s, "get_showtimes", {
        city: ctx.cinemaId ? undefined : ctx.cityId,
        cinema: ctx.cinemaId,
        date: ctx.date,
        sort: "price",
      });
      say(s, (r.data.shows as unknown[] | undefined)?.length ? t.askShow : t.noShows);
      s.replies = dateReplies(t);
      return;
    }
    if (!ctx.filmId) {
      ctx.flow = "film";
      const city = ctx.cinemaId ? undefined : ctx.cityId;
      const r = await runTool(s, "search_movies", { city });
      say(s, (r.data.films as unknown[])?.length ? t.askFilm : t.noShows);
      s.replies = [];
      return;
    }
    ctx.flow = "show";
    const r = await runTool(s, "get_showtimes", {
      movie: ctx.filmId,
      cinema: ctx.cinemaId,
      city: ctx.cinemaId ? undefined : ctx.cityId,
      date: ctx.date,
      from_time: ctx.fromMinute != null ? hhmm(ctx.fromMinute) : undefined,
      to_time: ctx.toMinute != null ? hhmm(ctx.toMinute) : undefined,
    });
    const found = (r.data.shows as unknown[] | undefined)?.length;
    if (!found && (ctx.fromMinute != null || ctx.toMinute != null)) {
      delete ctx.fromMinute;
      delete ctx.toMinute;
      return advanceBooking(s);
    }
    say(s, !found ? t.noShows : r.data.note ? t.nextShows : t.askShow);
    s.replies = dateReplies(t);
    return;
  }

  const show = await getShow(ctx.showId);
  if (!show || show.show.startsAt.getTime() < Date.now() - 15 * 60_000) {
    if (show) say(s, t.showStarted);
    delete ctx.showId;
    return advanceBooking(s);
  }
  const holds = await getSessionHolds(ctx.showId, s.tc.sessionId);
  if (holds.length && ctx.heldSeatIds?.length) return orderStep(s);

  if (!ctx.count) return askCount(s);
  const map = await getSeatMap(ctx.showId, s.tc.sessionId);
  const cats = map.categories.filter(
    (c) =>
      c.category !== "wheelchair" &&
      c.category !== "companion" &&
      suggestBestSeats(map, ctx.count ?? 1, { category: c.category }).length > 0,
  );
  if (!ctx.category) {
    if (cats.length > 1) {
      ctx.flow = "category";
      say(s, t.askCategory);
      s.replies = cats.map((c) =>
        reply(`${t.cats[c.category]} · ${rupees(c.pricePaise)}`, `/cat ${c.category}`),
      );
      return;
    }
    ctx.category = cats[0]?.category;
  }
  ctx.flow = "seats";
  const r = await runTool(
    s,
    "suggest_best_seats",
    { show_id: ctx.showId, count: ctx.count, category: ctx.category },
    s.tc.channel === "web",
  );
  const seats = (r.data.seats as string[] | undefined) ?? [];
  if (!seats.length) {
    say(s, fmt(t.seatsNone, { count: ctx.count }));
    delete ctx.category;
    if (!cats.length) delete ctx.showId;
    s.replies = !cats.length
      ? dateReplies(t)
      : cats.map((c) =>
          reply(`${t.cats[c.category]} · ${rupees(c.pricePaise)}`, `/cat ${c.category}`),
        );
    return;
  }
  if (s.tc.channel === "whatsapp")
    say(
      s,
      fmt(t.seatsSuggestedWa, {
        seats: seats.join(", "),
        url: `${s.tc.baseUrl}/${localeOf(s.tc.language)}/book/${ctx.showId}`,
      }),
    );
  else say(s, fmt(t.seatsSuggested, { seats: seats.join(", ") }));
  s.replies = [
    reply(t.qr.bookThese, "/hold"),
    ...cats
      .filter((c) => c.category !== ctx.category)
      .map((c) => reply(`${t.cats[c.category]} · ${rupees(c.pricePaise)}`, `/cat ${c.category}`)),
  ];
}

const hhmm = (m: number) =>
  `${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

export async function holdAndContinue(s: TurnState, showId: string, seats: string[]) {
  const r = await runTool(s, "hold_seats", { show_id: showId, seats });
  if (!r.data.ok) {
    const lost = (r.data.unavailable as string[] | undefined)?.join(", ") || seats.join(", ");
    say(s, fmt(s.t.seatsTaken, { seats: lost }));
    s.replies = [reply(s.t.qr.bookThese, "/hold")];
    return;
  }
  return orderStep(s, true);
}

async function orderStep(s: TurnState, justHeld = false) {
  const { ctx } = s.tc;
  const t = s.t;
  const held = await getSessionHolds(ctx.showId!, s.tc.sessionId);
  const labels = held
    .map((h) => h.label)
    .sort((a, b) => a.localeCompare(b, "en", { numeric: true }));
  const wa =
    s.tc.channel === "whatsapp" && s.tc.conv.externalId
      ? normalisePhone(s.tc.conv.externalId)
      : null;
  if (!ctx.contact?.phone && !ctx.contact?.email && !wa) {
    ctx.flow = "contact";
    say(
      s,
      justHeld
        ? fmt(t.heldAskContact, { seats: labels.join(", "), minutes: HOLD_MINUTES })
        : t.askContact,
    );
    s.replies = [];
    return;
  }
  if (justHeld) say(s, fmt(t.held, { seats: labels.join(", "), minutes: HOLD_MINUTES }));
  const r = await runTool(s, "create_payment", {});
  if (r.data.error) return advanceBooking(s);
  ctx.flow = "confirm_pay";
  if (!justHeld) say(s, fmt(t.orderReady, { total: r.data.total as string }));
  const web = s.tc.channel === "web";
  s.replies = [
    ...(web ? [] : [reply(fmt(t.qr.pay, { total: r.data.total as string }), "/pay")]),
    ...(s.tc.ctx.fnb?.length ? [] : [reply(t.qr.addCombo, "/food combo")]),
    reply(t.qr.changeSeats, "/seats"),
  ];
}

export async function executePayment(s: TurnState) {
  const { ctx, tc } = { ctx: s.tc.ctx, tc: s.tc };
  const t = s.t;
  s.intent = "pay";
  delete ctx.awaitingConfirm;
  if (!ctx.showId || !(await getSessionHolds(ctx.showId, tc.sessionId)).length) {
    say(s, t.needSeatsFirst);
    delete ctx.heldSeatIds;
    return advanceBooking(s);
  }
  const wa =
    tc.channel === "whatsapp" && tc.conv.externalId ? normalisePhone(tc.conv.externalId) : null;
  const contact = {
    phone: ctx.contact?.phone ?? wa,
    email: ctx.contact?.email ?? null,
    name: ctx.contact?.name ?? null,
  };
  if (!contact.phone && !contact.email) return orderStep(s);
  if (await requireVerifiedMobile(s, contact.phone)) return;
  try {
    const b = await createBooking({
      showId: ctx.showId,
      sessionId: tc.sessionId,
      fnb: ctx.fnb,
      offerCode: ctx.offerCode,
      contact,
      channel: tc.channel,
      language: tc.language,
      conversationId: tc.conv.id,
    });
    ctx.pendingBookingId = b.bookingId;
    ctx.flow = "awaiting_payment";
    await db.insert(schema.analyticsEvents).values({
      name: "checkout_start",
      sessionId: tc.sessionId,
      channel: tc.channel,
      showId: ctx.showId,
      props: { bookingId: b.bookingId, conversationId: tc.conv.id, via: "chat" },
    });
    s.toolCalls.push({ name: "create_booking", args: { showId: ctx.showId }, ok: true, ms: 0 });
    if (tc.channel === "whatsapp") {
      const link = await createPaymentLink({
        amountPaise: b.amountPaise,
        reference: b.code,
        description: `Max Cinema tickets ${b.code}`,
        contact: contact.phone,
        email: contact.email,
        callbackUrl: `${tc.baseUrl}/api/payments/link-callback`,
        expireBy: new Date(Math.max(new Date(b.expiresAt).getTime(), Date.now() + 16 * 60_000)),
        notes: { bookingId: b.bookingId, code: b.code },
      });
      await db
        .update(schema.payments)
        .set({ paymentLinkId: link.id, paymentLinkUrl: link.url })
        .where(eq(schema.payments.providerOrderId, b.payment.orderId));
      say(s, `${fmt(t.payLinkWa, { total: rupees(b.amountPaise) })} ${link.url}`);
      card(s, {
        kind: "payment",
        bookingId: b.bookingId,
        amountPaise: b.amountPaise,
        orderId: b.payment.orderId,
        provider: b.payment.provider,
        paymentLinkUrl: link.url,
      });
    } else {
      say(s, fmt(t.payNow, { total: rupees(b.amountPaise) }));
      card(s, {
        kind: "payment",
        bookingId: b.bookingId,
        amountPaise: b.amountPaise,
        orderId: b.payment.orderId,
        provider: b.payment.provider,
        keyId: b.payment.keyId,
      });
    }
    s.replies = [];
  } catch (e) {
    if (!isBookingError(e)) throw e;
    if (e.code === "OFFER_INVALID") {
      ctx.offerCode = null;
      say(s, fmt(t.offerFailed, { reason: "" }).trim());
      return orderStep(s);
    }
    if (e.code === "LIMIT_REACHED") {
      say(s, t.limitReached);
      s.replies = [reply(t.qr.human, "/human")];
      return;
    }
    if (e.code === "PAYMENT_INVALID") {
      say(s, answerMessages(tc.lang).paymentsDown);
      s.replies = [reply(t.qr.human, "/human")];
      return;
    }
    say(s, t.needSeatsFirst);
    delete ctx.heldSeatIds;
    return advanceBooking(s);
  }
}

export async function paymentResult(
  s: TurnState,
  bookingId: string,
  claimed: string,
): Promise<"paid" | "failed" | "pending" | "unknown"> {
  const { ctx } = s.tc;
  const t = s.t;
  s.intent = "pay";
  if (!bookingId || (bookingId !== ctx.pendingBookingId && bookingId !== ctx.lastBookingId)) {
    say(s, t.didntGet);
    return "unknown";
  }
  const v = await getBookingView(bookingId);
  if (v && (v.status === "paid" || v.status === "checked_in")) {
    const c = await ticketCard(bookingId);
    say(s, fmt(t.paid, { code: v.code }));
    if (c) card(s, c);
    ctx.lastBookingId = bookingId;
    ctx.verifiedBookingIds = [...new Set([...(ctx.verifiedBookingIds ?? []), bookingId])];
    resetBooking(ctx);
    delete ctx.intent;
    s.replies = [
      reply(t.qr.book, "/book"),
      reply(t.qr.resend, "/resend"),
      reply(t.qr.cancelMyBooking, "/cancel"),
    ];
    return "paid";
  }
  if (claimed === "failed" || v?.payment?.status === "failed") {
    say(s, t.paymentFailed);
    if (v?.payment && v.status === "pending")
      card(s, {
        kind: "payment",
        bookingId,
        amountPaise: v.totalPaise,
        orderId: v.payment.orderId,
        provider: v.payment.provider as "razorpay" | "test",
        keyId: process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID || undefined,
        paymentLinkUrl: v.payment.paymentLinkUrl ?? undefined,
      });
    s.replies = [reply(t.qr.human, "/human")];
    return "failed";
  }
  say(s, t.paymentPending);
  s.replies = [reply(t.qr.retryPay, "/paid")];
  return "pending";
}

/* ---------- Look-up and cancel ---------- */

export async function startLookup(s: TurnState, intent: "lookup" | "cancel") {
  const { ctx } = s.tc;
  ctx.intent = intent;
  s.intent = intent;
  if (intent === "cancel" && ctx.lastBookingId && (await ownedBooking(s.tc, ctx.lastBookingId)))
    return quoteCancel(s, ctx.lastBookingId);
  ctx.flow = "lookup_code";
  say(s, s.t.askBookingCode);
  s.replies = [];
}

export async function lookup(s: TurnState, code: string, phone: string | null) {
  const { ctx } = s.tc;
  const t = s.t;
  s.intent ??= ctx.intent === "cancel" ? "cancel" : "lookup";
  ctx.lookupCode = code;
  const wa = s.tc.channel === "whatsapp" && s.tc.conv.externalId;
  if (!phone && !wa) {
    ctx.flow = "lookup_phone";
    say(s, t.askLookupPhone);
    s.replies = [];
    return;
  }
  const r = await runTool(
    s,
    "get_booking",
    { booking_code: code, phone: phone ?? undefined },
    false,
  );
  if (!r.data.found) {
    if (r.data.error === "too_many_attempts") {
      say(s, t.tooManyLookups);
      s.replies = [reply(t.qr.human, "/human")];
      return;
    }
    ctx.flow = "lookup_code";
    say(s, `${t.bookingNotFound} ${t.askBookingCode}`);
    s.replies = [reply(t.qr.human, "/human")];
    return;
  }
  delete ctx.lookupCode;
  delete ctx.flow;
  if (ctx.intent === "cancel") return quoteCancel(s, ctx.lastBookingId!);
  say(s, t.bookingFound);
  for (const c of r.cards ?? []) card(s, c);
  s.replies = [
    reply(t.qr.cancelMyBooking, "/cancel"),
    reply(t.qr.resend, "/resend"),
    reply(t.qr.book, "/book"),
  ];
}

export async function quoteCancel(s: TurnState, bookingId: string) {
  const t = s.t;
  s.intent = "cancel";
  const r = await runTool(s, "quote_cancellation", { booking: bookingId }, false);
  if (r.data.error) return startLookupFresh(s);
  if (!r.data.allowed) {
    const quote = (r.cards?.[0] as { quote: CancellationQuote }).quote;
    say(s, fmt(t.cancelNotAllowed, { reason: cancelMessage(quote) }).trim());
    for (const c of r.cards ?? []) card(s, c);
    s.replies = menuReplies(t);
    return;
  }
  s.tc.ctx.flow = "cancel_confirm";
  say(s, fmt(t.cancelQuote, { amount: r.data.refund as string, policy: "" }).replace(/\s+/g, " "));
  for (const c of r.cards ?? []) card(s, c);
  s.replies =
    s.tc.channel === "web"
      ? []
      : [reply(t.qr.yesCancel, "/confirm-cancel"), reply(t.qr.keep, "/keep")];
}

async function startLookupFresh(s: TurnState) {
  s.tc.ctx.flow = "lookup_code";
  say(s, s.t.askBookingCode);
  s.replies = [];
}

export async function executeCancel(s: TurnState, ref: string | undefined) {
  const { ctx } = s.tc;
  const t = s.t;
  s.intent = "cancel";
  const bookingId =
    ref ??
    (ctx.awaitingConfirm?.action === "cancel" ? ctx.awaitingConfirm.bookingId : ctx.lastBookingId);
  delete ctx.awaitingConfirm;
  delete ctx.flow;
  const b = await ownedBooking(s.tc, bookingId);
  if (!b) return startLookup(s, "cancel");
  const check = await reviewRefund(b);
  s.toolCalls.push({
    name: "refund_rules",
    args: { booking: b.code },
    ok: true,
    ms: 0,
    result: check,
  });
  if (check.decision === "flag") {
    say(s, t.refundReview);
    await handoff(
      s,
      "refund_dispute",
      `Refund needs review (${b.code}): ${check.reasons.join(", ")}`,
    );
    return;
  }
  try {
    const r = await cancelBooking({
      bookingId: b.id,
      initiatedBy: "customer",
      reason: `Cancelled via ${s.tc.channel === "whatsapp" ? "WhatsApp" : "web chat"}`,
    });
    s.toolCalls.push({ name: "cancel_booking", args: { booking: b.code }, ok: true, ms: 0 });
    const v = await getBookingView(b.id);
    say(s, fmt(t.cancelled, { code: b.code, amount: rupees(r.refundPaise) }));
    if (v) card(s, bookingCard(v));
  } catch (e) {
    if (!isBookingError(e)) throw e;
    const quote = await quoteBookingCancellation(b.id).catch(() => null);
    say(s, fmt(t.cancelNotAllowed, { reason: quote ? cancelMessage(quote) : "" }).trim());
  }
  delete ctx.intent;
  s.replies = menuReplies(t);
}

async function reviewRefund(b: typeof schema.bookings.$inferSelect) {
  const quote = await quoteBookingCancellation(b.id);
  const [{ n }] = b.contactPhone
    ? await db
        .select({ n: count() })
        .from(schema.bookings)
        .where(
          and(
            eq(schema.bookings.contactPhone, b.contactPhone),
            inArray(schema.bookings.status, ["cancelled", "refunded"]),
            gt(schema.bookings.cancelledAt, new Date(Date.now() - 30 * 86400_000)),
          ),
        )
    : [{ n: 0 }];
  return assessRefund({ quote, recentCancellations: n, checkedIn: b.status === "checked_in" });
}

/* ---------- Hand-off ---------- */

export async function handoff(
  s: TurnState,
  kind: "user_request" | "refund_dispute" | "unsure" | "payment_failed",
  reason: string,
) {
  s.intent = "handoff";
  const r = await runTool(s, "request_human_handoff", { reason, kind });
  say(s, String(r.data.message ?? s.t.handoffWaiting));
  s.replies = [];
}

/* ---------- Commands (quick replies, card actions, WhatsApp buttons) ---------- */

const UUID = /^[0-9a-f-]{36}$/i;
const CATS = new Set<SeatCategory>(["classic", "prime", "recliner", "wheelchair", "companion"]);

export async function action(
  s: TurnState,
  type: string,
  p: Record<string, unknown>,
): Promise<boolean> {
  const { ctx } = s.tc;
  const str = (k: string) => (typeof p[k] === "string" ? (p[k] as string) : undefined);
  switch (type) {
    case "book":
      return advanceBooking(s).then(() => true);
    case "select_film": {
      const f = await getFilm(str("filmId") ?? str("slug") ?? "");
      if (!f) return false;
      if (ctx.filmId !== f.id) delete ctx.showId;
      ctx.filmId = f.id;
      await advanceBooking(s);
      return true;
    }
    case "select_cinema": {
      const c = await getCinema(str("cinemaId") ?? str("slug") ?? "");
      if (!c) return false;
      Object.assign(ctx, { cinemaId: c.id, cityId: c.cityId });
      delete ctx.showId;
      await advanceBooking(s);
      return true;
    }
    case "select_city": {
      const slug = parseCity(str("city") ?? "") ?? str("city");
      const c = (await listCities()).find((x) => x.slug === slug);
      if (!c) return false;
      if (ctx.cityId !== c.id) delete ctx.cinemaId;
      ctx.cityId = c.id;
      await advanceBooking(s);
      return true;
    }
    case "select_date": {
      const d = str("date");
      if (!d || !/^\d{4}-\d{2}-\d{2}$/.test(d)) return false;
      ctx.date = d;
      delete ctx.showId;
      await advanceBooking(s);
      return true;
    }
    case "select_show": {
      const id = str("showId");
      if (!id || !UUID.test(id) || !(await getShow(id))) return false;
      if (ctx.showId !== id)
        Object.assign(ctx, { showId: id, heldSeatIds: [], suggestedSeatIds: [] });
      const show = await getShow(id);
      ctx.filmId = show!.film.id;
      await advanceBooking(s);
      return true;
    }
    case "set_count": {
      const n = Number(p.count);
      if (!Number.isInteger(n) || n < 1 || n > 10) return false;
      ctx.count = n;
      ctx.heldSeatIds = [];
      await advanceBooking(s);
      return true;
    }
    case "set_category": {
      const c = str("category") as SeatCategory | undefined;
      if (!c || !CATS.has(c)) return false;
      ctx.category = c;
      ctx.heldSeatIds = [];
      await advanceBooking(s);
      return true;
    }
    case "hold_seats": {
      const showId = str("showId") ?? ctx.showId;
      const ids = Array.isArray(p.seatIds)
        ? (p.seatIds as unknown[]).filter((x): x is string => typeof x === "string").slice(0, 10)
        : [];
      if (!showId || !UUID.test(showId) || !ids.length) return false;
      ctx.showId = showId;
      await holdAndContinue(s, showId, ids);
      return true;
    }
    case "hold_suggested": {
      if (!ctx.showId || !ctx.suggestedSeatIds?.length) return advanceBooking(s).then(() => true);
      await holdAndContinue(s, ctx.showId, ctx.suggestedSeatIds);
      return true;
    }
    case "change_seats":
      ctx.heldSeatIds = [];
      delete ctx.category;
      await advanceBooking(s);
      return true;
    case "confirm_payment":
      if (ctx.awaitingConfirm?.action !== "pay" && ctx.flow !== "confirm_pay")
        return advanceBooking(s).then(() => true);
      await executePayment(s);
      return true;
    case "payment_result": {
      const r = await paymentResult(s, str("bookingId") ?? "", str("status") ?? "");
      if (r === "failed") s.tc.conv.paymentFailures += 1;
      if (r === "failed" && s.tc.conv.paymentFailures >= 2) {
        s.text.length = 0;
        say(s, s.t.paymentFailedTwice);
        await handoff(s, "payment_failed", "Payment failed twice");
      }
      return true;
    }
    case "check_payment":
      await paymentResult(s, ctx.pendingBookingId ?? ctx.lastBookingId ?? "", "");
      return true;
    case "decline": {
      const of =
        str("of") ??
        ctx.awaitingConfirm?.action ??
        (ctx.flow === "cancel_confirm" ? "cancel" : "pay");
      delete ctx.awaitingConfirm;
      if (ctx.flow === "cancel_confirm" || ctx.flow === "confirm_pay") delete ctx.flow;
      say(s, of === "cancel" ? s.t.keptBooking : s.t.notPaying);
      s.replies =
        of === "cancel"
          ? menuReplies(s.t)
          : [reply(s.t.qr.changeSeats, "/seats"), reply(s.t.qr.startOver, "/restart")];
      return true;
    }
    case "quote_cancel": {
      const id = str("bookingId") ?? ctx.lastBookingId;
      if (!id) return startLookup(s, "cancel").then(() => true);
      ctx.intent = "cancel";
      if (!(await ownedBooking(s.tc, id))) return startLookup(s, "cancel").then(() => true);
      await quoteCancel(s, id);
      return true;
    }
    case "confirm_cancel": {
      const id =
        str("bookingId") ??
        (ctx.awaitingConfirm?.action === "cancel" ? ctx.awaitingConfirm.bookingId : undefined);
      if (!id || (ctx.awaitingConfirm?.action !== "cancel" && ctx.flow !== "cancel_confirm"))
        return startLookup(s, "cancel").then(() => true);
      await executeCancel(s, id);
      return true;
    }
    case "lookup":
      return startLookup(s, "lookup").then(() => true);
    case "cancel":
      return startLookup(s, "cancel").then(() => true);
    case "resend": {
      s.intent = "lookup";
      const r = await runTool(s, "resend_ticket", { booking: ctx.lastBookingId }, false);
      if (r.data.error) return startLookup(s, "lookup").then(() => true);
      say(s, r.data.sent ? s.t.resent : s.t.resendFailed);
      for (const c of r.cards ?? []) card(s, c);
      s.replies = menuReplies(s.t);
      return true;
    }
    case "offers": {
      s.intent = "offers";
      const r = await runTool(s, "list_offers", {});
      say(s, (r.data.offers as unknown[]).length ? s.t.offersHere : s.t.unsure);
      s.replies = [reply(s.t.qr.book, "/book"), reply(s.t.qr.findBooking, "/lookup")];
      return true;
    }
    case "apply_offer": {
      s.intent = "offers";
      const r = await runTool(s, "apply_offer", { code: str("code") ?? "" }, false);
      if (r.data.ok === false)
        say(s, fmt(s.t.offerFailed, { reason: String(r.data.error ?? "") }).trim());
      else if (r.data.total) {
        say(
          s,
          fmt(s.t.offerApplied, {
            code: String(str("code")).toUpperCase(),
            total: r.data.total as string,
          }),
        );
        if (ctx.flow === "confirm_pay" || ctx.awaitingConfirm?.action === "pay")
          return orderStep(s).then(() => true);
      } else {
        say(s, fmt(s.t.offerSaved, { code: String(str("code")).toUpperCase() }));
        await advanceBooking(s);
      }
      return true;
    }
    case "add_food": {
      s.intent = "food";
      const r = await runTool(
        s,
        "add_food",
        { item: str("item") ?? "combo", qty: Number(p.qty ?? 1) },
        false,
      );
      if (r.data.ok && r.data.total) {
        say(s, fmt(s.t.foodAdded, { item: r.data.item as string, total: r.data.total as string }));
        return orderStep(s).then(() => true);
      }
      return false;
    }
    case "request_handoff":
      await handoff(s, "user_request", str("reason") ?? "Customer asked for a person");
      return true;
    case "page":
      return pageAction(s);
    case "otp_resend":
      if (!ctx.otpPhone) return false;
      await sendOtp(s, ctx.otpPhone);
      return true;
    case "otp_change":
      delete ctx.otpPhone;
      if (ctx.contact) ctx.contact = { ...ctx.contact, phone: null };
      ctx.flow = "contact";
      say(s, s.t.askContact);
      s.replies = [];
      return true;
    case "otp_submit":
      if (await submitOtp(s, String(p.code ?? ""))) await executePayment(s);
      return true;
    case "help_choose":
      return import("./choose").then((m) => m.helpChoose(s, "")).then(() => true);
    case "plan_evening":
      return import("./choose").then((m) => m.planEveningGuided(s)).then(() => true);
    case "personal_offers": {
      s.intent = "offers";
      if (p.consent === true) ctx.personalOffersConsent = true;
      const r = await runTool(s, "personal_offers", {});
      if (r.data.needs_consent) {
        say(s, s.t.personalAsk);
        s.replies = [reply(s.t.qr.yesSuggest, "/personal yes"), reply(s.t.qr.noThanks, "/offers")];
        return true;
      }
      say(s, r.data.personal ? s.t.personalHere : s.t.personalNone);
      s.replies = [reply(s.t.qr.book, "/book")];
      return true;
    }
    case "change":
      return changePart(s, str("part") ?? "");
    case "restart":
      return startOver(s).then(() => true);
    default:
      return false;
  }
}

function askCount(s: TurnState) {
  s.tc.ctx.flow = "count";
  say(s, s.t.askCount);
  s.replies = [1, 2, 3, 4, 5, 6].map((n) =>
    reply(n === 1 ? s.t.qr.ticket : fmt(s.t.qr.tickets, { n }), `/count ${n}`),
  );
}

/** Reopens one part of the ticket and asks for it again; everything else the guest chose stays. */
async function changePart(s: TurnState, part: string) {
  const { ctx } = s.tc;
  if (part === "seats") return action(s, "change_seats", {});
  if (!["film", "place", "date", "time", "count"].includes(part)) return false;
  if (ctx.showId && ctx.heldSeatIds?.length)
    await callTool("release_seats", { show_id: ctx.showId }, s.tc);
  delete ctx.awaitingConfirm;
  delete ctx.suggestedSeatIds;
  ctx.heldSeatIds = [];
  if (part === "count") {
    delete ctx.count;
    askCount(s);
    return true;
  } else {
    if (ctx.showId) {
      const show = await getShow(ctx.showId);
      if (show && part !== "film") ctx.filmId = show.film.id;
      if (show && part !== "date") ctx.date = istDateKey(show.show.startsAt);
      if (show && part !== "place") ctx.cityId ??= show.cinema.cityId;
    }
    delete ctx.showId;
    delete ctx.fromMinute;
    delete ctx.toMinute;
    if (part === "film") delete ctx.filmId;
    if (part === "place") {
      delete ctx.cityId;
      delete ctx.cinemaId;
    }
  }
  if (part === "date") {
    delete ctx.date;
    ctx.flow = "date";
    say(s, s.t.askDate);
    s.replies = dateReplies(s.t);
    return true;
  }
  await advanceBooking(s);
  return true;
}

/** "/date 2026-12-20" style commands sent by quick replies and WhatsApp buttons. */
export function parseCommand(
  text: string,
): { type: string; payload: Record<string, unknown> } | null {
  const m = text.trim().match(/^\/([a-z-]+)(?:\s+(.+))?$/);
  if (!m) return null;
  const arg = m[2]?.trim();
  const map: Record<string, () => { type: string; payload: Record<string, unknown> }> = {
    book: () => ({ type: "book", payload: {} }),
    city: () => ({ type: "select_city", payload: { city: arg } }),
    date: () => ({ type: "select_date", payload: { date: arg } }),
    film: () => ({ type: "select_film", payload: { filmId: arg } }),
    show: () => ({ type: "select_show", payload: { showId: arg } }),
    count: () => ({ type: "set_count", payload: { count: Number(arg) } }),
    cat: () => ({ type: "set_category", payload: { category: arg } }),
    hold: () => ({ type: "hold_suggested", payload: {} }),
    seats: () => ({ type: "change_seats", payload: {} }),
    pay: () => ({ type: "confirm_payment", payload: {} }),
    paid: () => ({ type: "check_payment", payload: {} }),
    "not-now": () => ({ type: "decline", payload: { of: "pay" } }),
    keep: () => ({ type: "decline", payload: { of: "cancel" } }),
    "confirm-cancel": () => ({ type: "confirm_cancel", payload: {} }),
    food: () => ({ type: "add_food", payload: { item: arg ?? "combo" } }),
    offer: () => ({ type: "apply_offer", payload: { code: arg } }),
    offers: () => ({ type: "offers", payload: {} }),
    lookup: () => ({ type: "lookup", payload: {} }),
    cancel: () => ({ type: "cancel", payload: {} }),
    resend: () => ({ type: "resend", payload: {} }),
    human: () => ({ type: "request_handoff", payload: { reason: "Customer asked for a person" } }),
    page: () => ({ type: "page", payload: {} }),
    choose: () => ({ type: "help_choose", payload: {} }),
    plan: () => ({ type: "plan_evening", payload: {} }),
    otp: () => ({ type: arg === "change" ? "otp_change" : "otp_resend", payload: {} }),
    personal: () => ({ type: "personal_offers", payload: { consent: arg === "yes" } }),
    change: () => ({ type: "change", payload: { part: arg } }),
    restart: () => ({ type: "restart", payload: {} }),
  };
  return map[m[1]]?.() ?? null;
}

async function pageAction(s: TurnState) {
  const { ctx } = s.tc;
  const p = s.page;
  if (p?.showId && UUID.test(p.showId) && (await getShow(p.showId)))
    return action(s, "select_show", { showId: p.showId });
  const f = p?.filmId ?? p?.filmSlug;
  if (f && (await getFilm(f))) return action(s, "select_film", { filmId: f });
  const c = p?.cinemaId ?? p?.cinemaSlug;
  if (c && (await getCinema(c))) return action(s, "select_cinema", { cinemaId: c });
  delete ctx.page;
  await advanceBooking(s);
  return true;
}

export async function startOver(s: TurnState) {
  const { ctx } = s.tc;
  if (ctx.showId) await callTool("release_seats", { show_id: ctx.showId }, s.tc);
  const keep = {
    turn: ctx.turn,
    verifiedBookingIds: ctx.verifiedBookingIds,
    lastBookingId: ctx.lastBookingId,
    contact: ctx.contact,
    greeted: ctx.greeted,
  };
  for (const k of Object.keys(ctx)) delete (ctx as unknown as Record<string, unknown>)[k];
  Object.assign(ctx, keep);
  s.intent = "restart";
  say(s, s.t.startOver);
  s.replies = menuReplies(s.t);
}

/* ---------- Free text without the model ---------- */

export { looksLikeInjection };

const LOOKUP_WORDS_RE =
  /find my booking|my booking|my ticket|booking id|booking status|look ?up|meri booking|mera ticket|mari booking|maru ticket|મારી બુકિંગ|મારી ટિકિટ|मेरी बुकिंग|मेरा टिकट|ticket (status|bhejo|moklo)|resend/i;
const OFFER_WORDS_RE = /offer|discount|promo|coupon|deal|ઑફર|ઓફર|छूट|ऑफर|ऑफ़र/i;
const CINEMA_WORDS_RE =
  /\b(cinemas?|theatres?|theaters?|address|location|directions?|kahan hai|kya che|kya chhe|kyan che)\b|સિનેમા|થિયેટર|सिनेमा|थिएटर/i;
const BOOK_WORDS_RE =
  /\b(book|booking|tickets?|tikit|show|shows|showtimes?|movies?|films?|seats?|watch|dekh\w*|jov\w*|chal raha|chale che|playing|tonight|near me|recliners?|cheapest)\b|ટિકિટ|શો|ફિલ્મ|સીટ|જોવ|टिकट|शो|फ़िल्म|फिल्म|सीट|देख/i;
const RESEND_WORDS = /resend|send (it|ticket) again|dobara bhej|fari mokl|ફરી મોકલ|दोबारा भेज/i;
const said = (re: RegExp, field: Parameters<typeof saysAny>[1]) => (text: string) =>
  re.test(text) || saysAny(text, field);
const LOOKUP_WORDS = said(LOOKUP_WORDS_RE, "lookup");
const OFFER_WORDS = said(OFFER_WORDS_RE, "offers");
const CINEMA_WORDS = said(CINEMA_WORDS_RE, "cinemas");
const BOOK_WORDS = said(BOOK_WORDS_RE, "book");

/** The guided flow's reading of free text: slots via parse.ts, then the next step. */
/** A FAQ question sent word for word (e.g. from /help) gets its vetted answer. */
export async function exactFaq(s: TurnState, text: string) {
  const norm = (v: string) =>
    v
      .toLowerCase()
      .replace(/[\s?.!।]+/g, " ")
      .trim();
  const asked = (await listFaqs()).find((f) =>
    Object.values(f.question).some((q) => norm(q) === norm(text)),
  );
  if (!asked) return false;
  s.intent = "faq";
  say(s, asked.answer[localeOf(s.tc.language)] ?? asked.answer.en);
  s.replies = menuReplies(s.t);
  return true;
}

/** Complaints, complaint tracking and privacy choices: routed before hand-off and booking talk. */
export async function careTurn(s: TurnState, text: string) {
  const care = careIntent(text, (s.tc.ctx as { care?: "complaint" }).care);
  if (!care) return false;
  s.intent = care.tool;
  const r = await runTool(s, care.tool, care.args);
  say(s, String(r.data.message ?? s.t.didntGet));
  s.replies = menuReplies(s.t);
  return true;
}

/** Steps waiting for a short, exact reply; a question there still gets answered by the FAQ. */
const ANSWERING = new Set(["contact", "lookup_code", "lookup_phone", "count", "otp"]);

export async function guided(s: TurnState, text: string): Promise<void> {
  const { ctx } = s.tc;
  const t = s.t;
  const code = parseBookingCode(text);
  const phone = parsePhone(text);
  const email = parseEmail(text);

  if ((ctx.flow === "contact" || (ctx.showId && !code)) && (phone || email)) {
    ctx.contact = {
      ...ctx.contact,
      phone: phone ?? ctx.contact?.phone ?? null,
      email: email ?? ctx.contact?.email ?? null,
    };
    s.intent = "book";
    return orderStep(s);
  }
  if (ctx.flow === "contact" && /\d{5,}/.test(text)) {
    say(s, t.badPhone);
    s.replies = [];
    return;
  }
  if (code) {
    ctx.intent = wantsCancellation(text)
      ? "cancel"
      : ctx.flow === "lookup_code" && ctx.intent === "cancel"
        ? "cancel"
        : "lookup";
    return lookup(s, code, phone);
  }
  if (
    (ctx.flow === "lookup_phone" && ctx.lookupCode) ||
    (ctx.flow === "lookup_code" && ctx.lookupCode && phone)
  ) {
    if (phone || email) return lookup(s, ctx.lookupCode!, phone ?? email);
    say(s, t.badPhone);
    s.replies = [];
    return;
  }
  if (ctx.flow === "cancel_confirm" && isAffirmative(text)) return executeCancel(s, undefined);
  if (ctx.flow === "confirm_pay" && isAffirmative(text)) return executePayment(s);
  if ((ctx.flow === "cancel_confirm" || ctx.flow === "confirm_pay") && isNegative(text)) {
    await action(s, "decline", {});
    return;
  }

  if (await exactFaq(s, text)) return;
  if (!(ctx.flow && ANSWERING.has(ctx.flow)) && (await answer(s, text))) return;

  if (wantsCancellation(text)) return startLookup(s, "cancel");
  if (RESEND_WORDS.test(text) && ctx.lastBookingId) {
    await action(s, "resend", {});
    return;
  }
  if (LOOKUP_WORDS(text)) return startLookup(s, "lookup");

  const citySlug = parseCity(text);
  const date = parseDate(text);
  const time = parseTime(text);
  let count = parseCount(text);
  if (!count && ctx.flow === "count") {
    const n = numberWord(text) ?? Number(normaliseDigits(text).replace(/[^\d]/g, "") || NaN);
    if (n >= 1 && n <= 10) count = n;
  }
  const category = parseCategory(text);
  const format = parseFormat(text);
  const films = await filmsInText(text);
  const cheapest =
    /cheapest|sasta|sasti|sauthi sasto|saste|सस्ता|સસ્તો|સૌથી સસ્તુ/i.test(text) ||
    saysAny(text, "cheapest");
  const slots = !!(
    citySlug ||
    date ||
    time ||
    count ||
    category ||
    format ||
    films.length ||
    cheapest
  );

  if (OFFER_WORDS(text) && !cheapest && !films.length && !citySlug && !count && !category) {
    await action(s, "offers", {});
    return;
  }
  const cityOnly =
    !!citySlug && !(date || time || count || category || format || films.length || cheapest);
  if (CINEMA_WORDS(text) && (!slots || (cityOnly && !BOOK_WORDS(text)))) {
    s.intent = "cinemas";
    const r = await runTool(s, "list_cinemas", citySlug ? { city: citySlug } : {});
    say(s, (r.data.cinemas as unknown[]).length ? t.cinemasHere : t.unsure);
    s.replies = menuReplies(t);
    return;
  }
  const question = isQuestion(text);
  if (!slots && (!BOOK_WORDS(text) || question)) {
    const faq = await runTool(s, "get_faq", { topic: text.slice(0, 120) }, false);
    if (faq.data.found) {
      s.intent = "faq";
      say(s, faq.data.answer as string);
      s.replies = menuReplies(t);
      return;
    }
    if (question) {
      s.failed = true;
      s.intent = "unknown";
      say(s, answerMessages(s.tc.lang).dontKnow);
      s.replies = menuReplies(t);
      return;
    }
    if (ctx.flow === "film" || ctx.flow === "city") {
      say(s, ctx.flow === "city" ? t.pickCity : t.askFilm);
      s.failed = true;
      return;
    }
    s.failed = true;
    s.intent = "unknown";
    if (!s.text.length) say(s, t.didntGet);
    s.replies = menuReplies(t);
    return;
  }

  if (citySlug) {
    const c = (await listCities()).find((x) => x.slug === citySlug);
    if (c && ctx.cityId !== c.id) {
      ctx.cityId = c.id;
      delete ctx.cinemaId;
      delete ctx.showId;
    }
  }
  if (films.length === 1 && ctx.filmId !== films[0].id) {
    ctx.filmId = films[0].id;
    delete ctx.showId;
  }
  if (date && ctx.date !== date.dateKey) {
    ctx.date = date.dateKey;
    delete ctx.showId;
  }
  if (time) {
    ctx.fromMinute = time.fromMinute;
    ctx.toMinute = time.toMinute;
    if (!date && time.label === "night" && !ctx.date) ctx.date = istDateKey();
  }
  if (cheapest) ctx.sort = "price";
  if (count) ctx.count = count;
  if (category) ctx.category = category;
  if (count || category) ctx.heldSeatIds = [];
  s.intent = films.length || citySlug || date || time ? "showtimes" : "book";

  if (films.length > 1 && !ctx.filmId) {
    s.intent = "showtimes";
    card(s, { kind: "films", films: await withTimes(films.slice(0, 6), ctx) });
    say(s, t.askFilm);
    return;
  }
  return advanceBooking(s);
}

export async function pageGreeting(s: TurnState) {
  const p = s.page;
  if (!p) return null;
  if (p.showId) return { text: s.t.pageShow, reply: reply(s.t.qr.seatsForThisShow, "/page") };
  if (p.filmSlug || p.filmId) {
    const f = await getFilm(p.filmId ?? p.filmSlug!);
    if (f)
      return { text: fmt(s.t.pageFilm, { film: f.title }), reply: reply(s.t.qr.book, "/page") };
  }
  if (p.cinemaSlug || p.cinemaId) {
    const c = await getCinema(p.cinemaId ?? p.cinemaSlug!);
    if (c)
      return { text: fmt(s.t.pageCinema, { cinema: c.name }), reply: reply(s.t.qr.book, "/page") };
  }
  return null;
}
