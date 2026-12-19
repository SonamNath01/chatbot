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

/** A film's accent as the dim colour its light spills into the room. */
export function spillOf(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  if (!d) return "hsl(30 6% 14%)";
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h =
    60 *
    (max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4);
  const sat = h > 185 && h < 300 ? Math.min(s, 0.1) : Math.min(s, 0.42);
  return `hsl(${Math.round(h)} ${Math.round(sat * 100)}% 14%)`;
}

export interface OtherShow {
  id: string;
  startsAt: string;
  screen: string;
}

export interface ShowInfo {
  id: string;
  film: {
    id: string;
    title: string;
    slug: string;
    certificate: string;
    runtimeMin: number;
    poster: string;
    backdrop: string;
    spill: string;
  };
  cinema: { id: string; name: string; slug: string; city: string };
  screen: string;
  format: string;
  language: string;
  startsAt: string;
}
