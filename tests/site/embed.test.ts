import { beforeEach, describe, expect, it } from "vitest";
import {
  EMBED_KEY,
  allowedParent,
  embedOrigins,
  forgetEmbedOrigins,
  frameAncestors,
  normaliseOrigin,
} from "@/lib/embed";
import { putSetting } from "@/lib/settings";
import { resetFixtures } from "../helpers/fixtures";

describe("embed origins", () => {
  it.each([
    ["https://www.client.in", "https://www.client.in"],
    ["https://www.client.in/home?x=1#top", "https://www.client.in"],
    ["  https://Client.IN:8443/ ", "https://client.in:8443"],
    ["http://localhost:4000", "http://localhost:4000"],
    ["http://127.0.0.1", "http://127.0.0.1"],
  ])("%s → %s", (input, origin) => expect(normaliseOrigin(input)).toBe(origin));

  it.each([
    "http://www.client.in",
    "https://*.client.in",
    "https://user:pass@client.in",
    "javascript:alert(1)",
    "data:text/html,x",
    "client.in",
    "https://intranet",
    "https://client.in;frame-ancestors *",
    "https://client.in 'unsafe-inline'",
  ])("rejects %s", (input) => expect(normaliseOrigin(input)).toBeNull());

  it("builds frame-ancestors from the list", () => {
    expect(frameAncestors([])).toBe("frame-ancestors 'self'");
    expect(frameAncestors(["https://a.in", "https://b.in"])).toBe(
      "frame-ancestors 'self' https://a.in https://b.in",
    );
  });

  it("accepts only the site itself or a listed parent", () => {
    const self = "https://maxcinema.in";
    const list = ["https://www.client.in"];
    expect(allowedParent(self, self, list)).toBe(self);
    expect(allowedParent("https://www.client.in/", self, list)).toBe("https://www.client.in");
    expect(allowedParent("https://evil.in", self, list)).toBeNull();
    expect(allowedParent(["https://www.client.in"], self, list)).toBeNull();
    expect(allowedParent(undefined, self, list)).toBeNull();
  });
});

describe("embed settings", () => {
  beforeEach(async () => {
    await resetFixtures();
    forgetEmbedOrigins();
  });

  it("reads the saved list and drops anything that isn't a clean origin", async () => {
    expect(await embedOrigins()).toEqual([]);
    await putSetting(EMBED_KEY, {
      origins: ["https://www.client.in", "https://*.bad.in", "http://plain.in"],
    });
    forgetEmbedOrigins();
    expect(await embedOrigins()).toEqual(["https://www.client.in"]);
  });
});
