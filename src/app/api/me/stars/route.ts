import { sql } from "drizzle-orm";
import { db } from "@/db";
import { ok, rateLimit, route } from "@/lib/http";

/** Cast names from the films catalogue (TMDB snapshot), for "Follow a star". */
export const GET = route(async (req: Request) => {
  await rateLimit("me-stars", 60, 60);
  const q = (new URL(req.url).searchParams.get("q") ?? "").trim().slice(0, 40);
  const rows = await db.execute<{ name: string; films: number }>(sql`
    select c->>'name' as name, count(*)::int as films
    from films f, jsonb_array_elements(f.cast) with ordinality as x(c, i)
    where f.status <> 'archived' and x.i <= 8 and (${q} = '' or c->>'name' ilike ${`%${q}%`})
    group by 1 order by 2 desc, 1 limit 12`);
  return ok({ stars: [...rows] });
});
