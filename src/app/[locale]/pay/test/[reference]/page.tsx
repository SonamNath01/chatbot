import type { Metadata } from "next";
import { and, eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { TestPayLink } from "@/components/booking/test-pay-link";
import { db, schema } from "@/db";
import { testGatewayEnabled } from "@/lib/booking/gateway";
import { signBookingAccess } from "@/lib/booking/tickets";
import { isLocale } from "@/lib/i18n";
import { getBookingMessages } from "@/messages/booking";
import "@/components/booking/booking.css";

export const metadata: Metadata = { title: "Test payment", robots: { index: false } };

async function Pay({ params }: { params: PageProps<"/[locale]/pay/test/[reference]">["params"] }) {
  const { locale, reference } = await params;
  if (!isLocale(locale) || !/^plink_test_[0-9a-f]{32}$/.test(reference)) notFound();
  await connection();
  if (!testGatewayEnabled()) notFound();
  const payment = await db.query.payments.findFirst({
    where: and(eq(schema.payments.paymentLinkId, reference), eq(schema.payments.provider, "test")),
  });
  const booking =
    payment &&
    (await db.query.bookings.findFirst({
      where: and(eq(schema.bookings.id, payment.bookingId), eq(schema.bookings.status, "pending")),
    }));
  if (!booking || !payment) notFound();
  return (
    <TestPayLink
      locale={locale}
      t={await getBookingMessages(locale)}
      pending={{
        bookingId: booking.id,
        code: booking.code,
        amountPaise: payment.amountPaise,
        accessToken: signBookingAccess(booking.id),
        payment: { provider: "test", orderId: payment.providerOrderId },
      }}
    />
  );
}

export default function Page({ params }: PageProps<"/[locale]/pay/test/[reference]">) {
  return (
    <main className="min-h-[70dvh]">
      <Suspense>
        <Pay params={params} />
      </Suspense>
    </main>
  );
}
