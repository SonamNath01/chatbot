import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AskButton } from "@/components/site/ask-button";
import { trustSettings } from "@/components/site/extras";
import { Grievance } from "@/components/site/grievance";
import { Icon } from "@/components/site/icons";
import { Container, Page, PageHead } from "@/components/site/page";
import { isLocale } from "@/lib/i18n";
import { getSiteMessages } from "@/messages/site";

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/how-maxi-works">): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = await getSiteMessages(locale);
  return { title: t.more.howMaxi.title, description: t.more.howMaxi.lead };
}

export default async function HowMaxiWorks({ params }: PageProps<"/[locale]/how-maxi-works">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const [t, { officer }] = await Promise.all([getSiteMessages(locale), trustSettings()]);
  const m = t.more.howMaxi;
  return (
    <Page>
      <Container>
        <PageHead title={m.title} lead={m.lead} />
        <div className="mt-10 grid gap-4 md:grid-cols-2">
          {m.sections.map((s, i) => (
            <section
              key={s.title}
              aria-labelledby={`s${i}`}
              className="bg-bg-1 rim animate-rise rounded-[22px] p-[clamp(20px,2.6vw,34px)]"
              style={{ animationDelay: `${i * 60}ms` }}
            >
              <h2 id={`s${i}`} className="h2">
                {s.title}
              </h2>
              <ul className="mt-4 grid gap-3">
                {s.body.map((b) => (
                  <li key={b} className="text-fg-2 flex gap-3 text-[16px] leading-relaxed">
                    <span aria-hidden className="bg-amber mt-2.5 size-1.5 shrink-0 rounded-full" />
                    {b}
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
        <section
          aria-labelledby="contact"
          className="bg-bg-1 rim mt-4 grid gap-6 rounded-[22px] p-[clamp(20px,2.6vw,34px)] md:grid-cols-2"
        >
          <div>
            <h2 id="contact" className="h2">
              {m.contact}
            </h2>
            <p className="text-fg-2 mt-2 max-w-lg">{m.contactBody}</p>
            <AskButton className="bg-fg mt-5 inline-flex h-12 items-center gap-2.5 rounded-full px-6 text-[15.5px] font-[620] text-[#0d0c0b] transition-[background-color,transform] hover:bg-white active:scale-[0.96]">
              <Icon name="chat" />
              {m.openChat}
            </AskButton>
          </div>
          <Grievance officer={officer} t={t.more.grievance} className="text-fg-2 text-[15px]" />
        </section>
      </Container>
    </Page>
  );
}
