import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CinemaDirectory } from "@/components/site/cinemas/directory";
import { cinemas } from "@/components/site/data";
import { directionsUrl } from "@/components/site/gujarat-map";
import { Container, Page } from "@/components/site/page";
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
  const seats = new Intl.NumberFormat("en-IN");
  return (
    <Page>
      <Container className="pt-10 md:pt-16">
        <p className="micro text-exit">{t.nav.cinemas}</p>
        <div className="mt-4 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <h1 className="font-display text-display-xl">{t.cinemas.title}</h1>
          <p className="text-ink-2 max-w-sm md:pb-4 md:text-right">{t.cinemas.lead}</p>
        </div>
        <div className="mt-12 md:mt-16">
          <CinemaDirectory
            locale={locale}
            mapLabel={t.cinemas.mapLabel}
            regions={t.cinemas.regions}
            view={t.cinemas.view}
            directions={t.cinemas.directions}
            cinemas={list.map((c) => ({
              slug: c.slug,
              code: c.shortCode,
              label: c.city.name[locale],
              lat: Number(c.lat),
              lng: Number(c.lng),
              name: c.name,
              address: c.address,
              stats: `${fmt(t.cinemas.screens, { n: c.screens.length })} · ${fmt(t.cinemas.seats, { n: seats.format(c.screens.reduce((a, s) => a + s.capacity, 0)) })}`,
              formats: [...new Set(c.screens.flatMap((s) => s.formats))]
                .filter((f) => f !== "2d")
                .map((f) => t.formatNames[f as FilmFormat]),
              amenities: c.amenities.map((a) => tr(t.data, a)),
              directions: directionsUrl(c.lat, c.lng),
            }))}
          />
        </div>
      </Container>
    </Page>
  );
}
