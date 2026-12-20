import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { staffCanSee } from "@/lib/care/complaints";
import { getEvidence } from "@/lib/care/storage";
import { HttpError, route } from "@/lib/http";
import { requireStaff } from "@/lib/staff";

/** Evidence photos are private: staff who can see the complaint only, never cached publicly. */
export const GET = route(
  async (req: Request, ctx: RouteContext<"/api/complaints/[ref]/evidence/[key]">) => {
    const staff = await requireStaff("inbox", req.headers);
    const { ref, key } = await ctx.params;
    const c = await db.query.complaints.findFirst({ where: eq(schema.complaints.ref, ref) });
    const item = c?.evidence.find((e) => e.key === `${c.id}/${key}`);
    if (!c || !item || !staffCanSee(staff, c)) throw new HttpError(404, "NOT_FOUND", "Not found.");
    const bytes = await getEvidence(item.key);
    if (!bytes) throw new HttpError(404, "NOT_FOUND", "Not found.");
    return new Response(bytes as BodyInit, {
      headers: {
        "content-type": item.mime,
        "cache-control": "private, no-store",
        "x-content-type-options": "nosniff",
        "content-disposition": "inline",
      },
    });
  },
);
