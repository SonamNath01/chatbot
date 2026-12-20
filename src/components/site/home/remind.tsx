"use client";
import { useSyncExternalStore, useState } from "react";
import { cn } from "@/components/ui/cn";
import { Sheet } from "@/components/ui/dialog";
import { fmt, type Locale } from "@/lib/i18n";
import type { SiteMessages } from "@/messages/site";
import { Icon } from "../icons";
import { AlertForm } from "../alert-form";

const key = (id: string) => `ivl:remind:${id}`;
const subscribe = (cb: () => void) => {
  addEventListener("storage", cb);
  addEventListener("interval:remind", cb);
  return () => {
    removeEventListener("storage", cb);
    removeEventListener("interval:remind", cb);
  };
};

/** "Remind me" on a coming-soon film: asks for a phone or email once, then stays set. */
export function RemindButton({
  filmId,
  title,
  t,
  alert,
  locale,
  className,
}: {
  filmId: string;
  title: string;
  t: SiteMessages["home"];
  alert: SiteMessages["more"]["alert"];
  locale: Locale;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const on = useSyncExternalStore(
    subscribe,
    () => !!localStorage.getItem(key(filmId)),
    () => false,
  );
  return (
    <>
      <button
        type="button"
        aria-pressed={on}
        aria-label={on ? `${t.reminded}: ${title}` : fmt(t.remindTitle, { film: title })}
        onClick={() => setOpen(true)}
        className={cn(
          "bell-ring flex h-10 shrink-0 items-center justify-center gap-2 rounded-full text-[14px] font-[600] backdrop-blur-[18px] transition-[background-color,color,transform] duration-300 active:scale-95 max-[600px]:w-10 min-[601px]:pr-4 min-[601px]:pl-3",
          on ? "bg-fg text-bg" : "bg-fg/16 hover:bg-fg/26",
          className,
        )}
      >
        <Icon name={on ? "check" : "bell"} className="size-[18px]" />
        <span className="max-[600px]:hidden">{on ? t.reminded : t.remind}</span>
      </button>
      <Sheet
        open={open}
        onClose={() => setOpen(false)}
        title={fmt(t.remindTitle, { film: title })}
        description={t.soonLead}
      >
        <AlertForm
          kind="bookings_open"
          filmId={filmId}
          consentText={fmt(alert.consentFilm, { film: title })}
          locale={locale}
          t={alert}
          onDone={() => {
            localStorage.setItem(key(filmId), "1");
            dispatchEvent(new Event("interval:remind"));
          }}
        />
      </Sheet>
    </>
  );
}
