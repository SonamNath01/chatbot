"use server";
import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db, schema } from "@/db";
import { ActionError, runAction } from "@/lib/admin/guard";
import { publish } from "@/lib/realtime/bus";
import { audit } from "@/lib/staff";

const Reply = z.object({
  id: z.string().uuid(),
  reply: z.string().trim().max(1000),
  close: z.boolean(),
});

/** Answers a reported answer: the reply lands in the customer's chat as a staff message. */
export async function resolveReport(input: z.input<typeof Reply>) {
  return runAction("inbox", async (staff) => {
    const b = Reply.parse(input);
    const row = await db.query.chatFeedback.findFirst({ where: eq(schema.chatFeedback.id, b.id) });
    if (!row) throw new ActionError("That report no longer exists.");
    if (!b.reply && !b.close) throw new ActionError("Write a reply or close the report.");
    if (b.reply) {
      const [m] = await db
        .insert(schema.messages)
        .values({
          conversationId: row.conversationId,
          role: "staff",
          content: b.reply,
          staffId: staff.userId,
        })
        .returning();
      await publish(`conv:${row.conversationId}`, {
        type: "message",
        conversationId: row.conversationId,
        message: {
          id: m.id,
          role: "staff",
          content: b.reply,
          staffName: staff.name,
          createdAt: m.createdAt.toISOString(),
        },
      }).catch(() => {});
    }
    const after = {
      status: b.reply ? ("replied" as const) : ("closed" as const),
      staffReply: b.reply || row.staffReply,
      repliedBy: staff.userId,
      repliedAt: new Date(),
    };
    await db.update(schema.chatFeedback).set(after).where(eq(schema.chatFeedback.id, b.id));
    await audit(
      staff,
      b.reply ? "report.reply" : "report.close",
      "chat_feedback",
      b.id,
      { status: row.status },
      after,
    );
    revalidatePath("/admin/reports");
  });
}
