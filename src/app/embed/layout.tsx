import type { Metadata } from "next";
import { fontVariables } from "@/app/fonts";
import "../globals.css";

export const metadata: Metadata = { title: "Ask Maxi · Max Cinema", robots: { index: false } };

const OPEN = "try{sessionStorage.setItem('ivl:chat:open','1')}catch(e){}";

/** Bare page for the one-line install: just the chat, opened, inside the host site's iframe. */
export default function EmbedLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={fontVariables} style={{ background: "transparent" }}>
      <head>
        <script dangerouslySetInnerHTML={{ __html: OPEN }} />
      </head>
      <body style={{ background: "transparent" }}>{children}</body>
    </html>
  );
}
