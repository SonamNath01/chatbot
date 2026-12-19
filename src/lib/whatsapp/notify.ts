import "server-only";
import type { BookingView } from "@/lib/booking/lookup";
import { signBookingAccess } from "@/lib/booking/tickets";
import type { ChatCard, Language } from "@/lib/types";
import { waConfigured } from "./client";
import { appUrl, deliver, findWaConversation, inWindow, isSimulated, links } from "./outbound";
import { cardMessages, copyFor, localeFor, reminderTemplate, ticketTemplate } from "./payloads";

async function target(view: BookingView) {
  if (!view.contact.phone) return null;
  const conv = await findWaConversation(view.contact.phone);
  const simulated = isSimulated(conv);
  if (!simulated && !waConfigured()) return null;
  const language = (conv?.language ?? view.language) as Language;
  return { conv, simulated, language, phone: view.contact.phone };
}

const ticketInput = (view: BookingView, language: Language) => ({
  language,
  film: view.film.title,
  startsAt: view.show.startsAt,
  cinema: view.cinema.name,
  seats: view.seats.map((s) => s.label),
  code: view.code,
  linkSuffix: `${localeFor(language)}/bookings/${view.id}?t=${signBookingAccess(view.id)}`,
});

/**
 * Sends the e-ticket to the customer on WhatsApp (template message outside the 24h window).
 * Returns false when WhatsApp is not configured and the number is not a simulator conversation.
 */
export async function sendTicketOnWhatsApp(view: BookingView): Promise<boolean> {
  const t = await target(view);
  if (!t) return false;
  const card: ChatCard = {
    kind: "ticket",
    bookingId: view.id,
    code: view.code,
    serial: view.serial,
    film: view.film,
    show: view.show,
    cinema: view.cinema,
    seats: view.seats.map((s) => s.label),
    qrDataUrl: "",
    totalPaise: view.totalPaise,
    status: view.status,
  };
  const msgs = inWindow(t.conv)
    ? cardMessages(
        card,
        { language: t.language, baseUrl: appUrl(), links },
        copyFor(t.language).paid,
      )
    : [ticketTemplate({ ...ticketInput(view, t.language), imageUrl: links.ticketImage!(view.id) })];
  await deliver(t.phone, msgs, t.simulated);
  return true;
}

/** Show reminder (template, so it works outside the 24h window). Call from a scheduler. */
export async function sendReminderOnWhatsApp(view: BookingView): Promise<boolean> {
  const t = await target(view);
  if (!t || view.status !== "paid") return false;
  await deliver(t.phone, [reminderTemplate(ticketInput(view, t.language))], t.simulated);
  return true;
}
