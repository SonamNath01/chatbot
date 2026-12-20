import { formatInTimeZone, fromZonedTime, toZonedTime } from "date-fns-tz";

export const IST = "Asia/Kolkata";

export const fmtIST = (d: Date | string, pattern: string) =>
  formatInTimeZone(new Date(d), IST, pattern);
export const istDateKey = (d: Date | string = new Date()) => fmtIST(d, "yyyy-MM-dd");
export const istTime = (d: Date | string) => fmtIST(d, "HH:mm");
export const istTime12 = (d: Date | string) => fmtIST(d, "h:mm a");
export const toIST = (d: Date | string) => toZonedTime(new Date(d), IST);
/** Build a UTC Date from an IST wall-clock date ("2026-12-20") and time ("21:30"). */
export const fromIST = (date: string, time = "00:00") => fromZonedTime(`${date}T${time}:00`, IST);
/** IST is a fixed UTC+5:30 with no DST, so these hot-path helpers skip the Intl round trip. */
const istShift = (d: Date | string) => new Date(new Date(d).getTime() + 330 * 60_000);
export const istMinuteOfDay = (d: Date | string) => {
  const z = istShift(d);
  return z.getUTCHours() * 60 + z.getUTCMinutes();
};
export const istDayOfWeek = (d: Date | string) => istShift(d).getUTCDay();
export const addDaysKey = (key: string, days: number) =>
  istDateKey(new Date(fromIST(key, "12:00").getTime() + days * 86400000));
