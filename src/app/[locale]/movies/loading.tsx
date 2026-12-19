import { FilmBrowserSkeleton } from "@/components/site/films/skeleton";
import { Container } from "@/components/site/page";
import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <Container className="pt-[60px] lg:pt-[68px]">
      <Skeleton className="mt-10 h-16 w-56 max-w-full md:mt-16 md:h-24" />
      <Skeleton className="mt-4 h-5 w-96 max-w-full" />
      <div className="mt-8 md:mt-10">
        <FilmBrowserSkeleton />
      </div>
    </Container>
  );
}
