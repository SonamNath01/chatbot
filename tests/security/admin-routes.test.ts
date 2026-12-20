import { beforeAll, describe, expect, it, vi } from "vitest";
import { db, schema } from "@/db";
import { resetFixtures } from "../helpers/fixtures";
import { clearStaffUsers, signInAs } from "./admin-session";

vi.mock("next/headers", () => ({
  headers: async () => new Headers(),
  cookies: async () => ({ get: () => undefined }),
}));

const customer = await import("@/app/api/admin/inbox/[id]/customer/route");
const analytics = await import("@/app/api/admin/analytics/export/route");
const bookings = await import("@/app/api/admin/bookings/export/route");

describe("new admin routes", () => {
  let conv = "";
  beforeAll(async () => {
    await resetFixtures();
    await clearStaffUsers();
    [{ id: conv }] = await db
      .insert(schema.conversations)
      .values({ channel: "web" })
      .returning({ id: schema.conversations.id });
  });

  it("match the role matrix", async () => {
    const routes: [string, (c: string) => Promise<Response>, string[]][] = [
      [
        "inbox customer panel",
        (cookie) =>
          customer.GET(new Request("http://x", { headers: { cookie } }), {
            params: Promise.resolve({ id: conv }),
          }),
        ["box_office", "manager", "super_admin"],
      ],
      [
        "analytics export",
        (cookie) =>
          analytics.GET(new Request("http://x?section=daily", { headers: { cookie } }), {}),
        ["analyst", "manager", "super_admin"],
      ],
      [
        "bookings export",
        (cookie) => bookings.GET(new Request("http://x", { headers: { cookie } }), {}),
        ["analyst", "box_office", "manager", "super_admin"],
      ],
    ];
    for (const [name, call] of routes) expect((await call("")).status, name).toBe(401);
    for (const role of ["analyst", "box_office", "manager", "super_admin"] as const) {
      const { cookie } = (await signInAs(role))!;
      for (const [name, call, allowed] of routes)
        expect((await call(cookie)).status, `${role} ${name}`).toBe(
          allowed.includes(role) ? 200 : 403,
        );
    }
  });
});
