import { sql } from "drizzle-orm";
import { db } from "@/db";
import { adminRoute } from "@/lib/admin/guard";

export const GET = adminRoute("inbox", async () => {
  const [row] = (await db.execute(
    sql`select count(*)::int as waiting from conversations where status = 'waiting_human'`,
  )) as unknown as { waiting: number }[];
  return Response.json(
    { waiting: Number(row?.waiting ?? 0) },
    { headers: { "cache-control": "no-store" } },
  );
});
