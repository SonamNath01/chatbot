"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";
import { cn } from "@/components/ui/cn";
import { Sheet } from "@/components/ui/dialog";
import type { Locale } from "@/lib/i18n";
import type { SiteMessages } from "@/messages/site";

type Mode = "contrast" | "read";
const ON: Record<Mode, string> = { contrast: "high", read: "easy" };

const subscribe = (cb: () => void) => {
  const mo = new MutationObserver(cb);
  mo.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["data-contrast", "data-read"],
  });
  return () => mo.disconnect();
};

function set(mode: Mode, on: boolean) {
  const html = document.documentElement;
  if (on) {
    html.dataset[mode] = ON[mode];
    localStorage.setItem(`ivl:${mode}`, ON[mode]);
  } else {
    delete html.dataset[mode];
    localStorage.removeItem(`ivl:${mode}`);
  }
}

/** Footer switches for high contrast and easy read; both persist and apply before paint (shell BOOT). */
export function DisplayToggles({ t }: { t: SiteMessages["more"]["footer"] }) {
  const contrast = useSyncExternalStore(
    subscribe,
    () => document.documentElement.dataset.contrast === "high",
    () => false,
  );
  const read = useSyncExternalStore(
    subscribe,
    () => document.documentElement.dataset.read === "easy",
    () => false,
  );
  const items: [Mode, boolean, string][] = [
    ["contrast", contrast, t.contrast],
    ["read", read, t.easy],
  ];
  return (
    <div role="group" aria-label={t.display} className="flex flex-wrap items-center gap-2">
      <span className="me-1">{t.display}</span>
      {items.map(([mode, on, label]) => (
        <button
          key={mode}
          type="button"
          role="switch"
          aria-checked={on}
          onClick={() => set(mode, !on)}
          className={cn(
            "h-8 rounded-full px-3 text-[13px] font-[560] transition-[background-color,color,transform] active:scale-95",
            on ? "bg-fg text-bg" : "bg-fg/8 text-fg-2 hover:text-fg",
          )}
        >
          {label}
        </button>
      ))}
      <button
        type="button"
        onClick={() => dispatchEvent(new Event("site:keys"))}
        className="bg-fg/8 text-fg-2 hover:text-fg h-8 rounded-full px-3 text-[13px] font-[560] transition-[color,transform] active:scale-95"
      >
        {t.keys}
        <kbd className="bg-fg/10 ms-2 rounded-[6px] px-1.5 font-sans">?</kbd>
      </button>
    </div>
  );
}

const typing = (el: EventTarget | null) =>
  el instanceof HTMLElement &&
  (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));

const GO: Record<string, string> = { f: "/movies", c: "/cinemas", o: "/offers", h: "/help" };

/** Site-wide single-key shortcuts and the `?` help sheet. Ignored while typing or with modifiers. */
export function Shortcuts({ locale, t }: { locale: Locale; t: SiteMessages["more"]["keys"] }) {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  useEffect(() => {
    const show = () => setOpen(true);
    const onKey = (e: KeyboardEvent) => {
      if (
        e.metaKey ||
        e.ctrlKey ||
        e.altKey ||
        typing(e.target) ||
        document.querySelector('[aria-modal="true"]')
      )
        return;
      if (e.key === "?") return (e.preventDefault(), setOpen(true));
      if (e.key === "/") {
        const s = document.querySelector<HTMLInputElement>("[data-site-search]");
        e.preventDefault();
        return s ? s.focus() : router.push(`/${locale}/movies`);
      }
      if (e.key === "a")
        return dispatchEvent(new CustomEvent("interval:chat", { detail: { open: true } }));
      if (GO[e.key]) router.push(`/${locale}${GO[e.key]}`);
    };
    addEventListener("keydown", onKey);
    addEventListener("site:keys", show);
    return () => {
      removeEventListener("keydown", onKey);
      removeEventListener("site:keys", show);
    };
  }, [locale, router]);
  return (
    <Sheet open={open} onClose={() => setOpen(false)} title={t.title} description={t.lead}>
      <dl className="grid gap-2">
        {t.list.map(([k, label]) => (
          <div
            key={k}
            className="flex items-center justify-between gap-4 py-1.5 shadow-[0_1px_0_var(--color-line)]"
          >
            <dt className="text-[15px]">{label}</dt>
            <dd>
              <kbd className="bg-fg/10 rim inline-grid h-8 min-w-8 place-items-center rounded-[8px] px-2 font-sans text-[14px] font-[650]">
                {k}
              </kbd>
            </dd>
          </div>
        ))}
      </dl>
      <p className="text-fg-3 mt-4 text-[14px]">{t.seat}</p>
    </Sheet>
  );
}
