import { z } from "zod";
import { adminRoute } from "@/lib/admin/guard";
import {
  acceptHandoff,
  closeConversation,
  getTranscript,
  publishTyping,
  returnToBot,
  sendStaffMessage,
} from "@/lib/bot/handoff";
import { HttpError, parseJson } from "@/lib/http";
import { audit } from "@/lib/staff";

const Body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("accept") }),
  z.object({
    action: z.literal("reply"),
    text: z.string().trim().min(1, "Write a reply first.").max(2000),
  }),
  z.object({ action: z.literal("return") }),
  z.object({ action: z.literal("close") }),
  z.object({ action: z.literal("typing") }),
]);

async function convId(ctx: RouteContext<"/api/admin/inbox/[id]">) {
  return z.uuid().parse((await ctx.params).id);
}

export const GET = adminRoute(
  "inbox",
  async (_staff, _req, ctx: RouteContext<"/api/admin/inbox/[id]">) => {
    const id = await convId(ctx);
    const t = await getTranscript(id).catch(() => null);
    if (!t) throw new HttpError(404, "NOT_FOUND", "That conversation is gone.");
    return Response.json(t, { headers: { "cache-control": "no-store" } });
  },
);

export const POST = adminRoute(
  "inbox",
  async (staff, req, ctx: RouteContext<"/api/admin/inbox/[id]">) => {
    const id = await convId(ctx);
    const body = await parseJson(req, Body);
    switch (body.action) {
      case "typing":
        await publishTyping(id, "staff");
        return Response.json({ ok: true });
      case "accept":
        await acceptHandoff(id, staff);
        await audit(staff, "handoff.accept", "conversation", id);
        return Response.json({ ok: true });
      case "reply": {
        const m = await sendStaffMessage(id, staff, body.text);
        await audit(staff, "handoff.reply", "conversation", id, null, {
          messageId: m.id,
          chars: body.text.length,
        });
        return Response.json(m);
      }
      case "return":
        await returnToBot(id, staff);
        await audit(staff, "handoff.return", "conversation", id);
        return Response.json({ ok: true });
      case "close":
        await closeConversation(id, staff);
        await audit(staff, "handoff.close", "conversation", id);
        return Response.json({ ok: true });
    }
  },
);
