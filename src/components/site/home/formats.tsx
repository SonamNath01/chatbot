"use client";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { cn } from "@/components/ui/cn";
import { useStillCut } from "@/components/ui/use-reduced-motion";
import { ease } from "@/lib/motion";
import type { SiteMessages } from "@/messages/site";

const KEYS = ["vistara", "rumble", "laser", "lounge"] as const;

const draw = { initial: { pathLength: 0, opacity: 0 }, animate: { pathLength: 1, opacity: 1 } };

function Art({ k, still }: { k: (typeof KEYS)[number]; still: boolean }) {
  const p = (d: string, i: number, extra?: React.SVGProps<SVGPathElement>) => (
    <motion.path
      key={i}
      d={d}
      {...(still ? {} : draw)}
      transition={{ duration: 0.9, ease: ease.out, delay: i * 0.06 }}
      {...(extra as object)}
    />
  );
  return (
    <svg
      viewBox="0 0 400 300"
      className="h-full w-full"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.25"
      aria-hidden
    >
      {k === "vistara" && (
        <g>
          {p("M20 70 Q200 40 380 70 L380 190 Q200 165 20 190 Z", 0)}
          {p("M20 214 L380 214", 1, { strokeDasharray: "2 4" })}
          {p("M20 206 V222 M380 206 V222", 2)}
          {p(
            "M200 250 a6 6 0 1 0 0.1 0 M200 262 V288 M192 272 H208 M200 288 L194 300 M200 288 L206 300",
            3,
          )}
          {p("M60 110 H340 M60 130 H300 M60 150 H320", 4, { opacity: 0.35 })}
        </g>
      )}
      {k === "rumble" && (
        <g>
          {p(
            "M150 90 Q140 170 160 210 L250 210 Q262 210 262 198 L262 186 L180 186 Q172 150 182 92 Q170 80 150 90 Z",
            0,
          )}
          {p("M170 210 L160 252 M240 210 L250 252 M140 252 H270", 1)}
          {p("M110 120 q-14 30 0 60 M92 108 q-22 42 0 84", 2)}
          {p("M300 120 q14 30 0 60 M318 108 q22 42 0 84", 3)}
          {p("M205 40 V70 M195 60 L205 72 L215 60 M205 272 V296", 4)}
        </g>
      )}
      {k === "laser" && (
        <g>
          {p("M30 120 H110 V180 H30 Z M110 138 H126 V162 H110", 0)}
          {p("M126 150 L370 60 M126 150 L370 240 M126 150 L370 120 M126 150 L370 180", 1, {
            opacity: 0.6,
          })}
          {p("M370 60 V240", 2)}
          {p(
            "M300 86 H340 M300 110 H340 M300 134 H340 M300 158 H340 M300 182 H340 M300 206 H340 M312 80 V214 M326 80 V214",
            3,
            { opacity: 0.35 },
          )}
          {p("M48 196 h12 M66 196 h12", 4)}
        </g>
      )}
      {k === "lounge" && (
        <g>
          {p(
            "M40 200 L60 120 Q64 108 76 112 L92 118 L84 176 L170 176 L196 150 L206 158 L180 200 Z",
            0,
          )}
          {p(
            "M210 200 L230 120 Q234 108 246 112 L262 118 L254 176 L340 176 L366 150 L376 158 L350 200 Z",
            1,
          )}
          {p("M60 200 V236 M170 200 V236 M230 200 V236 M340 200 V236 M30 236 H380", 2)}
          {p("M196 120 h16 v26 h-16 z M200 112 q4 -8 0 -14 M208 112 q4 -8 0 -14", 3)}
        </g>
      )}
    </svg>
  );
}

/** "Experience": four formats as one pinned scene on desktop; a simple list elsewhere. */
export function Formats({
  t,
  title,
  lead,
  slate,
}: {
  t: SiteMessages["formats"];
  title: string;
  lead: string;
  slate?: React.ReactNode;
}) {
  const section = useRef<HTMLDivElement>(null);
  const jump = useRef<((n: number) => void) | null>(null);
  const [i, setI] = useState(0);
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
      if (dead || !section.current) return;
      gsap.registerPlugin(ScrollTrigger);
      const mm = gsap.matchMedia();
      mm.add("(min-width: 1024px)", () => {
        const st = ScrollTrigger.create({
          trigger: section.current,
          start: "top top",
          end: () => `+=${window.innerHeight * 2.4}`,
          pin: true,
          onUpdate: (self) =>
            setI(Math.min(KEYS.length - 1, Math.floor(self.progress * KEYS.length))),
        });
        jump.current = (n: number) =>
          window.scrollTo({
            top: st.start + ((n + 0.5) / KEYS.length) * (st.end - st.start),
            behavior: "smooth",
          });
        return () => {
          jump.current = null;
        };
      });
      revert = () => mm.revert();
    })();
    return () => {
      dead = true;
      revert();
    };
  }, [still]);

  const pad = (n: number) => String(n).padStart(2, "0");
  const k = KEYS[i];
  return (
    <section
      ref={section}
      aria-labelledby="formats-title"
      className={cn("bg-paper", !still && "lg:flex lg:h-dvh lg:items-center")}
    >
      <div className="mx-auto w-full max-w-[1440px] px-5 py-20 md:px-10 lg:py-0 xl:px-16">
        {slate}
        <div className="mt-4 flex flex-col gap-2 md:flex-row md:items-end md:justify-between">
          <h2 id="formats-title" className="font-display text-display-l">
            {title}
          </h2>
          <p className="text-ink-2 max-w-sm">{lead}</p>
        </div>

        <div
          className={cn(
            "border-rule mt-12 hidden grid-cols-12 items-center gap-10 border-t pt-10",
            !still && "lg:grid",
          )}
        >
          <div className="col-span-5">
            <div className="micro text-ink-3 tabular flex items-center gap-3">
              FR {pad(i + 1)} / {pad(KEYS.length)}
              <span className="flex" role="tablist" aria-label={title}>
                {KEYS.map((x, n) => (
                  <button
                    key={x}
                    type="button"
                    role="tab"
                    aria-selected={n === i}
                    aria-label={t[x].name}
                    onClick={() => (jump.current ? jump.current(n) : setI(n))}
                    className="group grid h-11 w-7 place-items-center"
                  >
                    <span
                      className={cn(
                        "block h-3 w-5 border transition-colors duration-300",
                        n <= i ? "border-ink bg-ink" : "border-rule-strong group-hover:border-ink",
                      )}
                    />
                  </button>
                ))}
              </span>
            </div>
            <div className="relative mt-6 h-[300px]" aria-live="polite">
              <AnimatePresence mode="wait">
                <motion.div
                  key={k}
                  initial={{ opacity: 0, y: 24 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -16 }}
                  transition={{ duration: 0.45, ease: ease.out }}
                >
                  <h3 className="font-display text-display-l italic">{t[k].name}</h3>
                  <p className="text-body-l text-ink-2 mt-4 max-w-md">{t[k].line}</p>
                  <ul className="mt-6 flex flex-wrap gap-2">
                    {t[k].specs.map((s) => (
                      <li
                        key={s}
                        className="micro border-rule-strong rounded-xs border px-2.5 py-1.5"
                      >
                        {s}
                      </li>
                    ))}
                  </ul>
                </motion.div>
              </AnimatePresence>
            </div>
          </div>
          <div className="text-ink col-span-7 h-[420px]">
            <AnimatePresence mode="wait">
              <motion.div
                key={k}
                className="h-full"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.25 }}
              >
                <Art k={k} still={still} />
              </motion.div>
            </AnimatePresence>
          </div>
        </div>
        <ol
          className={cn(
            "border-rule bg-rule mt-10 grid gap-px border-y sm:grid-cols-2",
            still ? "lg:grid-cols-4" : "lg:hidden",
          )}
        >
          {KEYS.map((x, n) => (
            <li key={x} className="bg-paper py-8 sm:p-8">
              <span className="micro text-ink-3 tabular">FR {pad(n + 1)}</span>
              <div className="text-ink mt-4 h-40">
                <Art k={x} still />
              </div>
              <h3 className="font-display text-display-m mt-6 italic">{t[x].name}</h3>
              <p className="text-ink-2 mt-2">{t[x].line}</p>
              <ul className="mt-4 flex flex-wrap gap-2">
                {t[x].specs.map((s) => (
                  <li key={s} className="micro border-rule-strong rounded-xs border px-2 py-1">
                    {s}
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
