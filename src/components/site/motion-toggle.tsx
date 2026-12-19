"use client";
import { useSyncExternalStore } from "react";
import { cn } from "@/components/ui/cn";
import type { SiteMessages } from "@/messages/site";

const subscribe = (cb: () => void) => {
  const mo = new MutationObserver(cb);
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-motion"] });
  return () => mo.disconnect();
};

function setStill(reduced: boolean) {
  const html = document.documentElement;
  if (reduced) {
    html.dataset.motion = "reduced";
    localStorage.setItem("ivl:motion", "reduced");
  } else {
    delete html.dataset.motion;
    localStorage.removeItem("ivl:motion");
  }
}

export function MotionToggle({ t }: { t: SiteMessages["footer"] }) {
  const still = useSyncExternalStore(
    subscribe,
    () => document.documentElement.dataset.motion === "reduced",
    () => false,
  );
  return (
    <div role="group" aria-label={t.motion} className="flex items-center gap-2">
      <span className="micro text-ink-3">{t.motion}</span>
      {[false, true].map((v) => (
        <button
          key={String(v)}
          type="button"
          aria-pressed={still === v}
          onClick={() => setStill(v)}
          className={cn(
            "micro h-8 rounded-xs border px-2.5 transition-colors",
            still === v
              ? "border-ink bg-ink text-paper"
              : "border-rule-strong text-ink-2 hover:border-ink",
          )}
        >
          {v ? t.motionStill : t.motionFull}
        </button>
      ))}
    </div>
  );
}
