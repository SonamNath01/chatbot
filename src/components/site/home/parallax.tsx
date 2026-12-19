"use client";
import { motion, useScroll, useTransform, type MotionValue } from "motion/react";
import { useRef } from "react";
import { useStillCut } from "@/components/ui/use-reduced-motion";

const SPEEDS = [-60, 90, -20, 140, 30];

function Column({
  children,
  progress,
  speed,
}: {
  children: React.ReactNode;
  progress: MotionValue<number>;
  speed: number;
}) {
  const y = useTransform(progress, [0, 1], [speed, -speed]);
  return (
    <motion.div style={{ y }} className="flex flex-col gap-6">
      {children}
    </motion.div>
  );
}

/** Poster columns drifting at different speeds, like walking past a lobby wall. */
export function ParallaxColumns({ columns }: { columns: React.ReactNode[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const still = useStillCut();
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start end", "end start"] });
  return (
    <div ref={ref} className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:gap-6 lg:grid-cols-5">
      {columns.map((c, i) =>
        still ? (
          <div
            key={i}
            className={`flex flex-col gap-6 ${i >= 2 ? "hidden sm:flex" : ""} ${i >= 3 ? "sm:hidden lg:flex" : ""}`}
          >
            {c}
          </div>
        ) : (
          <div
            key={i}
            className={`${i >= 2 ? "hidden sm:block" : ""} ${i >= 3 ? "sm:hidden lg:block" : ""}`}
          >
            <Column progress={scrollYProgress} speed={SPEEDS[i % SPEEDS.length]}>
              {c}
            </Column>
          </div>
        ),
      )}
    </div>
  );
}
