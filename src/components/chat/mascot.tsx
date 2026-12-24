import { useId } from "react";

export type Mood = "idle" | "wave" | "talk" | "think" | "happy" | "sorry";

/**
 * Maxi, the usher's torch: a lamp with two eyes that speaks through its light. It breathes when idle,
 * signals hello, flickers with speech, searches while thinking, shines when happy and dims to say sorry.
 * All motion lives in chat.css and stops under reduced motion.
 */
export function Maxi({
  mood = "idle",
  size = 40,
  className = "",
}: {
  mood?: Mood;
  size?: number;
  className?: string;
}) {
  const id = useId();
  return (
    <svg
      data-maxi-mascot
      viewBox="0 0 64 64"
      width={size}
      height={size}
      className={`maxi ${className}`}
      data-mood={mood}
      aria-hidden
    >
      <defs>
        <radialGradient id={`${id}l`} cx=".5" cy=".46" r=".54">
          <stop offset="0" stopColor="#fffdf8" />
          <stop offset=".62" stopColor="#ffefd0" />
          <stop offset=".9" stopColor="#f8c77c" />
          <stop offset="1" stopColor="#ee9f35" />
        </radialGradient>
        <linearGradient id={`${id}m`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#7a7265" />
          <stop offset=".45" stopColor="#3b3730" />
          <stop offset="1" stopColor="#1f1c18" />
        </linearGradient>
      </defs>
      <g className="mx-tilt">
        <g transform="rotate(-38 29 27)">
          <path
            className="mx-metal"
            d="M18 40h22l-3.6 9.5v12a2.5 2.5 0 0 1-2.5 2.5h-9.8a2.5 2.5 0 0 1-2.5-2.5v-12Z"
            fill={`url(#${id}m)`}
          />
          <path className="mx-grip" d="M22 53.5h14M22 56.7h14M22 59.9h14" />
        </g>
        <circle className="mx-metal" cx="29" cy="27" r="23" fill={`url(#${id}m)`} />
        <circle className="mx-off" cx="29" cy="27" r="18.5" />
        <circle className="mx-lens" cx="29" cy="27" r="18.5" fill={`url(#${id}l)`} />
        <circle className="mx-sweep" cx="29" cy="27" r="20.75" pathLength="100" />
        <g className="mx-eyes">
          <rect x="22" y="20.5" width="3.8" height="12" rx="1.9" />
          <rect x="32.2" y="20.5" width="3.8" height="12" rx="1.9" />
        </g>
      </g>
    </svg>
  );
}
