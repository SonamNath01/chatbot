import { cacheLife, cacheTag } from "next/cache";
import { getGrievanceOfficer } from "@/lib/care/settings";
import { OUTSIDE_HELP } from "@/lib/care/rules";
import type { CareMessages } from "@/messages/care";

export async function cachedOfficer() {
  "use cache";
  cacheLife("hours");
  cacheTag("care-settings");
  return getGrievanceOfficer();
}

/** Grievance officer details from settings `grievance.officer`, plus where to go outside Max Cinema. */
export async function OfficerBlock({ t, privacy }: { t: CareMessages; privacy?: boolean }) {
  const o = await cachedOfficer();
  const row =
    "grid grid-cols-[84px_1fr] gap-3 py-2.5 shadow-[0_1px_0_var(--color-line)] last:shadow-none";
  return (
    <aside aria-labelledby="officer-t" className="flex flex-col gap-8">
      <section>
        <h2 id="officer-t" className="text-[19px] font-[680] [font-stretch:112%]">
          {t.officer.title}
        </h2>
        <p className="text-fg-2 mt-2 text-[15px]">{t.officer.body}</p>
        <p className="mt-4 text-[16px] font-[620]">
          {o.name}
          {o.designation !== o.name && (
            <span className="text-fg-3 block text-[14px] font-[500]">{o.designation}</span>
          )}
        </p>
        <dl className="mt-3 text-[14.5px]">
          <div className={row}>
            <dt className="text-fg-3">{t.officer.email}</dt>
            <dd>
              <a
                href={`mailto:${o.email}`}
                className="text-amber underline-offset-4 hover:underline"
              >
                {o.email}
              </a>
            </dd>
          </div>
          <div className={row}>
            <dt className="text-fg-3">{t.officer.phone}</dt>
            <dd>
              {/^[+\d\s()-]+$/.test(o.phone) ? (
                <a
                  href={`tel:${o.phone.replace(/\s/g, "")}`}
                  className="hover:text-fg tabular-nums"
                >
                  {o.phone}
                </a>
              ) : (
                <span className="text-fg-2">{o.phone}</span>
              )}
            </dd>
          </div>
          <div className={row}>
            <dt className="text-fg-3">{t.officer.hours}</dt>
            <dd className="text-fg-2">{o.hours}</dd>
          </div>
          <div className={row}>
            <dt className="text-fg-3">{t.officer.address}</dt>
            <dd className="text-fg-2">{o.address}</dd>
          </div>
        </dl>
      </section>
      <section aria-labelledby="outside-t" className="border-t border-[var(--color-line)] pt-6">
        <h2 id="outside-t" className="text-[15.5px] font-[650]">
          {t.outside.title}
        </h2>
        <p className="text-fg-2 mt-2 text-[14.5px]">
          {t.outside.nch}{" "}
          <a
            href={OUTSIDE_HELP.nchUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="text-fg decoration-fg/40 hover:decoration-fg underline underline-offset-4"
          >
            {t.outside.nchLink}
          </a>
        </p>
        {privacy !== false && <p className="text-fg-2 mt-2 text-[14.5px]">{t.outside.dpb}</p>}
      </section>
    </aside>
  );
}
