import { sql } from "drizzle-orm";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { db } from "@/db";
import {
  Badge,
  BtnLink,
  Denied,
  EmptyState,
  PageHeader,
  Skeleton,
  type Tone,
} from "@/components/admin/ui";
import { Poster } from "@/components/poster";
import { pageStaffWith } from "@/lib/admin/guard";
import { can } from "@/lib/staff";
import type { FilmPalette } from "@/lib/types";

export const metadata: Metadata = { title: "Films" };

const FILM_STATUS: Record<string, { label: string; tone: Tone }> = {
  now_showing: { label: "Now showing", tone: "go" },
  coming_soon: { label: "Coming soon", tone: "caution" },
  archived: { label: "Archived", tone: "neutral" },
};

export default function FilmsPage() {
  return (
    <>
      <Suspense fallback={<Header canWrite={false} />}>
        <HeaderWithAction />
      </Suspense>
      <Suspense fallback={<Skeleton className="mt-8 h-[480px]" />}>
        <FilmList />
      </Suspense>
    </>
  );
}

function Header({ canWrite }: { canWrite: boolean }) {
  return (
    <PageHeader
      eyebrow="Programme"
      title="Films"
      description="Everything on the marquee: titles, posters, languages and formats. Archived films keep their booking history."
      actions={
        canWrite ? (
          <BtnLink href="/admin/films/new" variant="primary">
            Add a film
          </BtnLink>
        ) : null
      }
    />
  );
}

async function HeaderWithAction() {
  const { staff } = await pageStaffWith("bookings.read");
  return <Header canWrite={can(staff.role, "catalog.write")} />;
}

interface Row {
  id: string;
  slug: string;
  title: string;
  tagline: string;
  status: string;
  certificate: string;
  runtime_min: number;
  original_language: string;
  genres: string[];
  cast: { name: string; role: string }[];
  crew: { name: string; job: string }[];
  palette: FilmPalette;
  is_re_release: boolean;
  release_date: string;
  languages: string[] | null;
  formats: string[] | null;
  upcoming: number;
}

async function FilmList() {
  const { allowed } = await pageStaffWith("bookings.read");
  if (!allowed) return <Denied what="films" />;
  const rows = (await db.execute(sql`
    select f.id, f.slug, f.title, f.tagline, f.status, f.certificate, f.runtime_min, f.original_language, f.genres, f.cast, f.crew,
      f.palette, f.is_re_release, f.release_date,
      (select array_agg(l.language order by l.language) from film_languages l where l.film_id = f.id) as languages,
      (select array_agg(ff.format::text order by ff.format) from film_formats ff where ff.film_id = f.id) as formats,
      (select count(*)::int from shows s where s.film_id = f.id and s.starts_at > now() and s.status = 'scheduled') as upcoming
    from films f
    order by array_position(array['now_showing','coming_soon','archived']::film_status[], f.status), f.release_date desc, f.title`)) as unknown as Row[];
  if (!rows.length)
    return (
      <div className="border-rule mt-8 border">
        <EmptyState
          art="reel"
          title="Nothing on the marquee yet."
          body="Add the first film and it will appear on the site once it has shows."
        />
      </div>
    );
  const groups = Object.keys(FILM_STATUS)
    .map((status) => ({ status, films: rows.filter((r) => r.status === status) }))
    .filter((g) => g.films.length);
  return (
    <div className="mt-8 flex flex-col gap-12">
      {groups.map((g) => (
        <section key={g.status} aria-labelledby={`films-${g.status}`}>
          <div className="border-ink flex items-baseline justify-between border-b pb-2">
            <h2 id={`films-${g.status}`} className="font-display text-[28px] leading-none">
              {FILM_STATUS[g.status].label}
            </h2>
            <span className="micro text-ink-3">
              {String(g.films.length).padStart(2, "0")} titles
            </span>
          </div>
          <ul>
            {g.films.map((f) => (
              <li key={f.id} className="border-rule border-b">
                <Link
                  href={`/admin/films/${f.id}`}
                  className="group hover:bg-paper-2 focus-visible:bg-paper-2 grid grid-cols-[56px_minmax(0,1fr)] items-center gap-4 py-4 transition-colors md:grid-cols-[64px_minmax(0,1fr)_170px_110px] md:gap-6 md:px-2 lg:grid-cols-[64px_minmax(0,1fr)_220px_120px]"
                >
                  <Poster
                    film={{
                      ...f,
                      originalLanguage: f.original_language,
                      isReRelease: f.is_re_release,
                      releaseDate: f.release_date,
                    }}
                    alt=""
                    className="w-14 shadow-none transition-transform duration-300 ease-out group-hover:-translate-y-0.5 md:w-16"
                  />
                  <div className="min-w-0">
                    <p className="font-display truncate text-[24px] leading-tight md:text-[28px]">
                      {f.title}
                    </p>
                    <p className="text-ink-2 mt-1 truncate text-[14px]">{f.tagline}</p>
                    <p className="micro text-ink-3 mt-2">
                      {f.certificate} · {f.runtime_min} min · {f.genres.slice(0, 2).join(" / ")}
                      {f.is_re_release ? " · Restored" : ""}
                    </p>
                  </div>
                  <div className="col-start-2 flex flex-col gap-2 md:col-start-auto">
                    <p className="text-ink-2 text-[13px]">{(f.languages ?? []).join(" · ")}</p>
                    <div className="flex flex-wrap gap-1.5">
                      {(f.formats ?? []).map((x) => (
                        <Badge key={x}>{x}</Badge>
                      ))}
                    </div>
                  </div>
                  <div className="col-start-2 flex items-baseline gap-2 md:col-start-auto md:flex-col md:items-end md:gap-1">
                    <span className="font-mono text-[24px] leading-none tabular-nums">
                      {String(f.upcoming).padStart(2, "0")}
                    </span>
                    <span className="micro text-ink-3">Upcoming shows</span>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
