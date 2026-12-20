import { readdirSync } from "node:fs";
import path from "node:path";
import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { LOCALE_PAGES, proxy } from "@/proxy";

const get = (p: string) => proxy(new NextRequest(`http://localhost:3000${p}`));

describe("unknown pages return 404", () => {
  it("knows every top-level page folder", () => {
    const dirs = readdirSync(path.resolve(__dirname, "../../src/app/[locale]"), {
      withFileTypes: true,
    })
      .filter((d) => d.isDirectory() && !d.name.startsWith("["))
      .map((d) => d.name)
      .sort();
    expect([...LOCALE_PAGES].sort()).toEqual(dirs);
  });

  it.each([
    ["/en/zzz-missing", 404],
    ["/hi/no/such/page", 404],
    ["/en", 200],
    ["/gu/movies/any-slug", 200],
    ["/api/chat/config", 200],
    ["/admin/sign-in", 200],
    ["/embed/chat", 200],
    ["/admin", 307],
    ["/admin/insights", 307],
    ["/admin/two-step", 307],
  ])("%s → %i", async (p, status) => {
    expect((await get(p)).status).toBe(status);
  });

  it("lets a request with a session cookie through to the admin", async () => {
    const res = await proxy(
      new NextRequest("http://localhost:3000/admin", {
        headers: { cookie: "better-auth.session_token=x" },
      }),
    );
    expect(res.status).toBe(200);
  });
});
