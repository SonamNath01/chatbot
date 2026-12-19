import "server-only";
import { cacheLife } from "next/cache";
import { notFound } from "next/navigation";
import type { ShowInfo } from "@/components/booking/format";
import { getShow } from "@/lib/catalog";
import { isLocale, type Locale } from "@/lib/i18n";

async function showInfo(locale: Locale, showId: string): Promise<ShowInfo | null> {
  "use cache";
  cacheLife("hours");
  const data = await getShow(showId);
  if (!data) return null;
  const { show, film, cinema, screen } = data;
  return {
    id: show.id,
    film: {
      title: film.titleLocal[locale as "gu" | "hi"] || film.title,
      slug: film.slug,
      certificate: film.certificate,
      runtimeMin: film.runtimeMin,
    },
    cinema: {
      name: cinema.name,
      slug: cinema.slug,
      city: cinema.city.name[locale] ?? cinema.city.name.en,
    },
    screen: screen.name,
    format: show.format,
    language: show.language,
    startsAt: show.startsAt.toISOString(),
  };
}

export async function loadShow(locale: string, showId: string) {
  if (!isLocale(locale) || !/^[0-9a-f-]{36}$/i.test(showId)) notFound();
  const show = await showInfo(locale, showId);
  if (!show) notFound();
  return { locale, show };
}
