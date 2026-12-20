import { cn } from "@/components/ui/cn";
import { fmt } from "@/lib/i18n";
import type { FilmTag } from "@/lib/catalog/site-rules";
import type { SiteMessages } from "@/messages/site";

export const tagLabel = (
  tag: FilmTag,
  t: SiteMessages["more"]["films"],
  cities: Record<string, string>,
) =>
  tag.kind === "booked"
    ? fmt(t.booked, { n: tag.percent })
    : tag.kind === "most_booked"
      ? fmt(t.mostBooked, { city: cities[tag.city] ?? tag.city })
      : t.trending;

/** Live demand tag: amber when a show is filling fast, glass otherwise. */
export function TagChip({
  tag,
  t,
  cities,
  className,
}: {
  tag: FilmTag;
  t: SiteMessages["more"]["films"];
  cities: Record<string, string>;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex h-7 max-w-full items-center gap-1.5 truncate rounded-full px-2.5 text-[12.5px] font-[640]",
        tag.kind === "booked" ? "bg-amber text-amber-ink" : "material text-fg",
        className,
      )}
    >
      {tag.kind === "booked" && (
        <span aria-hidden className="bg-amber-ink/70 size-1.5 shrink-0 rounded-full" />
      )}
      <span className="truncate">{tagLabel(tag, t, cities)}</span>
    </span>
  );
}
