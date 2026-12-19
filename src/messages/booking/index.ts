import { defineMessages } from "@/lib/i18n";
import type { BookingMessages } from "./en";

export type { BookingMessages };
export const getBookingMessages = defineMessages<BookingMessages>({
  en: () => import("./en"),
  gu: () => import("./gu"),
  hi: () => import("./hi"),
});
