import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AskButton } from "@/components/site/ask-button";
import { cinemas, faqs } from "@/components/site/data";
import { Container, Page } from "@/components/site/page";
import { isLocale } from "@/lib/i18n";
import { getSiteMessages } from "@/messages/site";

export async function generateMetadata({ params }: PageProps<"/[locale]/help">): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = await getSiteMessages(locale);
  return { title: t.help.title, description: t.help.lead };
}

const AT_CINEMA = new Set(["arrival", "outside_food", "parking", "kids", "wheelchair", "formats"]);

export default async function HelpPage({ params }: PageProps<"/[locale]/help">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const [t, list, cins] = await Promise.all([getSiteMessages(locale), faqs(), cinemas()]);
  const groups = [
    { id: "tickets", title: t.help.tickets, items: list.filter((f) => !AT_CINEMA.has(f.topic)) },
    { id: "cinema", title: t.help.atCinema, items: list.filter((f) => AT_CINEMA.has(f.topic)) },
  ].filter((g) => g.items.length);
  const link =
    "micro underline decoration-rule-strong underline-offset-4 transition-colors hover:decoration-exit";
  return (
    <Page>
      <Container className="pt-10 md:pt-16">
        <p className="micro text-exit">{t.nav.help}</p>
        <div className="mt-4 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <h1 className="font-display text-display-xl">{t.help.title}</h1>
          <p className="text-ink-2 max-w-sm md:pb-4 md:text-right">{t.help.lead}</p>
        </div>

        <div className="mt-14 grid gap-12 lg:grid-cols-12">
          <nav aria-label={t.help.topics} className="lg:col-span-3">
            <div className="lg:sticky lg:top-24">
              <p className="micro text-ink-3">{t.help.topics}</p>
              <ol className="mt-4 space-y-2">
                {groups.map((g, i) => (
                  <li key={g.id}>
                    <a
                      href={`#${g.id}`}
                      className="font-display hover:text-exit flex gap-3 text-[24px] leading-tight"
                    >
                      <span className="micro text-ink-3 tabular mt-2">
                        {String(i + 1).padStart(2, "0")}
                      </span>
                      {g.title}
                    </a>
                  </li>
                ))}
              </ol>
            </div>
          </nav>

          <div className="lg:col-span-8 lg:col-start-5">
            {groups.map((g) => (
              <section
                key={g.id}
                id={g.id}
                aria-labelledby={`${g.id}-t`}
                className="mb-16 scroll-mt-24"
              >
                <h2
                  id={`${g.id}-t`}
                  className="border-ink font-display text-display-m border-b pb-3"
                >
                  {g.title}
                </h2>
                <ul>
                  {g.items.map((f) => (
                    <li key={f.id} className="border-rule border-b">
                      <details className="group">
                        <summary className="flex cursor-pointer list-none items-start justify-between gap-6 py-6 text-[19px] leading-snug font-medium marker:hidden md:text-[21px] [&::-webkit-details-marker]:hidden">
                          {f.question[locale]}
                          <span aria-hidden className="relative mt-2 size-3.5 shrink-0">
                            <span className="bg-ink absolute inset-x-0 top-1/2 h-px -translate-y-1/2" />
                            <span className="bg-ink absolute inset-y-0 left-1/2 w-px -translate-x-1/2 transition-transform duration-300 group-open:scale-y-0" />
                          </span>
                        </summary>
                        <div className="max-w-2xl pb-7">
                          <p className="text-body-l text-ink-2 leading-relaxed">
                            {f.answer[locale]}
                          </p>
                          <AskButton
                            text={f.question[locale]}
                            className={`${link} mt-5 inline-flex items-center gap-2`}
                          >
                            <span aria-hidden className="bg-exit size-1.5" />
                            {t.help.ask} →
                          </AskButton>
                        </div>
                      </details>
                    </li>
                  ))}
                </ul>
              </section>
            ))}

            <section
              aria-labelledby="stuck"
              className="bg-house text-house-ink p-8 md:p-12"
              data-house="down"
            >
              <h2 id="stuck" className="font-display text-display-m">
                {t.help.stillStuck}
              </h2>
              <p className="text-house-ink/80 mt-3 max-w-lg">{t.help.stillStuckBody}</p>
              <div className="mt-8 flex flex-wrap gap-3">
                <AskButton className="bg-exit hover:bg-exit-ink inline-flex h-11 items-center rounded-xs px-5 text-[15px] font-medium text-white transition-colors">
                  {t.help.openChat}
                </AskButton>
              </div>
              <p className="micro text-house-ink-3 mt-10">{t.help.call}</p>
              <ul className="mt-3 grid gap-3 sm:grid-cols-2">
                {cins.map((c) => (
                  <li key={c.id}>
                    <a
                      href={`tel:${c.phone.replace(/\s/g, "")}`}
                      className="group flex items-baseline gap-3"
                    >
                      <span className="micro text-exit">{c.shortCode}</span>
                      <span className="tabular font-mono group-hover:underline">{c.phone}</span>
                    </a>
                  </li>
                ))}
              </ul>
            </section>
          </div>
        </div>
      </Container>
    </Page>
  );
}
