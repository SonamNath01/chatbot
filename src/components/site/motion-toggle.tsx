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
    <div role="group" aria-label={t.motion} className="flex items-center gap-3">
      <span>{t.motion}</span>
      <span className="bg-fg/8 flex gap-0.5 rounded-full p-[3px]">
        {[false, true].map((v) => (
          <button
            key={String(v)}
            type="button"
            aria-pressed={still === v}
            onClick={() => setStill(v)}
            className={cn(
              "h-8 rounded-full px-3 text-[13px] font-[560] transition-colors",
              still === v ? "bg-fg text-bg" : "text-fg-2 hover:text-fg",
            )}
          >
            {v ? t.motionStill : t.motionFull}
          </button>
        ))}
      </span>
    </div>
  );
}
