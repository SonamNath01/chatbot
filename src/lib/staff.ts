import "server-only";
import { eq } from "drizzle-orm";
import { headers } from "next/headers";
import { db, schema } from "@/db";
import { auth } from "@/lib/auth";
import { clientIp } from "@/lib/http";
import { getStaffSecurity } from "@/lib/settings";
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
  "security.write": ["super_admin"],
  "ops.read": ["super_admin", "manager"],
  "brand.write": ["super_admin"],
  "experiments.write": ["super_admin"],
  "conversations.read": ["super_admin", "manager", "analyst"],
} as const satisfies Record<string, StaffRole[]>;

export type Permission = keyof typeof PERMISSIONS;

export const can = (role: StaffRole, p: Permission) =>
  (PERMISSIONS[p] as readonly StaffRole[]).includes(role);

export type TwoStepState = "ok" | "verify" | "enrol";

/** The signed-in staff member and whether this session still owes the second sign-in step. */
export async function getStaffGate(
  h?: Headers,
): Promise<{ staff: StaffContext; step: TwoStepState; sessionId: string } | null> {
  const session = await auth.api.getSession({
    headers: h ?? (await headers()),
    query: { disableCookieCache: true },
  });
  if (!session) return null;
  const [row] = await db
    .select({
      s: schema.staff,
      enabledAt: schema.staffTwoStep.enabledAt,
      verified: schema.staffTwoStepSessions.sessionId,
    })
    .from(schema.staff)
    .leftJoin(schema.staffTwoStep, eq(schema.staffTwoStep.userId, schema.staff.userId))
    .leftJoin(
      schema.staffTwoStepSessions,
      eq(schema.staffTwoStepSessions.sessionId, session.session.id),
    )
    .where(eq(schema.staff.userId, session.user.id))
    .limit(1);
  if (!row || !row.s.active) return null;
  const step: TwoStepState = row.enabledAt
    ? row.verified
      ? "ok"
      : "verify"
    : (await getStaffSecurity()).requireTwoStep
      ? "enrol"
      : "ok";
  return {
    staff: {
      userId: session.user.id,
      name: row.s.displayName,
      email: session.user.email,
      role: row.s.role,
      cinemaId: row.s.cinemaId,
    },
    step,
    sessionId: session.session.id,
  };
}

export async function getStaff(h?: Headers): Promise<StaffContext | null> {
  const g = await getStaffGate(h);
  return g?.step === "ok" ? g.staff : null;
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
    ip: await clientIp().then(
      (ip) => (ip === "local" ? null : ip),
      () => null,
    ),
  });
}
