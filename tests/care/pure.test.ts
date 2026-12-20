import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { nchCategory, verifyNchSignature } from "@/lib/care/nch";
import { sniffImage } from "@/lib/care/storage";
import { refundProgress, ticketVerdict } from "@/lib/care/trackers";

const NOW = new Date("2026-12-20T12:00:00Z");

describe("ticketVerdict", () => {
  const later = new Date("2026-12-20T18:00:00Z");
  it("passes a paid ticket for a show that hasn't ended", () =>
    expect(ticketVerdict("paid", later, NOW)).toBeNull());
  it("flags used, cancelled, unpaid and finished shows", () => {
    expect(ticketVerdict("checked_in", later, NOW)).toBe("used");
    expect(ticketVerdict("cancelled", later, NOW)).toBe("cancelled");
    expect(ticketVerdict("refunded", later, NOW)).toBe("cancelled");
    expect(ticketVerdict("pending", later, NOW)).toBe("unpaid");
    expect(ticketVerdict("paid", new Date("2026-12-20T11:00:00Z"), NOW)).toBe("over");
  });
});

describe("refundProgress", () => {
  it("shows a raised refund", () => {
    const p = refundProgress(
      { status: "requested", timeline: [{ at: "2026-12-19T10:00:00Z", status: "requested" }] },
      NOW,
    );
    expect(p.steps.map((s) => s.done)).toEqual([true, false, false, false]);
    expect(p.creditBy).toBeNull();
  });
  it("expects the bank credit 7 working days after processing", () => {
    const p = refundProgress(
      {
        status: "processed",
        timeline: [
          { at: "2026-12-18T10:00:00Z", status: "requested" },
          { at: "2026-12-18T10:00:01Z", status: "processing" },
          { at: "2026-12-18T10:00:02Z", status: "processed" },
        ],
      },
      NOW,
    );
    expect(p.steps.map((s) => s.done)).toEqual([true, true, true, false]);
    expect(p.creditBy?.slice(0, 10)).toBe("2026-12-29");
    const later = refundProgress(
      { status: "processed", timeline: [{ at: "2026-12-01T10:00:00Z", status: "processed" }] },
      NOW,
    );
    expect(later.steps.every((s) => s.done)).toBe(true);
  });
  it("reports failures", () =>
    expect(refundProgress({ status: "failed", timeline: [] }, NOW).failed).toBe(true));
});

describe("sniffImage", () => {
  it("accepts JPEG, PNG and WebP by their bytes", () => {
    expect(sniffImage(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe("image/jpeg");
    expect(sniffImage(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))).toBe(
      "image/png",
    );
    expect(sniffImage(new TextEncoder().encode("RIFF\0\0\0\0WEBPVP8 "))).toBe("image/webp");
  });
  it("rejects anything else, whatever it claims to be", () => {
    expect(sniffImage(new TextEncoder().encode("<svg onload=alert(1)>"))).toBeNull();
    expect(sniffImage(new TextEncoder().encode("%PDF-1.7"))).toBeNull();
    expect(sniffImage(new Uint8Array())).toBeNull();
  });
});

describe("NCH inbound", () => {
  const body = JSON.stringify({ docketNumber: "NCH123", description: "Money deducted twice" });
  const sig = `sha256=${createHmac("sha256", "s3cret").update(body).digest("hex")}`;
  it("checks the signature over the raw body", () => {
    expect(verifyNchSignature(body, sig, "s3cret")).toBe(true);
    expect(verifyNchSignature(body + " ", sig, "s3cret")).toBe(false);
    expect(verifyNchSignature(body, sig, undefined)).toBe(false);
    expect(verifyNchSignature(body, null, "s3cret")).toBe(false);
  });
  it("maps the complaint into our categories", () => {
    const c = (natureOfComplaint: string, description = "details here") => ({
      docketNumber: "x",
      natureOfComplaint,
      description,
    });
    expect(nchCategory(c("Refund not received"))).toBe("refund");
    expect(nchCategory(c("", "amount debited but no ticket"))).toBe("payment");
    expect(nchCategory(c("Deficiency in service", "rude staff at counter"))).toBe("staff");
    expect(nchCategory(c("General"))).toBe("other");
  });
});
