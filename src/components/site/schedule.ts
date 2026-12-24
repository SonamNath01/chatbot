import "server-only";
import type { Showtime } from "@/lib/catalog";
import { INTL_LOCALE, type Locale } from "@/lib/i18n";
import { inr, time12 } from "@/lib/catalog/format";
import { addDaysKey, fromIST } from "@/lib/time";
import { tr, type SiteMessages } from "@/messages/site";
import type { BoardDay, BoardPlace, BoardShow } from "./film/showtimes";

export function toShow(s: Showtime, t: SiteMessages): BoardShow {
  const [time, meridiem] = time12(s.startsAt).split(" ");
  const midnight = fromIST(s.dateKey).getTime();
  return {
    id: s.id,
    start: Math.round((s.startsAt.getTime() - midnight) / 60_000),
    end: Math.round((s.endsAt.getTime() - midnight) / 60_000),
    time,
    meridiem,
    ends: time12(s.endsAt),
    format: t.formatNames[s.format],
    language: tr(t.langs, s.language),
    screen: s.screenName,
    occupancy: s.occupancy,
    soldOut: s.soldOut,
    fastFilling: s.fastFilling,
    price: inr(s.minPricePaise),
    seatsLeft: Math.max(0, s.capacity - s.taken),
  };
}

/** Seven days starting today, each with its shows grouped into rows (cinemas or halls). */
export function buildDays(
  today: string,
  shows: Showtime[],
  locale: Locale,
  t: SiteMessages,
  row: (s: Showtime) => Omit<BoardPlace, "shows">,
  film?: (s: Showtime) => BoardShow["film"],
): BoardDay[] {
  const month = new Intl.DateTimeFormat(INTL_LOCALE[locale], {
    month: "short",
    timeZone: "Asia/Kolkata",
  });
  return Array.from({ length: 7 }, (_, i) => {
    const key = addDaysKey(today, i);
    const d = new Date(`${key}T12:00:00+05:30`);
    const rows = new Map<string, BoardPlace>();
    for (const s of shows.filter((x) => x.dateKey === key)) {
      const r = row(s);
      if (!rows.has(r.id)) rows.set(r.id, { ...r, shows: [] });
      rows.get(r.id)!.shows.push({ ...toShow(s, t), film: film?.(s) });
    }
    return {
      key,
      midnight: fromIST(key).getTime(),
      dow: i === 0 ? t.films.today : t.days[d.getUTCDay()],
      day: String(Number(key.slice(8))),
      month: month.format(d),
      places: [...rows.values()],
    };
  });
}
