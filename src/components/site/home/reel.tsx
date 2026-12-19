"use client";
import { useEffect, useRef, useState } from "react";
import { useStillCut } from "@/components/ui/use-reduced-motion";

const Sprockets = () => (
  <div
    aria-hidden
    className="h-[10px] w-full"
    style={{
      background:
        "linear-gradient(90deg, transparent 0 8px, #3a3834 8px 20px, transparent 20px 28px) repeat-x 0 0 / 28px 100%",
    }}
  />
);

/** The "Now showing" strip: pinned and scrubbed sideways on desktop, a native swipe strip elsewhere. */
export function Reel({
  children,
  count,
  label,
  head,
}: {
  children: React.ReactNode;
  count: number;
  label: string;
  head: React.ReactNode;
}) {
  const section = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const [frame, setFrame] = useState(1);
  const still = useStillCut();

  useEffect(() => {
    if (still) return;
    let dead = false;
    let revert = () => {};
    (async () => {
      const [{ gsap }, { ScrollTrigger }] = await Promise.all([
        import("gsap"),
        import("gsap/ScrollTrigger"),
      ]);
      if (dead || !section.current || !track.current) return;
      gsap.registerPlugin(ScrollTrigger);
      const mm = gsap.matchMedia();
      mm.add("(min-width: 1024px)", () => {
        const el = track.current!;
        const distance = () => Math.max(0, el.scrollWidth - el.clientWidth);
        gsap.to(el, {
          x: () => -distance(),
          ease: "none",
          scrollTrigger: {
            trigger: section.current,
            start: "top top",
            end: () => `+=${distance()}`,
            pin: true,
            scrub: 0.6,
            invalidateOnRefresh: true,
            onUpdate: (self) => setFrame(Math.min(count, Math.floor(self.progress * count) + 1)),
          },
        });
      });
      revert = () => mm.revert();
    })();
    return () => {
      dead = true;
      revert();
    };
  }, [still, count]);

  const pad = (n: number) => String(n).padStart(2, "0");
  return (
    <div
      ref={section}
      className="bg-house text-house-ink flex flex-col justify-center overflow-hidden py-10 lg:h-dvh lg:py-0"
      data-house="down"
    >
      {head}
      <div className="mx-auto mt-8 flex w-full max-w-[1440px] items-center justify-between px-5 md:px-10 xl:px-16">
        <span className="micro text-house-ink-3 tabular" aria-label={label}>
          FR {pad(frame)} <span className="opacity-60">/ {pad(count)}</span>
        </span>
        <span aria-hidden className="micro text-house-ink-3">
          IVL · 35 · ◂ ▸
        </span>
      </div>
      <div className="border-house-3 mt-4 border-y bg-[#141311] py-2">
        <Sprockets />
        <div
          ref={track}
          data-lenis-prevent-touch
          className={`flex snap-x snap-mandatory [scrollbar-width:none] overflow-x-auto ${still ? "" : "lg:overflow-visible"}`}
        >
          {children}
        </div>
        <Sprockets />
      </div>
    </div>
  );
}
