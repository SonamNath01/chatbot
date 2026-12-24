import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Coupons } from "@/components/site/coupons";
import { offers } from "@/components/site/data";
import { Icon } from "@/components/site/icons";
import { Container, Page } from "@/components/site/page";
import { EmptyState } from "@/components/ui/empty-state";
import { fmt, isLocale } from "@/lib/i18n";
import { inr } from "@/lib/catalog/format";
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
  if (e.minSubtotalPaise) out.push(fmt(r.minSubtotal, { amount: inr(e.minSubtotalPaise) }));
  if (e.newCustomersOnly) out.push(r.newCustomers);
  if (e.channels?.length)
    out.push(fmt(r.channels, { list: e.channels.map((c) => t.channels[c]).join(", ") }));
  if (perUser) out.push(fmt(r.perUser, { n: perUser }));
  return out.length ? out : [r.anyone];
}

const ORDER = ["bank", "weekday", "student", "combo", "promo"] as const;
const PAPER = ["#a6d3a0", "#f3b65b", "#ff8f6e", "#f4f1ea", "#f3b65b"];

export default async function OffersPage({ params }: PageProps<"/[locale]/offers">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const [t, list] = await Promise.all([getSiteMessages(locale), offers()]);
  const groups = ORDER.map((k, gi) => ({
    k,
    paper: PAPER[gi],
    items: list.filter((o) =>
      k === "student" ? o.kind === "student" || o.kind === "senior" : o.kind === k,
    ),
  })).filter((g) => g.items.length);
  return (
    <Page>
      <Container className="clear-maxi">
        <div className="flex flex-wrap items-end justify-between gap-x-12 gap-y-5 pt-10 md:pt-16">
          <h1 className="unsqueeze text-[clamp(52px,8.6vw,172px)] leading-[0.86] font-[820] tracking-[-0.05em] [font-stretch:125%]">
            {t.offers.title}
          </h1>
          <div className="max-w-[40ch]">
            <p className="text-fg-2 text-[clamp(16px,1.15vw,19px)]">{t.offers.lead}</p>
            <Link
              href={`/${locale}/festivals`}
              className="hover:text-amber mt-1 inline-flex h-11 items-center gap-2 text-[16px] font-[600] transition-colors"
            >
              {t.more.home.festivals}
              <Icon name="arrow" className="size-4 rtl:rotate-180" />
            </Link>
          </div>
        </div>
        {groups.length === 0 && (
          <EmptyState art="ticket" title={t.offers.empty} className="mt-10" />
        )}
        {groups.map((g) => (
          <section
            key={g.k}
            aria-labelledby={`g-${g.k}`}
            className="grid gap-x-[clamp(24px,3vw,64px)] gap-y-5 pt-[clamp(48px,5.5vw,96px)] xl:grid-cols-[clamp(190px,15vw,280px)_1fr]"
          >
            <h2 id={`g-${g.k}`} className="h2 self-start xl:sticky xl:top-28">
              {t.offers.kinds[g.k]}
            </h2>
            <Coupons
              items={g.items.map((o) => ({
                ...o,
                rules: rules(o.eligibility, o.perUserLimit, t),
              }))}
              paper={g.paper}
              locale={locale}
              t={t.offers}
            />
          </section>
        ))}
      </Container>
    </Page>
  );
}
