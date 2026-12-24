import { FilmBrowserSkeleton } from "@/components/site/films/skeleton";

export default function Loading() {
  return (
    <div className="pt-[60px] lg:pt-[68px]">
      <FilmBrowserSkeleton />
    </div>
  );
}
