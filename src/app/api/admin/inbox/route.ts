import { z } from "zod";
import { adminRoute } from "@/lib/admin/guard";
import { listInbox } from "@/lib/bot/handoff";

const Query = z.object({
  status: z.enum(["open", "waiting", "active", "callback", "closed", "all"]).default("open"),
});

export const GET = adminRoute("inbox", async (_staff, req) => {
  const { status } = Query.parse(Object.fromEntries(new URL(req.url).searchParams));
  return Response.json(
    { items: await listInbox({ status }) },
    { headers: { "cache-control": "no-store" } },
  );
});
