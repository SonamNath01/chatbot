"use client";
import { useEffect, useRef, useState } from "react";
import type { Notice } from "@/lib/admin/site-settings";
import type { Locale } from "@/lib/i18n";
import { istDateKey } from "@/lib/time";

const LABEL = { en: "Close notice", hi: "सूचना बंद करें", gu: "સૂચના બંધ કરો" } as const;

/** Notices are chosen in the browser so the cached page never shows yesterday's closure. */
export function NoticeBar({ locale, notices }: { locale: Locale; notices: Notice[] }) {
  const [live, setLive] = useState<Notice[]>([]);
  const [h, setH] = useState(0);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setH(el.offsetHeight));
    ro.observe(el);
    return () => ro.disconnect();
  }, [live.length]);
  useEffect(() => {
    const today = istDateKey();
    const hidden = sessionStorage.getItem("max:notices-hidden")?.split(",") ?? [];
    // eslint-disable-next-line react-hooks/set-state-in-effect -- date-dependent, client only
    setLive(notices.filter((n) => n.from <= today && today <= n.to && !hidden.includes(n.id)));
  }, [notices]);
  if (!live.length) return null;
  return (
    <div
      ref={ref}
      role="region"
      aria-label="Notices"
      className="bg-amber text-amber-ink fixed inset-x-0 top-0 z-50"
    >
      <style>{`header.fixed,header.sticky{top:${h}px!important}#content{padding-top:${h}px}`}</style>
      {live.map((n) => (
        <p
          key={n.id}
          className="mx-auto flex max-w-6xl items-center gap-4 px-5 py-2.5 text-[14px] font-[560]"
        >
          <span className="flex-1">{n.message[locale] || n.message.en}</span>
          <button
            type="button"
            aria-label={LABEL[locale]}
            onClick={() => {
              const hidden = sessionStorage.getItem("max:notices-hidden")?.split(",") ?? [];
              sessionStorage.setItem("max:notices-hidden", [...hidden, n.id].join(","));
              setLive((l) => l.filter((x) => x.id !== n.id));
            }}
            className="grid size-8 shrink-0 place-items-center rounded-full hover:bg-black/10"
          >
            <svg
              aria-hidden
              viewBox="0 0 16 16"
              className="size-3.5"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
            >
              <path d="M3 3l10 10M13 3L3 13" />
            </svg>
          </button>
        </p>
      ))}
    </div>
  );
}
