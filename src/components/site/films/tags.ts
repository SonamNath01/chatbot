import { fmt } from "@/lib/i18n";
import type { FilmTag } from "@/lib/catalog/site-rules";
import type { SiteMessages } from "@/messages/site";

export const tagLabel = (
  tag: FilmTag,
  t: SiteMessages["more"]["films"],
  cities: Record<string, string>,
) =>
  tag.kind === "booked"
    ? fmt(t.booked, { n: tag.percent })
    : tag.kind === "most_booked"
      ? fmt(t.mostBooked, { city: cities[tag.city] ?? tag.city })
      : t.trending;
