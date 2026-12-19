import "server-only";
import { eq } from "drizzle-orm";
import { headers } from "next/headers";
import { db, schema } from "@/db";
import { auth } from "@/lib/auth";
import type { StaffRole } from "@/lib/types";

export interface StaffContext {
  userId: string;
  name: string;
  email: string;
  role: StaffRole;
  cinemaId: string | null;
}

/** What each role may do. Every admin route and action checks one of these. */
export const PERMISSIONS = {
  "analytics.read": ["super_admin", "manager", "analyst"],
  "bookings.read": ["super_admin", "manager", "box_office", "analyst"],
  "bookings.manage": ["super_admin", "manager", "box_office"],
  "bookings.refund_override": ["super_admin", "manager"],
  checkin: ["super_admin", "manager", "box_office"],
  inbox: ["super_admin", "manager", "box_office"],
  "catalog.write": ["super_admin", "manager"],
  "shows.write": ["super_admin", "manager"],
  "pricing.write": ["super_admin"],
  "offers.write": ["super_admin", "manager"],
  "policy.write": ["super_admin"],
  "bot.write": ["super_admin"],
  "staff.write": ["super_admin"],
  "audit.read": ["super_admin"],
} as const satisfies Record<string, StaffRole[]>;

export type Permission = keyof typeof PERMISSIONS;

export const can = (role: StaffRole, p: Permission) =>
  (PERMISSIONS[p] as readonly StaffRole[]).includes(role);

export async function getStaff(h?: Headers): Promise<StaffContext | null> {
  const session = await auth.api.getSession({
    headers: h ?? (await headers()),
    query: { disableCookieCache: true },
  });
  if (!session) return null;
  const s = await db.query.staff.findFirst({ where: eq(schema.staff.userId, session.user.id) });
  if (!s || !s.active) return null;
  return {
    userId: session.user.id,
    name: s.displayName,
    email: session.user.email,
    role: s.role,
    cinemaId: s.cinemaId,
  };
}

export class AuthzError extends Error {
  constructor(public status: 401 | 403) {
    super(status === 401 ? "Sign in required" : "Not allowed");
  }
}

export async function requireStaff(p?: Permission, h?: Headers): Promise<StaffContext> {
  const s = await getStaff(h);
  if (!s) throw new AuthzError(401);
  if (p && !can(s.role, p)) throw new AuthzError(403);
  return s;
}

export async function audit(
  actor: StaffContext | null,
  action: string,
  entity: string,
  entityId: string | null,
  before?: unknown,
  after?: unknown,
) {
  await db.insert(schema.auditLog).values({
    actorId: actor?.userId ?? null,
    actorRole: actor?.role ?? "system",
    action,
    entity,
    entityId,
    before: (before ?? null) as never,
    after: (after ?? null) as never,
  });
}
