import { hashPassword } from "better-auth/crypto";
import { like } from "drizzle-orm";
import { db, schema } from "@/db";
import { auth } from "@/lib/auth";
import type { StaffRole } from "@/lib/types";

const base = process.env.BETTER_AUTH_URL ?? "http://localhost:3000";
const PASSWORD = "staff-password-123";
let ip = 0;
const state = globalThis as { staffCookie?: string };

export const authCall = (path: string, body: unknown, cookie = "") =>
  auth.handler(
    new Request(`${base}/api/auth${path}`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: base,
        "x-forwarded-for": `10.8.${Math.floor(++ip / 250)}.${ip % 250}`,
        cookie,
      },
      body: JSON.stringify(body),
    }),
  );

export const cookieOf = (res: Response) =>
  res.headers
    .getSetCookie()
    .map((c) => c.split(";")[0])
    .join("; ");

export async function clearStaffUsers() {
  await db.delete(schema.user).where(like(schema.user.email, "%@staff.test"));
}

/** Creates a staff user and signs them in; server actions then run as them through the mocks below. */
export async function signInAs(role: StaffRole | null, cinemaId: string | null = null) {
  if (!role) {
    state.staffCookie = "";
    return null;
  }
  const id = crypto.randomUUID();
  const email = `${role}-${id.slice(0, 8)}@staff.test`;
  await db
    .insert(schema.user)
    .values({ id, name: role, email, emailVerified: true, role: "staff" });
  await db.insert(schema.account).values({
    id: crypto.randomUUID(),
    accountId: id,
    providerId: "credential",
    userId: id,
    password: await hashPassword(PASSWORD),
  });
  await db.insert(schema.staff).values({ userId: id, role, displayName: role, cinemaId });
  const res = await authCall("/sign-in/email", { email, password: PASSWORD });
  if (res.status !== 200) throw new Error(`sign-in ${res.status}`);
  state.staffCookie = cookieOf(res);
  return { id, email, cookie: state.staffCookie };
}
