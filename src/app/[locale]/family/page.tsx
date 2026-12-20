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
  const kids = all.filter((f) => f.status === "now_showing" && kidFriendly(f.certificate));
  return (
    <Page>
      <Container>
        <PageHead title={m.title} lead={m.lead} />
        <section aria-labelledby="kids" className="pt-[clamp(32px,4vw,56px)]">
          <h2 id="kids" className="h2">
            {m.kidFilms}
          </h2>
          <p className="text-fg-2 mt-1.5 text-[15px]">{m.kidFilmsLead}</p>
          {kids.length ? (
            <ul className="mt-5 grid grid-cols-2 gap-x-3 gap-y-8 sm:grid-cols-3 md:gap-x-5 lg:grid-cols-5 2xl:grid-cols-6">
              {kids.map((f) => (
                <li key={f.id}>
                  <FilmCard film={f} locale={locale} t={t} />
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-fg-3 mt-4">{m.noKidFilms}</p>
          )}
        </section>
        <section aria-labelledby="per-cinema" className="pt-[clamp(40px,5vw,72px)]">
          <h2 id="per-cinema" className="h2 mb-5">
            {m.perCinema}
          </h2>
          <ul className="grid gap-3 md:grid-cols-2">
            {cins.map((c) => (
              <li key={c.id} className="bg-bg-1 rim rounded-[22px] p-5 md:p-6">
                <Link
                  href={`/${locale}/cinemas/${c.slug}`}
                  className="hover:text-amber text-[18px] font-[680] [font-stretch:108%] transition-colors"
                >
                  {c.name.replace(/^Max Cinema /, "")}
                </Link>
                <p className="text-fg-3 text-[14px]">{c.city.name[locale]}</p>
                <FamilyList info={FAMILY[c.slug] ?? NO_FAMILY} t={t.more.cinemas} />
              </li>
            ))}
          </ul>
        </section>
        <section aria-labelledby="tips" className="pt-[clamp(40px,5vw,72px)]">
          <h2 id="tips" className="h2 mb-4">
            {m.tips}
          </h2>
          <ul className="grid max-w-3xl gap-3">
            {m.tipList.map((tip) => (
              <li key={tip} className="text-fg-2 flex gap-3 text-[16px] leading-relaxed">
                <span aria-hidden className="bg-amber mt-2.5 size-1.5 shrink-0 rounded-full" />
                {tip}
              </li>
            ))}
          </ul>
        </section>
      </Container>
    </Page>
  );
}
