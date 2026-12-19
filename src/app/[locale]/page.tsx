import Link from "next/link";
import { notFound } from "next/navigation";
import { FilmCard, fmtRuntime, Poster } from "@/components/poster";
import { cinemas, cities, films, offers } from "@/components/site/data";
import { Formats } from "@/components/site/home/formats";
import { Hero } from "@/components/site/home/hero";
import { NearYou } from "@/components/site/home/near-you";
import { NotifyForm } from "@/components/site/home/notify-form";
import { ParallaxColumns } from "@/components/site/home/parallax";
import { Reel } from "@/components/site/home/reel";
import { OfferStub } from "@/components/site/offer-stub";
import { Container, Page } from "@/components/site/page";
import { Slate } from "@/components/site/slate";
import { fmt, INTL_LOCALE, isLocale } from "@/lib/i18n";
import { getSiteMessages, tr } from "@/messages/site";

export default async function Home({ params }: PageProps<"/[locale]">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const [t, all, cins, cityList, offerList] = await Promise.all([
    getSiteMessages(locale),
    films(),
    cinemas(),
    cities(),
    offers(),
  ]);
  const now = all.filter((f) => f.status === "now_showing");
  const soon = all.filter((f) => f.status === "coming_soon");
  const featured = [...now].sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0)).slice(0, 4);
  const date = new Intl.DateTimeFormat(INTL_LOCALE[locale], {
    day: "numeric",
    month: "long",
    timeZone: "Asia/Kolkata",
  });
  const lobby = Array.from({ length: 5 }, (_, c) =>
    Array.from({ length: 3 }, (_, r) => all[(r * 5 + c) % all.length]),
  );

  return (
    <Page>
      <Hero
        locale={locale}
        t={t.home}
        films={featured.map((f) => ({
          slug: f.slug,
          title: f.title,
          local: locale !== "en" ? f.titleLocal[locale] : undefined,
          tagline: tr(t.data, f.tagline),
          palette: f.palette,
          meta: [
            f.certificate,
            tr(t.langs, f.originalLanguage),
            fmtRuntime(f.runtimeMin),
            ...f.formats.filter((x) => x !== "2d").map((x) => t.formatNames[x]),
          ],
        }))}
      />

      <section aria-labelledby="now-title" className="mt-24 md:mt-36">
        <Reel
          count={now.length}
          label={t.home.nowTitle}
          head={
            <Container className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
              <div>
                <Slate n={1} label={t.home.nowTitle} dark />
                <h2 id="now-title" className="font-display text-display-l mt-4">
                  {t.home.nowTitle}
                </h2>
              </div>
              <div className="flex flex-col gap-3 md:items-end">
                <p className="text-house-ink-3 max-w-sm md:text-right">{t.home.nowLead}</p>
                <Link
                  href={`/${locale}/movies`}
                  className="micro text-house-ink decoration-house-ink-3 hover:decoration-exit inline-flex items-center gap-2 underline underline-offset-4"
                >
                  {t.home.allFilms} →
                </Link>
              </div>
            </Container>
          }
        >
          {now.map((f, i) => (
            <div
              key={f.id}
              className="border-house-3 w-[64vw] shrink-0 snap-start border-r px-4 pt-3 pb-5 sm:w-[38vw] md:w-[30vw] lg:w-[21vw] xl:w-[18vw]"
            >
              <span
                aria-hidden
                className="micro text-house-ink-3 tabular mb-3 flex justify-between"
              >
                <span>{String(i + 1).padStart(2, "0")}A</span>
                <span>
                  IVL {4183 + i * 37} +{String((i * 4) % 16).padStart(2, "0")}
                </span>
              </span>
              <FilmCard film={f} locale={locale} t={t} morph size="sm" />
            </div>
          ))}
        </Reel>
      </section>

      {soon.length > 0 && (
        <section aria-labelledby="soon-title" className="mt-24 md:mt-36">
          <Container>
            <Slate n={2} label={t.home.soonTitle} />
            <div className="mt-4 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
              <h2 id="soon-title" className="font-display text-display-l">
                {t.home.soonTitle}
              </h2>
              <p className="text-ink-2 max-w-sm md:text-right">{t.home.soonLead}</p>
            </div>
            <div className="border-rule bg-rule mt-12 grid gap-px border-y md:grid-cols-2">
              {soon.map((f) => (
                <article
                  key={f.id}
                  className="bg-paper grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-5 py-8 md:gap-8 md:p-8 md:first:pl-0 md:last:pr-0"
                >
                  <Link href={`/${locale}/movies/${f.slug}`} className="block md:row-span-2">
                    <Poster film={f} alt={f.title} className="w-full" />
                  </Link>
                  <div className="flex flex-col">
                    <p className="micro text-exit">
                      {fmt(t.home.inCinemas, {
                        date: date.format(new Date(`${f.releaseDate}T12:00:00+05:30`)),
                      })}
                    </p>
                    <h3 className="font-display text-display-m mt-3">
                      <Link
                        href={`/${locale}/movies/${f.slug}`}
                        className="underline decoration-transparent decoration-1 underline-offset-4 hover:decoration-current"
                      >
                        {f.title}
                      </Link>
                    </h3>
                    <p className="micro text-ink-3 mt-3">
                      {f.certificate} · {f.genres.map((g) => tr(t.genres, g)).join(" / ")}
                    </p>
                    <p className="text-ink-2 mt-4 line-clamp-3 md:line-clamp-4">
                      {f.synopsis[locale]}
                    </p>
                  </div>
                  <div className="col-span-2 md:col-span-1 md:col-start-2">
                    <NotifyForm filmId={f.id} t={t.home} />
                  </div>
                </article>
              ))}
            </div>
          </Container>
        </section>
      )}

      {offerList.length > 0 && (
        <section aria-labelledby="offers-title" className="mt-24 md:mt-36">
          <Container className="flex items-end justify-between gap-6">
            <div>
              <Slate n={3} label={t.nav.offers} />
              <h2 id="offers-title" className="font-display text-display-m mt-4">
                {t.home.offersTitle}
              </h2>
            </div>
            <Link
              href={`/${locale}/offers`}
              className="micro decoration-rule-strong hover:decoration-exit shrink-0 underline underline-offset-4"
            >
              {t.home.offersAll} →
            </Link>
          </Container>
          <div data-lenis-prevent-touch className="mt-8 [scrollbar-width:none] overflow-x-auto">
            <ul className="mx-auto flex w-max gap-4 px-5 md:px-10 xl:px-16 2xl:w-full 2xl:max-w-[1440px]">
              {offerList.map((o) => (
                <li key={o.id} className="w-[290px] shrink-0 md:w-[340px]">
                  <Link href={`/${locale}/offers#${o.code}`} className="block rounded-xs">
                    <OfferStub
                      kind={t.offers.kinds[o.kind]}
                      title={o.title[locale]}
                      code={o.code}
                      className="h-full min-h-[180px]"
                    >
                      <span className="text-ink-2 mt-3 line-clamp-2 text-sm">
                        {o.description[locale]}
                      </span>
                    </OfferStub>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}

      <section aria-label={t.home.nearTitle} className="mt-24 md:mt-36">
        <Container>
          <Slate n={4} label={t.nav.cinemas} />
          <div className="mt-4">
            <NearYou
              locale={locale}
              t={t.home}
              mapLabel={t.cinemas.mapLabel}
              regions={t.cinemas.regions}
              cities={cityList.map((c) => ({ slug: c.slug, name: c.name[locale] }))}
              cinemas={cins.map((c) => ({
                slug: c.slug,
                name: c.name,
                code: c.shortCode,
                label: c.city.name[locale],
                city: c.city.name[locale],
                citySlug: c.city.slug,
                address: c.address,
                lat: Number(c.lat),
                lng: Number(c.lng),
                amenities: c.amenities.map((a) => tr(t.data, a)),
              }))}
            />
          </div>
        </Container>
      </section>

      <div className="mt-24 md:mt-36">
        <Formats
          t={t.formats}
          title={t.home.formatsTitle}
          lead={t.home.formatsLead}
          slate={<Slate n={5} label={t.home.formatsTitle} />}
        />
      </div>

      <section aria-labelledby="lobby-title" className="mt-24 overflow-hidden md:mt-36">
        <Container>
          <Slate n={6} label={t.home.lobbyTitle} />
          <div className="mt-4 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
            <h2 id="lobby-title" className="font-display text-display-l">
              {t.home.lobbyTitle}
            </h2>
            <p className="text-ink-2 max-w-sm md:text-right">{t.home.lobbyLead}</p>
          </div>
          <div className="mt-14 py-16">
            <ParallaxColumns
              columns={lobby.map((col, c) =>
                col.map((f, r) => (
                  <Link
                    key={`${c}-${r}`}
                    href={`/${locale}/movies/${f.slug}`}
                    className="block"
                    tabIndex={r * 5 + c < all.length ? 0 : -1}
                  >
                    <Poster film={f} alt={f.title} className="w-full" />
                  </Link>
                )),
              )}
            />
          </div>
        </Container>
      </section>
    </Page>
  );
}
