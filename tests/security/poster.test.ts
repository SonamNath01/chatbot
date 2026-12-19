import { describe, expect, it } from "vitest";
import { posterSvg, type PosterFilm } from "@/lib/posters";

const evil = '"/><script>alert(1)</script><x a="';
const film: PosterFilm = {
  slug: `x${evil}`,
  title: `<img src=x onerror=alert(1)>`,
  tagline: evil,
  palette: {
    ground: evil,
    ink: "red;}</style><script>1</script>",
    accent: "url(javascript:alert(1))",
    motif: "circle",
  },
  certificate: evil,
  originalLanguage: "Hindi",
  genres: [],
  cast: [{ name: evil, role: "x" }],
  crew: [{ name: evil, job: "Director" }],
};

describe("poster SVG", () => {
  it.each(["poster", "wide"] as const)("cannot be broken out of by film fields (%s)", (variant) => {
    const svg = posterSvg(film, { variant });
    expect(svg).not.toMatch(/<script|<img|javascript:/i);
    expect(svg.match(/<svg/g)).toHaveLength(1);
  });

  it("keeps real hex palettes", () => {
    const svg = posterSvg({
      ...film,
      palette: { ground: "#E2572B", ink: "#1C1410", accent: "#F4D9A8", motif: "circle" },
    });
    expect(svg).toContain('fill="#E2572B"');
  });
});
