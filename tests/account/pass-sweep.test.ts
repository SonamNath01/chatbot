import { describe, expect, it } from "vitest";
import { activatePass } from "@/lib/account/orders";
import { sweepPasses } from "@/lib/account/jobs";
import { getProfile } from "@/lib/account/profile";
import { accountFixtures, PHONE } from "./helpers";

describe("Max Pass sweep", () => {
  it("expires a lapsed pass once, and a renewal brings it back", async () => {
    await accountFixtures();
    const start = new Date(Date.now() - 40 * 86400_000);
    await activatePass(PHONE, start);
    expect(await sweepPasses()).toBe(1);
    expect((await getProfile(PHONE))?.pass?.status).toBe("expired");
    expect(await sweepPasses()).toBe(0);
    await activatePass(PHONE);
    expect(await sweepPasses()).toBe(0);
    expect((await getProfile(PHONE))?.pass?.status).toBe("active");
  });
});
