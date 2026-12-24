export const posterUrl = (f: { slug: string; posterUrl?: string | null }) =>
  f.posterUrl || `/api/posters/${f.slug}.svg`;
export const backdropUrl = (f: { slug: string; backdropUrl?: string | null }) =>
  f.backdropUrl || `/api/posters/${f.slug}.svg?variant=wide`;
export const heroUrl = (f: { slug: string; backdropUrl?: string | null }) =>
  f.backdropUrl?.replace("image.tmdb.org/t/p/w1280/", "image.tmdb.org/t/p/original/") ||
  backdropUrl(f);
export const trailerEmbedUrl = (url?: string | null) => {
  const key = url?.match(
    /(?:youtube(?:-nocookie)?\.com\/(?:watch\?v=|embed\/)|youtu\.be\/)([\w-]{11})/,
  )?.[1];
  return key ? `https://www.youtube-nocookie.com/embed/${key}` : null;
};
