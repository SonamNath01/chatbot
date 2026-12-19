import { eq, sql } from "drizzle-orm";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";
import { db, schema } from "@/db";
import { FilmForm } from "@/components/admin/film-form";
import { Denied, PageHeader, Skeleton } from "@/components/admin/ui";
import { pageStaffWith } from "@/lib/admin/guard";
import { can } from "@/lib/staff";

export const metadata: Metadata = { title: "Film" };

export default function FilmPage(props: PageProps<"/admin/films/[id]">) {
  return (
    <Suspense fallback={<Skeleton className="h-[720px]" />}>
      <Content params={props.params} />
    </Suspense>
  );
}

async function Content({ params }: { params: PageProps<"/admin/films/[id]">["params"] }) {
  const { id } = await params;
  const { staff, allowed } = await pageStaffWith("bookings.read");
  if (!allowed) return <Denied what="films" />;
  if (!z.uuid().safeParse(id).success) notFound();
  const film = await db.query.films.findFirst({ where: eq(schema.films.id, id) });
  if (!film) notFound();
  const [languages, formats, [{ n }]] = await Promise.all([
    db.select().from(schema.filmLanguages).where(eq(schema.filmLanguages.filmId, id)),
    db.select().from(schema.filmFormats).where(eq(schema.filmFormats.filmId, id)),
    db.execute(
      sql`select count(*)::int as n from shows where film_id = ${id} and starts_at > now() and status = 'scheduled'`,
    ) as unknown as Promise<{ n: number }[]>,
  ]);
  const canWrite = can(staff.role, "catalog.write");
  return (
    <>
      <PageHeader
        eyebrow="Programme · Films"
        title={film.title}
        description={canWrite ? film.tagline : "Read only. Ask a manager to change film details."}
        actions={
          <a
            href={`/en/movies/${film.slug}`}
            target="_blank"
            rel="noopener noreferrer"
            className="micro text-ink-2 decoration-rule-strong hover:text-ink underline underline-offset-4"
          >
            View on site ↗
          </a>
        }
      />
      <FilmForm
        id={film.id}
        canWrite={canWrite}
        upcoming={n}
        initial={{
          slug: film.slug,
          title: film.title,
          titleLocal: { hi: film.titleLocal.hi ?? "", gu: film.titleLocal.gu ?? "" },
          aliases: film.aliases,
          tagline: film.tagline,
          synopsis: film.synopsis,
          genres: film.genres,
          originalLanguage: film.originalLanguage,
          runtimeMin: film.runtimeMin,
          certificate: film.certificate,
          releaseDate: film.releaseDate,
          status: film.status,
          isReRelease: film.isReRelease,
          cast: film.cast,
          crew: film.crew,
          palette: film.palette,
          posterUrl: film.posterUrl ?? "",
          backdropUrl: film.backdropUrl ?? "",
          trailerUrl: film.trailerUrl ?? "",
          languages: languages.map((l) => ({
            language: l.language,
            dubbed: l.dubbed,
            subtitles: l.subtitles ?? "",
          })),
          formats: formats.map((f) => f.format),
        }}
      />
    </>
  );
}
