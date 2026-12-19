import { z } from "zod";
import { adminRoute } from "@/lib/admin/guard";
import { sseResponse } from "@/lib/realtime/bus";

export const maxDuration = 300;

export const GET = adminRoute(
  "inbox",
  async (_staff, req, ctx: RouteContext<"/api/admin/inbox/[id]/stream">) => {
    const id = z.uuid().parse((await ctx.params).id);
    return sseResponse([`conv:${id}`], req.signal, (send) => send({ type: "hello" }));
  },
);
