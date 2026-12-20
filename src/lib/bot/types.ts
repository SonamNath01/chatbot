import type { schema } from "@/db";
import type { ChatLang } from "@/lib/i18n/languages";
import type { ChatCard, ChatStreamEvent, Language, QuickReply, SeatCategory } from "@/lib/types";

export type ConversationRow = typeof schema.conversations.$inferSelect;
export type BotChannel = "web" | "whatsapp";

export interface PageContext {
  path?: string;
  filmSlug?: string;
  filmId?: string;
  showId?: string;
  cinemaSlug?: string;
  cinemaId?: string;
}

export type FlowStep =
  | "menu"
  | "city"
  | "film"
  | "date"
  | "show"
  | "count"
  | "category"
  | "seats"
  | "contact"
  | "confirm_pay"
  | "awaiting_payment"
  | "lookup_code"
  | "lookup_phone"
  | "cancel_confirm"
  | "callback_phone"
  | "otp";

/** Everything the bot remembers about a conversation (stored in conversations.context). */
export interface BotContext {
  turn: number;
  /** Mobile waiting for its OTP before payment. */
  otpPhone?: string;
  cityId?: string;
  filmId?: string;
  cinemaId?: string;
  date?: string;
  fromMinute?: number;
  toMinute?: number;
  showId?: string;
  count?: number;
  category?: SeatCategory;
  sort?: "price";
  suggestedSeatIds?: string[];
  heldSeatIds?: string[];
  fnb?: { itemId: string; qty: number }[];
  offerCode?: string | null;
  cardBin?: string;
  idDeclared?: "student" | "senior";
  contact?: { phone?: string | null; email?: string | null; name?: string | null };
  pendingBookingId?: string;
  awaitingConfirm?:
    | { action: "pay"; showId: string; turn: number }
    | { action: "cancel"; bookingId: string; turn: number };
  verifiedBookingIds?: string[];
  lookupFails?: number;
  lookupCode?: string;
  lastBookingId?: string;
  flow?: FlowStep;
  /** After the intent (book / lookup / cancel) the flow is pursuing. */
  intent?: "book" | "lookup" | "cancel";
  page?: PageContext;
  simulated?: boolean;
  handoffPending?: boolean;
  aiDownNoticed?: boolean;
  summaryUpTo?: string;
  greeted?: boolean;
  /** Reply language including the extra languages and romanised styles; `conversations.language` keeps the base. */
  lang?: ChatLang;
  moodScore?: number;
  upsetTurns?: number;
  /** The customer agreed to offers picked from their booking history. */
  personalOffersConsent?: boolean;
}

export interface ToolContext {
  conv: ConversationRow;
  ctx: BotContext;
  sessionId: string;
  channel: BotChannel;
  language: Language;
  lang: ChatLang;
  userText: string;
  baseUrl: string;
}

export interface ToolResult {
  data: Record<string, unknown>;
  cards?: ChatCard[];
  replies?: QuickReply[];
  /** Set when the tool decided a human should take over. */
  handoff?: boolean;
}

export type Emit = (e: ChatStreamEvent) => void;

export interface BotInput {
  text?: string;
  action?: { type: string; payload?: Record<string, unknown> };
  viaVoice?: boolean;
  page?: PageContext;
  language?: Language;
}

export interface BotReply {
  conversationId: string;
  messageId: string | null;
  text: string;
  cards: ChatCard[];
  replies: QuickReply[];
  language: Language;
  fallback: boolean;
  status: ConversationRow["status"];
}
