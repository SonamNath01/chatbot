import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { FilmCard } from "@/components/poster";
import { cinemas, films } from "@/components/site/data";
import { FamilyList } from "@/components/site/family-list";
import { Container, Page, PageHead } from "@/components/site/page";
import { FAMILY, kidFriendly, NO_FAMILY } from "@/lib/catalog/site-rules";
import { isLocale } from "@/lib/i18n";
import { getSiteMessages } from "@/messages/site";

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/family">): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = await getSiteMessages(locale);
  return { title: t.more.family.title, description: t.more.family.lead };
}

export default async function FamilyPage({ params }: PageProps<"/[locale]/family">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const [t, all, cins] = await Promise.all([getSiteMessages(locale), films(), cinemas()]);
  const m = t.more.family;
  const kids = all.filter(
    (f) =>
      f.status === "now_showing" && kidFriendly(f.certificate) && !f.genres.includes("Live event"),
  );
  return (
    <Page>
      <Container>
        <PageHead title={m.title} lead={m.lead} />
        <section aria-labelledby="kids" className="pt-[clamp(40px,5vw,80px)]">
          <h2 id="kids" className="font-display text-display-m">
            {m.kidFilms}
          </h2>
          <p className="text-fg-2 mt-2.5 text-[16px]">
            {kids.length ? m.kidFilmsLead : m.noKidFilms}
          </p>
          <ul className="mt-7 grid grid-cols-2 gap-x-3 gap-y-8 sm:grid-cols-3 md:gap-x-5 lg:grid-cols-5 2xl:grid-cols-6">
            {kids.map((f) => (
              <li key={f.id}>
                <FilmCard film={f} locale={locale} t={t} />
              </li>
            ))}
          </ul>
        </section>
        <section aria-labelledby="per-cinema" className="pt-[clamp(72px,9vw,140px)]">
          <h2 id="per-cinema" className="font-display text-display-m mb-6">
            {m.perCinema}
          </h2>
          <ul>
            {cins.map((c) => (
              <li
                key={c.id}
                className="grid gap-x-10 gap-y-3 border-t border-[var(--color-line)] py-6 lg:grid-cols-[clamp(220px,20vw,400px)_1fr] lg:items-center"
              >
                <Link
                  href={`/${locale}/cinemas/${c.slug}`}
                  className="hover:text-amber w-fit transition-colors"
                >
                  <span className="block text-[clamp(22px,1.8vw,32px)] leading-tight font-[740] tracking-[-0.02em] [font-stretch:114%]">
                    {c.name.replace(/^Max Cinema /, "")}
                  </span>
                  <span className="text-fg-2 mt-0.5 block text-[15px]">{c.city.name[locale]}</span>
                </Link>
                <FamilyList info={FAMILY[c.slug] ?? NO_FAMILY} t={t.more.cinemas} wide />
              </li>
            ))}
          </ul>
        </section>
        <section
          aria-labelledby="tips"
          className="grid gap-x-10 gap-y-6 pt-[clamp(72px,9vw,140px)] lg:grid-cols-[clamp(220px,20vw,400px)_1fr]"
        >
          <h2 id="tips" className="font-display text-display-m">
            {m.tips}
          </h2>
          <ul>
            {m.tipList.map((tip) => (
              <li
                key={tip}
                className="max-w-[70ch] border-[var(--color-line)] py-4 text-[clamp(17px,1.3vw,21px)] leading-relaxed not-first:border-t first:pt-1"
              >
                {tip}
              </li>
            ))}
          </ul>
        </section>
      </Container>
    </Page>
  );
}
