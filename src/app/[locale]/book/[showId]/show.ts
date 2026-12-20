import "server-only";
import { cacheLife } from "next/cache";
import { notFound } from "next/navigation";
import { spillOf, type OtherShow, type ShowInfo } from "@/components/booking/format";
import { getShow, getShowtimes } from "@/lib/catalog";
import { backdropUrl, posterUrl } from "@/lib/catalog/urls";
import { isLocale, type Locale } from "@/lib/i18n";
import { istDateKey } from "@/lib/time";
import { getSiteMessages, tr } from "@/messages/site";

async function showInfo(locale: Locale, showId: string): Promise<ShowInfo | null> {
  "use cache";
  cacheLife("hours");
  const data = await getShow(showId);
  if (!data) return null;
  const { show, film, cinema, screen } = data;
  const { langs } = await getSiteMessages(locale);
  return {
    id: show.id,
    film: {
      id: film.id,
      title: film.titleLocal[locale as "gu" | "hi"] || film.title,
      slug: film.slug,
      certificate: film.certificate,
      runtimeMin: film.runtimeMin,
      poster: posterUrl(film),
      backdrop: backdropUrl(film),
      spill: spillOf(film.palette.accent),
    },
    cinema: {
      id: cinema.id,
      name: cinema.name,
      slug: cinema.slug,
      city: cinema.city.name[locale] ?? cinema.city.name.en,
    },
    screen: screen.name,
    format: show.format,
    language: tr(langs, show.language),
    startsAt: show.startsAt.toISOString(),
  };
}

export async function otherShows(show: ShowInfo): Promise<OtherShow[]> {
  "use cache";
  cacheLife("minutes");
  const list = await getShowtimes({
    filmId: show.film.id,
    cinemaId: show.cinema.id,
    date: istDateKey(show.startsAt),
  });
  return list.map((s) => ({ id: s.id, startsAt: s.startsAt.toISOString(), screen: s.screenName }));
}

export async function loadShow(locale: string, showId: string) {
  if (!isLocale(locale) || !/^[0-9a-f-]{36}$/i.test(showId)) notFound();
  const show = await showInfo(locale, showId);
  if (!show) notFound();
  return { locale, show };
}
