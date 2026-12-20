import { z } from "zod";
import { db, schema } from "@/db";
import { getSessionId, ok, parseJson, rateLimit, route } from "@/lib/http";

const Body = z.object({
  name: z.enum([
    "visit",
    "showtime_view",
    "seat_map_view",
    "checkout_start",
    "chat_open",
    "chat_hello",
    "chat_end",
    "chat_voice",
    "language_switch",
    "notify_me",
    "search",
  ]),
  cinemaId: z.uuid().optional(),
  filmId: z.uuid().optional(),
  showId: z.uuid().optional(),
  props: z
    .record(z.string().max(40), z.union([z.string().max(200), z.number(), z.boolean()]))
    .refine((p) => Object.keys(p).length <= 20, "Too many properties")
    .optional(),
});

/** First-party funnel events (visit → showtime → seats → checkout → paid). */
export const POST = route(async (req: Request) => {
  const sessionId = await getSessionId();
  await rateLimit("track", 120, 60, sessionId);
  const b = await parseJson(req, Body);
  await db
    .insert(schema.analyticsEvents)
    .values({
      name: b.name,
      sessionId,
      channel: "web",
      cinemaId: b.cinemaId,
      filmId: b.filmId,
      showId: b.showId,
      props: b.props ?? {},
    });
  return ok({ ok: true });
});
