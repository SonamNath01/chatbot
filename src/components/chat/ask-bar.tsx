"use client";

import { forwardRef, useEffect, useRef, useState } from "react";
import type { ChatMessages } from "@/messages/chat";
import { MicIcon } from "./icons";
import { Maxi } from "./mascot";

const scriptLang = (s: string) =>
  /[\u0A80-\u0AFF]/.test(s) ? "gu" : /[\u0900-\u097F]/.test(s) ? "hi" : "en";

export const isBookingPath = (p: string) => /^\/[a-z]{2}\/(book|bookings|pay)(\/|$)/.test(p);

/** The floating "Ask Maxi" bar. Shrinks to a disc while scrolling down; tucks into the corner on booking screens. */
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
  const line = useRef<HTMLSpanElement>(null);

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
    if (hidden || corner || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const id = setInterval(() => {
      const el = line.current;
      if (!el || document.hidden) return;
      el.animate([{ opacity: 1 }, { opacity: 0, transform: "translateY(-6px)" }], {
        duration: 220,
        fill: "forwards",
      }).onfinish = () => setI((n) => n + 1);
    }, 3600);
    return () => clearInterval(id);
  }, [hidden, corner]);

  useEffect(() => {
    if (!i) return;
    line.current?.animate(
      [
        { opacity: 0, transform: "translateY(6px)" },
        { opacity: 1, transform: "none" },
      ],
      { duration: 420, easing: "cubic-bezier(.16,1,.3,1)", fill: "forwards" },
    );
  }, [i]);

  const text = t.askLines[i % t.askLines.length];

  return (
    <button
      ref={ref}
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
      <span className="mic" aria-hidden>
        <MicIcon />
      </span>
    </button>
  );
});
