import { z } from "zod";
import { customerView, findComplaintForCustomer, giveFeedback } from "@/lib/care/complaints";
import { HttpError, ok, parseJson, rateLimit, route } from "@/lib/http";

const Body = z.object({ token: z.string().trim().min(10).max(64), resolved: z.boolean() });

/** "Was this resolved?" One tap: yes closes it, no reopens it and escalates. */
export const POST = route(
  async (req: Request, ctx: RouteContext<"/api/complaints/[ref]/feedback">) => {
    await rateLimit("complaint-feedback", 10, 600);
    const { ref } = await ctx.params;
    const { token, resolved } = await parseJson(req, Body);
    const c = await findComplaintForCustomer(ref, { token });
    if (!c) throw new HttpError(404, "NOT_FOUND", "No complaint matches that link.");
    if (c.status !== "resolved")
      throw new HttpError(409, "NOT_RESOLVED", "This complaint isn't marked resolved yet.");
    return ok(await customerView(await giveFeedback(c, resolved)));
  },
);
