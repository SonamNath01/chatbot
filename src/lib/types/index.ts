export type Locale = "en" | "hi" | "gu";
export type Language = "en" | "hi" | "gu" | "hinglish" | "gujlish";
export type SeatCategory = "classic" | "prime" | "recliner" | "wheelchair" | "companion";
export type FilmFormat = "2d" | "3d" | "vistara" | "rumble" | "laser";
export type Certificate = "U" | "UA7+" | "UA13+" | "UA16+" | "A";
export type BookingStatus =
  "pending" | "paid" | "cancelled" | "refunded" | "checked_in" | "expired" | "failed";
export type Channel = "web" | "whatsapp" | "box_office" | "admin";
export type StaffRole = "super_admin" | "manager" | "box_office" | "analyst";
export type L10n = Record<Locale, string>;

/* ---------- Screen layout (stored as JSON on screens.layout) ---------- */

export interface LayoutSeat {
  /** Seat number printed on the seat. Omit for gaps. */
  n: number;
  /** Grid column (0-based). Gaps and aisles are columns with no seat. */
  col: number;
  category?: SeatCategory;
  /** Two seats sharing a pairId are a love-seat / recliner pair. */
  pair?: string;
  blocked?: boolean;
}

export interface LayoutRow {
  /** Row letter as printed, e.g. "A". */
  label: string;
  /** Default category for seats in this row. */
  category: SeatCategory;
  seats: LayoutSeat[];
  /** Extra vertical gap before this row, in grid units (walkways). */
  gapBefore?: number;
}

export interface ScreenLayout {
  version: 1;
  /** Total grid columns (seat columns + aisle columns). */
  columns: number;
  /** Rows from the screen (front) to the back. */
  rows: LayoutRow[];
  /** Column indices that are aisles, for rendering hints. */
  aisles: number[];
  /** Where entries/exits are, for drawing. */
  exits?: { side: "left" | "right" | "back"; afterRow?: string }[];
}

/* ---------- Seat map payload (API + chat + site) ---------- */

export type SeatState = "available" | "selected" | "held" | "booked" | "blocked";

export interface SeatMapSeat {
  id: string;
  label: string;
  row: string;
  number: number;
  category: SeatCategory;
  x: number;
  y: number;
  pricePaise: number;
  state: Exclude<SeatState, "selected">;
  /** True if held by the requesting session. */
  mine?: boolean;
  pairId?: string | null;
}

export interface SeatMapData {
  showId: string;
  screen: {
    id: string;
    name: string;
    number: number;
    columns: number;
    rowCount: number;
    aisles: number[];
  };
  rows: { label: string; y: number }[];
  seats: SeatMapSeat[];
  categories: { category: SeatCategory; pricePaise: number; available: number; total: number }[];
  holdExpiresAt: string | null;
  generatedAt: string;
  deal?: { kind: "last_minute" | "quiet"; percent: number } | null;
  maxSeats?: number;
}

/* ---------- Films ---------- */

export interface FilmPalette {
  ground: string;
  ink: string;
  accent: string;
  motif: "circle" | "horizon" | "grid" | "figure" | "stripes" | "stack" | "orbit" | "window";
}

/* ---------- Pricing ---------- */

export interface PriceLine {
  label: string;
  qty: number;
  unitPaise: number;
  totalPaise: number;
}

export interface PriceBreakdown {
  seats: { seatId: string; label: string; category: SeatCategory; pricePaise: number }[];
  ticketsPaise: number;
  fnb: PriceLine[];
  fnbPaise: number;
  discountPaise: number;
  offer: { code: string; title: string } | null;
  convenienceFeePaise: number;
  convenienceGstPaise: number;
  /** GST already included in ticket & F&B prices, shown for transparency. */
  includedGstPaise: number;
  ticketGstPaise?: number;
  fnbGstPaise?: number;
  /** Last-minute or quiet-show discount already applied to seat prices. */
  deal?: { kind: "last_minute" | "quiet"; percent: number; savedPaise: number } | null;
  /** Redemptions (points, gift cards, wallet) taken off the total. Filled by `lib/booking/credits.ts`. */
  credits?: { kind: string; label: string; paise: number }[];
  totalPaise: number;
}

/* ---------- Offers ---------- */

export type OfferBenefit =
  | { type: "percent"; percent: number; maxPaise?: number; appliesTo: "tickets" | "fnb" | "total" }
  | { type: "flat"; amountPaise: number; appliesTo: "tickets" | "fnb" | "total" }
  | { type: "bogo"; category?: SeatCategory }
  | { type: "seat_price"; pricePaise: number; category?: SeatCategory }
  | { type: "fnb_combo"; itemSlug: string; pricePaise: number };

export interface OfferEligibility {
  minTickets?: number;
  maxTickets?: number;
  daysOfWeek?: number[];
  startMinute?: number;
  endMinute?: number;
  categories?: SeatCategory[];
  formats?: FilmFormat[];
  cinemaIds?: string[];
  cardBins?: string[];
  requiresId?: "student" | "senior";
  minSubtotalPaise?: number;
  channels?: Channel[];
  newCustomersOnly?: boolean;
  /** Corporate codes: the booking email must be on one of these domains. */
  emailDomains?: string[];
}

/* ---------- Cancellation ---------- */

export interface CancellationTier {
  /** Applies when hours-before-show >= minHoursBefore. Tiers are checked from highest first. */
  minHoursBefore: number;
  refundPercent: number;
  /** Fee deducted (per ticket), paise. */
  feePerTicketPaise: number;
}

export interface CancellationPolicy {
  tiers: CancellationTier[];
  refundConvenienceFee: boolean;
  refundFnb: boolean;
}

export interface CancellationQuote {
  allowed: boolean;
  reason?: "too_late" | "not_paid" | "already_cancelled" | "show_started";
  hoursBefore: number;
  percent: number;
  feePaise: number;
  refundPaise: number;
  /** Gift-card, points and wallet credit given back on top of the cash refund (non-Pass, by percent). */
  creditPaise?: number;
  paidPaise: number;
  policyText: string;
  /** Seats this quote covers (all active seats unless a partial cancellation). */
  seatCount?: number;
  /** Minutes until the current refund window closes. */
  windowEndsInMinutes?: number | null;
}

/* ---------- Bot ---------- */

export interface BotSettings {
  greeting: L10n;
  workingHours: { open: string; close: string; days: number[] };
  voiceEnabled: boolean;
  handoffEnabled: boolean;
  tokenBudget: number;
  /** AI kill switch. False keeps Maxi in quick-help (guided) mode with no model calls. */
  aiEnabled?: boolean;
}

export interface ChatToolCall {
  name: string;
  args: Record<string, unknown>;
  ok: boolean;
  ms: number;
  error?: string;
  /** Compact, PII-masked result for the conversation replay. Guardrail checks use names like "check:grounding". */
  result?: unknown;
  by?: "model" | "rules";
}

/**
 * Rich cards the assistant can attach to a message.
 * The web widget renders each `kind`; the WhatsApp adapter maps them to interactive messages.
 */
export type ChatCard =
  | { kind: "films"; films: CardFilm[] }
  /** One film, answered in full: what it is, who is in it, when it ends. */
  | {
      kind: "film_info";
      film: CardFilm;
      synopsis: string;
      cast: string[];
      /** yyyy-mm-dd; set when the film isn't out yet. */
      releaseDate?: string;
      trailerUrl?: string | null;
    }
  /** Ticket prices per seat type, lowest to highest over the coming week. */
  | {
      kind: "prices";
      rows: { place: string; category: SeatCategory; fromPaise: number; toPaise: number }[];
    }
  /** Pages on the site that do the job themselves, e.g. gift cards or lost property. */
  | { kind: "links"; links: { label: string; href: string }[] }
  | {
      kind: "showtimes";
      film: CardFilm | null;
      groups: { cinema: CardCinema; date: string; shows: CardShow[]; film?: CardFilm }[];
    }
  | { kind: "cinemas"; cinemas: CardCinema[] }
  | {
      kind: "seat_map";
      showId: string;
      show: CardShow;
      film: CardFilm;
      suggested: string[];
      count: number;
    }
  | {
      kind: "order_summary";
      bookingId: string;
      film: CardFilm;
      show: CardShow;
      cinema: CardCinema;
      seats: string[];
      breakdown: PriceBreakdown;
      holdExpiresAt: string | null;
    }
  | {
      kind: "payment";
      bookingId: string;
      amountPaise: number;
      orderId: string;
      provider: "razorpay" | "test";
      keyId?: string;
      paymentLinkUrl?: string;
    }
  | {
      kind: "ticket";
      bookingId: string;
      code: string;
      serial: string;
      film: CardFilm;
      show: CardShow;
      cinema: CardCinema;
      seats: string[];
      qrDataUrl: string;
      totalPaise: number;
      status: BookingStatus;
    }
  | { kind: "refund_quote"; bookingId: string; code: string; quote: CancellationQuote }
  | {
      kind: "booking";
      bookingId: string;
      code: string;
      film: CardFilm;
      show: CardShow;
      cinema: CardCinema;
      seats: string[];
      status: BookingStatus;
      totalPaise: number;
      refund?: { amountPaise: number; status: string } | null;
    }
  | { kind: "offers"; offers: { code: string; title: string; description: string; kind: string }[] }
  | { kind: "handoff"; status: "waiting" | "joined" | "returned" | "callback"; staffName?: string }
  | { kind: "confirm"; action: "pay" | "cancel"; bookingId: string; prompt: string }
  | { kind: "faq"; items: { q: string; a: string; isl?: string }[] }
  | {
      kind: "complaint";
      category?: string;
      description?: string;
      ref?: string;
      token?: string;
      status?: string;
      expectedBy?: string;
      officer: { name: string; designation: string; email: string; phone: string };
    }
  | { kind: "consent"; choices: Record<string, boolean | null> };

export interface CardFilm {
  id: string;
  slug: string;
  title: string;
  posterUrl: string;
  certificate: Certificate;
  runtimeMin: number;
  languages: string[];
  genres: string[];
  backdropUrl?: string;
  rating?: number | null;
  /** The next few shows, so a guest can go straight to seats. */
  times?: Pick<CardShow, "id" | "startsAt" | "cinemaName" | "minPricePaise" | "soldOut">[];
}

/** What the guest has settled on so far. The widget prints it as a ticket while they talk. */
export interface ChatPlan {
  film?: Pick<CardFilm, "id" | "slug" | "title" | "posterUrl" | "backdropUrl">;
  city?: string;
  cinema?: string;
  /** yyyy-mm-dd, IST. */
  date?: string;
  fromMinute?: number;
  toMinute?: number;
  showId?: string;
  startsAt?: string;
  screen?: string;
  count?: number;
  category?: SeatCategory;
  seats?: string[];
  held?: boolean;
  totalPaise?: number;
}
export type PlanPart = "film" | "place" | "date" | "time" | "count" | "seats";

export interface CardCinema {
  id: string;
  slug: string;
  name: string;
  city: string;
  address: string;
  lat: number;
  lng: number;
}

export interface CardShow {
  id: string;
  startsAt: string;
  format: FilmFormat;
  language: string;
  screenName: string;
  cinemaName: string;
  occupancy: number;
  minPricePaise: number;
  soldOut: boolean;
}

export interface QuickReply {
  label: string;
  /** Text sent as the user's message, or a structured action. */
  value: string;
}

/** Streaming protocol for POST /api/chat (newline-delimited JSON). */
export type ChatStreamEvent =
  | {
      type: "meta";
      conversationId: string;
      language: Language;
      /** Reply language incl. the extra languages and romanised styles (e.g. "ta", "ta-Latn"). */
      lang?: string;
      dir?: "ltr" | "rtl";
      status: "bot" | "waiting_human" | "human" | "closed";
    }
  | { type: "thinking" }
  | { type: "token"; text: string }
  | { type: "card"; card: ChatCard }
  | { type: "quick_replies"; replies: QuickReply[] }
  | { type: "plan"; plan: ChatPlan }
  | {
      type: "done";
      messageId: string;
      language: Language;
      lang?: string;
      fallback?: boolean;
      /** The answer isn't backed by data or policy: the widget offers a person. */
      unsure?: boolean;
      /** Set when the customer sounds upset: the widget offers a person sooner. */
      mood?: "upset";
      /** Data source and read time behind the facts in this answer. */
      source?: "seats" | "shows" | "prices" | "offers" | "booking";
      asOf?: string;
    }
  | { type: "error"; message: string };
