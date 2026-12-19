import { cn } from "@/components/ui/cn";

export const TMDB_CREDIT =
  "This product uses the TMDB API but is not endorsed or certified by TMDB.";

export function TmdbCredit({ className }: { className?: string }) {
  return (
    <p lang="en" className={cn("text-fg-3 text-[13px]", className)}>
      Film data and images from{" "}
      <a
        href="https://www.themoviedb.org"
        target="_blank"
        rel="noopener noreferrer"
        className="hover:text-fg underline decoration-current/40 underline-offset-2 transition-colors"
      >
        TMDB
      </a>
      . {TMDB_CREDIT}
    </p>
  );
}
