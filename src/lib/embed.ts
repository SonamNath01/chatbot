import { eq } from "drizzle-orm";
import { db, schema } from "@/db";

/** The client sites allowed to frame Maxi (settings row `embed`). Edited in Admin → Website widget. */
export interface EmbedSettings {
  origins: string[];
}

export const EMBED_KEY = "embed";
export const EMBED_LANGS = ["auto", "en", "hi", "gu"] as const;
export const EMBED_THEMES = ["auto", "dark", "light"] as const;

/** "https://www.client.in/home" → "https://www.client.in". https only, except localhost for testing. */
export function normaliseOrigin(input: string): string | null {
  let u: URL;
  try {
    u = new URL(input.trim());
  } catch {
    return null;
  }
  if (u.username || u.password) return null;
  if (["localhost", "127.0.0.1"].includes(u.hostname) && /^https?:$/.test(u.protocol))
    return u.origin;
  if (u.protocol !== "https:" || !/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(u.hostname)) return null;
  return u.origin;
}

let cache: { at: number; origins: string[] } | null = null;

export async function embedOrigins(): Promise<string[]> {
  if (cache && performance.now() - cache.at < 15_000) return cache.origins;
  try {
    const row = await db.query.settings.findFirst({ where: eq(schema.settings.key, EMBED_KEY) });
    const saved = (row?.value as Partial<EmbedSettings> | undefined)?.origins ?? [];
    cache = {
      at: performance.now(),
      origins: saved.map(normaliseOrigin).filter((o): o is string => !!o),
    };
  } catch {
    return cache?.origins ?? [];
  }
  return cache.origins;
}

export const forgetEmbedOrigins = () => {
  cache = null;
};

export const frameAncestors = (origins: string[]) =>
  ["frame-ancestors 'self'", ...origins].join(" ");

/** The page that framed Maxi, if it may: the site itself or a listed client origin. */
export function allowedParent(host: unknown, self: string, origins: string[]) {
  if (typeof host !== "string") return null;
  const o = normaliseOrigin(host);
  return o && (o === self || origins.includes(o)) ? o : null;
}
