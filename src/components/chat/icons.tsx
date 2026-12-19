import type { SVGProps } from "react";

type P = SVGProps<SVGSVGElement>;
const base = {
  width: 20,
  height: 20,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.6,
  strokeLinecap: "round",
  strokeLinejoin: "round",
  "aria-hidden": true,
} as const;

/** Ticket stub with a perforation line: the launcher mark. */
export function StubIcon(p: P) {
  return (
    <svg {...base} viewBox="0 0 28 28" width={26} height={26} {...p}>
      <path d="M5 8.5a1.5 1.5 0 0 1 1.5-1.5h15A1.5 1.5 0 0 1 23 8.5v2.2a2.6 2.6 0 0 0 0 5.2v2.6a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 5 18.5v-2.6a2.6 2.6 0 0 0 0-5.2Z" />
      <path d="M17.5 7.6v1.4M17.5 11.2v1.4M17.5 14.8v1.4M17.5 18.4v1.2" strokeWidth={1.4} />
      <path d="M9 12h5M9 15h3.5" strokeWidth={1.4} />
    </svg>
  );
}
export const CloseIcon = (p: P) => (
  <svg {...base} {...p}>
    <path d="M6 6l12 12M18 6 6 18" />
  </svg>
);
export const SendIcon = (p: P) => (
  <svg {...base} {...p}>
    <path d="M5 12h13M13 6l6 6-6 6" />
  </svg>
);
export const MicIcon = (p: P) => (
  <svg {...base} {...p}>
    <rect x="9" y="3.5" width="6" height="11" rx="3" />
    <path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v2.5" />
  </svg>
);
export const StopIcon = (p: P) => (
  <svg {...base} {...p}>
    <rect x="7" y="7" width="10" height="10" fill="currentColor" stroke="none" />
  </svg>
);
export const PlayIcon = (p: P) => (
  <svg {...base} {...p}>
    <path d="M8 6v12l10-6Z" fill="currentColor" stroke="none" />
  </svg>
);
export const PauseIcon = (p: P) => (
  <svg {...base} {...p}>
    <path d="M8 6v12M16 6v12" strokeWidth={2.4} />
  </svg>
);
export const RestartIcon = (p: P) => (
  <svg {...base} {...p}>
    <path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3M4.5 4.5v4h4" />
  </svg>
);
export const SpeakerIcon = ({ on, ...p }: P & { on: boolean }) => (
  <svg {...base} {...p}>
    <path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4Z" />
    {on ? (
      <path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11" />
    ) : (
      <path d="M16 9.5l5 5M21 9.5l-5 5" />
    )}
  </svg>
);
export const PersonIcon = (p: P) => (
  <svg {...base} {...p}>
    <circle cx="12" cy="8" r="3.5" />
    <path d="M5 20c.8-3.6 3.6-5.5 7-5.5s6.2 1.9 7 5.5" />
  </svg>
);
export const ArrowIcon = (p: P) => (
  <svg {...base} {...p}>
    <path d="M7 17 17 7M9 7h8v8" />
  </svg>
);
export const AskIcon = (p: P) => (
  <svg {...base} strokeWidth={2} {...p}>
    <path d="M5 18.5V6.5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v7.5a2 2 0 0 1-2 2H9.2L5 18.5Z" />
    <path d="M9 9.5h6M9 12.5h3.5" />
  </svg>
);
export const UpIcon = (p: P) => (
  <svg {...base} strokeWidth={2} {...p}>
    <path d="M12 19V5m-6 6 6-6 6 6" />
  </svg>
);
export const DownIcon = (p: P) => (
  <svg {...base} strokeWidth={2} {...p}>
    <path d="M12 5v14m6-6-6 6-6-6" />
  </svg>
);
export const StarIcon = (p: P) => (
  <svg {...base} fill="currentColor" stroke="none" {...p}>
    <path d="m12 3.6 2.6 5.3 5.8.8-4.2 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.2-4.1 5.8-.8L12 3.6Z" />
  </svg>
);
export const CheckIcon = (p: P) => (
  <svg {...base} strokeWidth={2.2} {...p}>
    <path d="m5 12.5 4.5 4.5L19 7.5" />
  </svg>
);
