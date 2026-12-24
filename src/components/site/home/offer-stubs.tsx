import Link from "next/link";
import { inr } from "@/lib/catalog/format";
import type { Locale } from "@/lib/i18n";
import type { L10n, OfferBenefit } from "@/lib/types";

const big = (b: OfferBenefit) =>
  b.type === "percent"
    ? `${b.percent}%`
    : b.type === "bogo"
      ? "1+1"
      : inr(b.type === "flat" ? b.amountPaise : b.pricePaise);

const PAPER = ["#f3b65b", "#f4f1ea", "#ff8f6e", "#a6d3a0"];

/** Offers as tickets: printed card stock, a torn line, and the code on the part you keep. */
export function OfferStubs({
  title,
  lead,
  more,
  offers,
  locale,
}: {
  title: string;
  lead: string;
  more: { href: string; label: string };
  offers: { id: string; code: string; title: L10n; description: L10n; benefit: OfferBenefit }[];
  locale: Locale;
}) {
  return (
    <section aria-labelledby="offers-title" className="pt-[clamp(72px,9vw,140px)]">
      <div className="gutter flex items-end justify-between gap-6">
        <div>
          <h2 id="offers-title" className="font-display text-display-m">
            {title}
          </h2>
          <p className="text-fg-2 mt-2.5 text-[15.5px]">{lead}</p>
        </div>
        <Link
          href={more.href}
          className="text-fg-2 hover:text-fg flex h-11 shrink-0 items-center text-[15px] font-[560] transition-colors"
        >
          {more.label}
        </Link>
      </div>
      <ul className="no-scrollbar mt-8 flex snap-x scroll-px-[var(--gutter)] gap-5 overflow-x-auto px-[var(--gutter)] pt-2 pb-10">
        {offers.map((o, i) => (
          <li key={o.id} className="shrink-0 snap-start">
            <Link
              href={`/${locale}/offers#${o.code}`}
              style={{ "--paper": PAPER[i % PAPER.length] } as React.CSSProperties}
              className="stub group flex h-[208px] w-[min(82vw,440px)] text-[#17130c]"
            >
              <span className="stub-main flex min-w-0 flex-1 flex-col justify-between p-6">
                <span className="text-[clamp(52px,5vw,76px)] leading-[0.82] font-[820] tracking-[-0.055em] [font-stretch:125%]">
                  {big(o.benefit)}
                </span>
                <span>
                  <span className="block text-[17px] leading-snug font-[680]">
                    {o.title[locale]}
                  </span>
                  <span className="mt-1 line-clamp-2 text-[13.5px] leading-snug opacity-75">
                    {o.description[locale]}
                  </span>
                </span>
              </span>
              <span className="stub-keep grid w-[74px] shrink-0 place-items-center">
                <code className="font-sans text-[16px] font-[720] tracking-[0.02em] whitespace-nowrap [writing-mode:vertical-rl]">
                  {o.code}
                </code>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
