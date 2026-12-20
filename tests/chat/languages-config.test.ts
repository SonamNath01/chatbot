import { beforeEach, describe, expect, it } from "vitest";
import { GET } from "@/app/api/chat/config/route";
import { putSetting } from "@/lib/settings";
import { setup } from "../bot/helpers";

beforeEach(setup);

const codes = async () => {
  const res = await GET(new Request("http://localhost/api/chat/config"), {
    params: Promise.resolve({}),
  });
  return ((await res.json()) as { languages: { code: string }[] }).languages.map((l) => l.code);
};

describe("chat language menu", () => {
  it("lists only live languages", async () => {
    expect(await codes()).toEqual(["en", "hi", "gu"]);
    await putSetting("languages", { mr: { status: "live" } });
    expect(await codes()).toEqual(["en", "hi", "gu", "mr"]);
  });
});
