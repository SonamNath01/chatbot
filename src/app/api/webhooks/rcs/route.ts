import { after } from "next/server";
import { z } from "zod";
import { firstSeen, socialTurn, verifyRbm } from "@/lib/account/channels";
import { safeEqual } from "@/lib/booking/tickets";

const Event = z.object({
  senderPhoneNumber: z.string().max(20),
  messageId: z.string().max(200),
  text: z.string().max(2000).optional(),
  suggestionResponse: z.object({ text: z.string().max(200) }).optional(),
});

const Body = z.union([
  z.object({ clientToken: z.string(), secret: z.string().max(200) }),
  z.object({ message: z.object({ data: z.string().max(20000) }) }),
]);

/** Google RCS Business Messaging. Skeleton: replies are recorded, not sent, until the agent is launched. */
export async function POST(req: Request) {
  const raw = await req.text();
  let parsed;
  try {
    parsed = Body.safeParse(JSON.parse(raw));
  } catch {
    return new Response("Bad request", { status: 400 });
  }
  if (!parsed.success) return new Response("Bad request", { status: 400 });
  const token = process.env.RCS_CLIENT_TOKEN;
  if ("clientToken" in parsed.data) {
    if (!token || !safeEqual(parsed.data.clientToken, token))
      return new Response("Forbidden", { status: 403 });
    return Response.json({ secret: parsed.data.secret });
  }
  if (!verifyRbm(raw, req.headers.get("x-goog-signature"), token))
    return new Response("Invalid signature", { status: 401 });
  let event;
  try {
    event = Event.safeParse(
      JSON.parse(Buffer.from(parsed.data.message.data, "base64").toString("utf8")),
    );
  } catch {
    return new Response("OK");
  }
  if (!event.success) return new Response("OK");
  const e = event.data;
  const text = e.text ?? e.suggestionResponse?.text;
  if (text)
    after(async () => {
      if (await firstSeen("rcs", e.messageId))
        await socialTurn("rcs", e.senderPhoneNumber, text).catch(() => {});
    });
  return new Response("OK");
}
