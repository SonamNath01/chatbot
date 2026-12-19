import { Anek_Devanagari, Anek_Gujarati, Mona_Sans } from "next/font/google";

export const sans = Mona_Sans({
  subsets: ["latin"],
  axes: ["wdth"],
  variable: "--font-latin-sans",
  display: "swap",
});
export const guSans = Anek_Gujarati({
  subsets: ["gujarati"],
  axes: ["wdth"],
  variable: "--font-gu-sans",
  display: "swap",
  preload: false,
});
export const hiSans = Anek_Devanagari({
  subsets: ["devanagari"],
  axes: ["wdth"],
  variable: "--font-hi-sans",
  display: "swap",
  preload: false,
});

export const fontVariables = [sans, guSans, hiSans].map((f) => f.variable).join(" ");
