import { cn } from "@/components/ui/cn";

/** A small perforated coupon stub: the shape every offer takes on the site. */
export function OfferStub({
  kind,
  title,
  code,
  children,
  className,
}: {
  kind: string;
  title: string;
  code: string;
  children?: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "bg-paper-2 text-ink hover:shadow-lift relative flex transition-[transform,box-shadow] duration-300 ease-[var(--ease-out)] hover:-translate-y-0.5",
        className,
      )}
    >
      <div className="flex min-w-0 flex-1 flex-col p-5 md:p-6">
        <span className="micro text-exit">{kind}</span>
        <span className="font-display mt-3 text-[26px] leading-[1.08]">{title}</span>
        {children}
      </div>
      <div aria-hidden className="border-rule-strong relative w-0 border-l-2 border-dotted">
        <span className="absolute -top-2.5 -left-2.5 size-5 rounded-full bg-[var(--bg)]" />
        <span className="absolute -bottom-2.5 -left-2.5 size-5 rounded-full bg-[var(--bg)]" />
      </div>
      <div className="flex w-14 items-center justify-center md:w-16">
        <span className="micro text-ink-2 rotate-180 tracking-[0.18em] [writing-mode:vertical-rl]">
          {code}
        </span>
      </div>
    </div>
  );
}
