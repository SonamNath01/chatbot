export type Mood = "idle" | "wave" | "talk" | "think" | "happy" | "sorry";

const BODY =
  "M20 7h24a7 7 0 0 1 7 7v21.2a4.8 4.8 0 0 0 0 9.6V50a7 7 0 0 1-7 7H20a7 7 0 0 1-7-7v-5.2a4.8 4.8 0 0 0 0-9.6V14a7 7 0 0 1 7-7Z";

const MOUTH: Record<Mood, string> = {
  idle: "M28.5 30.2q3.5 2.6 7 0",
  wave: "M28 29.6q4 3.6 8 0",
  talk: "M29 29.4q3 -.6 6 0q-.4 3.4 -3 3.4t-3 -3.4Z",
  think: "M29.6 31h4.6",
  happy: "M27.4 28.8h9.2q-.3 4.8 -4.6 4.8t-4.6 -4.8Z",
  sorry: "M28.6 31.8q3.4 -2.4 6.8 0",
};

/**
 * Maxi, the ticket-stub mascot. Pure SVG + CSS: blinks on its own, waves, talks, thinks,
 * cheers and apologises. All motion lives in chat.css and stops under reduced motion.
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
      <g className="mx-bob">
        <g className="mx-arm mx-arm-l">
          <path d="M13.4 49c-3.6.8-6 2.8-7.2 5.6" />
        </g>
        <g className="mx-arm mx-arm-r">
          <path d="M51 29.5c4-1.2 6.6-4 7.6-8" />
          <circle cx="58.8" cy="20" r="2.2" />
        </g>
        <g className="mx-tilt">
          <path className="mx-body" d={BODY} />
          <path className="mx-shine" d="M19 10.5h18" />
          <path className="mx-perf" d="M19.5 40h25" />
          <rect className="mx-tab" x="27" y="47.2" width="10" height="4.2" rx="2.1" />
          <g className="mx-brows">
            <path d="M22.4 18.2l4.6-1.8" />
            <path d="M41.6 18.2l-4.6-1.8" />
          </g>
          <g className="mx-eyes">
            <ellipse cx="25.6" cy="22.4" rx="2.5" ry="3.3" />
            <ellipse cx="38.4" cy="22.4" rx="2.5" ry="3.3" />
            <circle className="mx-glint" cx="26.5" cy="21.2" r=".9" />
            <circle className="mx-glint" cx="39.3" cy="21.2" r=".9" />
          </g>
          <g className="mx-cheeks">
            <ellipse cx="21.6" cy="28.4" rx="2.4" ry="1.4" />
            <ellipse cx="42.4" cy="28.4" rx="2.4" ry="1.4" />
          </g>
          <path className="mx-mouth" d={MOUTH[mood]} />
        </g>
      </g>
    </svg>
  );
}
