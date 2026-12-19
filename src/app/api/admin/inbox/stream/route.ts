import { adminRoute } from "@/lib/admin/guard";
import { sseResponse } from "@/lib/realtime/bus";

export const maxDuration = 300;

export const GET = adminRoute("inbox", async (_staff, req) =>
  sseResponse(["inbox"], req.signal, (send) => send({ type: "hello" })),
);
