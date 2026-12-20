import "server-only";
import { db, schema } from "@/db";
import { getBookingView } from "@/lib/booking/lookup";
import { sendTicketEmail } from "./email";
import { sendTicketOnWhatsApp } from "@/lib/whatsapp/notify";
import { earnPoints } from "@/lib/account/ledger";
import { sendConfirmationExtras } from "./account";
import { logError } from "@/lib/http";

/** Fire-and-forget fan-out after a booking is paid: email + WhatsApp copies of the e-ticket. */
export async function afterBookingPaid(bookingId: string) {
  const view = await getBookingView(bookingId);
  if (!view) return;
  const results = await Promise.allSettled([
    view.contact.email ? sendTicketEmail(view) : Promise.resolve(false),
    view.contact.phone ? sendTicketOnWhatsApp(view) : Promise.resolve(false),
    sendConfirmationExtras(view),
    earnPoints({ id: view.id, contactPhone: view.contact.phone, totalPaise: view.totalPaise }),
  ]);
  for (const [i, r] of results.entries())
    if (r.status === "rejected")
      void logError("notify", r.reason, ["email", "whatsapp", "extras", "points"][i]);
  await db.insert(schema.analyticsEvents).values({
    name: "ticket_sent",
    showId: view.show.id,
    props: {
      bookingId,
      email: results[0].status === "fulfilled" && results[0].value,
      whatsapp: results[1].status === "fulfilled" && results[1].value,
    },
  });
}

export async function resendTicket(
  bookingId: string,
  via: ("email" | "whatsapp")[] = ["email", "whatsapp"],
) {
  const view = await getBookingView(bookingId);
  if (!view) return { email: false, whatsapp: false };
  const [email, whatsapp] = await Promise.all([
    via.includes("email") && view.contact.email ? sendTicketEmail(view).catch(() => false) : false,
    via.includes("whatsapp") && view.contact.phone
      ? sendTicketOnWhatsApp(view).catch(() => false)
      : false,
  ]);
  return { email, whatsapp };
}
