import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { createBooking } from "@/lib/booking/checkout";
import { OrderSchema } from "@/lib/booking/schemas";
import { signBookingAccess } from "@/lib/booking/tickets";
import { getSessionId, ok, parseJson, rateLimit, route } from "@/lib/http";

/** Creates a pending booking + payment order for the session's held seats. */
export const POST = route(async (req: Request) => {
  const sessionId = await getSessionId();
  await rateLimit("checkout", 10, 60, sessionId);
  const body = await parseJson(req, OrderSchema);
  const session = await auth.api.getSession({ headers: await headers() }).catch(() => null);
  const created = await createBooking({
    ...body,
    contact: { ...body.contact, email: body.contact?.email || null },
    sessionId,
    channel: "web",
    userId: session?.user.id ?? null,
  });
  return ok({ ...created, accessToken: signBookingAccess(created.bookingId) });
});
