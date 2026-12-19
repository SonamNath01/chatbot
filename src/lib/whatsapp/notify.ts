import "server-only";
import type { BookingView } from "@/lib/booking/lookup";

/**
 * Sends the e-ticket to the customer on WhatsApp (template message outside the 24h window).
 * Owned by the chatbot/WhatsApp agent; returns false when WhatsApp is not configured.
 */
export async function sendTicketOnWhatsApp(view: BookingView): Promise<boolean> {
  void view;
  return false;
}
