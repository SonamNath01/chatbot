import { beforeAll, describe, expect, it, vi } from "vitest";
import { istDateKey } from "@/lib/time";
import { resetFixtures } from "../helpers/fixtures";

vi.mock("next/headers", () => ({
  headers: async () => new Headers({ "x-real-ip": `mcp-${Math.random()}` }),
  cookies: async () => ({ get: () => undefined }),
}));

const mcp = await import("@/app/api/mcp/route");
let fx: Awaited<ReturnType<typeof resetFixtures>>;
beforeAll(async () => {
  fx = await resetFixtures();
});

const rpc = async (body: unknown) => {
  const res = await mcp.POST(
    new Request("http://x/api/mcp", { method: "POST", body: JSON.stringify(body) }),
  );
  return { status: res.status, json: res.status === 202 ? null : await res.json() };
};
const call = (name: string, args: Record<string, unknown> = {}) =>
  rpc({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } });

describe("MCP endpoint", () => {
  it("initialises and lists read-only tools", async () => {
    const init = await rpc({ jsonrpc: "2.0", id: 1, method: "initialize", params: {} });
    expect(init.json.result.serverInfo.name).toBeTruthy();
    const list = await rpc({ jsonrpc: "2.0", id: 2, method: "tools/list" });
    const tools = list.json.result.tools as {
      name: string;
      annotations: { readOnlyHint: boolean };
    }[];
    expect(tools.map((t) => t.name).sort()).toEqual([
      "booking_link",
      "get_showtimes",
      "list_cinemas",
      "list_films",
      "list_offers",
    ]);
    expect(tools.every((t) => t.annotations.readOnlyHint)).toBe(true);
  });

  it("answers films, showtimes and a booking link", async () => {
    const films = await call("list_films");
    expect(
      films.json.result.structuredContent.result.some(
        (f: { title: string }) => f.title === fx.film.title,
      ),
    ).toBe(true);
    const shows = await call("get_showtimes", {
      film: fx.film.title,
      date: istDateKey(fx.show.startsAt),
    });
    expect(JSON.stringify(shows.json.result.structuredContent.result)).toContain(fx.show.id);
    const link = await call("booking_link", { show_id: fx.show.id });
    expect(link.json.result.structuredContent.result.url).toMatch(
      new RegExp(`/en/book/${fx.show.id}$`),
    );
  });

  it("rejects bad input without leaking internals", async () => {
    expect((await call("booking_link", { show_id: "not-a-uuid" })).json.result.isError).toBe(true);
    expect((await call("hold_seats")).json.error.code).toBe(-32602);
    expect((await rpc({ jsonrpc: "2.0", id: 3, method: "admin/dump" })).json.error.code).toBe(
      -32601,
    );
    expect((await rpc({ nope: true })).json.error.code).toBe(-32600);
    expect((await rpc({ jsonrpc: "2.0", method: "notifications/initialized" })).status).toBe(202);
    const bad = await mcp.POST(new Request("http://x/api/mcp", { method: "POST", body: "{" }));
    expect(bad.status).toBe(400);
    expect(mcp.GET().status).toBe(405);
  });

  it("caps batches at ten", async () => {
    const r = await rpc(
      Array.from({ length: 25 }, (_, i) => ({ jsonrpc: "2.0", id: i, method: "ping" })),
    );
    expect(r.json).toHaveLength(10);
  });
});
