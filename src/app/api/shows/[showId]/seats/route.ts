import { getSeatMap } from "@/lib/booking/holds";
import { getSessionId, ok, route } from "@/lib/http";

export const GET = route(async (_req: Request, ctx: RouteContext<"/api/shows/[showId]/seats">) => {
  const { showId } = await ctx.params;
  const map = await getSeatMap(showId, await getSessionId().catch(() => null));
  return ok(map, { headers: { "cache-control": "no-store" } });
});
