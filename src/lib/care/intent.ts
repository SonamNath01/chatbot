import { guessCategory } from "./nch";
import { parseRef, type Category } from "./rules";

const TRACK =
  /\b(track|status|update)\b.*\b(complaint|grievance)\b|\b(complaint|grievance)\b.*\b(status|update)\b|shikayat.*status|शिकायत.*(स्थिति|स्टेटस)|ફરિયાદ.*(સ્થિતિ|સ્ટેટસ)/i;
const COMPLAIN =
  /\b(complain\w*|grievance|shikayat|fariyad|harass\w*|very bad experience|not happy with|unhappy with)\b|शिकायत|ફરિયાદ/i;
const PRIVACY =
  /\b(privacy|consent|my data|personal data|unsubscribe|stop (sending|messages|offers|whatsapp)|withdraw)\b|गोपनीयता|सहमति|ગોપનીયતા|સંમતિ/i;

export type CareIntent =
  | { tool: "track_complaint"; args: { reference?: string } }
  | { tool: "raise_complaint"; args: { category?: Category; description?: string } }
  | { tool: "privacy_choices"; args: Record<string, never> };

/**
 * For the guided (no-AI) flow. `awaiting` is set after the bot asked a WhatsApp customer to describe
 * their complaint, so the next message is taken as the description.
 */
export function careIntent(text: string, awaiting?: "complaint"): CareIntent | null {
  const ref = parseRef(text);
  if (ref || TRACK.test(text))
    return { tool: "track_complaint", args: ref ? { reference: ref } : {} };
  if (awaiting === "complaint" && text.trim().length >= 10)
    return {
      tool: "raise_complaint",
      args: { category: guessCategory(text), description: text.trim() },
    };
  if (COMPLAIN.test(text)) return { tool: "raise_complaint", args: {} };
  if (PRIVACY.test(text)) return { tool: "privacy_choices", args: {} };
  return null;
}
