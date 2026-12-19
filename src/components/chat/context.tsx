"use client";

import { createContext, useContext } from "react";
import type { ChatMessages } from "@/messages/chat";
import type { Locale } from "@/lib/i18n/config";
import type { ChatController } from "./use-chat";

export interface ChatCtxValue {
  t: ChatMessages;
  locale: Locale;
  chat: ChatController;
  reduced: boolean;
  /** Whether this card belongs to the newest assistant message (older cards go read-only). */
  live: boolean;
}

export const ChatCtx = createContext<ChatCtxValue | null>(null);
export function useChatCtx() {
  const v = useContext(ChatCtx);
  if (!v) throw new Error("ChatCtx missing");
  return v;
}
