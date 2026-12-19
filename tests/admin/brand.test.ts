import { describe, expect, it, vi } from "vitest";

vi.mock("next/cache", () => ({ cacheLife: () => {}, cacheTag: () => {} }));
const { brandCss, DEFAULT_BRAND } = await import("@/lib/admin/site-settings");

describe("brand CSS", () => {
  it("is empty for the defaults", () => {
    expect(brandCss(DEFAULT_BRAND)).toBe("");
  });

  it("re-points tokens, swaps the logo and hides the mascot", () => {
    const css = brandCss({
      ...DEFAULT_BRAND,
      accent: "#ff0066",
      logoUrl: "/brand/logo.svg",
      mascot: false,
    });
    expect(css).toContain(":root{--color-amber:#ff0066}");
    expect(css).toContain('url("/brand/logo.svg")');
    expect(css).toContain("[data-maxi-mascot]{display:none!important}");
  });

  it("drops anything that is not a plain colour or URL", () => {
    const css = brandCss({
      ...DEFAULT_BRAND,
      accent: "red;}body{display:none",
      logoUrl: 'https://x.example/a.png")}body{display:none',
    });
    expect(css).toBe("");
  });
});
