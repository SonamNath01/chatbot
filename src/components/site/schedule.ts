import "server-only";
import type { Showtime } from "@/lib/catalog";
import { INTL_LOCALE, type Locale } from "@/lib/i18n";
import { formatINR } from "@/lib/money";
import { addDaysKey, istTime12 } from "@/lib/time";
import type { SiteMessages } from "@/messages/site";
import type { MatrixDay, MatrixShow } from "./film/showtimes";

export function toShow(s: Showtime, t: SiteMessages): MatrixShow {
  const [time, meridiem] = istTime12(s.startsAt).split(" ");
  return {
    id: s.id,
    time,
    meridiem,
    format: t.formatNames[s.format],
    language: s.language,
    screen: s.screenName,
    occupancy: s.occupancy,
    soldOut: s.soldOut,
    fastFilling: s.fastFilling,
    price: formatINR(s.minPricePaise, { whole: true }),
    seatsLeft: Math.max(0, s.capacity - s.taken),
  };
}

/** Seven day-frames starting today, each grouping shows into rows (cinemas or films). */
export function buildDays(
  today: string,
  shows: Showtime[],
  locale: Locale,
  t: SiteMessages,
  row: (s: Showtime) => {
    id: string;
    slug: string;
    name: string;
    city: string;
    citySlug: string;
    sub: string;
  },
): MatrixDay[] {
  const month = new Intl.DateTimeFormat(INTL_LOCALE[locale], {
    month: "short",
    timeZone: "Asia/Kolkata",
  });
  return Array.from({ length: 7 }, (_, i) => {
    const key = addDaysKey(today, i);
    const d = new Date(`${key}T12:00:00+05:30`);
    const rows = new Map<string, MatrixDay["cinemas"][number]>();
    for (const s of shows.filter((x) => x.dateKey === key)) {
      const r = row(s);
      if (!rows.has(r.id)) rows.set(r.id, { ...r, shows: [] });
      rows.get(r.id)!.shows.push(toShow(s, t));
    }
    return {
      key,
      dow: i === 0 ? t.films.today : t.days[d.getUTCDay()],
      day: String(Number(key.slice(8))),
      month: month.format(d),
      cinemas: [...rows.values()],
    };
  });
}
