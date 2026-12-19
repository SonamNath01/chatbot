import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CopyCode } from "@/components/site/copy-code";
import { offers } from "@/components/site/data";
import { Container, Page } from "@/components/site/page";
import { EmptyState } from "@/components/ui/empty-state";
import { fmt, isLocale } from "@/lib/i18n";
import { formatINR } from "@/lib/money";
import type { OfferEligibility } from "@/lib/types";
import { getSiteMessages, type SiteMessages } from "@/messages/site";

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/offers">): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = await getSiteMessages(locale);
  return { title: t.offers.title, description: t.offers.lead };
}

const clock = (m: number) =>
  `${Math.floor(m / 60) % 12 || 12}${m % 60 ? `:${String(m % 60).padStart(2, "0")}` : ""} ${m >= 720 ? "pm" : "am"}`;

function rules(e: OfferEligibility, perUser: number | null, t: SiteMessages) {
  const r = t.offers.rules;
  const out: string[] = [];
  if (e.minTickets) out.push(fmt(r.minTickets, { n: e.minTickets }));
  if (e.maxTickets) out.push(fmt(r.maxTickets, { n: e.maxTickets }));
  if (e.daysOfWeek?.length)
    out.push(fmt(r.days, { days: e.daysOfWeek.map((d) => t.daysLong[d]).join(", ") }));
  if (e.endMinute != null) out.push(fmt(r.before, { time: clock(e.endMinute) }));
  if (e.startMinute != null) out.push(fmt(r.after, { time: clock(e.startMinute) }));
  if (e.categories?.length)
    out.push(fmt(r.categories, { list: e.categories.map((c) => t.categories[c]).join(", ") }));
  if (e.formats?.length)
    out.push(fmt(r.formats, { list: e.formats.map((f) => t.formatNames[f]).join(", ") }));
  if (e.cardBins?.length) out.push(fmt(r.cards, { list: e.cardBins.join(", ") }));
  if (e.requiresId === "student") out.push(r.student);
  if (e.requiresId === "senior") out.push(r.senior);
  if (e.minSubtotalPaise) out.push(fmt(r.minSubtotal, { amount: formatINR(e.minSubtotalPaise) }));
  if (e.newCustomersOnly) out.push(r.newCustomers);
  if (e.channels?.length)
    out.push(fmt(r.channels, { list: e.channels.map((c) => t.channels[c]).join(", ") }));
  if (perUser) out.push(fmt(r.perUser, { n: perUser }));
  return out.length ? out : [r.anyone];
}

const ORDER = ["bank", "weekday", "student", "combo", "promo"] as const;

export default async function OffersPage({ params }: PageProps<"/[locale]/offers">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const [t, list] = await Promise.all([getSiteMessages(locale), offers()]);
  const groups = ORDER.map((k) => ({
    k,
    items: list.filter((o) =>
      k === "student" ? o.kind === "student" || o.kind === "senior" : o.kind === k,
    ),
  })).filter((g) => g.items.length);
  return (
    <Page>
      <Container className="pt-10 md:pt-16">
        <p className="micro text-exit">{t.nav.offers}</p>
        <div className="mt-4 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <h1 className="font-display text-display-xl">{t.offers.title}</h1>
          <p className="text-ink-2 max-w-sm md:pb-4 md:text-right">{t.offers.lead}</p>
        </div>
        {groups.length === 0 && (
          <EmptyState art="ticket" title={t.offers.empty} className="border-rule mt-12 border" />
        )}
        {groups.map((g, gi) => (
          <section key={g.k} aria-labelledby={`g-${g.k}`} className="mt-16 md:mt-24">
            <div className="border-ink flex items-baseline gap-4 border-b pb-3">
              <span className="micro text-ink-3 tabular">{String(gi + 1).padStart(2, "0")}</span>
              <h2 id={`g-${g.k}`} className="font-display text-display-m">
                {t.offers.kinds[g.k]}
              </h2>
            </div>
            <ul className="mt-8 grid gap-6 lg:grid-cols-2">
              {g.items.map((o) => (
                <li key={o.id} id={o.code} className="scroll-mt-28">
                  <article className="bg-paper-2 target:shadow-lift relative flex h-full transition-shadow duration-300">
                    <div className="flex min-w-0 flex-1 flex-col p-6 md:p-8">
                      <p className="micro text-exit">{t.offers.kinds[o.kind]}</p>
                      <h3 className="font-display mt-3 text-[32px] leading-[1.05] md:text-[38px]">
                        {o.title[locale]}
                      </h3>
                      <p className="text-ink-2 mt-3 max-w-md">{o.description[locale]}</p>
                      <div className="border-rule-strong mt-6 border-t border-dashed pt-5">
                        <p className="micro text-ink-3">{t.offers.eligibility}</p>
                        <ul className="mt-3 space-y-1.5">
                          {rules(o.eligibility, o.perUserLimit, t).map((r) => (
                            <li key={r} className="flex gap-3 text-[15px]">
                              <span aria-hidden className="bg-ink mt-2 block size-1.5 shrink-0" />
                              {r}
                            </li>
                          ))}
                        </ul>
                      </div>
                      <div className="mt-auto flex flex-wrap items-center gap-4 pt-6">
                        <CopyCode code={o.code} copy={t.offers.copy} copied={t.offers.copied} />
                        {o.autoApply && <span className="micro text-go">{t.offers.auto}</span>}
                      </div>
                    </div>
                    <div
                      aria-hidden
                      className="border-rule-strong relative hidden w-0 border-l-2 border-dotted sm:block"
                    >
                      <span className="bg-paper absolute -top-2.5 -left-2.5 size-5 rounded-full" />
                      <span className="bg-paper absolute -bottom-2.5 -left-2.5 size-5 rounded-full" />
                    </div>
                    <div aria-hidden className="hidden w-16 items-center justify-center sm:flex">
                      <span className="micro text-ink-3 rotate-180 tracking-[0.2em] [writing-mode:vertical-rl]">
                        ADMIT · {o.code}
                      </span>
                    </div>
                  </article>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </Container>
    </Page>
  );
}
