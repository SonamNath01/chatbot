import type { Permission } from "@/lib/staff";

export interface NavItem {
  href: string;
  label: string;
  permission: Permission;
  key?: string;
}

export const NAV: { group: string; items: NavItem[] }[] = [
  {
    group: "Overview",
    items: [{ href: "/admin", label: "Dashboard", permission: "analytics.read" }],
  },
  {
    group: "Box office",
    items: [
      { href: "/admin/inbox", label: "Inbox", permission: "inbox", key: "inbox" },
      { href: "/admin/bookings", label: "Bookings", permission: "bookings.read" },
      { href: "/admin/check-in", label: "Check-in", permission: "checkin" },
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
      { href: "/admin/policy", label: "Cancellation policy", permission: "bookings.read" },
    ],
  },
  {
    group: "Assistant",
    items: [
      { href: "/admin/bot", label: "Bot settings & FAQ", permission: "analytics.read" },
      { href: "/admin/whatsapp", label: "WhatsApp simulator", permission: "inbox" },
      { href: "/admin/reports", label: "Answer reports", permission: "inbox" },
    ],
  },
  {
    group: "Team",
    items: [
      { href: "/admin/staff", label: "Staff", permission: "staff.write" },
      { href: "/admin/audit", label: "Audit log", permission: "audit.read" },
    ],
  },
];

export const ROLE_LABEL: Record<string, string> = {
  super_admin: "Super admin",
  manager: "Cinema manager",
  box_office: "Box office",
  analyst: "Analyst",
};
