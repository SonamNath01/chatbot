import { ViewTransition } from "react";
import { cn } from "@/components/ui/cn";
import "./desk.css";

/** Page frame: a soft fade-and-rise on navigation. `bleed` pages start under the floating top bar. */
export function Page({
  children,
  className,
  bleed,
}: {
  children: React.ReactNode;
  className?: string;
  bleed?: boolean;
}) {
  return (
    <ViewTransition enter="page" exit="page" default="none">
      <main className={cn("min-h-[70vh]", !bleed && "pt-[60px] lg:pt-[68px]", className)}>
        {children}
      </main>
    </ViewTransition>
  );
}

export function Container({ children, className, ...rest }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div {...rest} className={cn("gutter mx-auto w-full max-w-[2000px]", className)}>
      {children}
    </div>
  );
}

/** Page title block for non-hero pages. */
export function PageHead({
  title,
  lead,
  children,
}: {
  title: string;
  lead?: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-4 pt-10 pb-2 md:flex-row md:items-end md:justify-between md:pt-16">
      <div>
        <h1 className="font-display text-display-l animate-rise [&:lang(gu)]:leading-[1.16] [&:lang(hi)]:leading-[1.16]">
          {title}
        </h1>
        {lead && (
          <p className="text-fg-2 animate-rise mt-4 max-w-[52ch] text-[clamp(15.5px,1.1vw,18px)] [animation-delay:80ms]">
            {lead}
          </p>
        )}
      </div>
      {children}
    </div>
  );
}
