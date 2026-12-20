import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CopyCode } from "@/components/site/copy-code";
import { offers } from "@/components/site/data";
import { Icon } from "@/components/site/icons";
import { Container, Page, PageHead } from "@/components/site/page";
import { EmptyState } from "@/components/ui/empty-state";
import { fmt, isLocale } from "@/lib/i18n";
import { inr } from "@/lib/catalog/format";
import type { OfferBenefit, OfferEligibility } from "@/lib/types";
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
  if (e.minSubtotalPaise) out.push(fmt(r.minSubtotal, { amount: inr(e.minSubtotalPaise) }));
  if (e.newCustomersOnly) out.push(r.newCustomers);
  if (e.channels?.length)
    out.push(fmt(r.channels, { list: e.channels.map((c) => t.channels[c]).join(", ") }));
  if (perUser) out.push(fmt(r.perUser, { n: perUser }));
  return out.length ? out : [r.anyone];
}

const ORDER = ["bank", "weekday", "student", "combo", "promo"] as const;
const TONES = [
  "var(--color-amber)",
  "var(--color-sage)",
  "var(--color-coral)",
  "#e8dcc8",
  "var(--color-amber)",
];

const big = (b: OfferBenefit) =>
  b.type === "percent"
    ? `${b.percent}%`
    : b.type === "bogo"
      ? "1+1"
      : inr(b.type === "flat" ? b.amountPaise : b.pricePaise);

export default async function OffersPage({ params }: PageProps<"/[locale]/offers">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const [t, list] = await Promise.all([getSiteMessages(locale), offers()]);
  const groups = ORDER.map((k, gi) => ({
    k,
    tone: TONES[gi],
    items: list.filter((o) =>
      k === "student" ? o.kind === "student" || o.kind === "senior" : o.kind === k,
    ),
  })).filter((g) => g.items.length);
  return (
    <Page>
      <Container>
        <PageHead title={t.offers.title} lead={t.offers.lead}>
          <Link
            href={`/${locale}/festivals`}
            className="bg-fg/8 hover:bg-fg/14 inline-flex h-11 items-center gap-2 self-start rounded-full px-5 text-[15px] font-[600] transition-[background-color,transform] active:scale-95 md:self-end"
          >
            {t.more.home.festivals}
            <Icon name="arrow" className="size-4 rtl:rotate-180" />
          </Link>
        </PageHead>
        {groups.length === 0 && (
          <EmptyState
            art="ticket"
            title={t.offers.empty}
            className="bg-bg-1 rim mt-10 rounded-[22px]"
          />
        )}
        {groups.map((g) => (
          <section key={g.k} aria-labelledby={`g-${g.k}`} className="pt-[clamp(40px,5vw,72px)]">
            <h2 id={`g-${g.k}`} className="h2 mb-[clamp(14px,1.4vw,22px)]">
              {t.offers.kinds[g.k]}
            </h2>
            <ul className="grid gap-[clamp(12px,1.2vw,22px)] lg:grid-cols-2">
              {g.items.map((o) => (
                <li key={o.id} id={o.code} className="flex scroll-mt-24">
                  <article
                    style={{ "--c": g.tone } as React.CSSProperties}
                    className="flex w-full flex-col gap-6 rounded-[22px] bg-[color-mix(in_oklab,var(--c)_10%,var(--color-bg-1))] p-[clamp(20px,2vw,32px)] shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--c)_18%,transparent)] transition-shadow duration-500 target:shadow-[inset_0_0_0_2px_var(--c)] sm:flex-row"
                  >
                    <span className="shrink-0 text-[clamp(52px,5vw,84px)] leading-[0.9] font-[800] tracking-[-0.05em] text-[var(--c)] [font-stretch:125%] sm:min-w-[clamp(130px,11vw,190px)]">
                      {big(o.benefit)}
                    </span>
                    <div className="flex min-w-0 flex-1 flex-col">
                      <h3 className="text-[clamp(19px,1.5vw,24px)] leading-tight font-[680] tracking-[-0.015em] [font-stretch:110%]">
                        {o.title[locale]}
                      </h3>
                      <p className="text-fg-2 mt-2 max-w-md">{o.description[locale]}</p>
                      <h4 className="text-fg-3 mt-5 text-[13.5px] font-[600]">
                        {t.offers.eligibility}
                      </h4>
                      <ul className="mt-2 space-y-1.5">
                        {rules(o.eligibility, o.perUserLimit, t).map((r) => (
                          <li key={r} className="flex gap-2.5 text-[15px]">
                            <Icon
                              name="check"
                              className="mt-[3px] size-4 shrink-0 text-[var(--c)]"
                            />
                            {r}
                          </li>
                        ))}
                      </ul>
                      <div className="mt-auto flex flex-wrap items-center gap-3 pt-6">
                        <CopyCode code={o.code} copy={t.offers.copy} copied={t.offers.copied} />
                        {o.autoApply && (
                          <span className="text-sage text-[14px] font-[560]">{t.offers.auto}</span>
                        )}
                      </div>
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
