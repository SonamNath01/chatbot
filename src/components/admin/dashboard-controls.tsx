"use client";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { cx, inputClass, Select } from "./ui";

const PRESETS = [
  { id: "1", label: "Today", days: 1 },
  { id: "7", label: "7D", days: 7 },
  { id: "30", label: "30D", days: 30 },
  { id: "90", label: "90D", days: 90 },
];

const shift = (key: string, days: number) => {
  const d = new Date(`${key}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};

export function RangeFilters({
  from,
  to,
  today,
  cinemaId,
  cinemas,
  pinned,
}: {
  from: string;
  to: string;
  today: string;
  cinemaId: string | null;
  cinemas: { id: string; name: string }[];
  pinned: boolean;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [pending, start] = useTransition();
  const go = (patch: Record<string, string | null>) => {
    const p = new URLSearchParams(params);
    for (const [k, v] of Object.entries(patch)) {
      if (v) p.set(k, v);
      else p.delete(k);
    }
    start(() => router.replace(`${pathname}?${p}`, { scroll: false }));
  };
  const activePreset =
    to === today ? PRESETS.find((p) => shift(today, -(p.days - 1)) === from)?.id : undefined;

  return (
    <div className="flex flex-wrap items-center gap-2" aria-busy={pending}>
      <div role="group" aria-label="Date range" className="bg-fg/8 flex h-10 rounded-full p-1">
        {PRESETS.map((p) => (
          <button
            key={p.id}
            type="button"
            aria-pressed={activePreset === p.id}
            onClick={() => go({ from: shift(today, -(p.days - 1)), to: today })}
            className={cx(
              "min-w-12 rounded-full px-3 text-[13px] font-[600] tabular-nums transition-colors",
              activePreset === p.id ? "bg-ink text-paper" : "text-ink-2 hover:text-ink",
            )}
          >
            {p.label}
          </button>
        ))}
      </div>
      <label className="sr-only" htmlFor="range-from">
        From
      </label>
      <input
        id="range-from"
        type="date"
        value={from}
        max={to}
        onChange={(e) => e.target.value && go({ from: e.target.value })}
        className={cx(inputClass.replace("w-full", "w-[9.75rem]"), "text-[13.5px] tabular-nums")}
      />
      <span aria-hidden className="text-ink-3">
        –
      </span>
      <label className="sr-only" htmlFor="range-to">
        To
      </label>
      <input
        id="range-to"
        type="date"
        value={to}
        min={from}
        max={today}
        onChange={(e) => e.target.value && go({ to: e.target.value })}
        className={cx(inputClass.replace("w-full", "w-[9.75rem]"), "text-[13.5px] tabular-nums")}
      />
      {!pinned && (
        <>
          <label className="sr-only" htmlFor="range-cinema">
            Cinema
          </label>
          <div className="w-56">
            <Select
              id="range-cinema"
              value={cinemaId ?? ""}
              onChange={(e) => go({ cinema: e.target.value || null })}
            >
              <option value="">All four cinemas</option>
              {cinemas.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
          </div>
        </>
      )}
      <span
        className={cx(
          "bg-rule h-[2px] w-10 overflow-hidden transition-opacity",
          pending ? "opacity-100" : "opacity-0",
        )}
        aria-hidden
      >
        <span className="bg-exit block h-full w-1/3 animate-[reel-scan_900ms_var(--ease-in-out)_infinite]" />
      </span>
      <style>{`@keyframes reel-scan{from{transform:translateX(-100%)}to{transform:translateX(300%)}}`}</style>
    </div>
  );
}

/** Refreshes the server data every minute while the tab is visible, and says when it last did. */
export function LiveStamp({ generatedAt, every = 60 }: { generatedAt: string; every?: number }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    const r = setInterval(
      () => document.visibilityState === "visible" && start(() => router.refresh()),
      every * 1000,
    );
    return () => {
      clearInterval(t);
      clearInterval(r);
    };
  }, [router, every]);
  const ago = Math.max(0, Math.round((now - new Date(generatedAt).getTime()) / 1000));
  return (
    <button
      type="button"
      onClick={() => start(() => router.refresh())}
      className="group text-ink-2 hover:text-ink inline-flex h-10 items-center gap-2 px-2 text-[12.5px] font-medium"
      aria-label="Refresh data now"
    >
      <span className="relative flex size-2">
        <span className="bg-exit absolute inset-0 animate-ping rounded-full opacity-60 motion-reduce:hidden" />
        <span className="bg-exit relative size-2 rounded-full" />
      </span>
      Live
      <span className="text-ink-3 tabular-nums" suppressHydrationWarning>
        {pending
          ? "· updating"
          : `· ${ago < 5 ? "just now" : ago < 60 ? `${ago}s ago` : `${Math.floor(ago / 60)}m ago`}`}
      </span>
    </button>
  );
}

export function ExportMenu({ query }: { query: string }) {
  const items = [
    ["daily", "Daily takings"],
    ["films", "Top films"],
    ["occupancy", "Occupancy by show"],
    ["screens", "Occupancy by screen"],
    ["funnel", "Funnel"],
    ["refunds", "Refunds"],
    ["bot", "Assistant metrics"],
    ["questions", "Top & failed questions"],
  ];
  return (
    <details className="group relative">
      <summary className="bg-fg/8 hover:bg-fg/14 inline-flex min-h-10 cursor-pointer list-none items-center gap-2 rounded-full px-4.5 text-[14px] font-[600] transition-colors [&::-webkit-details-marker]:hidden">
        Export CSV
        <svg
          width="10"
          height="6"
          viewBox="0 0 10 6"
          aria-hidden
          className="transition-transform group-open:rotate-180"
        >
          <path d="M1 1l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.4" />
        </svg>
      </summary>
      <ul className="bg-paper-3 absolute right-0 z-20 mt-2 w-60 overflow-hidden rounded-[16px] p-1.5 shadow-[var(--shadow-float)]">
        {items.map(([id, label]) => (
          <li key={id}>
            <a
              href={`/api/admin/analytics/export?section=${id}&${query}`}
              download
              className="hover:bg-fg/8 flex min-h-9 items-center justify-between rounded-[10px] px-3 text-[14px]"
            >
              {label}
              <span className="micro text-ink-3">.csv</span>
            </a>
          </li>
        ))}
      </ul>
    </details>
  );
}
