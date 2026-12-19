import { randomUUID } from "node:crypto";
import { after } from "next/server";
import { adminRoute } from "@/lib/admin/guard";
import { parseJson, rateLimit } from "@/lib/http";
import { audit } from "@/lib/staff";
import { maskPhone } from "@/lib/whatsapp/inbound";
import { capture, findWaConversation, readThread } from "@/lib/whatsapp/outbound";
import { processWebhook } from "@/lib/whatsapp/pipeline";
import { SimPhone, SimSend, simEnvelope } from "@/lib/whatsapp/simulator";

export const maxDuration = 60;

/** The captured thread for a simulator number (inbound webhooks and outbound payloads, in order). */
export const GET = adminRoute("inbox", async (_staff, req) => {
  const q = new URL(req.url).searchParams;
  const phone = SimPhone.parse(q.get("phone"));
  const after = q.get("after");
  const [thread, conv] = await Promise.all([
    readThread(phone, after ? new Date(after) : undefined),
    findWaConversation(phone),
  ]);
  return Response.json(
    {
      thread,
      conversation: conv ? { id: conv.id, status: conv.status, language: conv.language } : null,
    },
    { headers: { "cache-control": "no-store" } },
  );
});

/** Posts a fake inbound message through the real webhook pipeline; replies are captured, never sent. */
export const POST = adminRoute("inbox", async (staff, req) => {
  await rateLimit("wa-sim", 90, 60, staff.userId);
  const s = await parseJson(req, SimSend);
  const body = simEnvelope(s, `wamid.SIM${randomUUID().replace(/-/g, "")}`);
  await capture(s.phone, "in", body);
  await audit(staff, "whatsapp.simulate", "conversation", null, null, {
    phone: maskPhone(s.phone),
    kind: s.message.kind,
  });
  after(() => processWebhook(body, { simulated: true }));
  return Response.json({ ok: true }, { status: 202 });
});
