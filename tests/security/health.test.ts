import { describe, expect, it } from "vitest";
import { GET } from "@/app/api/health/route";

describe("health probe", () => {
  it("pings the database and reveals nothing else", async () => {
    const res = await GET();
    expect(res.status).toBe(200);
    expect(Object.keys(await res.json()).sort()).toEqual(["db", "ok"]);
  });
});
