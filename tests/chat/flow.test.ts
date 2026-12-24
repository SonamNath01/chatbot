import { describe, expect, it } from "vitest";
import {
  agoLabel,
  bookingStep,
  foldLabel,
  mascotMood,
  searchMessages,
  slipSlots,
  smartReplies,
  sourceOf,
} from "@/components/chat/flow";
import { pollWinner } from "@/components/chat/friends-rules";
import type { UiMessage } from "@/components/chat/types";
import type { ChatCard, ChatPlan } from "@/lib/types";

let n = 0;
const msg = (cards: Partial<ChatCard>[] = [], extra: Partial<UiMessage> = {}): UiMessage => ({
  id: String(++n),
  role: "assistant",
  text: "",
  cards: cards as ChatCard[],
  status: "done",
  createdAt: "2026-12-20T10:00:00.000Z",
  ...extra,
});
const hold = "2026-12-20T10:07:00.000Z";

describe("booking progress", () => {
  it("is off outside a booking", () => {
    expect(bookingStep([msg(), msg([{ kind: "films" }])])).toBeNull();
  });

  it("walks Seats → Details → Pay → Ticket and carries the hold", () => {
    const seats = msg([{ kind: "seat_map" }]);
    const order = msg([{ kind: "order_summary", holdExpiresAt: hold }]);
    expect(bookingStep([seats])).toEqual({ step: 0, holdExpiresAt: null });
    expect(bookingStep([seats, order])).toEqual({ step: 1, holdExpiresAt: hold });
    expect(bookingStep([seats, order, msg([{ kind: "payment" }])])).toEqual({
      step: 2,
      holdExpiresAt: hold,
    });
    expect(bookingStep([seats, order, msg([{ kind: "ticket" }])])?.step).toBe(3);
  });

  it("moves to Details once seats are held, and new showtimes end the flow", () => {
    const seats = msg([{ kind: "seat_map" }]);
    const user = msg([], { role: "user", text: "Book these" });
    expect(bookingStep([seats, user, msg([], { text: "Your phone number?" })])?.step).toBe(1);
    expect(bookingStep([seats, msg([{ kind: "showtimes" }])])).toBeNull();
  });

  it("a cancel confirmation is not a booking step, and the bar clears after the ticket", () => {
    expect(bookingStep([msg([{ kind: "confirm", action: "cancel" }])])).toBeNull();
    expect(bookingStep([msg([{ kind: "ticket" }]), msg(), msg()])).toBeNull();
  });
});

describe("mascot mood", () => {
  it("sorry beats thinking beats talking; a paid ticket is happy", () => {
    expect(mascotMood({ thinking: true, streaming: true, error: true })).toBe("sorry");
    expect(mascotMood({ thinking: true, streaming: true, error: false })).toBe("think");
    expect(mascotMood({ thinking: false, streaming: true, error: false })).toBe("talk");
    const ticket = msg([{ kind: "ticket", status: "paid" }]);
    expect(mascotMood({ thinking: false, streaming: false, error: false, last: ticket })).toBe(
      "happy",
    );
    expect(mascotMood({ thinking: false, streaming: false, error: false })).toBe("idle");
  });
});

describe("sources and freshness", () => {
  it("tags tool-backed cards and prefers the brain's own tag", () => {
    expect(sourceOf(msg([{ kind: "seat_map" }]))?.source).toBe("seats");
    expect(sourceOf(msg([{ kind: "offers" }]))?.source).toBe("offers");
    expect(sourceOf(msg())).toBeNull();
    const tagged = msg([], { source: "prices", asOf: hold });
    expect(sourceOf(tagged)).toEqual({ source: "prices", asOf: hold });
  });

  it("says just now under a minute, then minutes and hours", () => {
    expect(agoLabel(20_000, "en", "just now")).toBe("just now");
    expect(agoLabel(60_000, "en", "x")).toBe("1 minute ago");
    expect(agoLabel(3 * 3600_000, "en", "x")).toBe("3 hours ago");
  });
});

describe("smart replies and search", () => {
  const s = { seeSeats: "See seats", another: "Another time", offers: "Offers", bookings: "Mine" };
  it("offers next steps for plain answers and showtimes, none for user turns", () => {
    expect(smartReplies(msg(), s).map((r) => r.label)).toEqual(["See seats", "Offers"]);
    expect(smartReplies(msg([{ kind: "showtimes" }]), s)[0].label).toBe("Another time");
    expect(smartReplies(msg([], { role: "user" }), s)).toEqual([]);
    expect(smartReplies(msg([], { text: "Your phone number?" }), s)).toEqual([]);
  });

  it("finds booking codes and addresses inside cards, newest first", () => {
    const a = msg([{ kind: "ticket", code: "IV7K2Q", film: { title: "Amba" } } as never]);
    const b = msg([], { text: "The booking IV7K2Q is confirmed" });
    expect(searchMessages([a, b], "iv7k")).toEqual([b.id, a.id]);
    expect(searchMessages([a, b], "x")).toEqual([]);
  });
});

describe("watch-party poll", () => {
  it("most votes wins, ties go to the earlier show, no votes no winner", () => {
    const o = (showId: string, startsAt: string, votes: number) => ({ showId, startsAt, votes });
    expect(pollWinner([o("a", "2026-12-20T10:00", 1), o("b", "2026-12-20T09:00", 3)])).toBe("b");
    expect(pollWinner([o("a", "2026-12-20T10:00", 2), o("b", "2026-12-20T09:00", 2)])).toBe("b");
    expect(pollWinner([o("a", "2026-12-20T10:00", 0)])).toBeNull();
  });
});

describe("the ticket that prints itself", () => {
  const values = (p: ChatPlan) =>
    Object.fromEntries(Object.entries(slipSlots(p, "en")).map(([k, s]) => [k, s.value]));

  it("leaves unsettled parts blank and fills in the ones the guest has settled", () => {
    expect(values({})).toEqual({
      film: undefined,
      place: undefined,
      date: undefined,
      time: undefined,
      seats: undefined,
    });
    expect(
      values({ city: "Surat", date: "2026-12-25", fromMinute: 17 * 60, toMinute: 21 * 60 }),
    ).toMatchObject({ place: "Surat", date: "Fri, 25 Dec", time: "5–9 PM" });
    expect(values({ fromMinute: 19 * 60, toMinute: 24 * 60 }).time).toBe("7 PM+");
    expect(values({ toMinute: 12 * 60 }).time).toBe("9 AM–12 PM");
  });

  it("takes place, day and time from the show once one is picked", () => {
    const plan = { city: "Surat", cinema: "Max Cinema Vesu", startsAt: "2026-12-28T17:35:00.000Z" };
    expect(values(plan)).toMatchObject({ place: "Vesu", date: "Mon, 28 Dec", time: "11:05 PM" });
    expect(slipSlots(plan, "en").date.short).toBe("Mon 28");
  });

  it("changes the count until seats are known, then the seats", () => {
    expect(slipSlots({ count: 2 }, "en").seats).toMatchObject({ value: "× 2", change: "count" });
    expect(slipSlots({ count: 2, seats: ["H5", "H6"] }, "en").seats).toMatchObject({
      value: "H5 H6",
      change: "seats",
    });
    expect(slipSlots({ seats: ["A1", "A2", "A3", "A4"] }, "en").seats.value).toBe("A1 +3");
  });
});

describe("old turns", () => {
  const t = { seeShows: "Showtimes", seats: "Seats", offers: "Offers" };
  it("fold choices to one line, but keep orders and tickets open", () => {
    const films = [{ title: "Amba" }, { title: "Dune" }];
    expect(foldLabel([{ kind: "films", films }] as never, t)).toBe("Amba, Dune");
    expect(foldLabel([{ kind: "showtimes", film: films[1], groups: [] }] as never, t)).toBe(
      "Dune, Showtimes",
    );
    expect(foldLabel([{ kind: "ticket" }] as never, t)).toBeNull();
    expect(foldLabel([{ kind: "films", films }, { kind: "payment" }] as never, t)).toBeNull();
    expect(foldLabel([], t)).toBeNull();
  });
});
