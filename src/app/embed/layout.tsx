import type { Metadata } from "next";
import { fontVariables } from "@/app/fonts";
import { HumanCheck } from "@/components/human-check";
import "../globals.css";

export const metadata: Metadata = { title: "Maxi, Max Cinema", robots: { index: false } };

/** Bare document for the one-line embed: transparent, so only the launcher and panel paint. */
export default function EmbedLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      className={fontVariables}
      suppressHydrationWarning
      style={{ background: "transparent", colorScheme: "normal" }}
    >
      <body style={{ background: "transparent" }}>
        <HumanCheck />
        {children}
      </body>
    </html>
  );
}
