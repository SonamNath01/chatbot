import { formatINR as inr } from "@/lib/money";
import { fmtIST } from "@/lib/time";
import type { ChatCard, ChatStreamEvent, Language, Locale, QuickReply } from "@/lib/types";

export const LIMITS = {
  body: 1024,
  text: 4096,
  header: 60,
  footer: 60,
  rows: 10,
  rowTitle: 24,
  rowDescription: 72,
  rowId: 200,
  sectionTitle: 24,
  listButton: 20,
  buttons: 3,
  buttonTitle: 20,
  buttonId: 256,
  ctaText: 20,
  caption: 1024,
} as const;

export interface ListRow {
  id: string;
  title: string;
  description?: string;
}

export type WAInteractive =
  | {
      type: "list";
      header?: { type: "text"; text: string };
      body: { text: string };
      footer?: { text: string };
      action: { button: string; sections: { title?: string; rows: ListRow[] }[] };
    }
  | {
      type: "button";
      header?: { type: "text"; text: string };
      body: { text: string };
      footer?: { text: string };
      action: { buttons: { type: "reply"; reply: { id: string; title: string } }[] };
    }
  | {
      type: "cta_url";
      header?: { type: "text"; text: string };
      body: { text: string };
      footer?: { text: string };
      action: { name: "cta_url"; parameters: { display_text: string; url: string } };
    };

export type TemplateComponent =
  | {
      type: "header";
      parameters: ({ type: "image"; image: { link: string } } | { type: "text"; text: string })[];
    }
  | { type: "body"; parameters: { type: "text"; text: string }[] }
  | {
      type: "button";
      sub_type: "url";
      index: string;
      parameters: { type: "text"; text: string }[];
    };

export type WAMessage =
  | { type: "text"; text: { body: string; preview_url?: boolean } }
  | { type: "interactive"; interactive: WAInteractive }
  | { type: "image"; image: { link: string; caption?: string } }
  | { type: "document"; document: { link: string; filename?: string; caption?: string } }
  | {
      type: "template";
      template: { name: string; language: { code: string }; components?: TemplateComponent[] };
    };

export type WABody = WAMessage & {
  messaging_product: "whatsapp";
  recipient_type: "individual";
  to: string;
};

export const envelope = (to: string, m: WAMessage): WABody =>
  ({ messaging_product: "whatsapp", recipient_type: "individual", to, ...m }) as WABody;

/** "₹565.40", never "₹565.4". */
const money = (p: number) => inr(p).replace(/\.(\d)$/, ".$10");

const segmenter = new Intl.Segmenter("und", { granularity: "grapheme" });

/** Cuts to `max` UTF-16 units without splitting a grapheme (Gujarati/Devanagari conjuncts stay whole). */
export function clip(s: string, max: number) {
  const t = s.trim();
  if (t.length <= max) return t;
  let out = "";
  for (const { segment } of segmenter.segment(t)) {
    if (out.length + segment.length > max - 1) break;
    out += segment;
  }
  return out.trimEnd() + "…";
}

/** Splits long text at paragraph or line breaks so each part fits `max`. */
export function splitText(s: string, max: number = LIMITS.text) {
  const parts: string[] = [];
  let rest = s.trim();
  while (rest.length > max) {
    const window = rest.slice(0, max);
    const cut = Math.max(
      window.lastIndexOf("\n\n"),
      window.lastIndexOf("\n"),
      window.lastIndexOf(" "),
    );
    const at = cut > max / 2 ? cut : max;
    parts.push(rest.slice(0, at).trim());
    rest = rest.slice(at).trim();
  }
  if (rest) parts.push(rest);
  return parts;
}

/* ---------- Reply ids: interactive replies map back to runTurn input ---------- */

export interface TurnAction {
  type: string;
  payload?: Record<string, unknown>;
}

export function encodeAction(a: TurnAction, max: number = LIMITS.rowId) {
  const id = `a:${a.type}:${JSON.stringify(a.payload ?? {})}`;
  return id.length <= max ? id : null;
}

export const encodeText = (value: string, max: number = LIMITS.rowId) => `t:${value}`.slice(0, max);

export function decodeReplyId(id: string, title: string): { message: string; action?: TurnAction } {
  if (id.startsWith("t:")) return { message: id.slice(2) || title };
  const m = id.match(/^a:([a-z_]{1,32}):(\{[\s\S]*\})$/);
  if (m) {
    try {
      const payload = JSON.parse(m[2]) as unknown;
      if (payload && typeof payload === "object" && !Array.isArray(payload))
        return {
          message: title,
          action: { type: m[1], payload: payload as Record<string, unknown> },
        };
    } catch {}
  }
  return { message: title };
}

/* ---------- Copy ---------- */

const COPY = {
  en: {
    films: "Films",
    pickFilm: "Pick a film",
    cinemas: "Cinemas",
    pickCinema: "Pick a cinema",
    pickShow: "Pick a show",
    options: "Options",
    offers: "Offers",
    useOffer: "Tap an offer to apply it.",
    takeSeats: "Take these seats",
    seatMap: "Open seat map",
    bestFor: "Best available for {n}",
    mapBody: "Prefer to choose yourself? Open the full seat map.",
    pay: "Pay {amount}",
    payBody: "Pay {amount} securely. Your seats are held while you pay.",
    ticket: "Open e-ticket",
    ticketBody: "Show this QR at the door. Lights down soon.",
    yes: "Yes, go ahead",
    no: "No",
    cancelBooking: "Cancel booking",
    keep: "Keep booking",
    yesCancel: "Yes, cancel",
    housefull: "Housefull",
    full: "full",
    from: "from",
    seats: "Seats",
    total: "Total",
    code: "Booking ID",
    screen: "Screen",
    refund: "Refund",
    fee: "Fee",
    noRefund: "This booking can't be cancelled now.",
    choose: "More options",
    status: "Status",
    confirmPay: "Shall I go ahead with the payment?",
    confirmCancel: "Cancel this booking?",
    paid: "Payment received. Here is your e-ticket.",
    voiceFailed: "I couldn't catch that voice note. Could you type it instead?",
    failed: "That didn't go through on our side. Please try again in a moment.",
    unsupported: "I can read text, taps and voice notes. Tell me what you'd like to watch.",
  },
  hi: {
    films: "फ़िल्में",
    pickFilm: "फ़िल्म चुनें",
    cinemas: "सिनेमा",
    pickCinema: "सिनेमा चुनें",
    pickShow: "शो चुनें",
    options: "विकल्प",
    offers: "ऑफ़र",
    useOffer: "ऑफ़र लगाने के लिए टैप करें।",
    takeSeats: "यही सीटें लें",
    seatMap: "सीट मैप खोलें",
    bestFor: "{n} के लिए सबसे अच्छी सीटें",
    mapBody: "ख़ुद चुनना है? पूरा सीट मैप खोलें।",
    pay: "{amount} भरें",
    payBody: "{amount} सुरक्षित रूप से भरें। भुगतान तक आपकी सीटें रुकी हैं।",
    ticket: "ई-टिकट खोलें",
    ticketBody: "गेट पर यह QR दिखाएँ। शो जल्द शुरू होगा।",
    yes: "हाँ, आगे बढ़ें",
    no: "नहीं",
    cancelBooking: "बुकिंग रद्द करें",
    keep: "बुकिंग रखें",
    yesCancel: "हाँ, रद्द करें",
    housefull: "हाउसफ़ुल",
    full: "भरा",
    from: "से",
    seats: "सीटें",
    total: "कुल",
    code: "बुकिंग ID",
    screen: "स्क्रीन",
    refund: "रिफ़ंड",
    fee: "शुल्क",
    noRefund: "यह बुकिंग अब रद्द नहीं हो सकती।",
    choose: "और विकल्प",
    status: "स्थिति",
    confirmPay: "क्या भुगतान शुरू करूँ?",
    confirmCancel: "यह बुकिंग रद्द करें?",
    paid: "भुगतान मिल गया। यह रहा आपका ई-टिकट।",
    voiceFailed: "वॉइस नोट ठीक से सुनाई नहीं दिया। क्या आप लिखकर भेज सकते हैं?",
    failed: "हमारी तरफ़ से कुछ गड़बड़ हुई। कृपया थोड़ी देर में फिर कोशिश करें।",
    unsupported: "मैं टेक्स्ट, बटन और वॉइस नोट समझता हूँ। बताइए, कौन-सी फ़िल्म देखनी है?",
  },
  gu: {
    films: "ફિલ્મો",
    pickFilm: "ફિલ્મ પસંદ કરો",
    cinemas: "સિનેમા",
    pickCinema: "સિનેમા પસંદ કરો",
    pickShow: "શો પસંદ કરો",
    options: "વિકલ્પો",
    offers: "ઓફર",
    useOffer: "ઓફર લગાવવા ટેપ કરો.",
    takeSeats: "આ સીટો લો",
    seatMap: "સીટ મેપ ખોલો",
    bestFor: "{n} માટે શ્રેષ્ઠ સીટો",
    mapBody: "જાતે પસંદ કરવી છે? આખો સીટ મેપ ખોલો.",
    pay: "{amount} ચૂકવો",
    payBody: "{amount} સુરક્ષિત રીતે ચૂકવો. ચુકવણી સુધી સીટો રાખેલી છે.",
    ticket: "ઈ-ટિકિટ ખોલો",
    ticketBody: "દરવાજે આ QR બતાવો. શો જલ્દી શરૂ થશે.",
    yes: "હા, આગળ વધો",
    no: "ના",
    cancelBooking: "બુકિંગ રદ કરો",
    keep: "બુકિંગ રાખો",
    yesCancel: "હા, રદ કરો",
    housefull: "હાઉસફુલ",
    full: "ભરેલું",
    from: "થી",
    seats: "સીટો",
    total: "કુલ",
    code: "બુકિંગ ID",
    screen: "સ્ક્રીન",
    refund: "રિફંડ",
    fee: "ફી",
    noRefund: "આ બુકિંગ હવે રદ થઈ શકે નહીં.",
    choose: "વધુ વિકલ્પો",
    status: "સ્થિતિ",
    confirmPay: "ચુકવણી શરૂ કરું?",
    confirmCancel: "આ બુકિંગ રદ કરવું છે?",
    paid: "ચુકવણી મળી ગઈ. આ રહી તમારી ઈ-ટિકિટ.",
    voiceFailed: "વૉઇસ નોટ બરાબર સંભળાઈ નહીં. લખીને મોકલશો?",
    failed: "અમારી બાજુથી કંઈક ખોટું થયું. થોડી વારમાં ફરી પ્રયાસ કરો.",
    unsupported: "હું ટેક્સ્ટ, બટન અને વૉઇસ નોટ સમજું છું. કઈ ફિલ્મ જોવી છે?",
  },
} satisfies Record<Locale, Record<string, string>>;

export const localeFor = (l: Language): Locale => (l === "gu" ? "gu" : l === "hi" ? "hi" : "en");
export const copyFor = (l: Language) => COPY[localeFor(l)];
const fill = (s: string, v: Record<string, string | number>) =>
  s.replace(/\{(\w+)\}/g, (_, k) => String(v[k] ?? ""));

const DATE_LOCALE = { en: "en-IN", hi: "hi-IN", gu: "gu-IN" } as const;
export function when(iso: string, l: Language) {
  const day = new Intl.DateTimeFormat(DATE_LOCALE[localeFor(l)], {
    timeZone: "Asia/Kolkata",
    weekday: "short",
    day: "numeric",
    month: "short",
  }).format(new Date(iso));
  return `${day}, ${fmtIST(iso, "h:mm a")}`;
}

/* ---------- Builders (all enforce WhatsApp limits) ---------- */

export function list(o: {
  body: string;
  button: string;
  sections: { title?: string; rows: ListRow[] }[];
  header?: string;
  footer?: string;
}): WAMessage {
  let left: number = LIMITS.rows;
  const sections = o.sections
    .map((s) => {
      const rows = s.rows.slice(0, Math.max(0, left)).map((r) => ({
        id: r.id.slice(0, LIMITS.rowId),
        title: clip(r.title, LIMITS.rowTitle),
        ...(r.description ? { description: clip(r.description, LIMITS.rowDescription) } : {}),
      }));
      left -= rows.length;
      return { ...(s.title ? { title: clip(s.title, LIMITS.sectionTitle) } : {}), rows };
    })
    .filter((s) => s.rows.length);
  if (sections.length > 1) for (const s of sections) s.title ||= "·";
  else if (sections[0]) delete sections[0].title;
  return {
    type: "interactive",
    interactive: {
      type: "list",
      ...(o.header
        ? { header: { type: "text" as const, text: clip(o.header, LIMITS.header) } }
        : {}),
      body: { text: clip(o.body, LIMITS.body) },
      ...(o.footer ? { footer: { text: clip(o.footer, LIMITS.footer) } } : {}),
      action: { button: clip(o.button, LIMITS.listButton), sections },
    },
  };
}

export function buttons(o: {
  body: string;
  buttons: { id: string; title: string }[];
  header?: string;
  footer?: string;
}): WAMessage {
  return {
    type: "interactive",
    interactive: {
      type: "button",
      ...(o.header
        ? { header: { type: "text" as const, text: clip(o.header, LIMITS.header) } }
        : {}),
      body: { text: clip(o.body, LIMITS.body) },
      ...(o.footer ? { footer: { text: clip(o.footer, LIMITS.footer) } } : {}),
      action: {
        buttons: o.buttons.slice(0, LIMITS.buttons).map((b) => ({
          type: "reply" as const,
          reply: { id: b.id.slice(0, LIMITS.buttonId), title: clip(b.title, LIMITS.buttonTitle) },
        })),
      },
    },
  };
}

export function cta(o: {
  body: string;
  text: string;
  url: string;
  header?: string;
  footer?: string;
}): WAMessage {
  return {
    type: "interactive",
    interactive: {
      type: "cta_url",
      ...(o.header
        ? { header: { type: "text" as const, text: clip(o.header, LIMITS.header) } }
        : {}),
      body: { text: clip(o.body, LIMITS.body) },
      ...(o.footer ? { footer: { text: clip(o.footer, LIMITS.footer) } } : {}),
      action: {
        name: "cta_url",
        parameters: { display_text: clip(o.text, LIMITS.ctaText), url: o.url },
      },
    },
  };
}

export const text = (body: string): WAMessage[] =>
  splitText(body).map((b) => ({ type: "text", text: { body: b, preview_url: false } }));

/** Quick replies: ≤3 short labels become buttons, anything else a list. */
export function replies(body: string, rs: QuickReply[], l: Language): WAMessage {
  const t = copyFor(l);
  const items = rs.slice(0, LIMITS.rows);
  if (items.length <= LIMITS.buttons && items.every((r) => r.label.length <= LIMITS.buttonTitle))
    return buttons({
      body,
      buttons: items.map((r) => ({ id: encodeText(r.value, LIMITS.buttonId), title: r.label })),
    });
  return list({
    body,
    button: t.options,
    sections: [
      {
        rows: items.map((r) => ({
          id: encodeText(r.value),
          title: r.label,
          description: r.label.length > LIMITS.rowTitle ? r.label : undefined,
        })),
      },
    ],
  });
}

/* ---------- Cards → messages ---------- */

export interface MapOptions {
  language: Language;
  /** Absolute app URL, no trailing slash. */
  baseUrl: string;
  /** Signed links resolved server-side. */
  links?: {
    ticketImage?: (bookingId: string) => string;
    booking?: (bookingId: string, locale: Locale) => string;
  };
}

const action = (type: string, payload: Record<string, unknown>, max?: number) =>
  encodeAction({ type, payload }, max);

function seatLine(seats: string[]) {
  return seats.join(", ");
}

/** Returns messages for one card. `lead` is bot text that may become the first message's body. */
export function cardMessages(card: ChatCard, o: MapOptions, lead?: string): WAMessage[] {
  const t = copyFor(o.language);
  const l = o.language;
  const body = (fallback: string) => (lead && lead.length <= LIMITS.body ? lead : fallback);
  switch (card.kind) {
    case "films":
      if (!card.films.length) return [];
      return [
        list({
          body: body(t.pickFilm),
          button: t.films,
          sections: [
            {
              rows: card.films.map((f) => ({
                id: action("select_film", { filmId: f.id }) ?? encodeText(f.title),
                title: f.title,
                description: [f.certificate, `${f.runtimeMin} min`, f.languages.join(" / ")]
                  .filter(Boolean)
                  .join(" · "),
              })),
            },
          ],
        }),
      ];
    case "cinemas":
      if (!card.cinemas.length) return [];
      return [
        list({
          body: body(t.pickCinema),
          button: t.cinemas,
          sections: [
            {
              rows: card.cinemas.map((c) => ({
                id: action("select_cinema", { cinemaId: c.id }) ?? encodeText(c.name),
                title: c.name,
                description: [c.city, c.address].filter(Boolean).join(" · "),
              })),
            },
          ],
        }),
      ];
    case "showtimes": {
      const sections = card.groups
        .map((g) => ({
          title: `${g.cinema.name}`,
          rows: g.shows
            .filter((s) => !s.soldOut)
            .map((s) => ({
              id: action("select_show", { showId: s.id }) ?? encodeText(s.id),
              title: `${fmtIST(s.startsAt, "h:mm a")} · ${s.format.toUpperCase()}`,
              description: [
                when(s.startsAt, l).split(",")[0],
                s.language,
                s.screenName,
                s.minPricePaise ? `${t.from} ${inr(s.minPricePaise, { whole: true })}` : "",
                s.occupancy >= 0.8 ? `${Math.round(s.occupancy * 100)}% ${t.full}` : "",
              ]
                .filter(Boolean)
                .join(" · "),
            })),
        }))
        .filter((s) => s.rows.length);
      if (!sections.length) return text(lead ?? t.housefull);
      return [
        list({ header: card.film?.title, body: body(t.pickShow), button: t.pickShow, sections }),
      ];
    }
    case "seat_map": {
      const head = `*${card.film.title}* · ${when(card.show.startsAt, l)}\n${card.show.cinemaName} · ${card.show.screenName}`;
      const out: WAMessage[] = [];
      if (card.suggested.length) {
        const id =
          action("hold_seats", { showId: card.showId, labels: card.suggested }, LIMITS.buttonId) ??
          encodeText(`${t.takeSeats}: ${seatLine(card.suggested)}`, LIMITS.buttonId);
        out.push(
          buttons({
            body: `${lead ? `${lead}\n\n` : ""}${head}\n\n${fill(t.bestFor, { n: card.count })}: *${seatLine(card.suggested)}*`,
            buttons: [{ id, title: t.takeSeats }],
          }),
        );
      }
      out.push(
        cta({
          body: out.length ? t.mapBody : `${lead ? `${lead}\n\n` : ""}${head}`,
          text: t.seatMap,
          url: `${o.baseUrl}/${localeFor(l)}/book/${card.showId}`,
        }),
      );
      return out;
    }
    case "order_summary": {
      const b = card.breakdown;
      const lines = [
        `*${card.film.title}*`,
        `${when(card.show.startsAt, l)} · ${card.show.screenName} · ${card.show.format.toUpperCase()}`,
        `${card.cinema.name}, ${card.cinema.city}`,
        `${t.seats}: *${seatLine(card.seats)}*`,
        "",
        ...b.seats.map((s) => `${s.label} ${s.category}  ${money(s.pricePaise)}`),
        ...b.fnb.map((f) => `${f.qty} × ${f.label}  ${money(f.totalPaise)}`),
        ...(b.discountPaise ? [`${b.offer?.code ?? ""} −${money(b.discountPaise)}`.trim()] : []),
        ...(b.convenienceFeePaise
          ? [`${t.fee}  ${money(b.convenienceFeePaise + b.convenienceGstPaise)}`]
          : []),
        `*${t.total}  ${money(b.totalPaise)}*`,
      ];
      return text([lead, lines.join("\n")].filter(Boolean).join("\n\n"));
    }
    case "payment": {
      const amount = money(card.amountPaise);
      if (!card.paymentLinkUrl) return text(lead ?? fill(t.payBody, { amount }));
      return [
        cta({
          body: body(fill(t.payBody, { amount })),
          text: fill(t.pay, { amount }),
          url: card.paymentLinkUrl,
        }),
      ];
    }
    case "ticket": {
      const caption = [
        `*${card.film.title}*`,
        `${when(card.show.startsAt, l)} · ${card.show.screenName}`,
        card.cinema.name,
        `${t.seats}: *${seatLine(card.seats)}*`,
        `${t.code}: \`${card.code}\``,
      ].join("\n");
      const out: WAMessage[] = [];
      if (lead) out.push(...text(lead));
      const img = o.links?.ticketImage?.(card.bookingId);
      out.push(
        img
          ? { type: "image", image: { link: img, caption: clip(caption, LIMITS.caption) } }
          : text(caption)[0],
      );
      const url = o.links?.booking?.(card.bookingId, localeFor(l));
      if (url) out.push(cta({ body: t.ticketBody, text: t.ticket, url }));
      return out;
    }
    case "refund_quote": {
      const q = card.quote;
      if (!q.allowed) return text([lead, q.policyText || t.noRefund].filter(Boolean).join("\n\n"));
      const summary = `${t.code}: \`${card.code}\`\n${t.refund}: *${money(q.refundPaise)}* (${q.percent}%)${q.feePaise ? `\n${t.fee}: ${money(q.feePaise)}` : ""}`;
      return [
        buttons({
          body: [lead, summary, q.policyText].filter(Boolean).join("\n\n"),
          buttons: [
            {
              id:
                action("confirm_cancel", { bookingId: card.bookingId }, LIMITS.buttonId) ?? "t:yes",
              title: t.yesCancel,
            },
            {
              id:
                action("decline", { bookingId: card.bookingId, of: "cancel" }, LIMITS.buttonId) ??
                "t:no",
              title: t.keep,
            },
          ],
        }),
      ];
    }
    case "booking": {
      const summary = [
        `*${card.film.title}* · \`${card.code}\``,
        `${when(card.show.startsAt, l)} · ${card.show.screenName}`,
        card.cinema.name,
        `${t.seats}: ${seatLine(card.seats)}`,
        `${t.total}: ${money(card.totalPaise)} · ${t.status}: ${card.status}`,
        ...(card.refund
          ? [`${t.refund}: ${money(card.refund.amountPaise)} (${card.refund.status})`]
          : []),
      ].join("\n");
      const full = [lead, summary].filter(Boolean).join("\n\n");
      if (card.status !== "paid") return text(full);
      return [
        buttons({
          body: full,
          buttons: [
            {
              id:
                action("quote_cancel", { bookingId: card.bookingId }, LIMITS.buttonId) ??
                "t:cancel",
              title: t.cancelBooking,
            },
          ],
        }),
      ];
    }
    case "offers":
      if (!card.offers.length) return lead ? text(lead) : [];
      return [
        list({
          body: body(t.useOffer),
          button: t.offers,
          sections: [
            {
              rows: card.offers.map((of) => ({
                id: action("apply_offer", { code: of.code }) ?? encodeText(of.code),
                title: of.title,
                description: `${of.code} · ${of.description}`,
              })),
            },
          ],
        }),
      ];
    case "film_info":
      return text(
        [lead, `*${card.film.title}*`, card.synopsis, card.cast.join(", ")]
          .filter(Boolean)
          .join("\n\n"),
      );
    case "prices": {
      return text(
        [
          lead,
          card.rows
            .map((r) => {
              const to = r.toPaise > r.fromPaise ? `–${inr(r.toPaise)}` : "";
              return `${r.place} · ${r.category[0].toUpperCase()}${r.category.slice(1)}: *${inr(r.fromPaise)}${to}*`;
            })
            .join("\n"),
        ]
          .filter(Boolean)
          .join("\n\n"),
      );
    }
    case "links":
      return text(
        [lead, ...card.links.map((x) => `${x.label}: ${o.baseUrl}${x.href}`)]
          .filter(Boolean)
          .join("\n"),
      );
    case "faq":
      return text(
        [lead, card.items.map((f) => `*${f.q}*\n${f.a}`).join("\n\n")].filter(Boolean).join("\n\n"),
      );
    case "confirm":
      return [
        buttons({
          body:
            [lead, card.prompt].filter(Boolean).join("\n\n") ||
            (card.action === "pay" ? t.confirmPay : t.confirmCancel),
          buttons: [
            {
              id:
                action(
                  card.action === "pay" ? "confirm_payment" : "confirm_cancel",
                  { bookingId: card.bookingId },
                  LIMITS.buttonId,
                ) ?? "t:yes",
              title: card.action === "cancel" ? t.yesCancel : t.yes,
            },
            {
              id:
                action(
                  "decline",
                  { bookingId: card.bookingId, of: card.action },
                  LIMITS.buttonId,
                ) ?? "t:no",
              title: t.no,
            },
          ],
        }),
      ];
    case "handoff":
    case "complaint":
    case "consent":
      return lead ? text(lead) : [];
  }
}

/** Cards whose first message can carry the bot's text as its body. */
const ABSORBS: ChatCard["kind"][] = [
  "films",
  "cinemas",
  "showtimes",
  "seat_map",
  "order_summary",
  "payment",
  "refund_quote",
  "booking",
  "offers",
  "confirm",
];

/** One bot turn (the collected stream) → the WhatsApp messages to send, in order. */
export function toWhatsApp(
  events: ChatStreamEvent[],
  o: Omit<MapOptions, "language"> & { language?: Language },
): WAMessage[] {
  const language =
    o.language ??
    (
      events.find((e) => e.type === "done" || e.type === "meta") as
        { language?: Language } | undefined
    )?.language ??
    "en";
  const opts = { ...o, language };
  let lead = events
    .filter((e) => e.type === "token")
    .map((e) => e.text)
    .join("")
    .trim();
  const cards = events.flatMap((e) => (e.type === "card" ? [e.card] : []));
  const quick = events.flatMap((e) => (e.type === "quick_replies" ? e.replies : []));
  const errors = events.flatMap((e) => (e.type === "error" ? [e.message] : []));

  const payLinks = new Set(
    cards.flatMap((c) => (c.kind === "payment" && c.paymentLinkUrl ? [c.paymentLinkUrl] : [])),
  );
  let seatMapUrl: string | undefined;
  for (const u of lead.match(/https?:\/\/\S+/g) ?? []) {
    const isMap = u.startsWith(o.baseUrl) && /\/book\/[0-9a-f-]{36}$/i.test(u);
    if (!isMap && !payLinks.has(u)) continue;
    if (isMap) seatMapUrl = u;
    lead = lead.replace(u, "").trim().replace(/:$/, ".");
  }

  const out: WAMessage[] = [];
  if (lead && !(cards[0] && ABSORBS.includes(cards[0].kind) && lead.length <= LIMITS.body - 200)) {
    out.push(...text(lead));
    lead = "";
  }
  cards.forEach((c, i) => out.push(...cardMessages(c, opts, i === 0 && lead ? lead : undefined)));
  if (lead && !cards.length) out.push(...text(lead));
  if (errors.length) out.push(...text(errors.join("\n")));

  if (quick.length) {
    const last = out.at(-1);
    if (last?.type === "text" && last.text.body.length <= LIMITS.body)
      out[out.length - 1] = replies(last.text.body, quick, language);
    else out.push(replies(copyFor(language).choose, quick, language));
  }
  if (seatMapUrl)
    out.push(
      cta({ body: copyFor(language).mapBody, text: copyFor(language).seatMap, url: seatMapUrl }),
    );
  return out;
}

/* ---------- Templates (outside the 24-hour window) ---------- */

export const TEMPLATE_NAMES = {
  ticket: "interval_eticket",
  reminder: "interval_show_reminder",
  staffReply: "interval_staff_reply",
  otp: "interval_login_otp",
} as const;

const param = (s: string, max = 200) => ({
  type: "text" as const,
  text: clip(s.replace(/\s*\n\s*/g, " "), max),
});

export interface TicketTemplateInput {
  language: Language;
  film: string;
  startsAt: string;
  cinema: string;
  seats: string[];
  code: string;
  imageUrl: string;
  /** Suffix appended to the template's URL button, e.g. "<bookingId>?t=<token>". */
  linkSuffix: string;
}

export function ticketTemplate(i: TicketTemplateInput): WAMessage {
  return {
    type: "template",
    template: {
      name: TEMPLATE_NAMES.ticket,
      language: { code: localeFor(i.language) },
      components: [
        { type: "header", parameters: [{ type: "image", image: { link: i.imageUrl } }] },
        {
          type: "body",
          parameters: [
            param(i.film),
            param(when(i.startsAt, i.language)),
            param(i.cinema),
            param(seatLine(i.seats)),
            param(i.code),
          ],
        },
        { type: "button", sub_type: "url", index: "0", parameters: [param(i.linkSuffix, 2000)] },
      ],
    },
  };
}

export function reminderTemplate(i: Omit<TicketTemplateInput, "imageUrl">): WAMessage {
  return {
    type: "template",
    template: {
      name: TEMPLATE_NAMES.reminder,
      language: { code: localeFor(i.language) },
      components: [
        {
          type: "body",
          parameters: [
            param(i.film),
            param(fmtIST(i.startsAt, "h:mm a")),
            param(i.cinema),
            param(seatLine(i.seats)),
            param(i.code),
          ],
        },
        { type: "button", sub_type: "url", index: "0", parameters: [param(i.linkSuffix, 2000)] },
      ],
    },
  };
}

export function staffReplyTemplate(
  language: Language,
  staffName: string,
  message: string,
): WAMessage {
  return {
    type: "template",
    template: {
      name: TEMPLATE_NAMES.staffReply,
      language: { code: localeFor(language) },
      components: [{ type: "body", parameters: [param(staffName, 60), param(message, 900)] }],
    },
  };
}

export function otpTemplate(code: string): WAMessage {
  return {
    type: "template",
    template: {
      name: TEMPLATE_NAMES.otp,
      language: { code: "en" },
      components: [
        { type: "body", parameters: [{ type: "text", text: code }] },
        { type: "button", sub_type: "url", index: "0", parameters: [{ type: "text", text: code }] },
      ],
    },
  };
}
