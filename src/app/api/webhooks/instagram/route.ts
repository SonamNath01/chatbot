import { after } from "next/server";
import { z } from "zod";
import { firstSeen, socialTurn } from "@/lib/account/channels";
import { verifySha256 } from "@/lib/account/signature";
import { safeEqual } from "@/lib/booking/tickets";

const Body = z.object({
  object: z.literal("instagram"),
  entry: z.array(
    z.object({
      messaging: z
        .array(
          z.object({
            sender: z.object({ id: z.string().max(64) }),
            message: z
              .object({ mid: z.string().max(200), text: z.string().max(2000).optional() })
              .optional(),
          }),
        )
        .default([]),
    }),
  ),
});

/** Meta's subscription handshake, same as WhatsApp. */
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const expected = process.env.INSTAGRAM_VERIFY_TOKEN;
  if (
    q.get("hub.mode") === "subscribe" &&
    expected &&
    safeEqual(q.get("hub.verify_token") ?? "", expected)
  )
    return new Response(q.get("hub.challenge") ?? "", {
      headers: { "content-type": "text/plain" },
    });
  return new Response("Forbidden", { status: 403 });
}

/** Instagram Messaging (Graph API). Skeleton: replies are recorded, not sent, until Meta approves the app. */
export async function POST(req: Request) {
  const raw = await req.text();
  if (!verifySha256(raw, req.headers.get("x-hub-signature-256"), process.env.INSTAGRAM_APP_SECRET))
    return new Response("Invalid signature", { status: 401 });
  let parsed;
  try {
    parsed = Body.safeParse(JSON.parse(raw));
  } catch {
    return new Response("Bad request", { status: 400 });
  }
  if (!parsed.success) return new Response("OK");
  const messages = parsed.data.entry.flatMap((e) => e.messaging).filter((m) => m.message?.text);
  after(async () => {
    for (const m of messages)
      if (await firstSeen("instagram", m.message!.mid))
        await socialTurn("instagram", m.sender.id, m.message!.text!).catch(() => {});
  });
  return new Response("OK");
}
