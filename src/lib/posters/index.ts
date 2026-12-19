import type { FilmPalette } from "@/lib/types";

export interface PosterFilm {
  slug: string;
  title: string;
  palette: FilmPalette;
  certificate: string;
  originalLanguage: string;
  genres: string[];
  cast: { name: string; role: string }[];
  crew: { name: string; job: string }[];
  tagline?: string;
  isReRelease?: boolean;
  releaseDate?: string;
}

export interface PosterOptions {
  variant?: "poster" | "wide";
  /** "web" uses the site's CSS font variables (inline SVG); "system" embeds font stacks (standalone files). */
  fonts?: "web" | "system";
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" })[c]!);

function fontStacks(mode: "web" | "system") {
  return mode === "web"
    ? { display: "var(--font-display)", sans: "var(--font-sans)", mono: "var(--font-mono)" }
    : { display: "'Instrument Serif', 'Times New Roman', Georgia, serif", sans: "'Instrument Sans', 'Helvetica Neue', Arial, sans-serif", mono: "'JetBrains Mono', Menlo, Consolas, monospace" };
}

function wrapTitle(title: string, maxChars: number) {
  const words = title.split(/\s+/);
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    if (!cur) cur = w;
    else if ((cur + " " + w).length <= maxChars) cur += " " + w;
    else {
      lines.push(cur);
      cur = w;
    }
  }
  if (cur) lines.push(cur);
  return lines;
}

function motif(p: FilmPalette, id: string, w: number, h: number, cx: number, cy: number, scale: number) {
  const { ink, accent, ground } = p;
  const S = (n: number) => (n * scale).toFixed(1);
  switch (p.motif) {
    case "circle":
      return `<circle cx="${cx}" cy="${cy}" r="${S(118)}" fill="${accent}"/><circle cx="${cx + 38 * scale}" cy="${cy - 26 * scale}" r="${S(118)}" fill="none" stroke="${ink}" stroke-width="${S(1.4)}"/>`;
    case "horizon": {
      const lines = Array.from({ length: 14 }, (_, i) => {
        const y = cy + 12 * scale + i * i * 1.6 * scale;
        return y < h ? `<line x1="0" x2="${w}" y1="${y.toFixed(1)}" y2="${y.toFixed(1)}" stroke="${ink}" stroke-width="${S(0.8)}" opacity="${(0.15 + i * 0.05).toFixed(2)}"/>` : "";
      }).join("");
      return `<clipPath id="${id}-sun"><rect x="0" y="0" width="${w}" height="${cy}"/></clipPath><circle cx="${cx}" cy="${cy}" r="${S(76)}" fill="${accent}" clip-path="url(#${id}-sun)"/><line x1="0" x2="${w}" y1="${cy}" y2="${cy}" stroke="${ink}" stroke-width="${S(1.6)}"/>${lines}`;
    }
    case "grid": {
      const cols = 5,
        rows = 6,
        gw = 46 * scale,
        gh = 34 * scale,
        gap = 10 * scale;
      const x0 = cx - (cols * gw + (cols - 1) * gap) / 2;
      const y0 = cy - (rows * gh + (rows - 1) * gap) / 2;
      let out = "";
      for (let r = 0; r < rows; r++)
        for (let c = 0; c < cols; c++) {
          const lit = r === 3 && c === 3;
          out += `<rect x="${(x0 + c * (gw + gap)).toFixed(1)}" y="${(y0 + r * (gh + gap)).toFixed(1)}" width="${gw.toFixed(1)}" height="${gh.toFixed(1)}" fill="${lit ? accent : "none"}" stroke="${lit ? accent : ink}" stroke-width="${S(1)}" opacity="${lit ? 1 : 0.55}"/>`;
        }
      return out;
    }
    case "figure":
      return `<circle cx="${cx}" cy="${cy - 70 * scale}" r="${S(34)}" fill="${ink}"/><path d="M${cx - 92 * scale} ${cy + 96 * scale} C${cx - 84 * scale} ${cy - 12 * scale} ${cx + 84 * scale} ${cy - 12 * scale} ${cx + 92 * scale} ${cy + 96 * scale} Z" fill="${ink}"/>${[0, 1, 2]
        .map((i) => `<path d="M${cx - 150 * scale} ${cy + (112 + i * 16) * scale} q${S(37)} ${S(-12)} ${S(75)} 0 t${S(75)} 0 t${S(75)} 0 t${S(75)} 0" fill="none" stroke="${accent}" stroke-width="${S(3)}"/>`)
        .join("")}`;
    case "stripes": {
      const out = Array.from({ length: 9 }, (_, i) => `<rect x="${(-80 + i * 62) * scale + cx - 200 * scale}" y="${cy - 260 * scale}" width="${S(26)}" height="${S(520)}" fill="${i === 4 ? accent : ink}" opacity="${i === 4 ? 1 : 0.85}" transform="rotate(-24 ${cx} ${cy})"/>`).join("");
      return `<clipPath id="${id}-st"><rect x="${cx - 170 * scale}" y="${cy - 150 * scale}" width="${S(340)}" height="${S(300)}"/></clipPath><g clip-path="url(#${id}-st)"><rect x="${cx - 170 * scale}" y="${cy - 150 * scale}" width="${S(340)}" height="${S(300)}" fill="${ground}"/>${out}</g>`;
    }
    case "stack":
      return Array.from({ length: 7 }, (_, i) => {
        const bw = (320 - i * 38) * scale;
        return `<rect x="${(cx - bw / 2).toFixed(1)}" y="${(cy + 110 * scale - i * 34 * scale).toFixed(1)}" width="${bw.toFixed(1)}" height="${S(22)}" fill="${i % 2 ? ink : accent}" opacity="${i % 2 ? 0.9 : 1}"/>`;
      }).join("");
    case "orbit":
      return `${[150, 112, 76]
        .map((r, i) => `<ellipse cx="${cx}" cy="${cy}" rx="${S(r)}" ry="${S(r * 0.42)}" fill="none" stroke="${ink}" stroke-width="${S(1)}" opacity="${0.4 + i * 0.2}" transform="rotate(-18 ${cx} ${cy})"/>`)
        .join("")}<circle cx="${cx}" cy="${cy}" r="${S(30)}" fill="${accent}"/><circle cx="${cx + 132 * scale}" cy="${cy - 52 * scale}" r="${S(7)}" fill="${ink}"/>`;
    case "window":
      return `<path d="M${cx - 92 * scale} ${cy + 120 * scale} V${cy - 40 * scale} A${S(92)} ${S(92)} 0 0 1 ${cx + 92 * scale} ${cy - 40 * scale} V${cy + 120 * scale} Z" fill="${accent}"/><path d="M${cx - 92 * scale} ${cy + 120 * scale} V${cy - 40 * scale} A${S(92)} ${S(92)} 0 0 1 ${cx + 92 * scale} ${cy - 40 * scale} V${cy + 120 * scale}" fill="none" stroke="${ink}" stroke-width="${S(2)}"/><line x1="${cx}" x2="${cx}" y1="${cy - 132 * scale}" y2="${cy + 120 * scale}" stroke="${ink}" stroke-width="${S(2)}"/><line x1="${cx - 92 * scale}" x2="${cx + 92 * scale}" y1="${cy + 30 * scale}" y2="${cy + 30 * scale}" stroke="${ink}" stroke-width="${S(2)}"/><rect x="${cx - 120 * scale}" y="${cy + 120 * scale}" width="${S(240)}" height="${S(10)}" fill="${ink}"/>`;
  }
}

function billing(f: PosterFilm) {
  const parts = [
    f.cast.length ? `STARRING ${f.cast.map((c) => c.name.toUpperCase()).join("  ")}` : "",
    ...f.crew.map((c) => `${c.job.toUpperCase()} ${c.name.toUpperCase()}`),
  ].filter(Boolean);
  return parts.join("   ");
}

function splitBilling(text: string, maxChars: number) {
  return wrapTitle(text, maxChars).slice(0, 3);
}

/** Original typographic poster for a film, from its palette. Same grid, same billing block, every time. */
export function posterSvg(f: PosterFilm, opts: PosterOptions = {}) {
  const variant = opts.variant ?? "poster";
  const F = fontStacks(opts.fonts ?? "system");
  const hex = (c: string, d: string) => (/^#[0-9a-f]{3,8}$/i.test(c) ? c : d);
  const p = { ...f.palette, ground: hex(f.palette.ground, "#EDEDE8"), ink: hex(f.palette.ink, "#111110"), accent: hex(f.palette.accent, "#C8231B") };
  const id = `pv-${f.slug.replace(/[^a-z0-9-]/gi, "")}-${variant}-${opts.fonts ?? "system"}`;
  const director = f.crew.find((c) => c.job === "Director")?.name;
  const year = f.releaseDate?.slice(0, 4);

  if (variant === "wide") {
    const W = 1200,
      H = 675;
    const lines = wrapTitle(f.title, 12);
    const longest = Math.max(...lines.map((l) => l.length));
    const size = Math.min(150, 560 / (longest * 0.46));
    const titleY = H / 2 - ((lines.length - 1) * size * 0.92) / 2 + size * 0.3;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice"><rect width="${W}" height="${H}" fill="${p.ground}"/><clipPath id="${id}-half"><rect x="660" y="0" width="${W - 660}" height="${H}"/></clipPath><g clip-path="url(#${id}-half)">${motif(p, id, W, H, 920, 330, 1.3)}</g><text x="72" y="80" font-family="${F.mono}" font-size="15" letter-spacing="3" fill="${p.ink}" opacity=".75">${esc(director ? `A FILM BY ${director.toUpperCase()}` : "NOW SHOWING")}</text>${lines
      .map((l, i) => `<text x="68" y="${(titleY + i * size * 0.92).toFixed(1)}" font-family="${F.display}" font-size="${size.toFixed(1)}" fill="${p.ink}" letter-spacing="-1.5">${esc(l)}</text>`)
      .join("")}${f.tagline ? `<text x="72" y="${(titleY + (lines.length - 1) * size * 0.92 + 64).toFixed(1)}" font-family="${F.sans}" font-size="22" fill="${p.ink}" opacity=".8">${esc(f.tagline)}</text>` : ""}<text x="72" y="${H - 56}" font-family="${F.mono}" font-size="14" letter-spacing="2.5" fill="${p.ink}" opacity=".7">${esc(`${f.certificate} · ${f.originalLanguage.toUpperCase()}${f.isReRelease ? " · RESTORED" : ""}`)}</text></svg>`;
  }

  const W = 400,
    H = 600;
  const lines = wrapTitle(f.title, 11);
  const longest = Math.max(...lines.map((l) => l.length));
  const size = Math.min(104, 336 / (longest * 0.47));
  const lh = size * 0.9;
  const blockTop = 470 - (lines.length - 1) * lh;
  const billingLines = splitBilling(billing(f), 64);
  const motifTop = 58;
  const motifBottom = blockTop - size * 0.82 - 14;
  const motifScale = Math.min(1, (motifBottom - motifTop) / 285);
  const motifCy = (motifTop + motifBottom) / 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}"><rect width="${W}" height="${H}" fill="${p.ground}"/><clipPath id="${id}-top"><rect x="0" y="0" width="${W}" height="${motifBottom + 4}"/></clipPath><g clip-path="url(#${id}-top)">${motif(p, id, W, H, 200, motifCy, motifScale)}</g><text x="28" y="40" font-family="${F.mono}" font-size="9" letter-spacing="1.8" fill="${p.ink}" opacity=".8">${esc(director ? `A FILM BY ${director.toUpperCase()}` : "")}</text>${f.isReRelease ? `<text x="372" y="40" text-anchor="end" font-family="${F.mono}" font-size="9" letter-spacing="1.8" fill="${p.ink}" opacity=".8">RESTORED${year ? "" : ""}</text>` : ""}${lines
    .map((l, i) => `<text x="25" y="${(blockTop + i * lh).toFixed(1)}" font-family="${F.display}" font-size="${size.toFixed(1)}" fill="${p.ink}" letter-spacing="-0.8">${esc(l)}</text>`)
    .join("")}<line x1="28" x2="372" y1="${blockTop + (lines.length - 1) * lh + 22}" y2="${blockTop + (lines.length - 1) * lh + 22}" stroke="${p.ink}" stroke-width="0.6" opacity=".5"/>${billingLines
    .map((l, i) => `<text x="200" y="${(blockTop + (lines.length - 1) * lh + 38 + i * 10).toFixed(1)}" text-anchor="middle" font-family="${F.sans}" font-stretch="75%" font-size="7.4" letter-spacing=".2" fill="${p.ink}" opacity=".78">${esc(l)}</text>`)
    .join("")}<g font-family="${F.mono}" font-size="9" letter-spacing="1.2" fill="${p.ink}"><rect x="28" y="566" width="${f.certificate.length * 6.4 + 12}" height="16" fill="none" stroke="${p.ink}" stroke-width=".8"/><text x="34" y="577.5">${esc(f.certificate)}</text><text x="372" y="577.5" text-anchor="end" opacity=".8">${esc(f.originalLanguage.toUpperCase())}</text></g></svg>`;
}
