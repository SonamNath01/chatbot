import type { Metadata } from "next";
import { fontVariables } from "@/app/fonts";
import "../globals.css";
import "./admin.css";

export const metadata: Metadata = {
  title: { default: "Max Cinema Admin", template: "%s · Max Cinema Admin" },
  robots: { index: false },
};

export default function AdminRootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={fontVariables}>
      <body className="ivl-admin">{children}</body>
    </html>
  );
}
