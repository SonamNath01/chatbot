import { fmtIST } from "@/lib/time";

const inr0 = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 });
const compact = new Intl.NumberFormat("en-IN", { notation: "compact", maximumFractionDigits: 1 });

/** ₹12,34,567 (Indian grouping, whole rupees). */
export const rupees = (paise: number) => `₹${inr0.format(Math.round(paise / 100))}`;
/** ₹12.3L / ₹1.2Cr for axis labels and tight tiles. */
export function rupeesShort(paise: number) {
  const r = paise / 100;
  if (Math.abs(r) >= 1e7) return `₹${(r / 1e7).toFixed(r >= 1e8 ? 0 : 1)}Cr`;
  if (Math.abs(r) >= 1e5) return `₹${(r / 1e5).toFixed(r >= 1e6 ? 0 : 1)}L`;
  if (Math.abs(r) >= 1e3) return `₹${(r / 1e3).toFixed(r >= 1e4 ? 0 : 1)}k`;
  return `₹${Math.round(r)}`;
}
export const num = (v: number) => inr0.format(v);
export const numShort = (v: number) => compact.format(v);
export const pct = (v: number, digits = 1) => `${(v * 100).toFixed(digits)}%`;
export const delta = (cur: number, prev: number) => (prev ? (cur - prev) / prev : null);
export const when = (d: Date | string) => fmtIST(d, "d MMM, h:mm a");
export const whenShort = (d: Date | string) => fmtIST(d, "d MMM HH:mm");
export const day = (d: Date | string) => fmtIST(d, "EEE d MMM");
export function duration(seconds: number | null) {
  if (seconds == null) return "—";
  if (seconds < 60) return `${seconds}s`;
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return m < 60 ? `${m}m ${String(s).padStart(2, "0")}s` : `${Math.floor(m / 60)}h ${m % 60}m`;
}
export const LANG_LABEL: Record<string, string> = { en: "English", hi: "Hindi", gu: "Gujarati", hinglish: "Hinglish", gujlish: "Gujlish" };
export const DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
