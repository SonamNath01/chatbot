"use server";
import { eq, sql } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { ActionError, catalogChanged, runAction } from "@/lib/admin/guard";
import { audit, type StaffContext } from "@/lib/staff";

const text = (max: number) => z.string().trim().max(max);
const httpsUrl = z
  .string()
  .trim()
  .max(500)
  .refine((v) => v === "" || /^https:\/\/[^\s]+$/i.test(v), "Use a full https:// link.")
  .transform((v) => v || null);
const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/, "Pick a colour.");

const FilmInput = z.object({
  id: z.uuid().optional(),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Lowercase letters, numbers and dashes only.")
    .max(80),
  title: text(120).min(1, "Give the film a title."),
  titleLocal: z.object({ hi: text(120), gu: text(120) }),
  aliases: z.array(text(60).min(1)).max(30),
  tagline: text(200),
  synopsis: z.object({
    en: text(2000).min(1, "Write an English synopsis."),
    hi: text(2000),
    gu: text(2000),
  }),
  genres: z.array(text(40).min(1)).min(1, "Add at least one genre.").max(8),
  originalLanguage: text(40).min(1, "Pick the original language."),
  runtimeMin: z
    .number()
    .int()
    .min(30, "Runtime looks too short.")
    .max(300, "Runtime looks too long."),
  certificate: z.enum(["U", "UA7+", "UA13+", "UA16+", "A"]),
  releaseDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a release date."),
  status: z.enum(["now_showing", "coming_soon", "archived"]),
  isReRelease: z.boolean(),
  cast: z.array(z.object({ name: text(80).min(1), role: text(80) })).max(24),
  crew: z.array(z.object({ name: text(80).min(1), job: text(60).min(1) })).max(24),
  palette: z.object({
    ground: hex,
    ink: hex,
    accent: hex,
    motif: z.enum(["circle", "horizon", "grid", "figure", "stripes", "stack", "orbit", "window"]),
  }),
  posterUrl: httpsUrl,
  backdropUrl: httpsUrl,
  trailerUrl: httpsUrl,
  languages: z
    .array(
      z.object({
        language: text(40).min(1),
        dubbed: z.boolean(),
        subtitles: text(40).transform((v) => v || null),
      }),
    )
    .min(1, "Add at least one language.")
    .refine(
      (l) => new Set(l.map((x) => x.language.toLowerCase())).size === l.length,
      "Each language once.",
    ),
  formats: z
    .array(z.enum(["2d", "3d", "vistara", "rumble", "laser"]))
    .min(1, "Tick at least one format."),
});

export type FilmInput = z.input<typeof FilmInput>;

async function assertFilmScope(staff: StaffContext, filmId: string) {
  if (staff.role === "super_admin") return;
  const [{ other, own, mine }] = (await db.execute(
    sql`select
      (select count(*)::int from shows where film_id = ${filmId} and cinema_id is distinct from ${staff.cinemaId}) as other,
      (select count(*)::int from shows where film_id = ${filmId} and cinema_id = ${staff.cinemaId}) as own,
      (select count(*)::int from audit_log where action = 'film.create' and entity_id = ${filmId} and actor_id = ${staff.userId}) as mine`,
  )) as unknown as { other: number; own: number; mine: number }[];
  if (other > 0) throw new ActionError("That film plays at other cinemas too. Ask a super admin.");
  if (own === 0 && mine === 0)
    throw new ActionError("That film isn't playing at your cinema yet. Ask a super admin.");
}

export async function saveFilm(input: FilmInput) {
  return runAction("catalog.write", async (staff) => {
    const { id, languages, formats, titleLocal, synopsis, ...v } = FilmInput.parse(input);
    if (id) await assertFilmScope(staff, id);
    const clash = await db.query.films.findFirst({ where: eq(schema.films.slug, v.slug) });
    if (clash && clash.id !== id)
      throw new ActionError("Another film already uses that slug.", { slug: "Already taken." });
    const row = {
      ...v,
      titleLocal: Object.fromEntries(Object.entries(titleLocal).filter(([, t]) => t)),
      synopsis: { en: synopsis.en, hi: synopsis.hi || synopsis.en, gu: synopsis.gu || synopsis.en },
    };
    const before = id ? await db.query.films.findFirst({ where: eq(schema.films.id, id) }) : null;
    if (id && !before) throw new ActionError("That film is gone.");
    const filmId = await db.transaction(async (tx) => {
      const fid = id
        ? (await tx.update(schema.films).set(row).where(eq(schema.films.id, id)).returning())[0].id
        : (await tx.insert(schema.films).values(row).returning())[0].id;
      await tx.delete(schema.filmLanguages).where(eq(schema.filmLanguages.filmId, fid));
      await tx.insert(schema.filmLanguages).values(languages.map((l) => ({ ...l, filmId: fid })));
      await tx.delete(schema.filmFormats).where(eq(schema.filmFormats.filmId, fid));
      await tx
        .insert(schema.filmFormats)
        .values(formats.map((format) => ({ filmId: fid, format })));
      return fid;
    });
    await audit(staff, id ? "film.update" : "film.create", "film", filmId, before ?? null, {
      ...row,
      languages,
      formats,
    });
    catalogChanged();
    return { id: filmId };
  });
}

/** Hard-deletes a film that never played; otherwise archives it so booking history stays intact. */
export async function removeFilm(id: string) {
  return runAction("catalog.write", async (staff) => {
    const filmId = z.uuid().parse(id);
    const film = await db.query.films.findFirst({ where: eq(schema.films.id, filmId) });
    if (!film) throw new ActionError("That film is gone.");
    await assertFilmScope(staff, filmId);
    const [{ n }] = (await db.execute(
      sql`select count(*)::int as n from shows where film_id = ${filmId}`,
    )) as unknown as { n: number }[];
    if (n > 0) {
      await db.update(schema.films).set({ status: "archived" }).where(eq(schema.films.id, filmId));
      await audit(
        staff,
        "film.archive",
        "film",
        filmId,
        { status: film.status },
        { status: "archived" },
      );
      catalogChanged();
      return { archived: true };
    }
    await db.delete(schema.films).where(eq(schema.films.id, filmId));
    await audit(staff, "film.delete", "film", filmId, film, null);
    catalogChanged();
    return { archived: false };
  });
}
