import { FilmBrowserSkeleton } from "@/components/site/films/skeleton";
import { Container } from "@/components/site/page";
import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <Container className="pt-10 md:pt-16">
      <Skeleton className="h-3 w-16" />
      <Skeleton className="mt-4 h-24 w-72 max-w-full md:h-36" />
      <div className="mt-10 md:mt-14">
        <FilmBrowserSkeleton />
      </div>
    </Container>
  );
}
