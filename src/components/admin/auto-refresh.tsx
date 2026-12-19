"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

/** Re-renders the page's server data every `seconds` while the tab is visible. */
export function AutoRefresh({ seconds = 30 }: { seconds?: number }) {
  const router = useRouter();
  const [at, setAt] = useState<string | null>(null);
  useEffect(() => {
    const tick = () => {
      if (document.visibilityState !== "visible") return;
      router.refresh();
      setAt(
        new Date().toLocaleTimeString("en-IN", {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
        }),
      );
    };
    const t = setInterval(tick, seconds * 1000);
    return () => clearInterval(t);
  }, [router, seconds]);
  return (
    <span className="text-ink-3 inline-flex items-center gap-2 text-[13px]" aria-live="off">
      <span
        aria-hidden
        className="bg-go size-2 animate-pulse rounded-full motion-reduce:animate-none"
      />
      Live{at ? ` · updated ${at}` : ` · every ${seconds}s`}
    </span>
  );
}
