"use client";

import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import { useStillCut } from "@/components/ui/use-reduced-motion";
import type { ChatMessages } from "@/messages/chat";
import { Maxi } from "./mascot";

const scriptLang = (s: string) =>
  /[\u0A80-\u0AFF]/.test(s) ? "gu" : /[\u0900-\u097F]/.test(s) ? "hi" : "en";

export const isBookingPath = (p: string) => /^\/[a-z]{2}\/(book|bookings|pay)(\/|$)/.test(p);

/** The launcher: a torch in the corner. It reads out ideas by its own light and folds to a lamp on scroll. */
export const AskBar = forwardRef<
  HTMLButtonElement,
  {
    t: ChatMessages;
    corner: boolean;
    hidden?: boolean;
    wiggle?: boolean;
    onOpen: () => void;
    onIntent?: () => void;
  }
>(function AskBar({ t, corner, hidden = false, wiggle = false, onOpen, onIntent }, ref) {
  const [mini, setMini] = useState(false);
  const [i, setI] = useState(0);
  const bar = useRef<HTMLButtonElement>(null);
  const still = useStillCut();
  const line = useRef<HTMLSpanElement>(null);
  useImperativeHandle(ref, () => bar.current!);

  useEffect(() => {
    let lastY = scrollY;
    const onScroll = () => {
      if (Math.abs(scrollY - lastY) < 12) return;
      setMini(scrollY > lastY && scrollY > 240);
      lastY = scrollY;
    };
    addEventListener("scroll", onScroll, { passive: true });
    return () => removeEventListener("scroll", onScroll);
  }, []);

  const [covering, setCovering] = useState(false);
  useEffect(() => {
    const els = document.querySelectorAll("[data-ask-clear]");
    if (!els.length || corner) return;
    const io = new IntersectionObserver((es) => setCovering(es.some((e) => e.isIntersecting)), {
      rootMargin: `-${Math.max(0, innerHeight - 96)}px 0px 0px 0px`,
    });
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [corner]);

  useEffect(() => {
    if (hidden || corner || still) return;
    const id = setInterval(() => {
      const el = line.current;
      if (!el || document.hidden || bar.current?.matches(":hover")) return;
      el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 260, fill: "forwards" }).onfinish =
        () => setI((n) => n + 1);
    }, 4200);
    return () => clearInterval(id);
  }, [hidden, corner, still]);

  useEffect(() => {
    if (!i) return;
    line.current?.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 500, fill: "forwards" });
    bar.current?.animate([{ "--lx": "20px" }, { "--lx": "290px" }, { "--lx": "40px" }], {
      duration: 2400,
      easing: "cubic-bezier(.5,0,.2,1)",
    });
  }, [i]);

  const text = t.askLines[i % t.askLines.length];

  return (
    <button
      ref={bar}
      type="button"
      className="ivl-ask"
      data-mini={mini || corner ? "" : undefined}
      data-corner={corner ? "" : undefined}
      data-hidden={hidden || covering ? "" : undefined}
      data-wiggle={wiggle ? "" : undefined}
      inert={hidden || covering}
      aria-label={t.launcher}
      aria-haspopup="dialog"
      aria-expanded={false}
      onClick={onOpen}
      onPointerEnter={onIntent}
      onPointerMove={(e) => {
        const x = e.clientX - e.currentTarget.getBoundingClientRect().left - 64;
        e.currentTarget.style.setProperty("--lx", `${x}px`);
      }}
      onPointerLeave={(e) => e.currentTarget.style.removeProperty("--lx")}
      onFocus={onIntent}
      data-chat-launcher
    >
      <span className="orb">
        <Maxi mood={wiggle ? "wave" : "idle"} size={44} />
      </span>
      <span className="say" aria-hidden>
        <b>{t.ask}</b>
        <span ref={line} lang={scriptLang(text)}>
          {text}
        </span>
      </span>
    </button>
  );
});
