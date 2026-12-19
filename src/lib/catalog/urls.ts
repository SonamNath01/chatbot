export const posterUrl = (f: { slug: string; posterUrl?: string | null }) => f.posterUrl || `/api/posters/${f.slug}`;
export const backdropUrl = (f: { slug: string; backdropUrl?: string | null }) => f.backdropUrl || `/api/posters/${f.slug}?variant=wide`;
