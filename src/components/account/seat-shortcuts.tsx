"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Button, toast, type ButtonState } from "@/components/ui";
import type { Locale } from "@/lib/i18n";
import { getAccountMessages, type AccountMessages } from "@/messages/account";
import { api } from "./api";

type Info = { signedIn: boolean; soldOut: boolean; last: string[] | null; waiting: boolean };

/** "Same seats as last time" for signed-in regulars, and the waitlist when a show is sold out. */
export function SeatShortcuts({ showId, locale }: { showId: string; locale: Locale }) {
  const router = useRouter();
  const [t, setT] = useState<AccountMessages | null>(null);
  const [info, setInfo] = useState<Info | null>(null);
  const [state, setState] = useState<ButtonState>("idle");

  useEffect(() => {
    getAccountMessages(locale).then(setT);
  }, [locale]);
  useEffect(() => {
    api<Info>(`/api/me/waitlist?showId=${showId}`, "GET").then((r) => r.ok && setInfo(r.json));
  }, [showId]);

  if (!t || !info) return null;
  const s = t.seats;

  const same = async () => {
    setState("loading");
    const r = await api<{ ok: boolean; mode: string }>("/api/me/repeat", "POST", { showId });
    if (r.ok && r.json.ok) {
      setState("success");
      toast({
        title: r.json.mode === "same" ? t.bookings.sameSeats : t.bookings.preferred,
        tone: "success",
      });
      return router.push(`/${locale}/book/${showId}/checkout`);
    }
    setState("idle");
    toast({ title: r.ok ? s.none : t.errors.generic, tone: "warning" });
  };

  const waitlist = async () => {
    setState("loading");
    const r = await api("/api/me/waitlist", info.waiting ? "DELETE" : "POST", { showId });
    setState("idle");
    if (!r.ok) return toast({ title: t.errors.generic, tone: "error" });
    setInfo({ ...info, waiting: !info.waiting });
    if (!info.waiting) toast({ title: s.waiting, tone: "success" });
  };

  if (info.soldOut)
    return (
      <div className="bk-card-panel mt-4" role="status">
        <p className="font-[620]">{s.soldOut}</p>
        {info.waiting && <p className="text-fg-2 mt-1 text-sm">{s.waiting}</p>}
        {info.signedIn ? (
          <Button
            variant={info.waiting ? "ghost" : "accent"}
            size="sm"
            state={state}
            className="mt-4"
            onClick={waitlist}
          >
            {info.waiting ? s.leave : s.waitlist}
          </Button>
        ) : (
          <Link href={`/${locale}/me`} className="bk-pill mt-4">
            {s.signIn}
          </Link>
        )}
      </div>
    );
  if (!info.signedIn || !info.last?.length) return null;
  return (
    <Button variant="outline" size="sm" state={state} className="mt-4 w-full" onClick={same}>
      {s.same} · {info.last.join(" ")}
    </Button>
  );
}
