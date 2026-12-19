import { formatINR } from "@/lib/money";

export const inr = (p: number) => formatINR(p).replace(/\.(\d)$/, ".$10");
const T12 = new Intl.DateTimeFormat("en-IN", {
  hour: "numeric",
  minute: "2-digit",
  hour12: true,
  timeZone: "Asia/Kolkata",
});
const DAY = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" });
const dayKey = (d: Date) => DAY.format(d);
export const time12 = (iso: string) => T12.format(new Date(iso)).toUpperCase().replace(/\s/g, " ");
export const dayLabel = (iso: string, locale: string) => {
  const d = new Date(iso);
  const today = dayKey(new Date());
  const tomorrow = dayKey(new Date(Date.now() + 86400000));
  const key = dayKey(d);
  const rel = new Intl.RelativeTimeFormat(locale === "en" ? "en-IN" : `${locale}-IN`, {
    numeric: "auto",
  });
  if (key === today) return cap(rel.format(0, "day"));
  if (key === tomorrow) return cap(rel.format(1, "day"));
  return new Intl.DateTimeFormat(locale === "en" ? "en-IN" : `${locale}-IN`, {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "Asia/Kolkata",
  }).format(d);
};
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
export const mmss = (ms: number) => {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
};
export const fill = (t: string, vars: Record<string, string | number>) =>
  t.replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? ""));
