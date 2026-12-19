import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CinemaCard } from "@/components/site/cinema-card";
import { cinemas } from "@/components/site/data";
import { Container, Page, PageHead } from "@/components/site/page";
import { fmt, isLocale } from "@/lib/i18n";
import type { FilmFormat } from "@/lib/types";
import { getSiteMessages, tr } from "@/messages/site";

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/cinemas">): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = await getSiteMessages(locale);
  return { title: t.cinemas.title, description: t.cinemas.lead };
}

export default async function CinemasPage({ params }: PageProps<"/[locale]/cinemas">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const [t, list] = await Promise.all([getSiteMessages(locale), cinemas()]);
  const n = new Intl.NumberFormat("en-IN");
  return (
    <Page>
      <Container>
        <PageHead title={t.cinemas.title} lead={t.cinemas.lead} />
        <ul className="mt-8 grid gap-[clamp(12px,1.2vw,22px)] sm:grid-cols-2 xl:grid-cols-4">
          {list.map((c, i) => {
            const main = [...c.screens].sort((a, b) => b.capacity - a.capacity)[0];
            const formats = [...new Set(c.screens.flatMap((s) => s.formats))]
              .filter((f) => f !== "2d")
              .map((f) => t.formatNames[f as FilmFormat]);
            return (
              <li
                key={c.id}
                className="animate-rise flex"
                style={{ animationDelay: `${i * 60}ms` }}
              >
                <CinemaCard
                  href={`/${locale}/cinemas/${c.slug}`}
                  near={t.home.nearest}
                  className="w-full"
                  c={{
                    slug: c.slug,
                    name: c.name.replace(/^Max Cinema /, ""),
                    area: `${c.city.name[locale]} · ${c.address}`,
                    citySlug: c.city.slug,
                    features: [...formats, ...c.amenities.map((a) => tr(t.data, a))].join(" · "),
                    layout: main?.layout ?? null,
                    foot: t.cinemas.view,
                    meta: `${fmt(t.cinemas.screens, { n: c.screens.length })} · ${fmt(t.cinemas.seats, { n: n.format(c.screens.reduce((a, s) => a + s.capacity, 0)) })}`,
                  }}
                />
              </li>
            );
          })}
        </ul>
      </Container>
    </Page>
  );
}
