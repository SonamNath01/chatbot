"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { cn } from "@/components/ui/cn";
import { Icon } from "./icons";

/** Section with a heading and a horizontal, snap-scrolling rail. Arrows on desktop, swipe on touch. */
export function Rail({
  id,
  title,
  lead,
  more,
  labels,
  itemWidth,
  className,
  children,
}: {
  id?: string;
  title: React.ReactNode;
  lead?: React.ReactNode;
  more?: { href: string; label: string };
  labels: { previous: string; next: string };
  itemWidth: string;
  className?: string;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLUListElement>(null);
  const [edge, setEdge] = useState({ start: true, end: false });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const sync = () =>
      setEdge({
        start: el.scrollLeft < 8,
        end: el.scrollLeft + el.clientWidth > el.scrollWidth - 8,
      });
    sync();
    el.addEventListener("scroll", sync, { passive: true });
    addEventListener("resize", sync);
    return () => {
      el.removeEventListener("scroll", sync);
      removeEventListener("resize", sync);
    };
  }, []);
  const go = (dir: number) =>
    ref.current?.scrollBy({ left: dir * ref.current.clientWidth * 0.85, behavior: "smooth" });
  const btn =
    "bg-fg/8 hover:bg-fg/16 grid size-10 place-items-center rounded-full transition-[background-color,opacity,transform] duration-300 active:scale-90 disabled:pointer-events-none disabled:opacity-30";
  return (
    <section
      id={id}
      aria-labelledby={id && `${id}-title`}
      className={cn("scroll-mt-20 pt-[clamp(40px,5vw,72px)]", className)}
    >
      <div className="gutter mb-[clamp(14px,1.4vw,22px)] flex items-end justify-between gap-4">
        <div className="min-w-0">
          <h2 id={id && `${id}-title`} className="h2">
            {title}
          </h2>
          {lead && <p className="text-fg-2 mt-1.5 text-[15px]">{lead}</p>}
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {more && (
            <Link
              href={more.href}
              className="text-fg-2 hover:text-fg mr-2 text-[15px] font-[560] whitespace-nowrap transition-colors"
            >
              {more.label}
            </Link>
          )}
          <span className="hidden gap-2 md:flex">
            <button
              type="button"
              className={btn}
              aria-label={labels.previous}
              disabled={edge.start}
              onClick={() => go(-1)}
            >
              <Icon name="left" />
            </button>
            <button
              type="button"
              className={btn}
              aria-label={labels.next}
              disabled={edge.end}
              onClick={() => go(1)}
            >
              <Icon name="right" />
            </button>
          </span>
        </div>
      </div>
      <ul
        ref={ref}
        style={{ gridAutoColumns: itemWidth }}
        className="gutter no-scrollbar grid snap-x snap-mandatory scroll-px-[var(--gutter)] grid-flow-col gap-[clamp(12px,1.2vw,22px)] overflow-x-auto overscroll-x-contain pt-1.5 pb-5 [&>li]:snap-start"
      >
        {children}
      </ul>
    </section>
  );
}
