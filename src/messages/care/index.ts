import { defineMessages } from "@/lib/i18n";
import type { CareMessages } from "./en";

export type { CareMessages };
export const getCareMessages = defineMessages<CareMessages>({
  en: () => import("./en"),
  gu: () => import("./gu"),
  hi: () => import("./hi"),
});
