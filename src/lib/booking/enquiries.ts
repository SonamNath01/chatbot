import "server-only";
import { randomInt } from "node:crypto";
import { Resend } from "resend";
import { db, schema } from "@/db";
import { getBookingSettings } from "./settings";

export type EnquiryKind = (typeof schema.salesEnquiries.$inferInsert)["kind"];

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** Saves a private-screening, party or bulk enquiry and tells the sales team. */
export async function createEnquiry(
  input: Omit<typeof schema.salesEnquiries.$inferInsert, "id" | "ref" | "status" | "createdAt">,
) {
  const ref = `MXE-${randomInt(100000, 1000000)}`;
  const [row] = await db
    .insert(schema.salesEnquiries)
    .values({ ...input, ref })
    .returning();
  const { salesEmail } = await getBookingSettings();
  if (process.env.RESEND_API_KEY) {
    const lines = Object.entries({ ...input, ref })
      .filter(([, v]) => v != null && v !== "")
      .map(([k, v]) => `<tr><td>${esc(k)}</td><td>${esc(String(v))}</td></tr>`)
      .join("");
    await new Resend(process.env.RESEND_API_KEY).emails
      .send({
        from: process.env.EMAIL_FROM ?? "Max Cinema <tickets@maxcinema.in>",
        to: salesEmail,
        subject: `New ${input.kind.replace("_", " ")} enquiry ${ref}`,
        html: `<table>${lines}</table>`,
      })
      .catch(() => null);
  } else if (process.env.NODE_ENV !== "production")
    console.info(`[sales] new ${input.kind} enquiry ${ref}`);
  return row;
}
