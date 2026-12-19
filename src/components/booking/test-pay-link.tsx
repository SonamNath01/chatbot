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
    <div className="bk-page">
      <section className="bk-wrap max-w-xl!">
        <p className="bk-kicker">
          {t.checkout.testTitle} · {pending.code}
        </p>
        <h1 className="bk-display">{inr(pending.amountPaise)}</h1>
        {!open && (
          <button type="button" onClick={() => setOpen(true)} className="bk-cta mt-10 w-auto">
            {t.checkout.testSucceed.replace("{amount}", inr(pending.amountPaise))}
          </button>
        )}
        <PaymentSheet
          pending={open ? pending : null}
          t={t}
          onPaid={(id, token) =>
            router.replace(`/${locale}/bookings/${id}?t=${token}&from=whatsapp`)
          }
          onFailed={() => setOpen(false)}
        />
      </section>
    </div>
  );
}
