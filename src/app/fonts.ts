import { Hind, Hind_Vadodara, Instrument_Sans, Instrument_Serif, JetBrains_Mono, Noto_Serif_Devanagari, Noto_Serif_Gujarati } from "next/font/google";

export const display = Instrument_Serif({ subsets: ["latin"], weight: "400", style: ["normal", "italic"], variable: "--font-latin-display", display: "swap" });
export const sans = Instrument_Sans({ subsets: ["latin"], variable: "--font-latin-sans", display: "swap" });
export const mono = JetBrains_Mono({ subsets: ["latin"], variable: "--font-latin-mono", display: "swap" });
export const guDisplay = Noto_Serif_Gujarati({ subsets: ["gujarati"], weight: ["500", "600"], variable: "--font-gu-display", display: "swap", preload: false });
export const guSans = Hind_Vadodara({ subsets: ["gujarati"], weight: ["400", "500", "600"], variable: "--font-gu-sans", display: "swap", preload: false });
export const hiDisplay = Noto_Serif_Devanagari({ subsets: ["devanagari"], weight: ["500", "600"], variable: "--font-hi-display", display: "swap", preload: false });
export const hiSans = Hind({ subsets: ["devanagari"], weight: ["400", "500", "600"], variable: "--font-hi-sans", display: "swap", preload: false });

export const fontVariables = [display, sans, mono, guDisplay, guSans, hiDisplay, hiSans].map((f) => f.variable).join(" ");
