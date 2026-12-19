import { defineMessages } from "@/lib/i18n";
import type { SiteMessages } from "./en";

export type { SiteMessages };
export const getSiteMessages = defineMessages<SiteMessages>({
  en: () => import("./en"),
  gu: () => import("./gu"),
  hi: () => import("./hi"),
});

export const tr = (dict: Record<string, string>, s: string) => dict[s] ?? s;
