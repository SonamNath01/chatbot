import { exportBookings, parseBookingFilter } from "@/app/admin/(panel)/bookings/query";
import { csvResponse, toCsv } from "@/lib/admin/csv";
import { adminRoute } from "@/lib/admin/guard";
import { toXlsx, xlsxResponse } from "@/lib/admin/xlsx";
import { audit } from "@/lib/staff";
import { istDateKey, fmtIST } from "@/lib/time";

export const GET = adminRoute("bookings.read", async (staff, req) => {
  const params = new URL(req.url).searchParams;
  const xlsx = params.get("format") === "xlsx";
  const filter = parseBookingFilter(params);
  const rows = await exportBookings(filter, staff);
  await audit(staff, "bookings.export", "booking", null, null, {
    format: xlsx ? "xlsx" : "csv",
    filter,
    rows: rows.length,
  });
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
    total_inr: xlsx ? r.totalPaise / 100 : (r.totalPaise / 100).toFixed(2),
    name: r.contactName,
    phone: r.contactPhone,
    email: r.contactEmail,
    booked_ist: fmtIST(r.createdAt, "yyyy-MM-dd HH:mm"),
  }));
  if (xlsx) return xlsxResponse(`maxcinema-bookings-${istDateKey()}.xlsx`, toXlsx(out, "Bookings"));
  return csvResponse(`maxcinema-bookings-${istDateKey()}.csv`, toCsv(out));
});
