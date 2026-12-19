import "server-only";
import { sendMessage, waConfigured } from "./client";
import { envelope, otpTemplate } from "./payloads";

/** Sends a login OTP via a WhatsApp authentication template. */
export async function sendOtpOnWhatsApp(phone: string, code: string): Promise<boolean> {
  if (!waConfigured()) return false;
  await sendMessage(envelope(phone.replace(/\D/g, ""), otpTemplate(code)));
  return true;
}
