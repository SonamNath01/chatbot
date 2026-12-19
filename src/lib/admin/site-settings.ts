import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { getSetting } from "@/lib/settings";

export interface Brand {
  accent: string;
  accentInk: string;
  background: string;
  text: string;
  logoUrl: string;
  mascot: boolean;
}

export const DEFAULT_BRAND: Brand = {
  accent: "#f3b65b",
  accentInk: "#1d1407",
  background: "#0a0a09",
  text: "#f4f1ea",
  logoUrl: "",
  mascot: true,
};

export interface Notice {
  id: string;
  from: string;
  to: string;
  message: { en: string; hi: string; gu: string };
}

export const HEX = /^#[0-9a-f]{6}$/i;
export const LOGO_URL = /^(https:\/\/|\/)[\w.~:/?#=&%-]+$/;

/** CSS that re-points the site's colour tokens. Only validated hex values and URLs reach it. */
export function brandCss(b: Brand) {
  const vars: string[] = [];
  const hex = (name: string, v: string, base: string) => {
    if (HEX.test(v) && v.toLowerCase() !== base) vars.push(`${name}:${v}`);
  };
  hex("--color-amber", b.accent, DEFAULT_BRAND.accent);
  hex("--color-amber-ink", b.accentInk, DEFAULT_BRAND.accentInk);
  hex("--color-bg", b.background, DEFAULT_BRAND.background);
  hex("--color-fg", b.text, DEFAULT_BRAND.text);
  const rules = vars.length ? [`:root{${vars.join(";")}}`] : [];
  if (b.logoUrl && LOGO_URL.test(b.logoUrl))
    rules.push(
      `[data-brand-wordmark]{background:url("${b.logoUrl}") left center/contain no-repeat}[data-brand-wordmark]>*{visibility:hidden}`,
    );
  if (!b.mascot) rules.push(`[data-maxi-mascot]{display:none!important}`);
  return rules.join("");
}

/** What every public page needs from admin settings, cached until an admin saves. */
export async function publicSiteSettings() {
  "use cache";
  cacheLife("hours");
  cacheTag("site-settings");
  const [brand, { items }] = await Promise.all([
    getSetting("brand", DEFAULT_BRAND),
    getSetting<{ items: Notice[] }>("notices", { items: [] }),
  ]);
  return { brand, notices: items };
}
