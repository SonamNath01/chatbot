import { z } from "zod";
import {
  getBotStats,
  getCancellations,
  getFunnel,
  getOccupancy,
  getSales,
  getTopFilms,
} from "@/lib/admin/analytics";
import { csvResponse, toCsv } from "@/lib/admin/csv";
import { parseRange } from "@/lib/admin/filters";
import { adminRoute } from "@/lib/admin/guard";
import { audit } from "@/lib/staff";

const Section = z.enum([
  "daily",
  "films",
  "occupancy",
  "screens",
  "funnel",
  "refunds",
  "bot",
  "questions",
]);
const rs = (paise: number) => (paise / 100).toFixed(2);

export const GET = adminRoute("analytics.read", async (staff, req) => {
  const params = new URL(req.url).searchParams;
  const section = Section.parse(params.get("section"));
  const r = parseRange(params, staff);
  let rows: Record<string, unknown>[] = [];
  switch (section) {
    case "daily":
      rows = (await getSales(r)).series.map((d) => ({
        date: d.day,
        gross_inr: rs(d.grossPaise),
        tickets: d.tickets,
        orders: d.orders,
      }));
      break;
    case "films":
      rows = (await getTopFilms(r, 100)).map((f) => ({
        film: f.title,
        gross_inr: rs(f.grossPaise),
        tickets: f.tickets,
        orders: f.orders,
      }));
      break;
    case "occupancy":
      rows = (await getOccupancy(r)).topShows.map((s) => ({
        starts_at: s.startsAt,
        film: s.film,
        cinema: s.cinema,
        screen: s.screen,
        sold: s.sold,
        capacity: s.capacity,
        occupancy: s.rate.toFixed(4),
      }));
      break;
    case "screens":
      rows = (await getOccupancy(r)).byScreen.map((s) => ({
        cinema: s.cinema,
        screen: s.name,
        shows: s.shows,
        sold: s.sold,
        capacity: s.capacity,
        occupancy: s.rate.toFixed(4),
      }));
      break;
    case "funnel":
      rows = (await getFunnel(r)).map((s) => ({
        step: s.label,
        sessions: s.count,
        of_first: s.ofFirst.toFixed(4),
        of_previous: s.ofPrev.toFixed(4),
      }));
      break;
    case "refunds":
      rows = (await getCancellations(r)).recent.map((x) => ({
        booking: x.code,
        refund_inr: rs(x.amountPaise),
        status: x.status,
        reason: x.reason,
        created_at: x.createdAt,
      }));
      break;
    case "bot": {
      const b = await getBotStats(r);
      rows = [
        { metric: "conversations", value: b.conversations },
        { metric: "web_conversations", value: b.byChannel.web },
        { metric: "whatsapp_conversations", value: b.byChannel.whatsapp },
        { metric: "bot_conversion", value: b.conversion.toFixed(4) },
        { metric: "containment", value: b.containment.toFixed(4) },
        { metric: "voice_share", value: b.voiceShare.toFixed(4) },
        { metric: "handoffs", value: b.handoffs.count },
        { metric: "handoff_median_seconds", value: b.handoffs.medianSeconds },
        { metric: "handoff_p90_seconds", value: b.handoffs.p90Seconds },
        { metric: "site_orders", value: b.bookings.site.orders },
        { metric: "web_chat_orders", value: b.bookings.webChat.orders },
        { metric: "whatsapp_orders", value: b.bookings.whatsapp.orders },
        ...b.languages.map((l) => ({ metric: `language_${l.language}`, value: l.count })),
      ];
      break;
    }
    case "questions": {
      const b = await getBotStats(r);
      rows = [
        ...b.topQuestions.map((q) => ({
          kind: "top",
          question: q.question,
          count: q.count,
          intent: q.intent,
        })),
        ...b.failedIntents.map((q) => ({
          kind: "failed",
          question: q.question,
          count: q.count,
          intent: "",
        })),
      ];
      break;
    }
  }
  await audit(staff, "analytics.export", "analytics", section, null, {
    from: r.fromKey,
    to: r.toKey,
    cinemaId: r.cinemaId,
    rows: rows.length,
  });
  return csvResponse(`maxcinema-${section}-${r.fromKey}-to-${r.toKey}.csv`, toCsv(rows));
});
