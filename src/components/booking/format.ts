import { formatINR } from "@/lib/money";
import { INTL_LOCALE, type Locale } from "@/lib/i18n";

export const showDate = (iso: string, locale: Locale) =>
  new Intl.DateTimeFormat(INTL_LOCALE[locale], {
    timeZone: "Asia/Kolkata",
    weekday: "short",
    day: "numeric",
    month: "short",
  }).format(new Date(iso));

export const showTime = (iso: string) =>
  new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  })
    .format(new Date(iso))
    .toUpperCase();

const inr2 = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 2,
});
/** Whole rupees stay whole; anything with paise always shows two decimals. */
export const inr = (paise: number) => (paise % 100 ? inr2.format(paise / 100) : formatINR(paise));

export const mmss = (ms: number) => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
};

export const PAPER_VARS = {
  "--bg": "var(--color-paper)",
  "--fg": "var(--color-ink)",
  "--fg-2": "var(--color-ink-2)",
  "--fg-3": "var(--color-ink-3)",
  "--line": "var(--color-rule)",
} as React.CSSProperties;

export interface ShowInfo {
  id: string;
  film: { title: string; slug: string; certificate: string; runtimeMin: number };
  cinema: { name: string; slug: string; city: string };
  screen: string;
  format: string;
  language: string;
  startsAt: string;
}
