import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CinemaFinder } from "@/components/site/cinema-finder";
import { cinemas, films } from "@/components/site/data";
import { Page } from "@/components/site/page";
import { heroUrl } from "@/lib/catalog/urls";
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
  const [t, list, all] = await Promise.all([getSiteMessages(locale), cinemas(), films()]);
  const n = new Intl.NumberFormat("en-IN");
  const stills = all.filter((f) => f.status === "now_showing" && f.backdropUrl);
  return (
    <Page bleed>
      <CinemaFinder
        t={t.more.cinemas}
        title={t.cinemas.title}
        lead={t.cinemas.lead}
        yourCity={t.home.nearest}
        cinemas={list.map((c, i) => ({
          slug: c.slug,
          name: c.name.replace(/^Max Cinema /, ""),
          city: c.city.name[locale],
          citySlug: c.city.slug,
          href: `/${locale}/cinemas/${c.slug}`,
          lat: Number(c.lat),
          lng: Number(c.lng),
          address: c.address,
          meta: `${fmt(t.cinemas.screens, { n: c.screens.length })} · ${fmt(t.cinemas.seats, { n: n.format(c.screens.reduce((a, s) => a + s.capacity, 0)) })}`,
          features: [
            ...[...new Set(c.screens.flatMap((s) => s.formats))]
              .filter((f) => f !== "2d" && !c.amenities.some((a) => a.toLowerCase().startsWith(f)))
              .map((f) => t.formatNames[f as FilmFormat]),
            ...c.amenities.map((a) => tr(t.data, a)),
          ].join(" · "),
          halls: c.screens.map((s) => ({
            id: s.id,
            name: s.name,
            capacity: s.capacity,
            layout: s.layout,
          })),
          film: stills.length ? heroUrl(stills[(i * 3) % stills.length]) : null,
        }))}
      />
    </Page>
  );
}
