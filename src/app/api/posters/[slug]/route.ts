import { getFilm } from "@/lib/catalog";
import { posterSvg } from "@/lib/posters";

/** Standalone poster/backdrop SVG for chat, email and WhatsApp. */
export async function GET(req: Request, ctx: RouteContext<"/api/posters/[slug]">) {
  const { slug } = await ctx.params;
  const film = await getFilm(slug.replace(/\.svg$/, ""));
  if (!film) return new Response("Not found", { status: 404 });
  const variant = new URL(req.url).searchParams.get("variant") === "wide" ? "wide" : "poster";
  return new Response(posterSvg(film, { variant, fonts: "system" }), {
    headers: { "content-type": "image/svg+xml; charset=utf-8", "cache-control": "public, max-age=86400, s-maxage=604800, stale-while-revalidate=604800" },
  });
}
