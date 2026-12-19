import { defineMessages } from "@/lib/i18n";
import type { ChatMessages } from "./en";

export type { ChatMessages };
export const getChatMessages = defineMessages<ChatMessages>({
  en: () => import("./en"),
  gu: () => import("./gu"),
  hi: () => import("./hi"),
});
