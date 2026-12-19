import { brandCss, publicSiteSettings } from "@/lib/admin/site-settings";
import type { Locale } from "@/lib/i18n";
import { NoticeBar } from "./notice-bar";

/** Brand colours, logo and mascot switch, plus holiday notices, on every public page. */
export async function SiteExtras({ locale }: { locale: Locale }) {
  const { brand, notices } = await publicSiteSettings();
  const css = brandCss(brand);
  return (
    <>
      {css && <style>{css}</style>}
      {notices.length > 0 && <NoticeBar locale={locale} notices={notices} />}
    </>
  );
}
