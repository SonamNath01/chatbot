import { Skeleton } from "@/components/ui/skeleton";

export function FilmBrowserSkeleton({ title }: { title?: string }) {
  return (
    <div aria-busy="true">
      <div className="gutter flex flex-col gap-x-12 gap-y-6 pt-8 md:flex-row md:items-end md:justify-between md:pt-12">
        {title ? (
          <h1 className="font-display text-display-xl">{title}</h1>
        ) : (
          <Skeleton className="h-[clamp(40px,5vw,96px)] w-56" />
        )}
        <Skeleton className="h-14 md:w-[min(46vw,620px)]" />
      </div>
      <div className="gutter mt-5 lg:mt-7">
        <Skeleton className="h-12 w-full" />
      </div>
      <div className="mt-5 grid grid-cols-3 gap-1 lg:grid-cols-8">
        {Array.from({ length: 24 }, (_, i) => (
          <Skeleton key={i} className="aspect-[2/3] rounded-none" />
        ))}
      </div>
    </div>
  );
}
