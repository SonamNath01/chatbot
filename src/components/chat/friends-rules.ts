export interface Tally {
  showId: string;
  startsAt: string;
  votes: number;
}

/** Most votes wins; a tie goes to the earlier show. No votes, no winner. */
export function pollWinner(options: Tally[]): string | null {
  const best = [...options]
    .filter((o) => o.votes > 0)
    .sort((a, b) => b.votes - a.votes || a.startsAt.localeCompare(b.startsAt))[0];
  return best?.showId ?? null;
}
