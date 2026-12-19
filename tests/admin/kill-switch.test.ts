import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { setLLMForTesting } from "@/lib/ai/gemini";
import { getBaseBotSettings, putSetting } from "@/lib/settings";
import { chat, setup, stubLLM } from "../bot/helpers";

beforeEach(setup);
afterEach(() => setLLMForTesting(null));

describe("AI kill switch", () => {
  it("keeps Maxi answering in quick-help mode without calling the model", async () => {
    const llm = stubLLM(() => ({ text: "From the model." }));
    setLLMForTesting(llm);
    await putSetting("bot", { ...(await getBaseBotSettings()), aiEnabled: false });
    const c = chat();
    const t = await c.say("Is there parking?");
    expect(llm.requests).toHaveLength(0);
    expect(t.text).toContain("free parking");
    const free = await c.say("tell me something about the films tonight");
    expect(llm.requests).toHaveLength(0);
    expect(free.error).toBe(false);
  });

  it("uses the model again once switched back on", async () => {
    const llm = stubLLM(() => ({ text: "From the model." }));
    setLLMForTesting(llm);
    await putSetting("bot", { ...(await getBaseBotSettings()), aiEnabled: true });
    const t = await chat().say("tell me something about the films tonight");
    expect(llm.requests.length).toBeGreaterThan(0);
    expect(t.text).toBe("From the model.");
  });
});
