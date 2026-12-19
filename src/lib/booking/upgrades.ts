import "server-only";
import { and, asc, eq, gt, lt, ne } from "drizzle-orm";
import { db, schema } from "@/db";
import { currentDeal, getSeatMap } from "./holds";
import { suggestBestSeats } from "./seat-rules";

export interface Upgrades {
  recliner: { seatIds: string[]; labels: string[]; extraPaise: number } | null;
  quieter: { showId: string; startsAt: string; percent: number } | null;
}

/** Checkout suggestions: recliners together for the same group, or a cheaper quiet show of the same film nearby. */
export async function checkoutUpgrades(showId: string, sessionId: string): Promise<Upgrades> {
  const map = await getSeatMap(showId, sessionId);
  const mine = map.seats.filter((s) => s.mine);
  let recliner: Upgrades["recliner"] = null;
  if (mine.length && mine.some((s) => s.category !== "recliner")) {
    const view = {
      ...map,
      seats: map.seats.map((s) =>
        s.mine ? { ...s, state: "available" as const, mine: false } : s,
      ),
    };
    const best = suggestBestSeats(view, mine.length, { category: "recliner" });
    const picked = best;
    const extra =
      picked.reduce((n, s) => n + s.pricePaise, 0) - mine.reduce((n, s) => n + s.pricePaise, 0);
    if (picked.length === mine.length && extra > 0)
      recliner = {
        seatIds: best.map((s) => s.id),
        labels: picked.map((s) => s.label),
        extraPaise: extra,
      };
  }

  let quieter: Upgrades["quieter"] = null;
  if (!map.deal) {
    const show = await db.query.shows.findFirst({ where: eq(schema.shows.id, showId) });
    if (show) {
      const day = 12 * 3600_000;
      const near = await db
        .select({
          id: schema.shows.id,
          screenId: schema.shows.screenId,
          startsAt: schema.shows.startsAt,
        })
        .from(schema.shows)
        .where(
          and(
            eq(schema.shows.filmId, show.filmId),
            eq(schema.shows.cinemaId, show.cinemaId),
            eq(schema.shows.status, "scheduled"),
            ne(schema.shows.id, show.id),
            gt(
              schema.shows.startsAt,
              new Date(Math.max(Date.now() + 30 * 60_000, show.startsAt.getTime() - day)),
            ),
            lt(schema.shows.startsAt, new Date(show.startsAt.getTime() + day)),
          ),
        )
        .orderBy(asc(schema.shows.startsAt))
        .limit(6);
      for (const s of near) {
        const deal = await currentDeal(s);
        if (deal?.kind === "quiet") {
          quieter = { showId: s.id, startsAt: s.startsAt.toISOString(), percent: deal.percent };
          break;
        }
      }
    }
  }
  return { recliner, quieter };
}
