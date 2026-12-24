import type { ChatCard, Language, QuickReply } from "@/lib/types";

export type ConvStatus = "bot" | "waiting_human" | "human" | "closed";

export interface UiMessage {
  id: string;
  /** Stays the same when the server id arrives, so the message never remounts. */
  key?: string;
  role: "user" | "assistant" | "staff" | "system";
  text: string;
  cards: ChatCard[];
  language?: Language;
  lang?: string;
  viaVoice?: boolean;
  staffName?: string;
  status: "streaming" | "done" | "error";
  createdAt: string;
  fallback?: boolean;
  unsure?: boolean;
  mood?: "upset";
  source?: string;
  asOf?: string;
  queued?: boolean;
}

export interface ChatPage {
  path: string;
  filmSlug?: string;
  showId?: string;
  cinemaSlug?: string;
}

export interface ChatAction {
  type: string;
  payload?: Record<string, unknown>;
}

export interface ChatConfig {
  greeting: Record<"en" | "hi" | "gu", string>;
  voiceEnabled: boolean;
  handoffEnabled: boolean;
  open: boolean;
  ai: boolean;
  boxOffice: { name: string; phone: string }[];
  opensAt: string;
  languages: { code: string; native: string }[];
}

export interface SendInput {
  message: string;
  viaVoice?: boolean;
  action?: ChatAction;
  /** Label shown in the transcript for action-only sends. */
  display?: string;
  silent?: boolean;
}

export type { ChatCard, Language, QuickReply };
