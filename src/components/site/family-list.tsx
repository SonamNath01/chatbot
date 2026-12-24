import { cn } from "@/components/ui/cn";
import type { FamilyInfo } from "@/lib/catalog/site-rules";
import { fmt } from "@/lib/i18n";
import type { SiteMessages } from "@/messages/site";
import { Icon } from "./icons";

/** Baby-care room, kids' area, booster seats and pram parking, each marked yes or no. */
export function FamilyList({
  info,
  t,
  wide,
}: {
  info: FamilyInfo;
  t: SiteMessages["more"]["cinemas"];
  wide?: boolean;
}) {
  const rows = [
    { on: info.babyCare, label: t.familyItems.babyCare },
    { on: info.kidsArea, label: t.familyItems.kidsArea },
    { on: info.boosters > 0, label: fmt(t.familyItems.boosters, { n: info.boosters }) },
    { on: info.prams, label: t.familyItems.prams },
  ];
  return (
    <ul className={cn("mt-3 grid gap-2.5 sm:grid-cols-2", wide && "mt-0 xl:grid-cols-4")}>
      {rows.map((r) => (
        <li
          key={r.label}
          className={cn("flex items-start gap-2.5 text-[15px]", !r.on && "text-fg-3")}
        >
          <span
            className={cn(
              "mt-0.5 grid size-5 shrink-0 place-items-center rounded-full",
              r.on ? "bg-sage/18 text-sage" : "bg-fg/8",
            )}
          >
            <Icon name={r.on ? "check" : "close"} className="size-3" />
          </span>
          <span>
            {r.on ? r.label : <s className="no-underline">{r.label}</s>}
            {!r.on && <span className="sr-only">: {t.notHere}</span>}
          </span>
        </li>
      ))}
    </ul>
  );
}
