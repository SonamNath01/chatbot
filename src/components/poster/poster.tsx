import Image from "next/image";
import { cn } from "@/components/ui/cn";
import { posterSvg, type PosterFilm } from "@/lib/posters";

type Art = { posterUrl?: string | null; backdropUrl?: string | null };

/** The film's TMDB artwork when it has some, else the generated SVG. 2:3, or 16:9 with variant="wide". */
export function Poster({
  film,
  variant = "poster",
  className,
  alt,
  sizes,
  priority,
}: {
  film: PosterFilm & Art;
  variant?: "poster" | "wide";
  className?: string;
  alt?: string;
  sizes?: string;
  priority?: boolean;
}) {
  const src = variant === "wide" ? film.backdropUrl : film.posterUrl;
  const box = cn(
    "bg-bg-2 relative overflow-hidden",
    variant === "wide" ? "aspect-video" : "aspect-[2/3]",
    className,
  );
  if (src?.startsWith("https://image.tmdb.org/"))
    return (
      <div className={box}>
        <Image
          src={src}
          alt={alt ?? `${film.title} poster`}
          fill
          priority={priority}
          sizes={sizes ?? (variant === "wide" ? "100vw" : "(min-width: 1024px) 270px, 42vw")}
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
