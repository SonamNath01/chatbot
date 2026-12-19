import "server-only";
import { and, asc, count, eq, gt, inArray } from "drizzle-orm";
import { db, schema } from "@/db";
import { getSeatMap } from "@/lib/booking/holds";
import { showBundle } from "@/lib/bot/cards";
import { HttpError } from "@/lib/http";
import { pollWinner } from "@/components/chat/friends-rules";

const newId = () => crypto.randomUUID().replace(/-/g, "").slice(0, 12);

export async function createPoll(sessionId: string, showIds: string[]) {
  const ids = [...new Set(showIds)];
  const shows = await db
    .select({ id: schema.shows.id, startsAt: schema.shows.startsAt })
    .from(schema.shows)
    .where(and(inArray(schema.shows.id, ids), gt(schema.shows.startsAt, new Date())));
  if (shows.length !== ids.length || ids.length < 2 || ids.length > 3)
    throw new HttpError(422, "INVALID_SHOWS", "Pick 2 or 3 upcoming shows.");
  const id = newId();
  const closesAt = new Date(Math.min(...shows.map((s) => s.startsAt.getTime())));
  await db.insert(schema.watchPolls).values({ id, showIds: ids, sessionId, closesAt });
  return id;
}

export async function getPoll(id: string, voterId?: string) {
  const poll = await db.query.watchPolls.findFirst({ where: eq(schema.watchPolls.id, id) });
  if (!poll) return null;
  const [bundles, tallies, mine] = await Promise.all([
    Promise.all(poll.showIds.map((s) => showBundle(s))),
    db
      .select({ showId: schema.watchPollVotes.showId, n: count() })
      .from(schema.watchPollVotes)
      .where(eq(schema.watchPollVotes.pollId, id))
      .groupBy(schema.watchPollVotes.showId),
    voterId
      ? db.query.watchPollVotes.findFirst({
          where: and(
            eq(schema.watchPollVotes.pollId, id),
            eq(schema.watchPollVotes.voterId, voterId),
          ),
        })
      : null,
  ]);
  const options = bundles
    .filter((b) => !!b)
    .map((b) => ({
      film: b.film,
      show: b.show,
      cinema: b.cinema,
      votes: tallies.find((t) => t.showId === b.show.id)?.n ?? 0,
    }));
  return {
    id,
    closed: poll.closesAt.getTime() <= Date.now(),
    options,
    winner: pollWinner(
      options.map((o) => ({ showId: o.show.id, startsAt: o.show.startsAt, votes: o.votes })),
    ),
    myVote: mine?.showId ?? null,
  };
}

export async function vote(pollId: string, voterId: string, showId: string, name?: string) {
  const poll = await db.query.watchPolls.findFirst({ where: eq(schema.watchPolls.id, pollId) });
  if (!poll) throw new HttpError(404, "NOT_FOUND", "Poll not found.");
  if (poll.closesAt.getTime() <= Date.now())
    throw new HttpError(409, "POLL_CLOSED", "This poll has closed.");
  if (!poll.showIds.includes(showId))
    throw new HttpError(422, "INVALID_SHOW", "That show isn't in this poll.");
  await db
    .insert(schema.watchPollVotes)
    .values({ pollId, voterId, showId, name: name || null })
    .onConflictDoUpdate({
      target: [schema.watchPollVotes.pollId, schema.watchPollVotes.voterId],
      set: { showId, name: name || null },
    });
}

export async function createPlan(sessionId: string, showId: string, host?: string) {
  const holds = await db
    .select({
      seatId: schema.seatHolds.seatId,
      label: schema.seats.label,
      exp: schema.seatHolds.expiresAt,
    })
    .from(schema.seatHolds)
    .innerJoin(schema.seats, eq(schema.seats.id, schema.seatHolds.seatId))
    .where(
      and(
        eq(schema.seatHolds.showId, showId),
        eq(schema.seatHolds.sessionId, sessionId),
        gt(schema.seatHolds.expiresAt, new Date()),
      ),
    )
    .orderBy(asc(schema.seats.label));
  if (!holds.length) throw new HttpError(409, "NO_HOLD", "Hold some seats first.");
  const show = await db.query.shows.findFirst({ where: eq(schema.shows.id, showId) });
  if (!show) throw new HttpError(404, "NOT_FOUND", "Show not found.");
  const id = newId();
  await db.insert(schema.sharedPlans).values({
    id,
    showId,
    seatIds: holds.map((h) => h.seatId),
    seatLabels: holds.map((h) => h.label),
    sessionId,
    host: host || null,
    expiresAt: show.startsAt,
  });
  return id;
}

export async function getPlan(id: string, voterId?: string) {
  const plan = await db.query.sharedPlans.findFirst({ where: eq(schema.sharedPlans.id, id) });
  if (!plan) return null;
  const [bundle, map, joins] = await Promise.all([
    showBundle(plan.showId),
    getSeatMap(plan.showId, plan.sessionId),
    db
      .select({ voterId: schema.sharedPlanJoins.voterId, name: schema.sharedPlanJoins.name })
      .from(schema.sharedPlanJoins)
      .where(eq(schema.sharedPlanJoins.planId, id))
      .orderBy(asc(schema.sharedPlanJoins.createdAt)),
  ]);
  if (!bundle) return null;
  const byId = new Map(map.seats.map((s) => [s.id, s]));
  const seats = plan.seatIds.map((sid, i) => {
    const s = byId.get(sid);
    const state = s?.state === "booked" ? "booked" : s?.mine ? "held" : "released";
    return { label: plan.seatLabels[i], state } as const;
  });
  return {
    id,
    host: plan.host,
    film: bundle.film,
    show: bundle.show,
    cinema: bundle.cinema,
    seats,
    heldUntil: map.holdExpiresAt,
    expired: plan.expiresAt.getTime() <= Date.now(),
    joins: joins.map((j) => j.name),
    joined: !!voterId && joins.some((j) => j.voterId === voterId),
  };
}

export async function joinPlan(planId: string, voterId: string, name: string) {
  const plan = await db.query.sharedPlans.findFirst({ where: eq(schema.sharedPlans.id, planId) });
  if (!plan || plan.expiresAt.getTime() <= Date.now())
    throw new HttpError(404, "NOT_FOUND", "This plan has expired.");
  await db
    .insert(schema.sharedPlanJoins)
    .values({ planId, voterId, name })
    .onConflictDoUpdate({
      target: [schema.sharedPlanJoins.planId, schema.sharedPlanJoins.voterId],
      set: { name },
    });
}
