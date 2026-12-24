import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { EnquiryForm } from "@/components/booking/enquiry-form";
import { cinemas, films } from "@/components/site/data";
import { Container, Page } from "@/components/site/page";
import { PrivateHalls } from "@/components/site/private-halls";
import { heroUrl } from "@/lib/catalog/urls";
import { fmt, isLocale } from "@/lib/i18n";
import { getBookingMessages } from "@/messages/booking";
import { getSiteMessages } from "@/messages/site";
import { hallCopy } from "@/messages/site/hall";
import "@/components/booking/booking.css";

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/private-screenings">): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = await getSiteMessages(locale);
  return { title: t.more.private.title, description: t.more.private.lead };
}

export default async function PrivateScreeningsPage({
  params,
}: PageProps<"/[locale]/private-screenings">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const [t, b, list, all] = await Promise.all([
    getSiteMessages(locale),
    getBookingMessages(locale),
    cinemas(),
    films(),
  ]);
  const stills = all.filter((f) => f.status === "now_showing" && f.backdropUrl);
  const halls = list.flatMap((c, ci) => {
    const bySize = [...c.screens].sort((a, z) => a.capacity - z.capacity);
    return [bySize.at(-1)!, bySize[0]].map((s, i) => {
      const f = stills[(ci * 2 + i) % Math.max(1, stills.length)];
      return {
        id: s.id,
        cinemaId: c.id,
        name: c.name.replace(/^Max Cinema /, ""),
        formats: s.name,
        seats: fmt(t.cinemas.seats, { n: s.capacity }),
        premium: s.isPremium ? t.cinemas.premium : null,
        layout: s.layout,
        film: f ? { title: f.title, still: heroUrl(f) } : null,
      };
    });
  });
  return (
    <Page bleed>
      <PrivateHalls locale={locale} halls={halls}>
        <h1 className="unsqueeze max-w-[15ch] text-[clamp(38px,5.4vw,108px)] leading-[0.92] font-[820] tracking-[-0.045em] text-balance [font-stretch:125%] [:lang(gu)_&]:leading-[1.12] [:lang(hi)_&]:leading-[1.12]">
          {t.more.private.title}
        </h1>
      </PrivateHalls>
      <div className="bg-bg relative">
        <Container className="grid gap-x-[clamp(32px,6vw,120px)] gap-y-2 pt-[clamp(56px,7vw,110px)] lg:grid-cols-[1fr_minmax(0,760px)]">
          <div className="max-w-[44ch] lg:sticky lg:top-28 lg:self-start">
            <h2 className="font-display text-display-m">{hallCopy(locale).enquire}</h2>
            <p className="text-fg-2 mt-4 text-[clamp(16px,1.15vw,19px)] leading-relaxed">
              {t.more.private.lead}
            </p>
          </div>
          <div id="enquiry" className="lg:-mt-10">
            <EnquiryForm cinemas={list.map((c) => ({ id: c.id, name: c.name }))} t={b.extra} />
          </div>
        </Container>
      </div>
    </Page>
  );
}
