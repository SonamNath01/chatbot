import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { trustSettings } from "@/components/site/extras";
import { Grievance } from "@/components/site/grievance";
import { Icon } from "@/components/site/icons";
import { Container, Page, PageHead } from "@/components/site/page";
import { fmt, isLocale } from "@/lib/i18n";
import { getSiteMessages } from "@/messages/site";

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/trust">): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = await getSiteMessages(locale);
  return { title: t.more.trust.title, description: t.more.trust.lead };
}

const card = "bg-bg-1 rim rounded-[22px] p-[clamp(20px,2.6vw,34px)]";

export default async function TrustPage({ params }: PageProps<"/[locale]/trust">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const [t, { officer, official }] = await Promise.all([getSiteMessages(locale), trustSettings()]);
  const m = t.more.trust;
  return (
    <Page>
      <Container>
        <PageHead title={m.title} lead={m.lead} />
        <div className="mt-10 grid gap-4 md:grid-cols-2">
          <section aria-labelledby="official" className={card}>
            <h2 id="official" className="h2">
              {m.official}
            </h2>
            <p className="text-fg-2 mt-3 text-[16px] leading-relaxed">
              {fmt(m.officialBody, { domain: official.domain })}
            </p>
            <div className="bg-bg-2 mt-5 flex flex-wrap items-center justify-between gap-x-4 gap-y-3 rounded-[18px] p-4">
              <div>
                <p className="text-fg-3 text-[13.5px] font-[600]">{m.whatsapp}</p>
                <p className="mt-0.5 text-[20px] font-[700] whitespace-nowrap">
                  {official.whatsapp}
                </p>
              </div>
              <span
                className={`rounded-full px-3 py-1 text-[13px] font-[640] ${official.verified ? "bg-sage/15 text-sage" : "bg-fg/8 text-fg-2"}`}
              >
                {official.verified ? m.verified : m.verifyPending}
              </span>
            </div>
          </section>
          <section aria-labelledby="pay" className={card}>
            <h2 id="pay" className="h2">
              {m.razorpay}
            </h2>
            <p className="text-fg-2 mt-3 text-[16px] leading-relaxed">{m.razorpayBody}</p>
          </section>
          <section aria-labelledby="badges" className={`${card} md:col-span-2`}>
            <h2 id="badges" className="h2">
              {m.badges}
            </h2>
            <ul className="mt-5 grid gap-3 sm:grid-cols-2">
              {(["audit", "iso"] as const).map((k) => (
                <li key={k} className="bg-bg-2 rounded-[18px] p-5">
                  <div className="flex items-center justify-between gap-3">
                    <span className="flex items-center gap-3 text-[17px] font-[650]">
                      <span
                        aria-hidden
                        className="rim text-fg-3 grid size-10 place-items-center rounded-full border border-dashed border-[var(--color-line-2)]"
                      >
                        <Icon name="check" className="size-4 opacity-40" />
                      </span>
                      {m.badgeList[k]}
                    </span>
                    <span className="text-amber bg-amber/12 rounded-full px-3 py-1 text-[13px] font-[650]">
                      {m.pending}
                    </span>
                  </div>
                  <p className="text-fg-2 mt-3 text-[14.5px]">{m.pendingBody}</p>
                </li>
              ))}
            </ul>
          </section>
          <section aria-label={t.more.grievance.title} className={`${card} md:col-span-2`}>
            <p className="text-fg-2 mb-4 max-w-2xl">{m.report}</p>
            <Grievance officer={officer} t={t.more.grievance} className="text-fg-2 text-[15px]" />
            <Link
              href={`/${locale}/how-maxi-works`}
              className="text-amber mt-5 inline-flex items-center gap-1.5 text-[15px] font-[600]"
            >
              {t.more.nav.howMaxi}
              <Icon name="arrow" className="size-4 rtl:rotate-180" />
            </Link>
          </section>
        </div>
      </Container>
    </Page>
  );
}
