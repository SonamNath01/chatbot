import { fail, rateLimit } from "@/lib/http";
import { sseResponse } from "@/lib/realtime/bus";

export const maxDuration = 300;

/** Live seat updates for one show (Server-Sent Events). Clients reconnect automatically. */
export async function GET(req: Request, ctx: RouteContext<"/api/shows/[showId]/live">) {
  const { showId } = await ctx.params;
  if (!/^[0-9a-f-]{36}$/i.test(showId)) return new Response("Bad show id", { status: 400 });
  try {
    await rateLimit("seat-live-ip", 60, 60);
  } catch (e) {
    return fail(e);
  }
  return sseResponse([`show:${showId}`], req.signal, (send) =>
    send({ type: "hello", showId, at: new Date().toISOString() }),
  );
}
