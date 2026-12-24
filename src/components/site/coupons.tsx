import type { Locale } from "@/lib/i18n";
import type { L10n, OfferBenefit } from "@/lib/types";
import { inr } from "@/lib/catalog/format";
import type { SiteMessages } from "@/messages/site";
import { CouponCode } from "./coupon-code";
import "./coupons.css";

const big = (b: OfferBenefit) =>
  b.type === "percent"
    ? `${b.percent}%`
    : b.type === "bogo"
      ? "1+1"
      : inr(b.type === "flat" ? b.amountPaise : b.pricePaise);

export interface Coupon {
  id: string;
  code: string;
  title: L10n;
  description: L10n;
  benefit: OfferBenefit;
  autoApply: boolean;
  rules: string[];
}

/** Offers printed on one strip of ticket paper, each with a stub that carries its code. */
export function Coupons({
  items,
  paper,
  locale,
  t,
}: {
  items: Coupon[];
  paper: string;
  locale: Locale;
  t: SiteMessages["offers"];
}) {
  return (
    <ul className="coupons" style={{ "--paper": paper } as React.CSSProperties}>
      {items.map((o) => (
        <li key={o.id} id={o.code} className="coupon">
          <div className="coupon-main">
            <p className="text-[clamp(60px,6.4vw,128px)] leading-[0.8] font-[820] tracking-[-0.06em] whitespace-nowrap [font-stretch:125%] max-md:mb-6">
              {big(o.benefit)}
            </p>
            <div className="min-w-0">
              <h3 className="text-[clamp(20px,1.6vw,28px)] leading-[1.15] font-[720] tracking-[-0.015em] [font-stretch:108%]">
                {o.title[locale]}
              </h3>
              <p className="mt-2 max-w-[54ch] text-[16px] leading-relaxed">
                {o.description[locale]}
              </p>
              <h4 className="sr-only">{t.eligibility}</h4>
              <ul className="mt-4 flex max-w-[60ch] flex-wrap gap-x-5 gap-y-1 text-[14.5px] font-[580]">
                {o.rules.map((r) => (
                  <li key={r} className="flex items-baseline gap-2">
                    <span aria-hidden className="size-1.5 shrink-0 -translate-y-0.5 bg-current" />
                    {r}
                  </li>
                ))}
              </ul>
            </div>
          </div>
          <CouponCode
            code={o.code}
            copy={t.copy}
            copied={t.copied}
            note={o.autoApply ? t.auto : undefined}
          />
        </li>
      ))}
    </ul>
  );
}
