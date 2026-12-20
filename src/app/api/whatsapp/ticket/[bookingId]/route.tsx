import { ImageResponse } from "next/og";
import { getBookingView } from "@/lib/booking/lookup";
import { ticketQrDataUrl, verifyBookingAccess, verifyBookingView } from "@/lib/booking/tickets";
import { fmtIST } from "@/lib/time";

const C = {
  paper: "#FFFFFF",
  paper2: "#F7F6F3",
  ink: "#111110",
  ink2: "#3D3C39",
  ink3: "#6E6C67",
  rule: "#E4E2DC",
  ruleStrong: "#CFCCC4",
  exit: "#C8231B",
};

type Font = { name: string; data: ArrayBuffer; weight: 400 | 500; style: "normal" | "italic" };
let fonts: Promise<Font[]> | null = null;

/** Brand faces from Google Fonts (TTF), cached per instance; the image still renders on the default face if this fails. */
function loadFonts() {
  fonts ??= (async () => {
    const css = await fetch(
      "https://fonts.googleapis.com/css2?family=Instrument+Serif:ital@0;1&family=JetBrains+Mono:wght@500&family=Instrument+Sans:wght@500",
      {
        signal: AbortSignal.timeout(4000),
      },
    ).then((r) => r.text());
    const faces = [
      ...css.matchAll(
        /font-family: '([^']+)';\s*font-style: (\w+);\s*font-weight: (\d+);[\s\S]*?src: url\((https:[^)]+\.ttf)\)/g,
      ),
    ];
    return Promise.all(
      faces.map(async ([, name, style, weight, url]) => ({
        name,
        style: style as Font["style"],
        weight: Number(weight) as Font["weight"],
        data: await fetch(url, { signal: AbortSignal.timeout(4000) }).then((r) => r.arrayBuffer()),
      })),
    );
  })().catch(() => {
    fonts = null;
    return [];
  });
  return fonts;
}

const mono = "JetBrains Mono";
const micro = {
  fontFamily: mono,
  fontSize: 18,
  letterSpacing: 2,
  color: C.ink3,
  textTransform: "uppercase" as const,
};

function Cell({ label, value, grow }: { label: string; value: string; grow?: boolean }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8, flexGrow: grow ? 1 : 0 }}>
      <span style={micro}>{label}</span>
      <span style={{ fontFamily: mono, fontSize: 30, color: C.ink }}>{value}</span>
    </div>
  );
}

/** The e-ticket stub as a PNG for WhatsApp. Guarded by the signed booking access or view token. */
export async function GET(req: Request, ctx: RouteContext<"/api/whatsapp/ticket/[bookingId]">) {
  const { bookingId } = await ctx.params;
  const t = new URL(req.url).searchParams.get("t");
  if (!verifyBookingAccess(t, bookingId) && !verifyBookingView(t, bookingId))
    return new Response("Not found", { status: 404 });
  const v = await getBookingView(bookingId);
  if (!v) return new Response("Not found", { status: 404 });
  const [qr, faces] = await Promise.all([ticketQrDataUrl(v.id, v.code), loadFonts()]);
  const void_ = v.status === "cancelled" || v.status === "refunded";
  const W = 760;

  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        background: C.paper2,
        padding: 36,
        fontFamily: "Instrument Sans",
      }}
    >
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          width: "100%",
          background: C.paper,
          border: `1px solid ${C.rule}`,
          position: "relative",
          opacity: void_ ? 0.6 : 1,
        }}
      >
        <div
          style={{ display: "flex", flexDirection: "column", padding: "44px 48px 40px", gap: 28 }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span
              style={{
                fontFamily: "Instrument Serif",
                fontStyle: "italic",
                fontSize: 44,
                color: C.ink,
              }}
            >
              Max Cinema
            </span>
            <span style={{ ...micro, color: C.exit }}>
              Admit {v.seats.length} · {v.show.format}
            </span>
          </div>
          <div style={{ display: "flex", height: 1, background: C.ink }} />
          <span
            style={{
              fontFamily: "Instrument Serif",
              fontSize: v.film.title.length > 22 ? 64 : 84,
              lineHeight: 0.95,
              color: C.ink,
            }}
          >
            {v.film.title}
          </span>
          <span style={{ fontSize: 24, color: C.ink2 }}>
            {v.cinema.name} · {v.cinema.city}
          </span>
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              columnGap: 36,
              rowGap: 20,
              borderTop: `1px solid ${C.rule}`,
              paddingTop: 24,
            }}
          >
            <Cell label="Date" value={fmtIST(v.show.startsAt, "EEE d MMM")} />
            <Cell label="Time" value={fmtIST(v.show.startsAt, "h:mm a")} />
            <Cell label="Screen" value={v.show.screenName.replace(/^Screen\s*/i, "")} />
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <span style={micro}>Seats</span>
            <span style={{ fontFamily: mono, fontSize: 40, color: C.ink }}>
              {v.seats.map((s) => s.label).join("  ")}
            </span>
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", position: "relative", height: 28 }}>
          <div
            style={{
              position: "absolute",
              left: -15,
              width: 30,
              height: 30,
              borderRadius: 15,
              background: C.paper2,
              borderRight: `1px solid ${C.rule}`,
            }}
          />
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              width: "100%",
              padding: "0 30px",
            }}
          >
            {Array.from({ length: 34 }, (_, i) => (
              <div
                key={i}
                style={{ width: 6, height: 6, borderRadius: 3, background: C.ruleStrong }}
              />
            ))}
          </div>
          <div
            style={{
              position: "absolute",
              right: -15,
              width: 30,
              height: 30,
              borderRadius: 15,
              background: C.paper2,
              borderLeft: `1px solid ${C.rule}`,
            }}
          />
        </div>

        <div style={{ display: "flex", padding: "36px 48px 44px", gap: 40, alignItems: "center" }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={qr} width={260} height={260} alt="" style={{ border: `1px solid ${C.rule}` }} />
          <div style={{ display: "flex", flexDirection: "column", gap: 22, flexGrow: 1 }}>
            <Cell label="Booking ID" value={v.code} />
            <Cell label="Paid · INR" value={(v.totalPaise / 100).toFixed(2)} />
            <span style={{ fontFamily: mono, fontSize: 16, color: C.ink3 }}>{v.serial}</span>
          </div>
        </div>

        {void_ && (
          <div
            style={{
              position: "absolute",
              top: 380,
              left: 120,
              display: "flex",
              padding: "14px 28px",
              border: `5px solid ${C.exit}`,
              color: C.exit,
              fontFamily: mono,
              fontSize: 44,
              letterSpacing: 4,
              transform: "rotate(-8deg)",
            }}
          >
            CANCELLED
          </div>
        )}
      </div>
    </div>,
    { width: W, height: 980, fonts: faces, headers: { "cache-control": "private, max-age=300" } },
  );
}
