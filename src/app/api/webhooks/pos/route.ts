import { eq } from "drizzle-orm";
import { after } from "next/server";
import { z } from "zod";
import { db, schema } from "@/db";
import { verifySha256 } from "@/lib/account/signature";
import { cancelShowAndRefund } from "@/lib/booking/orders";
import { alertShowChange } from "@/lib/notify/account";

const Body = z.object({
  eventId: z.string().min(1).max(120),
  showId: z.uuid(),
  startsAt: z.iso.datetime({ offset: true }).optional(),
  screenId: z.uuid().optional(),
  status: z.enum(["scheduled", "cancelled"]).optional(),
});

/**
 * Stub for the cinema POS: a show's time, screen or status changed at the box office. Applies the
 * change and messages every ticket holder once per distinct change. De-duplicated by `eventId`. A
 * cancellation refunds every ticket and can't be undone from the POS.
 */
export async function POST(req: Request) {
  const raw = await req.text();
  if (!verifySha256(raw, req.headers.get("x-pos-signature"), process.env.POS_WEBHOOK_SECRET))
    return new Response("invalid signature", { status: 401 });
  let parsed;
  try {
    parsed = Body.safeParse(JSON.parse(raw));
  } catch {
    return new Response("bad request", { status: 400 });
  }
  if (!parsed.success) return Response.json({ error: { code: "INVALID_INPUT" } }, { status: 422 });
  const e = parsed.data;
  const fresh = await db
    .insert(schema.webhookEvents)
    .values({ id: `pos:${e.eventId}`, source: "pos", type: "show.changed", payload: e })
    .onConflictDoNothing()
    .returning();
  if (!fresh.length) return Response.json({ ok: true, duplicate: true });
  const show = await db.query.shows.findFirst({ where: eq(schema.shows.id, e.showId) });
  if (!show) {
    await db.delete(schema.webhookEvents).where(eq(schema.webhookEvents.id, `pos:${e.eventId}`));
    return Response.json({ error: { code: "SHOW_NOT_FOUND" } }, { status: 404 });
  }
  const startsAt = e.startsAt ? new Date(e.startsAt) : show.startsAt;
  await db
    .update(schema.shows)
    .set({
      startsAt,
      endsAt: new Date(show.endsAt.getTime() + (startsAt.getTime() - show.startsAt.getTime())),
      ...(e.screenId ? { screenId: e.screenId } : {}),
    })
    .where(eq(schema.shows.id, show.id));
  if (e.status === "cancelled")
    await cancelShowAndRefund(show.id, "changed at the box office", "pos");
  after(() => alertShowChange(show.id));
  return Response.json({ ok: true });
}
