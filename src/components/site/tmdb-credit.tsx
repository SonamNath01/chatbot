import { cn } from "@/components/ui/cn";

export const TMDB_CREDIT =
  "This product uses the TMDB API but is not endorsed or certified by TMDB.";

export function TmdbCredit({ className }: { className?: string }) {
  return (
    <p className={cn("text-ink-3 text-xs", className)}>
      Film data and images from{" "}
      <a
        href="https://www.themoviedb.org"
        target="_blank"
        rel="noopener noreferrer"
        className="hover:text-ink underline underline-offset-2"
      >
        TMDB
      </a>
      . {TMDB_CREDIT}
    </p>
  );
}
