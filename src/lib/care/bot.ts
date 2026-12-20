import "server-only";
import { localeOf } from "@/lib/bot/language";
import type { ToolContext, ToolResult } from "@/lib/bot/types";
import { fmt } from "@/lib/i18n";
import { fmtIST } from "@/lib/time";
import type { ChatCard } from "@/lib/types";
import { getCareMessages } from "@/messages/care";
import { createComplaint, findComplaintForCustomer } from "./complaints";
import { currentConsent, recordConsent, sessionSubject } from "./consent";
import { guessCategory } from "./nch";
import { CATEGORIES, parseRef, type Category, type Purpose } from "./rules";
import { getGrievanceOfficer } from "./settings";

type CareCtx = { care?: "complaint" };
const careOf = (tc: ToolContext) => tc.ctx as typeof tc.ctx & CareCtx;
const waPhone = (tc: ToolContext) =>
  tc.channel === "whatsapp" && tc.conv.externalId ? `+${tc.conv.externalId}` : null;
const day = (iso: Date | string) => fmtIST(iso, "d MMM yyyy");

async function officerCard() {
  const o = await getGrievanceOfficer();
  return { name: o.name, designation: o.designation, email: o.email, phone: o.phone };
}

/** raise_complaint: the web chat shows a form card; WhatsApp files it from the sender's verified number. */
export async function raiseComplaintTool(
  a: { category?: Category; description?: string; booking?: string },
  tc: ToolContext,
): Promise<ToolResult> {
  const m = await getCareMessages(localeOf(tc.language));
  const phone = waPhone(tc);
  const officer = await officerCard();
  if (!phone) {
    careOf(tc).care = undefined;
    return {
      data: { message: m.bot.askDetails, form_shown: true, grievance_officer: officer },
      cards: [{ kind: "complaint", category: a.category, description: a.description, officer }],
    };
  }
  const description = a.description?.trim() ?? "";
  if (description.length < 10) {
    careOf(tc).care = "complaint";
    const categories = CATEGORIES.map((c) => m.categories[c].toLowerCase()).join(", ");
    return { data: { message: fmt(m.bot.askDetailsWa, { categories }), needs: "description" } };
  }
  careOf(tc).care = undefined;
  const { complaint: c, token } = await createComplaint({
    category: a.category ?? guessCategory(description),
    description,
    channel: "whatsapp",
    phone,
    bookingCode: a.booking,
    conversationId: tc.conv.id,
  });
  const card: ChatCard = {
    kind: "complaint",
    ref: c.ref,
    token,
    status: c.status,
    category: c.category,
    expectedBy: c.resolveDueAt.toISOString(),
    officer,
  };
  return {
    data: {
      message: fmt(m.bot.raised, { ref: c.ref, date: day(c.resolveDueAt) }),
      reference: c.ref,
    },
    cards: [card],
  };
}

/** track_complaint: reference plus the sender's WhatsApp number, or the mobile the customer gives. */
export async function trackComplaintTool(
  a: { reference?: string; phone?: string },
  tc: ToolContext,
): Promise<ToolResult> {
  const m = await getCareMessages(localeOf(tc.language));
  const ref = parseRef(a.reference ?? tc.userText);
  const contact = waPhone(tc) ?? a.phone ?? tc.ctx.contact?.phone ?? tc.ctx.contact?.email;
  if (!ref || !contact)
    return { data: { message: m.bot.trackAsk, needs: !ref ? "reference" : "phone" } };
  const c = await findComplaintForCustomer(ref, { contact }).catch(() => null);
  if (!c) return { data: { message: m.bot.trackNotFound, found: false } };
  const status = m.statuses[c.status];
  return {
    data: {
      found: true,
      message: fmt(m.bot.trackStatus, { ref, status, date: day(c.resolveDueAt) }),
      status: c.status,
    },
    cards: [
      {
        kind: "complaint",
        ref,
        status: c.status,
        category: c.category,
        expectedBy: c.resolveDueAt.toISOString(),
        officer: await officerCard(),
      },
    ],
  };
}

/** privacy_choices: a consent card on the web; on WhatsApp it records one change for the sender. */
export async function privacyTool(
  a: { purpose?: Exclude<Purpose, "booking">; allow?: boolean },
  tc: ToolContext,
): Promise<ToolResult> {
  const m = await getCareMessages(localeOf(tc.language));
  const phone = waPhone(tc);
  if (phone && a.purpose && a.allow !== undefined) {
    await recordConsent([phone], { [a.purpose]: a.allow }, "whatsapp");
    return {
      data: {
        message: fmt(m.bot.privacySaved, {
          purpose: m.purposes[a.purpose].title,
          state: a.allow ? m.bot.allowed : m.bot.withdrawn,
        }),
      },
    };
  }
  const subject = phone ?? sessionSubject(tc.sessionId);
  return {
    data: { message: m.bot.privacy },
    cards: phone ? [] : [{ kind: "consent", choices: await currentConsent(subject) }],
  };
}
