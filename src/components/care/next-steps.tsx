import type { CareMessages } from "@/messages/care";

/** The complaint clock, from the reference number to the one-month limit. */
export function NextSteps({ t }: { t: CareMessages }) {
  const n = t.complain.next;
  const steps = [n.now, n.hour, n.twoDays, n.month];
  return (
    <section aria-labelledby="next-t">
      <h2 id="next-t" className="text-[19px] font-[680] [font-stretch:112%]">
        {n.title}
      </h2>
      <ol className="relative mt-5 flex flex-col gap-5">
        <span aria-hidden className="bg-line-2 absolute top-2 bottom-2 left-[7px] w-px" />
        {steps.map((s, i) => (
          <li
            key={s.when}
            className="animate-rise relative grid grid-cols-[16px_1fr] gap-4"
            style={{ animationDelay: `${120 + i * 70}ms` }}
          >
            <span
              aria-hidden
              className={
                i === 0
                  ? "bg-amber mt-1 size-[15px] rounded-full shadow-[0_0_0_5px_rgb(243_182_91/0.16)]"
                  : "bg-bg mt-1 size-[15px] rounded-full shadow-[inset_0_0_0_1.5px_var(--color-line-2)]"
              }
            />
            <div>
              <p className="text-[15.5px] font-[650]">{s.when}</p>
              <p className="text-fg-2 mt-0.5 text-[14.5px]">{s.what}</p>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
