"use server";
import { z } from "zod";
import { runAction } from "@/lib/admin/guard";
import { answerStaffQuestion, assistFor } from "@/lib/ai/assist";
import { maskPII } from "@/lib/ai/pii";
import { audit } from "@/lib/staff";

export async function getAssist(conversationId: string) {
  return runAction("inbox", async () => assistFor(z.uuid().parse(conversationId)));
}

export async function askStaffAssistant(question: string) {
  return runAction("inbox", async (actor) => {
    const q = z.string().trim().min(3, "Ask a full question.").max(500).parse(question);
    const r = await answerStaffQuestion(q);
    await audit(actor, "assistant.ask", "staff_assistant", null, null, {
      question: maskPII().mask(q),
      source: r.source,
    });
    return r;
  });
}
