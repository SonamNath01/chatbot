"use client";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useWorldStatus, world } from "@/components/world";
import { Icon } from "./icons";

const FLIGHT = 1300;

/** Plays the trailer on the hall's own screen; without 3D, in a centred sheet over the dimmed page. */
export function TrailerButton({
  embed,
  label,
  close,
  className,
  children,
}: {
  embed: string;
  label: string;
  close: string;
  className?: string;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [rolling, setRolling] = useState(false);
  const { ready } = useWorldStatus();
  const [inHall, setInHall] = useState(false);
  const closeRef = useRef<HTMLButtonElement>(null);
  const openerRef = useRef<HTMLButtonElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const root = document.documentElement;
    const opener = openerRef.current;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
      if (e.key === "Tab") {
        e.preventDefault();
        closeRef.current?.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    root.style.overflow = "hidden";
    let leave = () => {};
    if (inHall) {
      const before = world.shot();
      const hide = world.show();
      root.dataset.screening = "";
      world.set({
        view: "screen",
        house: 0,
        lit: true,
        pick: false,
        frame: {},
        phone: {},
        screening: true,
      });
      const start = setTimeout(() => setRolling(true), FLIGHT);
      let raf = 0;
      const place = () => {
        const { x, y, w, h } = world.screenRect;
        if (boxRef.current)
          boxRef.current.style.cssText = `left:${x - 6}px;top:${y - 3}px;width:${w + 12}px;height:${h + 6}px`;
        raf = requestAnimationFrame(place);
      };
      place();
      leave = () => {
        clearTimeout(start);
        cancelAnimationFrame(raf);
        delete root.dataset.screening;
        world.set({ ...before, screening: false });
        hide();
        setRolling(false);
      };
    }
    return () => {
      document.removeEventListener("keydown", onKey);
      root.style.overflow = "";
      leave();
      opener?.focus();
    };
  }, [open, inHall]);

  const player = (
    <iframe
      src={`${embed}?autoplay=1&rel=0&modestbranding=1&playsinline=1`}
      title={label}
      allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
      allowFullScreen
      className="animate-fade size-full border-0"
    />
  );
  return (
    <>
      <button
        ref={openerRef}
        type="button"
        onClick={() => {
          setInHall(ready);
          setOpen(true);
        }}
        aria-haspopup="dialog"
        className={className}
      >
        {children}
      </button>
      {open &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label={label}
            className="fixed inset-0 z-[70] grid place-items-center"
          >
            {inHall ? (
              <>
                <div className="absolute inset-0" onClick={() => setOpen(false)} />
                <div
                  ref={boxRef}
                  className="fixed bg-black data-off:bg-transparent"
                  data-off={!rolling || undefined}
                >
                  {rolling && player}
                </div>
              </>
            ) : (
              <>
                <div
                  className="animate-fade absolute inset-0 bg-[rgb(5_5_4/0.88)]"
                  onClick={() => setOpen(false)}
                />
                <div className="animate-pop screen-edge relative aspect-video w-[min(1200px,calc(100vw-2*var(--gutter)),calc((100svh-140px)*16/9))] bg-black shadow-[0_40px_120px_rgb(0_0_0/0.7)]">
                  {player}
                </div>
              </>
            )}
            <button
              ref={closeRef}
              type="button"
              onClick={() => setOpen(false)}
              aria-label={close}
              className="glass hover:bg-fg/22 fixed top-[max(18px,env(safe-area-inset-top))] right-[18px] grid size-11 place-items-center rounded-full transition-transform active:scale-90"
            >
              <Icon name="close" className="size-[22px]" />
            </button>
          </div>,
          document.body,
        )}
    </>
  );
}
