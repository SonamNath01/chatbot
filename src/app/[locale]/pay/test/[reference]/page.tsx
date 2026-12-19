import type { Metadata } from "next";
import { and, eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { TestPayLink } from "@/components/booking/test-pay-link";
import { db, schema } from "@/db";
import { gatewayName } from "@/lib/booking/gateway";
import { signBookingAccess } from "@/lib/booking/tickets";
import { isLocale } from "@/lib/i18n";
import { getBookingMessages } from "@/messages/booking";

export const metadata: Metadata = { title: "Test payment", robots: { index: false } };

async function Pay({ params }: { params: PageProps<"/[locale]/pay/test/[reference]">["params"] }) {
  const { locale, reference } = await params;
  if (!isLocale(locale) || !/^[A-Z0-9]{4,16}$/i.test(reference)) notFound();
  await connection();
  if (gatewayName() !== "test") notFound();
  const booking = await db.query.bookings.findFirst({
    where: and(
      eq(schema.bookings.code, reference.toUpperCase()),
      eq(schema.bookings.status, "pending"),
    ),
  });
  const payment =
    booking &&
    (await db.query.payments.findFirst({
      where: and(eq(schema.payments.bookingId, booking.id), eq(schema.payments.provider, "test")),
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
