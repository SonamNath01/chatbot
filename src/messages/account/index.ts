import { defineMessages } from "@/lib/i18n";
import type { AccountMessages } from "./en";

export type { AccountMessages };
export const getAccountMessages = defineMessages<AccountMessages>({
  en: () => import("./en"),
  gu: () => import("./gu"),
  hi: () => import("./hi"),
});
