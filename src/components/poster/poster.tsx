import Image from "next/image";
import { posterSvg, type PosterFilm } from "@/lib/posters";
import { cn } from "@/components/ui/cn";

type Art = { posterUrl?: string | null; backdropUrl?: string | null };

/** The film's TMDB artwork when it has some, else the generated SVG. 2:3, or 16:9 with variant="wide". */
export function Poster({
  film,
  variant = "poster",
  className,
  alt,
}: {
  film: PosterFilm & Art;
  variant?: "poster" | "wide";
  className?: string;
  alt?: string;
}) {
  const src = variant === "wide" ? film.backdropUrl : film.posterUrl;
  const box = cn(
    "relative overflow-hidden",
    variant === "wide" ? "aspect-video" : "aspect-[2/3]",
    className,
  );
  if (src?.startsWith("https://image.tmdb.org/"))
    return (
      <div className={box} style={{ background: film.palette.ground }}>
        <Image
          src={src}
          alt={alt ?? `${film.title} poster`}
          fill
          sizes={variant === "wide" ? "100vw" : "(min-width: 1024px) 420px, 50vw"}
          className="object-cover"
        />
      </div>
    );
  return (
    <div
      role="img"
      aria-label={alt ?? `${film.title} poster`}
      className={cn(box, "[&>svg]:block [&>svg]:h-full [&>svg]:w-full")}
      style={{ background: film.palette.ground }}
      dangerouslySetInnerHTML={{ __html: posterSvg(film, { variant, fonts: "web" }) }}
    />
  );
}
