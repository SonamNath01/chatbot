import { quoteOrder } from "@/lib/booking/checkout";
import { OrderSchema } from "@/lib/booking/schemas";
import { getSessionId, ok, parseJson, rateLimit, route } from "@/lib/http";

export const POST = route(async (req: Request) => {
  const sessionId = await getSessionId();
  await rateLimit("quote", 120, 60, sessionId);
  const body = await parseJson(req, OrderSchema);
  return ok(
    await quoteOrder({
      ...body,
      contact: body.contact ? { ...body.contact, email: body.contact.email || null } : undefined,
      sessionId,
      channel: "web",
    }),
  );
});
