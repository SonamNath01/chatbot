"use client";
import { cn } from "@/components/ui/cn";
import { useStillCut } from "@/components/ui/use-reduced-motion";

/** A surface that leans up to 3.5° toward a fine pointer and rises on hover (styles in site.css). */
export function Lift({
  children,
  className,
  style,
}: {
  children: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
}) {
  const still = useStillCut();
  return (
    <div
      className={cn("lift", className)}
      style={style}
      onPointerMove={(e) => {
        if (still || e.pointerType !== "mouse") return;
        const r = e.currentTarget.getBoundingClientRect();
        e.currentTarget.style.setProperty(
          "--ry",
          `${((e.clientX - r.left) / r.width - 0.5) * 7}deg`,
        );
        e.currentTarget.style.setProperty(
          "--rx",
          `${((e.clientY - r.top) / r.height - 0.5) * -7}deg`,
        );
      }}
      onPointerLeave={(e) => {
        e.currentTarget.style.removeProperty("--rx");
        e.currentTarget.style.removeProperty("--ry");
      }}
    >
      {children}
    </div>
  );
}
