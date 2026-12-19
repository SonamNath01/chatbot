"use client";
import { motion, useMotionValue, useSpring, useTransform } from "motion/react";
import { cn } from "@/components/ui/cn";
import { useStillCut } from "@/components/ui/use-reduced-motion";

/** Leans its child toward a fine pointer, up to `max` degrees, with a lift shadow. */
export function Tilt({
  children,
  className,
  max = 7,
}: {
  children: React.ReactNode;
  className?: string;
  max?: number;
}) {
  const still = useStillCut();
  const px = useMotionValue(0);
  const py = useMotionValue(0);
  const cfg = { stiffness: 260, damping: 22, mass: 0.5 };
  const rotateY = useSpring(useTransform(px, [-0.5, 0.5], [-max, max]), cfg);
  const rotateX = useSpring(useTransform(py, [-0.5, 0.5], [max, -max]), cfg);
  return (
    <motion.div
      className={cn("[transform-style:preserve-3d]", className)}
      style={still ? undefined : { rotateX, rotateY, transformPerspective: 900 }}
      onPointerMove={(e) => {
        if (still || e.pointerType !== "mouse") return;
        const r = e.currentTarget.getBoundingClientRect();
        px.set((e.clientX - r.left) / r.width - 0.5);
        py.set((e.clientY - r.top) / r.height - 0.5);
      }}
      onPointerLeave={() => {
        px.set(0);
        py.set(0);
      }}
    >
      {children}
    </motion.div>
  );
}
