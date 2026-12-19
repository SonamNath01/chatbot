export type AgentLang = "en" | "hi" | "gu";

/** Hinglish chats go to Hindi speakers and Gujlish to Gujarati speakers. */
export const baseLanguage = (l: string): AgentLang =>
  l === "hi" || l === "hinglish" ? "hi" : l === "gu" || l === "gujlish" ? "gu" : "en";

/** After this long unanswered, a waiting chat goes to everyone. */
export const ROUTE_ESCALATE_SECONDS = 120;

/**
 * Whether a waiting chat is routed to `agentId`: first to agents who speak its language,
 * then to everyone once it has waited too long or if nobody on the team speaks it.
 */
export function routedTo(
  chat: { language: string; waitingSeconds: number },
  agentId: string,
  languages: Record<string, AgentLang[]>,
) {
  const lang = baseLanguage(chat.language);
  const speakers = Object.entries(languages).filter(([, ls]) => ls.includes(lang));
  if (!speakers.length || chat.waitingSeconds >= ROUTE_ESCALATE_SECONDS) return true;
  return speakers.some(([id]) => id === agentId);
}
