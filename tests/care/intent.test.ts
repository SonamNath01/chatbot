import { describe, expect, it } from "vitest";
import { careIntent } from "@/lib/care/intent";

describe("careIntent", () => {
  it("spots complaints in three languages", () => {
    for (const t of [
      "I want to complain",
      "raise a grievance",
      "मुझे शिकायत करनी है",
      "મારે ફરિયાદ કરવી છે",
      "shikayat karni hai",
    ])
      expect(careIntent(t)?.tool).toBe("raise_complaint");
  });
  it("tracks by reference or by asking", () => {
    expect(careIntent("what's happening with mc-2612-abc234?")).toEqual({
      tool: "track_complaint",
      args: { reference: "MC-2612-ABC234" },
    });
    expect(careIntent("track my complaint")?.tool).toBe("track_complaint");
  });
  it("takes the next WhatsApp message as the description", () => {
    expect(careIntent("The refund for my booking never came", "complaint")).toEqual({
      tool: "raise_complaint",
      args: { category: "refund", description: "The refund for my booking never came" },
    });
  });
  it("opens privacy choices", () => {
    expect(careIntent("stop sending offers")?.tool).toBe("privacy_choices");
    expect(careIntent("manage my consent")?.tool).toBe("privacy_choices");
  });
  it("leaves booking talk alone", () => {
    for (const t of ["2 tickets for tonight", "cancel my booking IVAB23CD", "offers?"])
      expect(careIntent(t)).toBeNull();
  });
});
