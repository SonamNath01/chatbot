import { ViewTransition } from "react";
import { cn } from "@/components/ui/cn";

/** Page frame: the film-splice cut on navigation and the shared content width. */
export function Page({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <ViewTransition enter="splice" exit="splice" default="none">
      <main className={cn("min-h-[70vh]", className)}>{children}</main>
    </ViewTransition>
  );
}

export function Container({ children, className, ...rest }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      {...rest}
      className={cn("mx-auto w-full max-w-[1440px] px-5 md:px-10 xl:px-16", className)}
    >
      {children}
    </div>
  );
}
