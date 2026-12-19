import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { db, schema } from "@/db";
import { encryptField } from "@/lib/fieldcrypt";
import { putSetting } from "@/lib/settings";
import { getStaff, getStaffGate } from "@/lib/staff";
import { resetFixtures } from "../helpers/fixtures";
import { clearStaffUsers, signInAs } from "../security/admin-session";

describe("two-step sign-in", () => {
  beforeEach(async () => {
    await resetFixtures();
    await clearStaffUsers();
  });

  it("holds an enrolled member at the second step until this session verifies", async () => {
    const s = (await signInAs("manager"))!;
    const h = new Headers({ cookie: s.cookie });
    expect((await getStaffGate(h))?.step).toBe("ok");

    await db
      .insert(schema.staffTwoStep)
      .values({ userId: s.id, secretEnc: encryptField("JBSWY3DPEHPK3PXP"), enabledAt: new Date() });
    const gate = (await getStaffGate(h))!;
    expect(gate.step).toBe("verify");
    expect(await getStaff(h)).toBeNull();

    await db.insert(schema.staffTwoStepSessions).values({ sessionId: gate.sessionId });
    expect((await getStaff(h))?.userId).toBe(s.id);
  });

  it("asks unenrolled staff to set it up once it is required", async () => {
    const s = (await signInAs("box_office"))!;
    await putSetting("staff_security", { requireTwoStep: true });
    const h = new Headers({ cookie: s.cookie });
    expect((await getStaffGate(h))?.step).toBe("enrol");
    expect(await getStaff(h)).toBeNull();
    await db.delete(schema.settings).where(eq(schema.settings.key, "staff_security"));
    expect((await getStaffGate(h))?.step).toBe("ok");
  });
});
