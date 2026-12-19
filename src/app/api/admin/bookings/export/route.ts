import { exportBookings, parseBookingFilter } from "@/app/admin/(panel)/bookings/query";
import { csvResponse, toCsv } from "@/lib/admin/csv";
import { adminRoute } from "@/lib/admin/guard";
import { istDateKey, fmtIST } from "@/lib/time";

export const GET = adminRoute("bookings.read", async (staff, req) => {
  const rows = await exportBookings(parseBookingFilter(new URL(req.url).searchParams), staff);
  const out = rows.map((r) => ({
    code: r.code,
    serial: r.serial,
    status: r.status,
    channel: r.channel,
    film: r.film,
    cinema: r.cinema,
    screen: r.screen,
    show_ist: fmtIST(r.startsAt, "yyyy-MM-dd HH:mm"),
    seats: r.seats,
    tickets: r.seatCount,
    total_inr: (r.totalPaise / 100).toFixed(2),
    name: r.contactName,
    phone: r.contactPhone,
    email: r.contactEmail,
    booked_ist: fmtIST(r.createdAt, "yyyy-MM-dd HH:mm"),
  }));
  return csvResponse(`maxcinema-bookings-${istDateKey()}.csv`, toCsv(out));
});
