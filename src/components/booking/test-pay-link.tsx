"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { Locale } from "@/lib/i18n";
import type { BookingMessages } from "@/messages/booking";
import { inr } from "./format";
import { PaymentSheet, type PendingPayment } from "./payment-sheet";

export function TestPayLink({
  locale,
  t,
  pending,
}: {
  locale: Locale;
  t: BookingMessages;
  pending: PendingPayment;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(true);
  return (
    <section className="mx-auto max-w-xl px-5 py-24 md:px-10">
      <p className="micro text-exit">{pending.code}</p>
      <h1 className="font-display text-display-m mt-4">{inr(pending.amountPaise)}</h1>
      {!open && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="bg-exit text-paper mt-10 px-6 py-3"
        >
          {inr(pending.amountPaise)} →
        </button>
      )}
      <PaymentSheet
        pending={open ? pending : null}
        t={t}
        onPaid={(id, token) => router.replace(`/${locale}/bookings/${id}?t=${token}&from=whatsapp`)}
        onFailed={() => setOpen(false)}
      />
    </section>
  );
}
