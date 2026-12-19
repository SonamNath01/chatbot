import type { PriceBreakdown } from "@/lib/types";
import type { BookingView } from "./lookup";
import { seatNet } from "./cancellation";
import type { BookingSettings } from "./config";
import { DEFAULT_TAX_RATES, ticketGstPercent, type TaxRates } from "./pricing";

export interface InvoiceLine {
  description: string;
  sac: string;
  qty: number;
  taxablePaise: number;
  ratePercent: number;
  cgstPaise: number;
  sgstPaise: number;
  totalPaise: number;
}

function line(
  description: string,
  sac: string,
  qty: number,
  grossPaise: number,
  ratePercent: number,
  inclusive: boolean,
): InvoiceLine {
  const taxable = inclusive ? Math.round(grossPaise / (1 + ratePercent / 100)) : grossPaise;
  const gst = inclusive ? grossPaise - taxable : Math.round((grossPaise * ratePercent) / 100);
  const cgst = Math.floor(gst / 2);
  return {
    description,
    sac,
    qty,
    taxablePaise: taxable,
    ratePercent,
    cgstPaise: cgst,
    sgstPaise: gst - cgst,
    totalPaise: taxable + gst,
  };
}

/**
 * Tax invoice lines for a booking. Cinema admission is an intra-state supply in Gujarat, so GST splits
 * into CGST and SGST. Ticket and food prices include GST; the convenience fee is charged on top.
 */
export function invoiceLines(
  b: PriceBreakdown,
  sac: Pick<BookingSettings["invoice"], "sacTickets" | "sacFee" | "sacFnb">,
  rates: TaxRates = DEFAULT_TAX_RATES,
) {
  const groups = new Map<string, { category: string; rate: number; qty: number; gross: number }>();
  for (const s of b.seats) {
    const net = seatNet(b, s.seatId);
    const rate = ticketGstPercent(net, rates);
    const key = `${s.category}|${rate}`;
    const g = groups.get(key) ?? { category: s.category, rate, qty: 0, gross: 0 };
    g.qty++;
    g.gross += net;
    groups.set(key, g);
  }
  const lines = [...groups.values()].map((g) =>
    line(`Admission, ${g.category}`, sac.sacTickets, g.qty, g.gross, g.rate, true),
  );
  const ticketNet = b.seats.reduce((s, x) => s + seatNet(b, x.seatId), 0);
  const fnbNet = b.fnbPaise + b.ticketsPaise - b.discountPaise - ticketNet;
  if (fnbNet > 0)
    lines.push(
      line(
        "Food and beverages",
        sac.sacFnb,
        b.fnb.reduce((s, f) => s + f.qty, 0),
        fnbNet,
        rates.fnbGstPercent,
        true,
      ),
    );
  if (b.convenienceFeePaise) {
    const fee = line(
      "Convenience fee",
      sac.sacFee,
      b.seats.length,
      b.convenienceFeePaise,
      rates.convenienceGstPercent,
      false,
    );
    const gst = b.convenienceGstPaise;
    lines.push({
      ...fee,
      cgstPaise: Math.floor(gst / 2),
      sgstPaise: gst - Math.floor(gst / 2),
      totalPaise: b.convenienceFeePaise + gst,
    });
  }
  const sum = (k: keyof InvoiceLine) => lines.reduce((s, l) => s + (l[k] as number), 0);
  return {
    lines,
    taxablePaise: sum("taxablePaise"),
    cgstPaise: sum("cgstPaise"),
    sgstPaise: sum("sgstPaise"),
    totalPaise: sum("totalPaise"),
  };
}

/** Everything a printed tax invoice shows. Phone numbers stay masked. */
export function invoiceDoc(
  view: BookingView,
  settings: Pick<BookingSettings, "invoice" | "taxes">,
) {
  return {
    number: `MXI-${view.code}`,
    date: view.paidAt,
    seller: settings.invoice,
    buyer: {
      name: view.contact.name,
      business: view.extras.business,
      email: view.contact.email,
      phone: view.contact.phone ? `+91 •••••${view.contact.phone.slice(-5)}` : null,
    },
    booking: {
      code: view.code,
      film: view.film.title,
      cinema: view.cinema.name,
      address: view.cinema.address,
      startsAt: view.show.startsAt,
      screen: view.show.screenName,
      seats: view.seats.map((s) => s.label),
    },
    ...invoiceLines(view.breakdown, settings.invoice, settings.taxes),
    extraPaidPaise: view.changes.reduce((s, c) => s + c.chargePaise, 0),
    credits: view.breakdown.credits ?? [],
    status: view.status,
  };
}
