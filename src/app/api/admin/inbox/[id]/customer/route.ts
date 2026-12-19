import { z } from "zod";
import { adminRoute } from "@/lib/admin/guard";
import { getCustomerPanel } from "@/lib/admin/customer";
import { HttpError } from "@/lib/http";

export const GET = adminRoute(
  "inbox",
  async (_staff, _req, ctx: RouteContext<"/api/admin/inbox/[id]/customer">) => {
    const id = z.uuid().parse((await ctx.params).id);
    const panel = await getCustomerPanel(id);
    if (!panel) throw new HttpError(404, "NOT_FOUND", "That conversation is gone.");
    return Response.json(panel, { headers: { "cache-control": "no-store" } });
  },
);
