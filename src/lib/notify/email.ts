import "server-only";
import { Resend } from "resend";
import type { BookingView } from "@/lib/booking/lookup";
import { signBookingAccess, ticketQrDataUrl } from "@/lib/booking/tickets";
import { formatINR } from "@/lib/money";
import { fmtIST } from "@/lib/time";

const esc = (s: string) =>
  s.replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!,
  );

export function ticketEmailHtml(v: BookingView, qrCid: string, manageUrl: string) {
  const when = fmtIST(v.show.startsAt, "EEE d MMM · h:mm a");
  const row = (k: string, val: string) =>
    `<tr><td style="padding:6px 0;color:#6E6C67;font:12px/1.4 ui-monospace,Menlo,monospace;letter-spacing:.08em;text-transform:uppercase">${k}</td><td style="padding:6px 0;text-align:right;font:14px/1.4 ui-monospace,Menlo,monospace;color:#111110">${val}</td></tr>`;
  return `<!doctype html><html><body style="margin:0;background:#F7F6F3;padding:32px 12px;font-family:Helvetica,Arial,sans-serif;color:#111110">
<table role="presentation" width="100%" style="max-width:520px;margin:0 auto;background:#fff;border:1px solid #E4E2DC">
<tr><td style="padding:28px 28px 8px;font:12px ui-monospace,Menlo,monospace;letter-spacing:.12em;color:#C8231B">MAX CINEMA · ADMIT ${v.seats.length}</td></tr>
<tr><td style="padding:0 28px;font:400 40px/1 Georgia,'Times New Roman',serif">${esc(v.film.title)}</td></tr>
<tr><td style="padding:8px 28px 20px;color:#3D3C39;font-size:15px">${esc(when)} · ${esc(v.cinema.name)}</td></tr>
<tr><td style="padding:0 28px"><table role="presentation" width="100%" style="border-top:1px solid #E4E2DC;border-bottom:1px dashed #CFCCC4">
${row("Booking", v.code)}${row("Screen", esc(v.show.screenName))}${row("Seats", v.seats.map((s) => s.label).join(", "))}${row("Format", v.show.format.toUpperCase() + " · " + esc(v.show.language))}${row("Paid", formatINR(v.totalPaise))}
</table></td></tr>
<tr><td style="padding:24px 28px;text-align:center"><img src="cid:${qrCid}" width="200" height="200" alt="Ticket QR code" style="display:block;margin:0 auto"/><div style="margin-top:10px;font:11px ui-monospace,Menlo,monospace;color:#6E6C67;letter-spacing:.08em">${esc(v.serial)}</div></td></tr>
<tr><td style="padding:0 28px 28px;text-align:center"><a href="${manageUrl}" style="display:inline-block;background:#111110;color:#fff;text-decoration:none;padding:12px 20px;font-size:14px">View or manage booking</a>
<p style="color:#6E6C67;font-size:12px;line-height:1.5;margin:18px 0 0">Show this QR at the entrance. Arrive 15 minutes early, the ads are short and the samosas go fast.</p></td></tr>
</table></body></html>`;
}

export async function sendTicketEmail(v: BookingView): Promise<boolean> {
  if (!process.env.RESEND_API_KEY || !v.contact.email) return false;
  const resend = new Resend(process.env.RESEND_API_KEY);
  const qr = await ticketQrDataUrl(v.id, v.code);
  const base = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
  const manageUrl = `${base}/bookings/${v.id}?t=${signBookingAccess(v.id)}`;
  const { error } = await resend.emails.send({
    from: process.env.EMAIL_FROM ?? "Max Cinema <tickets@maxcinema.in>",
    to: v.contact.email,
    subject: `Your tickets: ${v.film.title}, ${fmtIST(v.show.startsAt, "EEE d MMM, h:mm a")} · ${v.code}`,
    html: ticketEmailHtml(v, "ticket-qr", manageUrl),
    attachments: [
      { filename: `${v.code}.png`, content: qr.split(",")[1], contentId: "ticket-qr" } as never,
    ],
  });
  return !error;
}
