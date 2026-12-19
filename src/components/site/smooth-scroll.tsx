"use client";
import Lenis from "lenis";
import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { useStillCut } from "@/components/ui/use-reduced-motion";

export function SmoothScroll() {
  const pathname = usePathname() ?? "";
  const still = useStillCut();
  const off = still || /^\/[a-z]{2}\/(book|bookings|pay)(\/|$)/.test(pathname);
  useEffect(() => {
    if (off) return;
    const lenis = new Lenis({
      autoRaf: true,
      anchors: true,
      prevent: (node) => !!node.closest("[role=dialog],[data-chat-panel],[data-lenis-prevent]"),
    });
    return () => lenis.destroy();
  }, [off]);
  return null;
}
