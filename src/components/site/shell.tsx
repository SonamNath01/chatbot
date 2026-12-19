import type { Locale } from "@/lib/i18n";

/** Site chrome (header, footer, transitions). Owned by the website agent. */
export function SiteShell({ children }: { children: React.ReactNode; locale: Locale }) {
  return <>{children}</>;
}
