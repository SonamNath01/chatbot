"use server";

import { cacheLife, cacheTag } from "next/cache";
import { withTimes } from "@/lib/bot/answers";
import { listFilms } from "@/lib/catalog";
import { istDateKey } from "@/lib/time";

async function load() {
  "use cache";
  cacheLife("minutes");
  cacheTag("films", "shows");
  const now = (await listFilms()).filter((f) => f.status === "now_showing" && f.backdropUrl);
  const films = (await withTimes(now)).sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0));
  const today = istDateKey();
  const tonight = films.map((f) => ({
    ...f,
    times: f.times?.filter((s) => istDateKey(new Date(s.startsAt)) === today),
  }));
  const on = tonight.some((f) => f.times?.length) ? tonight : films;
  return on.filter((f) => f.times?.length).slice(0, 3);
}

/** The best three films with shows left today, or the next ones when today is over. */
export async function filmsTonight() {
  return load();
}
