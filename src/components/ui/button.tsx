"use client";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { forwardRef } from "react";
import { spring } from "@/lib/motion";
import { cn } from "./cn";
import { useMagnetic } from "./use-magnetic";
import { useStillCut } from "./use-reduced-motion";

type Variant = "primary" | "accent" | "ghost" | "outline" | "link";
type Size = "sm" | "md" | "lg";
export type ButtonState = "idle" | "loading" | "success";

const base =
  "relative inline-flex select-none items-center justify-center gap-2.5 whitespace-nowrap rounded-full font-[620] outline-offset-3 transition-[background-color,color,box-shadow,opacity] duration-300 disabled:cursor-not-allowed disabled:opacity-40 [&_svg]:shrink-0";
const variants: Record<Variant, string> = {
  primary: "bg-fg text-[#0d0c0b] hover:bg-white",
  accent: "bg-amber text-amber-ink hover:bg-[#f7c77c]",
  ghost: "glass text-fg hover:bg-fg/22",
  outline: "bg-transparent text-fg shadow-[inset_0_0_0_1px_var(--color-line-2)] hover:bg-fg/8",
  link: "bg-transparent px-0! text-fg underline decoration-fg/40 decoration-1 underline-offset-4 hover:decoration-fg",
};
const sizes: Record<Size, string> = {
  sm: "h-10 px-4 text-[14.5px]",
  md: "h-12 px-6 text-[15.5px]",
  lg: "h-[52px] px-[26px] text-base",
};

interface Common {
  variant?: Variant;
  size?: Size;
  state?: ButtonState;
  magnetic?: boolean;
  className?: string;
  children: React.ReactNode;
}

function Inner({ state = "idle", children }: { state?: ButtonState; children: React.ReactNode }) {
  const still = useStillCut();
  const t = still ? { duration: 0.12 } : { duration: 0.22, ease: [0.2, 0.7, 0.1, 1] as const };
  return (
    <AnimatePresence mode="popLayout" initial={false}>
      {state === "idle" && (
        <motion.span
          key="label"
          className="inline-flex items-center gap-2"
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={t}
        >
          {children}
        </motion.span>
      )}
      {state === "loading" && (
        <motion.span
          key="loading"
          aria-hidden
          className="inline-flex items-center gap-1.5"
          initial={{ opacity: 0, scale: 0.6 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.6 }}
          transition={t}
        >
          {[0, 1, 2].map((i) => (
            <motion.span
              key={i}
              className="block size-1.5 rounded-full bg-current"
              animate={still ? undefined : { opacity: [0.25, 1, 0.25] }}
              transition={{ duration: 0.9, repeat: Infinity, delay: i * 0.15 }}
            />
          ))}
        </motion.span>
      )}
      {state === "success" && (
        <motion.svg
          key="tick"
          aria-hidden
          viewBox="0 0 24 24"
          className="size-5"
          initial={{ opacity: 0, scale: 0.6 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={t}
        >
          <motion.path
            d="M5 12.5l4.2 4.2L19 7"
            fill="none"
            stroke="currentColor"
            strokeWidth={2.2}
            strokeLinecap="round"
            initial={{ pathLength: 0 }}
            animate={{ pathLength: 1 }}
            transition={{ duration: still ? 0 : 0.35, delay: 0.05 }}
          />
        </motion.svg>
      )}
    </AnimatePresence>
  );
}

export type ButtonProps = Common & Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "children">;

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  {
    variant = "primary",
    size = "md",
    state = "idle",
    magnetic,
    className,
    children,
    disabled,
    onPointerMove,
    onPointerLeave,
    ...rest
  },
  forwarded,
) {
  const {
    ref,
    x,
    y,
    onPointerMove: pull,
    onPointerLeave: release,
  } = useMagnetic<HTMLButtonElement>(magnetic ? 6 : 0);
  const still = useStillCut();
  const busy = state !== "idle";
  return (
    <motion.button
      ref={(el: HTMLButtonElement | null) => {
        ref.current = el;
        if (typeof forwarded === "function") forwarded(el);
        else if (forwarded) forwarded.current = el;
      }}
      style={magnetic ? { x, y } : undefined}
      whileTap={disabled || busy || still ? undefined : { scale: 0.96 }}
      transition={spring.press}
      className={cn(base, variants[variant], sizes[size], className)}
      disabled={disabled}
      aria-busy={state === "loading" || undefined}
      aria-disabled={busy || undefined}
      onPointerMove={(e) => {
        pull(e);
        onPointerMove?.(e);
      }}
      onPointerLeave={(e) => {
        release();
        onPointerLeave?.(e);
      }}
      {...(rest as React.ComponentProps<typeof motion.button>)}
      onClick={busy ? (e) => e.preventDefault() : rest.onClick}
    >
      <Inner state={state}>{children}</Inner>
    </motion.button>
  );
});

export function ButtonLink({
  href,
  variant = "primary",
  size = "md",
  magnetic,
  className,
  children,
  ...rest
}: Common & { href: string } & Omit<
    React.AnchorHTMLAttributes<HTMLAnchorElement>,
    "href" | "children"
  >) {
  const { ref, x, y, onPointerMove, onPointerLeave } = useMagnetic<HTMLSpanElement>(
    magnetic ? 6 : 0,
  );
  return (
    <Link
      href={href}
      className={cn(
        "group inline-flex rounded-full transition-transform duration-300 active:scale-[0.96]",
        className,
      )}
      onPointerMove={(e) => onPointerMove(e as never)}
      onPointerLeave={onPointerLeave}
      {...rest}
    >
      <motion.span
        ref={ref}
        style={magnetic ? { x, y } : undefined}
        className={cn(base, variants[variant], sizes[size], "w-full")}
      >
        {children}
      </motion.span>
    </Link>
  );
}
