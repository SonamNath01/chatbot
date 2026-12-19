import type { Metadata, Viewport } from "next";
import { fontVariables } from "@/app/fonts";
import "../globals.css";
import "./admin.css";

export const metadata: Metadata = {
  title: { default: "Max Cinema Admin", template: "%s · Max Cinema Admin" },
  robots: { index: false },
  manifest: "/admin/manifest.webmanifest",
  appleWebApp: { capable: true, title: "Max Admin", statusBarStyle: "black-translucent" },
  icons: { apple: "/admin/app-icon/192" },
};

export const viewport: Viewport = { themeColor: "#0a0a09" };

export default function AdminRootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={fontVariables}>
      <body className="ivl-admin">{children}</body>
    </html>
  );
}
