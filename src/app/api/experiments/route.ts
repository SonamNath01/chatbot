import { exposeVisitor } from "@/lib/admin/experiments";
import { ok, rateLimit, route } from "@/lib/http";
import { db } from "@/db";

/** This visitor's offer variant, if an offer test is running: the site and chat feature that offer first. */
export const GET = route(async () => {
  await rateLimit("experiments", 120, 60);
  const v = await exposeVisitor("offer");
  const offer = v?.offerId
    ? await db.query.offers.findFirst({
        where: (o, { and, eq }) => and(eq(o.id, v.offerId!), eq(o.active, true)),
        columns: { id: true, code: true, title: true },
      })
    : null;
  return ok({ offer: offer ?? null }, { headers: { "cache-control": "private, no-store" } });
});
