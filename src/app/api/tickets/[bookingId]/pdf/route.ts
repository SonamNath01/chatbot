import { jsPDF } from "jspdf";
import { ticketQrDataUrl } from "@/lib/booking/tickets";
import { route } from "@/lib/http";
import { istLabel, ticketView } from "../access";

const INK = "#111110";
const INK3 = "#6E6C67";
const EXIT = "#C8231B";
const RULE = "#CFCCC4";
const rs = (paise: number) =>
  `Rs. ${(paise / 100).toLocaleString("en-IN", { minimumFractionDigits: paise % 100 ? 2 : 0 })}`;

export const GET = route(
  async (req: Request, ctx: RouteContext<"/api/tickets/[bookingId]/pdf">) => {
    const { bookingId } = await ctx.params;
    const b = await ticketView(req, bookingId);
    const qr = await ticketQrDataUrl(b.id, b.code);

    const W = 210;
    const H = 99;
    const stubX = 148;
    const doc = new jsPDF({ unit: "mm", format: [H, W], orientation: "landscape" });
    doc.setProperties({ title: `Interval e-ticket ${b.code}`, author: "Interval Cinemas" });

    const micro = (
      text: string,
      x: number,
      y: number,
      color = INK3,
      align: "left" | "right" | "center" = "left",
    ) => {
      doc.setFont("courier", "normal").setFontSize(7).setTextColor(color);
      doc.text(text.toUpperCase(), x, y, { align, charSpace: align === "left" ? 0.4 : 0 });
    };

    micro(`Interval · Admit ${b.seats.length}`, 12, 14, EXIT);
    micro(b.serial.replace(/·/g, "-"), stubX - 8, 14, INK3, "right");

    doc.setFont("times", "normal").setFontSize(26).setTextColor(INK);
    doc.text(doc.splitTextToSize(b.film.title, stubX - 24).slice(0, 2), 12, 28);
    doc.setFont("helvetica", "normal").setFontSize(9).setTextColor("#3D3C39");
    doc.text(`${b.cinema.name}, ${b.cinema.city}`, 12, 36);

    doc
      .setDrawColor(RULE)
      .setLineWidth(0.2)
      .line(12, 41, stubX - 8, 41);
    const cols: [string, string][] = [
      ["Date", istLabel(b.show.startsAt, { weekday: "short", day: "numeric", month: "short" })],
      [
        "Time",
        istLabel(b.show.startsAt, {
          hour: "numeric",
          minute: "2-digit",
          hour12: true,
        }).toUpperCase(),
      ],
      ["Screen", b.show.screenName],
      ["Format", `${b.show.format.toUpperCase()} · ${b.show.language}`],
    ];
    cols.forEach(([k, v], i) => {
      const x = 12 + i * 32;
      micro(k, x, 48);
      doc.setFont("courier", "bold").setFontSize(9.5).setTextColor(INK);
      doc.text(doc.splitTextToSize(v, 30)[0], x, 54);
    });

    doc
      .setLineDashPattern([0.8, 0.8], 0)
      .line(12, 62, stubX - 8, 62)
      .setLineDashPattern([], 0);
    micro("Seats", 12, 69);
    doc.setFont("courier", "bold").setFontSize(15).setTextColor(INK);
    doc.text(doc.splitTextToSize(b.seats.map((s) => s.label).join(" "), 90).slice(0, 2), 12, 76);
    micro("Paid", stubX - 8, 69, INK3, "right");
    doc.setFont("courier", "bold").setFontSize(12).setTextColor(INK);
    doc.text(rs(b.totalPaise), stubX - 8, 76, { align: "right" });

    doc.setFont("helvetica", "normal").setFontSize(6.5).setTextColor(INK3);
    doc.text(
      "Cancel up to 1 hour before the show from your e-ticket link. Convenience fee is non-refundable.",
      12,
      91,
    );

    doc
      .setDrawColor(RULE)
      .setLineWidth(0.4)
      .setLineDashPattern([0.6, 1.4], 0)
      .line(stubX, 6, stubX, H - 6)
      .setLineDashPattern([], 0);
    doc.setFillColor("#FFFFFF").setDrawColor(RULE).setLineWidth(0.2);
    doc.circle(stubX, 0, 4, "FD");
    doc.circle(stubX, H, 4, "FD");

    const cx = (stubX + W) / 2;
    doc.addImage(qr, "PNG", cx - 21, 14, 42, 42);
    micro("Booking", cx, 64, INK3, "center");
    doc.setFont("courier", "bold").setFontSize(14).setTextColor(INK);
    doc.text(b.code, cx, 71, { align: "center", charSpace: 1 });
    doc.setFont("helvetica", "normal").setFontSize(7).setTextColor(INK3);
    doc.text("Show this at the door", cx, 78, { align: "center" });

    return new Response(doc.output("arraybuffer"), {
      headers: {
        "content-type": "application/pdf",
        "content-disposition": `attachment; filename="interval-${b.code}.pdf"`,
        "cache-control": "private, no-store",
      },
    });
  },
);
