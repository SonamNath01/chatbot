/** Motion presets from DESIGN.md §5. Use these, never ad-hoc curves. */
export const ease = {
  out: [0.2, 0.7, 0.1, 1] as const,
  inOut: [0.65, 0, 0.35, 1] as const,
  reel: [0.7, 0, 0.2, 1] as const,
};

export const spring = {
  press: { type: "spring", stiffness: 600, damping: 30 } as const,
  seat: { type: "spring", stiffness: 500, damping: 18 } as const,
  panel: { type: "spring", stiffness: 380, damping: 34 } as const,
};

export const dur = { xs: 0.12, s: 0.2, m: 0.32, l: 0.56, xl: 0.9 } as const;

export const STAGGER = 0.04;
export const STAGGER_MAX_ITEMS = 8;
export const stagger = (i: number) => (i < STAGGER_MAX_ITEMS ? i * STAGGER : STAGGER_MAX_ITEMS * STAGGER);

/** Reduced-motion "still cut": a short cross-fade replaces every transition. */
export const stillCut = { duration: dur.xs, ease: "linear" } as const;
