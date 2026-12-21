import type { SiteMessages } from "@/messages/site";
import type { Officer } from "./extras";

/** Grievance officer details from the care stream's `grievance.officer` setting, with a placeholder. */
export function Grievance({
  officer,
  t,
  className,
}: {
  officer: Officer;
  t: SiteMessages["more"]["grievance"];
  className?: string;
}) {
  const rows: [string, React.ReactNode][] = [
    [
      t.email,
      <a
        key="e"
        href={`mailto:${officer.email}`}
        className="hover:text-fg underline-offset-4 hover:underline"
      >
        {officer.email}
      </a>,
    ],
    ...(officer.phone
      ? [
          [
            t.phone,
            /^[+\d\s()-]+$/.test(officer.phone) ? (
              <a
                key="p"
                href={`tel:${officer.phone.replace(/\s/g, "")}`}
                className="hover:text-fg tabular-nums"
              >
                {officer.phone}
              </a>
            ) : (
              officer.phone
            ),
          ] as [string, React.ReactNode],
        ]
      : []),
    [t.address, officer.address],
  ];
  return (
    <div className={className}>
      <h2 className="text-fg text-[14.5px] font-[620]">{t.title}</h2>
      <p className="mt-1">
        <span className="text-fg font-[600]">{officer.name || t.pending}</span>
        {officer.designation !== officer.name && `, ${officer.designation}`}
      </p>
      <dl className="mt-2 grid gap-1">
        {rows.map(([k, v]) => (
          <div key={k} className="flex gap-2">
            <dt className="text-fg-3 shrink-0">{k}:</dt>
            <dd className="min-w-0 [overflow-wrap:anywhere]">{v}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
