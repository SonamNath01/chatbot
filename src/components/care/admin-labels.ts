import type { Tone } from "@/components/admin/ui";
import type { Timeliness } from "@/lib/care/rules";
import careEn from "@/messages/care/en";

export const CATEGORY_LABEL = careEn.categories;
export const STATUS_LABEL: Record<string, string> = {
  open: "Open",
  acknowledged: "Acknowledged",
  reopened: "Reopened",
  resolved: "Resolved",
  closed: "Closed",
};
export const STATUS_TONE: Record<string, Tone> = {
  open: "caution",
  acknowledged: "neutral",
  reopened: "exit",
  resolved: "go",
  closed: "neutral",
};
export const TIMELINESS: Record<Timeliness, { label: string; tone: Tone }> = {
  on_track: { label: "On track", tone: "go" },
  overdue: { label: "Past target", tone: "caution" },
  breached: { label: "Past legal limit", tone: "exit" },
};
export const LEVEL_LABEL = ["Cinema manager", "Regional head", "Grievance officer"];
export const TEAM_LABEL: Record<string, string> = {
  cinema_manager: "Cinema manager",
  finance: "Finance",
  food_team: "Food team",
  privacy_officer: "Privacy officer",
  senior_management: "Senior management",
};
export const CHANNEL_LABEL: Record<string, string> = {
  web: "Site",
  chat: "Chat",
  whatsapp: "WhatsApp",
  nch: "NCH",
  safety: "Safety form",
};
export const RIGHT_LABEL = Object.fromEntries(
  Object.entries(careEn.rights).map(([k, v]) => [k, v.title]),
) as Record<string, string>;
