import { Skeleton } from "@/components/ui/skeleton";

export function FilmGridSkeleton({ count = 8 }: { count?: number }) {
  return (
    <div
      aria-hidden
      className="grid grid-cols-2 gap-x-3 gap-y-8 sm:grid-cols-3 md:gap-x-5 xl:grid-cols-4 2xl:grid-cols-5"
    >
      {Array.from({ length: count }, (_, i) => (
        <div key={i}>
          <Skeleton className="aspect-[2/3] w-full rounded-[14px]" />
          <Skeleton className="mt-3 h-6 w-4/5" />
          <Skeleton className="mt-2.5 h-3 w-3/5" />
        </div>
      ))}
    </div>
  );
}

export function FilmBrowserSkeleton() {
  return (
    <div aria-busy="true">
      <Skeleton className="h-14 w-full rounded-full md:h-16" />
      <Skeleton className="mt-4 h-4 w-24" />
      <div className="mt-8 grid gap-10 lg:grid-cols-12">
        <div className="hidden flex-col gap-6 lg:col-span-3 lg:flex">
          {Array.from({ length: 5 }, (_, i) => (
            <div key={i}>
              <Skeleton className="h-3 w-20" />
              <div className="mt-3 flex flex-wrap gap-2">
                {Array.from({ length: 4 }, (_, j) => (
                  <Skeleton key={j} className="h-9 w-16 rounded-full" />
                ))}
              </div>
            </div>
          ))}
        </div>
        <div className="lg:col-span-9">
          <Skeleton className="h-3 w-28" />
          <div className="mt-5">
            <FilmGridSkeleton />
          </div>
        </div>
      </div>
    </div>
  );
}
