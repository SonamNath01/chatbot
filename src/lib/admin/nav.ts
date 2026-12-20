import type { Permission } from "@/lib/staff";

export interface NavItem {
  href: string;
  label: string;
  permission: Permission;
  key?: string;
}

/** One line per page. Streams add their own entries to the group that fits. */
export const NAV: { group: string; items: NavItem[] }[] = [
  {
    group: "Overview",
    items: [
      { href: "/admin", label: "Dashboard", permission: "analytics.read" },
      { href: "/admin/heatmap", label: "Seat heatmap", permission: "bookings.read" },
      { href: "/admin/agents", label: "Agent performance", permission: "ops.read" },
      { href: "/admin/daily-report", label: "Daily report", permission: "ops.read" },
    ],
  },
  {
    group: "Box office",
    items: [
      { href: "/admin/inbox", label: "Inbox", permission: "inbox", key: "inbox" },
      { href: "/admin/conversations", label: "Conversations", permission: "conversations.read" },
      { href: "/admin/bookings", label: "Bookings", permission: "bookings.read" },
      { href: "/admin/check-in", label: "Check-in", permission: "checkin" },
      { href: "/admin/in-cinema", label: "In-cinema help", permission: "checkin" },
    ],
  },
  {
    group: "Care",
    items: [
      { href: "/admin/complaints", label: "Complaints", permission: "inbox" },
      { href: "/admin/privacy", label: "Privacy desk", permission: "audit.read" },
    ],
  },
  {
    group: "Programme",
    items: [
      { href: "/admin/shows", label: "Shows", permission: "bookings.read" },
      { href: "/admin/films", label: "Films", permission: "bookings.read" },
      { href: "/admin/cinemas", label: "Cinemas & screens", permission: "bookings.read" },
    ],
  },
  {
    group: "Commerce",
    items: [
      { href: "/admin/pricing", label: "Pricing", permission: "analytics.read" },
      { href: "/admin/offers", label: "Offers & coupons", permission: "analytics.read" },
      { href: "/admin/campaigns", label: "Campaigns", permission: "offers.write" },
      { href: "/admin/policy", label: "Cancellation policy", permission: "bookings.read" },
    ],
  },
  {
    group: "Assistant",
    items: [
      { href: "/admin/bot", label: "Bot settings & FAQ", permission: "analytics.read" },
      { href: "/admin/canned", label: "Canned replies", permission: "inbox" },
      { href: "/admin/experiments", label: "A/B tests", permission: "analytics.read" },
      { href: "/admin/whatsapp", label: "WhatsApp simulator", permission: "inbox" },
      { href: "/admin/reports", label: "Answer reports", permission: "inbox" },
      { href: "/admin/staff-assistant", label: "Staff assistant", permission: "inbox" },
      { href: "/admin/faq-learning", label: "FAQ learning", permission: "bot.write" },
      { href: "/admin/quality", label: "Chat quality", permission: "analytics.read" },
      { href: "/admin/insights", label: "Insights", permission: "analytics.read" },
      { href: "/admin/languages", label: "Languages", permission: "analytics.read" },
    ],
  },
  {
    group: "Site",
    items: [
      { href: "/admin/notices", label: "Notices", permission: "analytics.read" },
      { href: "/admin/brand", label: "Brand", permission: "analytics.read" },
      { href: "/admin/embed", label: "Website widget", permission: "analytics.read" },
    ],
  },
  {
    group: "Team",
    items: [
      { href: "/admin/staff", label: "Staff", permission: "staff.write" },
      { href: "/admin/security", label: "Security & alerts", permission: "ops.read" },
      { href: "/admin/audit", label: "Audit log", permission: "audit.read" },
    ],
  },
];

/** The client's three roles are Admin, Manager and Staff; Analyst is a read-only extra. */
export const ROLE_LABEL: Record<string, string> = {
  super_admin: "Admin",
  manager: "Manager",
  box_office: "Staff",
  analyst: "Analyst",
};
