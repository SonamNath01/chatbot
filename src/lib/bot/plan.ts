import "server-only";
import { inArray } from "drizzle-orm";
import { db, schema } from "@/db";
import { quoteOrder } from "@/lib/booking/checkout";
import { getSessionHolds } from "@/lib/booking/holds";
import { getCinema, getFilm, getShow, listCities, toCardFilm } from "@/lib/catalog";
import type { ChatPlan, Language } from "@/lib/types";
import { localeOf } from "./language";
import type { BotContext } from "./types";

const byLabel = (a: string, b: string) => a.localeCompare(b, "en", { numeric: true });

/** What the guest has settled on so far, read back from the conversation's memory. */
export async function planOf(
  ctx: BotContext,
  sessionId: string | null,
  language: Language,
): Promise<ChatPlan> {
  const show = ctx.showId ? await getShow(ctx.showId) : null;
  const [film, cinema, cities] = await Promise.all([
    show?.film ?? (ctx.filmId ? getFilm(ctx.filmId) : null),
    show?.cinema ?? (ctx.cinemaId ? getCinema(ctx.cinemaId) : null),
    ctx.cityId ? listCities() : [],
  ]);
  const city = cities.find((c) => c.id === ctx.cityId);
  const holds = show && sessionId ? await getSessionHolds(show.show.id, sessionId) : [];
  const suggested =
    !holds.length && show && ctx.suggestedSeatIds?.length
      ? await db
          .select({ label: schema.seats.label })
          .from(schema.seats)
          .where(inArray(schema.seats.id, ctx.suggestedSeatIds))
      : [];
  const total =
    holds.length && show && sessionId
      ? await quoteOrder({
          showId: show.show.id,
          sessionId,
          fnb: ctx.fnb,
          offerCode: ctx.offerCode,
          contact: ctx.contact,
          channel: "web",
        }).catch(() => null)
      : null;
  const card = film ? toCardFilm(film) : null;
  const seats = (holds.length ? holds : suggested).map((s) => s.label).sort(byLabel);
  const plan: ChatPlan = {
    film: card
      ? {
          id: card.id,
          slug: card.slug,
          title: card.title,
          posterUrl: card.posterUrl,
          backdropUrl: card.backdropUrl,
        }
      : undefined,
    city: city ? (city.name[localeOf(language)] ?? city.name.en) : undefined,
    cinema: cinema?.name,
    date: show ? undefined : ctx.date,
    fromMinute: show ? undefined : ctx.fromMinute,
    toMinute: show ? undefined : ctx.toMinute,
    showId: show?.show.id,
    startsAt: show?.show.startsAt.toISOString(),
    screen: show?.screen.name,
    count: holds.length || ctx.count,
    category: ctx.category,
    seats: seats.length ? seats : undefined,
    held: holds.length ? true : undefined,
    totalPaise: total?.breakdown.totalPaise,
  };
  return Object.fromEntries(Object.entries(plan).filter(([, v]) => v !== undefined && v !== null));
}
