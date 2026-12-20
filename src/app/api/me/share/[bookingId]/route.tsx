import { ImageResponse } from "next/og";
import sharp from "sharp";
import { currentPhone } from "@/lib/account/session";
import { canAccessBooking } from "@/lib/booking/access";
import { getBookingView } from "@/lib/booking/lookup";
import { HttpError, rateLimit, route } from "@/lib/http";
import { isLocale, type Locale } from "@/lib/i18n";
import { fmtIST } from "@/lib/time";
import { appUrl } from "@/lib/whatsapp/outbound";
import { getAccountMessages } from "@/messages/account";

type Font = { name: string; data: ArrayBuffer; weight: 500 | 800 };
const FAMILY: Record<Locale, string> = {
  en: "Mona+Sans:wdth,wght@125,500;125,800",
  hi: "Anek+Devanagari:wdth,wght@125,500;125,800",
  gu: "Anek+Gujarati:wdth,wght@125,500;125,800",
};
const cache = new Map<Locale, Promise<Font[]>>();

/** Brand faces as TTF from Google Fonts, cached per instance. Falls back to the default face. */
function fonts(locale: Locale) {
  if (!cache.has(locale))
    cache.set(
      locale,
      (async () => {
        const fams = [...new Set([FAMILY.en, FAMILY[locale]])].join("&family=");
        const css = await fetch(`https://fonts.googleapis.com/css2?family=${fams}`, {
          signal: AbortSignal.timeout(4000),
        }).then((r) => r.text());
        const faces = [
          ...css.matchAll(
            /font-family: '([^']+)';[\s\S]*?font-weight: (\d+);[\s\S]*?src: url\((https:[^)]+\.ttf)\)/g,
          ),
        ];
        return Promise.all(
          faces.map(async ([, name, weight, url]) => ({
            name,
            weight: Number(weight) as Font["weight"],
            data: await fetch(url, { signal: AbortSignal.timeout(4000) }).then((r) =>
              r.arrayBuffer(),
            ),
          })),
        );
      })().catch(() => {
        cache.delete(locale);
        return [];
      }),
    );
  return cache.get(locale)!;
}

/** A 1080×1920 JPEG story card for a booking: film art, title, when and where. No seat or code details. */
export const GET = route(async (req: Request, ctx: RouteContext<"/api/me/share/[bookingId]">) => {
  await rateLimit("share-card", 30, 600);
  const { bookingId } = await ctx.params;
  const url = new URL(req.url);
  const { booking, allowed } = await canAccessBooking(bookingId, url.searchParams.get("t"));
  const phone = allowed ? null : await currentPhone();
  if (!booking || !(allowed || (phone && booking.contactPhone === phone)))
    throw new HttpError(404, "NOT_FOUND", "We couldn't find that booking.");
  const v = await getBookingView(bookingId);
  if (!v || !(v.status === "paid" || v.status === "checked_in"))
    throw new HttpError(404, "NOT_FOUND", "We couldn't find that booking.");
  const lang = url.searchParams.get("lang");
  const locale: Locale = isLocale(lang) ? lang : "en";
  const [t, faces] = await Promise.all([getAccountMessages(locale), fonts(locale)]);
  const abs = (u: string) => (u.startsWith("http") ? u : `${appUrl()}${u}`);
  const seen = new Date(v.show.startsAt).getTime() < Date.now();
  const family = faces.map((f) => f.name).join(", ") || "sans-serif";

  const png = new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        background: "#0a0a09",
        color: "#f4f1ea",
        fontFamily: family,
      }}
    >
      <div style={{ position: "relative", display: "flex", height: 1180 }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={abs(v.film.posterUrl)}
          alt=""
          width={1080}
          height={1180}
          style={{ position: "absolute", left: 0, top: 0, objectFit: "cover", opacity: 0.92 }}
        />
        <div
          style={{
            position: "absolute",
            left: 0,
            top: 0,
            width: 1080,
            height: 1180,
            backgroundImage:
              "linear-gradient(180deg, rgba(10,10,9,0.15) 0%, rgba(10,10,9,0) 40%, #0a0a09 100%)",
          }}
        />
      </div>
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          padding: "0 88px 96px",
          marginTop: -120,
          flexGrow: 1,
        }}
      >
        <div style={{ fontSize: 34, fontWeight: 500, color: "#f3b65b" }}>
          {seen ? t.bookings.shareSeen : t.bookings.shareGoing}
        </div>
        <div
          style={{
            marginTop: 20,
            fontSize: v.film.title.length > 22 ? 84 : 112,
            fontWeight: 800,
            lineHeight: 0.95,
            letterSpacing: -3,
          }}
        >
          {v.film.title}
        </div>
        <div
          style={{ marginTop: 36, fontSize: 36, fontWeight: 500, color: "rgba(244,241,234,0.7)" }}
        >
          {`${fmtIST(new Date(v.show.startsAt), "d MMM yyyy")} · ${v.cinema.name}`}
        </div>
        <div style={{ flexGrow: 1 }} />
        <div style={{ display: "flex", alignItems: "center", gap: 22 }}>
          <div
            style={{
              width: 72,
              height: 72,
              borderRadius: 20,
              background: "#f3b65b",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: 8,
            }}
          >
            <div style={{ width: 9, height: 28, borderRadius: 3, background: "#0a0a09" }} />
            <div style={{ width: 9, height: 28, borderRadius: 3, background: "#0a0a09" }} />
          </div>
          <div style={{ fontSize: 40, fontWeight: 800, letterSpacing: -1 }}>Max Cinema</div>
        </div>
      </div>
    </div>,
    {
      width: 1080,
      height: 1920,
      fonts: faces.map((f) => ({
        name: f.name,
        data: f.data,
        weight: f.weight,
        style: "normal" as const,
      })),
    },
  );
  const jpeg = await sharp(Buffer.from(await png.arrayBuffer()))
    .jpeg({ quality: 82, mozjpeg: true })
    .toBuffer();
  return new Response(new Uint8Array(jpeg), {
    headers: { "content-type": "image/jpeg", "cache-control": "private, max-age=3600" },
  });
});
