import { z } from "zod";
import { isPhoneVerified } from "@/lib/booking/otp";
import { getTranscript } from "@/lib/bot/handoff";
import { parsePhone } from "@/lib/bot/parse";
import { HttpError, ok, parseJson, rateLimit, route } from "@/lib/http";
import { emailTranscript, whatsappTranscript } from "@/lib/notify/transcript";
import { fmtIST } from "@/lib/time";
import { ownConversation } from "../auth";

const Body = z.discriminatedUnion("via", [
  z.object({ via: z.literal("email"), to: z.string().trim().email().max(200) }),
  z.object({ via: z.literal("whatsapp"), to: z.string().trim().max(20) }),
]);

/** Emails or WhatsApps the customer a copy of their own conversation. */
export const POST = route(
  async (req: Request, ctx: RouteContext<"/api/chat/[conversationId]/transcript">) => {
    const { conversationId } = await ctx.params;
    const { conv, sessionId } = await ownConversation(conversationId);
    await rateLimit("chat-transcript", 4, 3600, sessionId);
    await rateLimit("chat-transcript-ip", 20, 3600);
    const b = await parseJson(req, Body);
    await rateLimit("chat-transcript-to", 3, 86400, b.to.toLowerCase());
    const t = await getTranscript(conv.id);
    const lines = t.messages
      .filter((m) => m.role !== "tool" && m.role !== "system" && m.content.trim())
      .map((m) => {
        const who =
          m.role === "user" ? "You" : m.role === "staff" ? `${m.staffName ?? "Staff"}` : "Maxi";
        return `[${fmtIST(m.createdAt, "d MMM, h:mm a")}] ${who}: ${m.content.trim()}`;
      });
    const body = `Your chat with Maxi, Max Cinema\n\n${lines.join("\n")}\n\nmaxcinema.in`;
    let sent: boolean;
    if (b.via === "email") sent = await emailTranscript(b.to, body);
    else {
      const phone = parsePhone(b.to);
      if (!phone)
        throw new HttpError(
          422,
          "INVALID_PHONE",
          "That doesn't look like a 10-digit mobile number.",
        );
      sent = (await isPhoneVerified(phone, sessionId)) && (await whatsappTranscript(phone, body));
    }
    return ok({ sent });
  },
);
