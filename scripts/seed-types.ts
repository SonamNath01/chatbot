import type { Certificate, FilmFormat, FilmPalette } from "../src/lib/types";

export type {
  FilmFormat,
  FilmPalette,
  OfferBenefit,
  OfferEligibility,
  SeatCategory,
} from "../src/lib/types";
export type { LayoutSpec } from "../src/lib/layouts";

export interface SnapshotFilm {
  tmdbId: number;
  slug: string;
  title: string;
  titleLocal: { hi?: string; gu?: string; ta?: string };
  aliases: string[];
  tagline: string;
  synopsis: { en: string; hi: string; gu: string };
  genres: string[];
  originalLanguage: string;
  languages: { language: string; dubbed?: boolean; subtitles?: string }[];
  formats: FilmFormat[];
  runtimeMin: number;
  certificate: Certificate;
  status: "now_showing" | "coming_soon";
  releaseDate: string;
  isReRelease: boolean;
  cast: { name: string; role: string }[];
  crew: { name: string; job: string }[];
  palette: FilmPalette;
  posterUrl: string;
  backdropUrl: string | null;
  trailerUrl: string | null;
  rating: number | null;
  /** Popularity weight for scheduling and bookings. */
  weight: number;
}
