import { Skeleton } from "@/components/ui/skeleton";

export function FilmGridSkeleton({ count = 8 }: { count?: number }) {
  return (
    <div
      aria-hidden
      className="grid grid-cols-2 gap-x-4 gap-y-10 sm:grid-cols-3 md:gap-x-6 xl:grid-cols-4"
    >
      {Array.from({ length: count }, (_, i) => (
        <div key={i}>
          <Skeleton className="aspect-[2/3] w-full" />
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
      <div className="border-ink flex items-end gap-4 border-b pb-3">
        <Skeleton className="h-14 w-full md:h-20" />
      </div>
      <Skeleton className="mt-4 h-4 w-24" />
      <div className="mt-8 grid gap-10 lg:grid-cols-12">
        <div className="hidden flex-col gap-6 lg:col-span-3 lg:flex">
          {Array.from({ length: 5 }, (_, i) => (
            <div key={i}>
              <Skeleton className="h-3 w-20" />
              <div className="mt-3 flex flex-wrap gap-2">
                {Array.from({ length: 4 }, (_, j) => (
                  <Skeleton key={j} className="h-9 w-16" />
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
