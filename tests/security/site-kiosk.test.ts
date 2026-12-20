import { describe, expect, it, vi } from "vitest";

const jar = new Map([
  ["ivl_sid", "a".repeat(32)],
  ["better-auth.session_token", "tok"],
  ["ivl_locale", "en"],
]);
vi.mock("next/headers", () => ({
  headers: async () => new Headers(),
  cookies: async () => ({
    getAll: () => [...jar].map(([name, value]) => ({ name, value })),
    delete: (name: string) => jar.delete(name),
  }),
}));

describe("lobby kiosk", () => {
  it("gives the next guest a fresh session instead of the last guest's", async () => {
    const { endKioskSession } = await import("@/components/site/actions");
    await endKioskSession();
    expect([...jar.keys()]).toEqual(["ivl_locale"]);
  });
});
