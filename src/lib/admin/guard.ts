import "server-only";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { ZodError } from "zod";
import { isBookingError } from "@/lib/booking/errors";
import { fail } from "@/lib/http";
import {
  AuthzError,
  can,
  getStaffGate,
  requireStaff,
  type Permission,
  type StaffContext,
} from "@/lib/staff";

/** For pages: the signed-in staff member, or a redirect to sign-in. */
export async function pageStaff(): Promise<StaffContext> {
  const gate = await getStaffGate();
  if (!gate) redirect("/admin/sign-in");
  if (gate.step !== "ok") redirect("/admin/two-step");
  return gate.staff;
}

export async function pageStaffWith(
  permission: Permission,
): Promise<{ staff: StaffContext; allowed: boolean }> {
  const staff = await pageStaff();
  return { staff, allowed: can(staff.role, permission) };
}

/** For route handlers: authorise, then run. Errors become `{ error }` JSON. */
export function adminRoute<C>(
  permission: Permission,
  fn: (staff: StaffContext, req: Request, ctx: C) => Promise<Response>,
) {
  return async (req: Request, ctx: C) => {
    try {
      const staff = await requireStaff(permission, req.headers);
      return await fn(staff, req, ctx);
    } catch (e) {
      return fail(e);
    }
  };
}

export type ActionResult<T = undefined> =
  | { ok: true; data?: T; message?: string }
  | { ok: false; error: string; fields?: Record<string, string> };

/** For server actions: authorise, run, and turn known errors into a friendly result. */
export async function runAction<T>(
  permission: Permission,
  fn: (staff: StaffContext) => Promise<T>,
): Promise<ActionResult<T>> {
  try {
    const staff = await requireStaff(permission);
    const data = await fn(staff);
    return { ok: true, data };
  } catch (e) {
    if (e instanceof AuthzError)
      return {
        ok: false,
        error:
          e.status === 401 ? "Your session has ended. Sign in again." : "Your role can't do that.",
      };
    if (e instanceof ActionError) return { ok: false, error: e.message, fields: e.fields };
    if (e instanceof ZodError)
      return {
        ok: false,
        error: e.issues[0]?.message ?? "Some details look off.",
        fields: Object.fromEntries(e.issues.map((i) => [i.path.join("."), i.message])),
      };
    const err = e as { code?: string; message?: string; cause?: { code?: string } };
    if (err?.code === "23505" || err?.cause?.code === "23505")
      return { ok: false, error: "That already exists. Use a different code or name." };
    if (isBookingError(e)) return { ok: false, error: e.message };
    console.error("[admin action]", err?.message ?? e);
    return { ok: false, error: "Something went wrong. Nothing was changed." };
  }
}

export class ActionError extends Error {
  constructor(
    message: string,
    public fields?: Record<string, string>,
  ) {
    super(message);
  }
}

/** Managers and box office only see their own cinema. */
export function scopeCinema(staff: StaffContext, requested?: string | null) {
  if (staff.role === "super_admin" || staff.role === "analyst") return requested || null;
  return staff.cinemaId ?? requested ?? null;
}

export function assertCinemaScope(staff: StaffContext, cinemaId: string) {
  if (
    (staff.role === "manager" || staff.role === "box_office") &&
    staff.cinemaId &&
    staff.cinemaId !== cinemaId
  )
    throw new ActionError("That belongs to another cinema.");
}

/** Public pages read films, shows, cinemas and offers: drop every cached render after a catalogue change. */
export function catalogChanged() {
  revalidatePath("/", "layout");
}
