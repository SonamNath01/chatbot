import { posterSvg, type PosterFilm } from "@/lib/posters";
import { cn } from "@/components/ui/cn";

/** Inline SVG poster using the site's own type. 2:3, or 16:9 with variant="wide". */
export function Poster({ film, variant = "poster", className, alt }: { film: PosterFilm; variant?: "poster" | "wide"; className?: string; alt?: string }) {
  return (
    <div
      role="img"
      aria-label={alt ?? `${film.title} poster`}
      className={cn("relative overflow-hidden [&>svg]:block [&>svg]:h-full [&>svg]:w-full", variant === "wide" ? "aspect-video" : "aspect-[2/3]", className)}
      style={{ background: film.palette.ground }}
      dangerouslySetInnerHTML={{ __html: posterSvg(film, { variant, fonts: "web" }) }}
    />
  );
}
