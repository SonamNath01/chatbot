import { getSeatMap } from "@/lib/booking/holds";
import { getSessionId, HttpError, ok, rateLimit, route } from "@/lib/http";

export const GET = route(async (_req: Request, ctx: RouteContext<"/api/shows/[showId]/seats">) => {
  const { showId } = await ctx.params;
  if (!/^[0-9a-f-]{36}$/i.test(showId))
    throw new HttpError(404, "SHOW_NOT_FOUND", "Show not found.");
  await rateLimit("seat-map-ip", 240, 60);
  const map = await getSeatMap(showId, await getSessionId().catch(() => null));
  return ok(map, { headers: { "cache-control": "no-store" } });
});
