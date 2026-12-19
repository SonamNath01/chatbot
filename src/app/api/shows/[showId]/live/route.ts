import { sseResponse } from "@/lib/realtime/bus";

export const maxDuration = 300;

/** Live seat updates for one show (Server-Sent Events). Clients reconnect automatically. */
export async function GET(req: Request, ctx: RouteContext<"/api/shows/[showId]/live">) {
  const { showId } = await ctx.params;
  if (!/^[0-9a-f-]{36}$/i.test(showId)) return new Response("Bad show id", { status: 400 });
  return sseResponse([`show:${showId}`], req.signal, (send) => send({ type: "hello", showId, at: new Date().toISOString() }));
}
