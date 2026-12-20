import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AskButton } from "@/components/site/ask-button";
import { cinemas, faqs } from "@/components/site/data";
import { trustSettings } from "@/components/site/extras";
import { Grievance } from "@/components/site/grievance";
import { Icon } from "@/components/site/icons";
import { Container, Page, PageHead } from "@/components/site/page";
import { isLocale } from "@/lib/i18n";
import { getSiteMessages } from "@/messages/site";

export async function generateMetadata({ params }: PageProps<"/[locale]/help">): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = await getSiteMessages(locale);
  return { title: t.help.title, description: t.help.lead };
}

const MORE = [
  ["/lost-found", "lost"],
  ["/family", "family"],
  ["/private-screenings", "private"],
  ["/status", "status"],
  ["/how-maxi-works", "howMaxi"],
  ["/trust", "trust"],
] as const;

const AT_CINEMA = new Set(["arrival", "outside_food", "parking", "kids", "wheelchair", "formats"]);

export default async function HelpPage({ params }: PageProps<"/[locale]/help">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const [t, list, cins, { officer }] = await Promise.all([
    getSiteMessages(locale),
    faqs(),
    cinemas(),
    trustSettings(),
  ]);
  const x = t.more;
  const groups = [
    { id: "tickets", title: t.help.tickets, items: list.filter((f) => !AT_CINEMA.has(f.topic)) },
    { id: "cinema", title: t.help.atCinema, items: list.filter((f) => AT_CINEMA.has(f.topic)) },
  ].filter((g) => g.items.length);
  return (
    <Page>
      <Container>
        <PageHead title={t.help.title} lead={t.help.lead} />
        <div className="mt-10 grid gap-10 lg:grid-cols-[minmax(200px,280px)_1fr] lg:gap-16">
          <nav aria-label={t.help.topics} className="lg:sticky lg:top-24 lg:self-start">
            <p className="text-fg-3 text-[13.5px] font-[600]">{t.help.topics}</p>
            <ul className="mt-3 flex flex-wrap gap-2 lg:flex-col lg:items-start">
              {groups.map((g) => (
                <li key={g.id}>
                  <a
                    href={`#${g.id}`}
                    className="bg-fg/8 hover:bg-fg/14 inline-flex h-10 items-center rounded-full px-4 text-[15px] font-[560] transition-colors"
                  >
                    {g.title}
                  </a>
                </li>
              ))}
            </ul>
            <p className="text-fg-3 mt-8 text-[13.5px] font-[600]">{x.help.more}</p>
            <ul className="mt-3 grid gap-1">
              {MORE.map(([href, key]) => (
                <li key={href}>
                  <Link
                    href={`/${locale}${href}`}
                    className="text-fg-2 hover:text-fg inline-flex items-center gap-1.5 py-1 text-[15px] transition-colors"
                  >
                    {x.help.links[key]}
                    <Icon name="arrow" className="size-3.5 rtl:rotate-180" />
                  </Link>
                </li>
              ))}
            </ul>
          </nav>

          <div className="min-w-0">
            {groups.map((g) => (
              <section
                key={g.id}
                id={g.id}
                aria-labelledby={`${g.id}-t`}
                className="mb-14 scroll-mt-24"
              >
                <h2 id={`${g.id}-t`} className="h2 mb-3">
                  {g.title}
                </h2>
                <ul>
                  {g.items.map((f) => (
                    <li key={f.id} className="shadow-[0_1px_0_var(--color-line)]">
                      <details className="group">
                        <summary className="hover:text-fg flex cursor-pointer list-none items-start justify-between gap-6 py-5 text-[17px] leading-snug font-[600] transition-colors marker:hidden md:text-[19px] [&::-webkit-details-marker]:hidden">
                          {f.question[locale]}
                          <span
                            aria-hidden
                            className="bg-fg/8 grid size-8 shrink-0 place-items-center rounded-full transition-transform duration-400 ease-[var(--ease-out)] group-open:rotate-45"
                          >
                            <svg
                              viewBox="0 0 24 24"
                              className="size-4"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="2"
                              strokeLinecap="round"
                            >
                              <path d="M12 5v14M5 12h14" />
                            </svg>
                          </span>
                        </summary>
                        <div className="max-w-2xl pb-6">
                          <p className="text-fg-2 text-[16px] leading-relaxed">
                            {f.answer[locale]}
                          </p>
                          <AskButton
                            text={f.question[locale]}
                            className="text-amber mt-4 inline-flex items-center gap-1.5 text-[14.5px] font-[600] transition-[gap] hover:gap-2.5"
                          >
                            {t.help.ask}
                            <Icon name="arrow" className="size-4" />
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
              className="bg-bg-1 rim rounded-[22px] p-[clamp(24px,3vw,44px)]"
            >
              <h2 id="stuck" className="h2">
                {t.help.stillStuck}
              </h2>
              <p className="text-fg-2 mt-2 max-w-lg">{t.help.stillStuckBody}</p>
              <AskButton className="bg-fg mt-6 inline-flex h-12 items-center gap-2.5 rounded-full px-6 text-[15.5px] font-[620] text-[#0d0c0b] transition-[background-color,transform] hover:bg-white active:scale-[0.96]">
                <Icon name="chat" />
                {t.help.openChat}
              </AskButton>
              <p className="text-fg-3 mt-8 text-[13.5px] font-[600]">{t.help.call}</p>
              <ul className="mt-3 grid gap-2 sm:grid-cols-2">
                {cins.map((c) => (
                  <li key={c.id}>
                    <a
                      href={`tel:${c.phone.replace(/\s/g, "")}`}
                      className="hover:bg-fg/6 -mx-3 flex items-center justify-between gap-3 rounded-[12px] px-3 py-2.5 transition-colors"
                    >
                      <span className="text-fg-2">{c.name.replace(/^Max Cinema /, "")}</span>
                      <span className="font-[600] tabular-nums">{c.phone}</span>
                    </a>
                  </li>
                ))}
              </ul>
              <Grievance
                officer={officer}
                t={x.grievance}
                className="text-fg-2 mt-8 pt-6 text-[14.5px] shadow-[0_-1px_0_var(--color-line)]"
              />
            </section>
          </div>
        </div>
      </Container>
    </Page>
  );
}
