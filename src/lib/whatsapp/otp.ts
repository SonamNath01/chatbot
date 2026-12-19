import "server-only";

/** Sends a login OTP via a WhatsApp authentication template. Owned by the WhatsApp agent. */
export async function sendOtpOnWhatsApp(phone: string, code: string): Promise<boolean> {
  void phone;
  void code;
  return false;
}
