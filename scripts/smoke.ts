import "dotenv/config";

const BASE = (
  process.argv[2] ??
  process.env.NEXT_PUBLIC_APP_URL ??
  "http://localhost:3000"
).replace(/\/$/, "");
const PASSWORD = process.env.SEED_STAFF_PASSWORD ?? "interval-demo-2026";
const LOCALES = ["en", "gu", "hi"];
const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";

let failures = 0;
const pass = (name: string, detail = "") =>
  console.log(`ok   ${name}${detail ? `  ${detail}` : ""}`);
const failed = (name: string, detail: string) => {
  failures++;
  console.log(`FAIL ${name}  ${detail}`);
};

class Client {
  jar = new Map<string, string>();
  async fetch(path: string, init: RequestInit = {}) {
    const headers = new Headers(init.headers);
    headers.set("origin", BASE);
    if (this.jar.size) headers.set("cookie", [...this.jar].map(([k, v]) => `${k}=${v}`).join("; "));
    const res = await fetch(BASE + path, { ...init, headers, redirect: "manual" });
    for (const c of res.headers.getSetCookie()) {
      const [kv] = c.split(";");
      const i = kv.indexOf("=");
      this.jar.set(kv.slice(0, i), kv.slice(i + 1));
    }
    return res;
  }
  json(path: string, body: unknown, method = "POST") {
    return this.fetch(path, {
      method,
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
  }
}

async function page(c: Client, path: string, expect = 200) {
  try {
    const res = await c.fetch(path);
    const html = await res.text();
    if (res.status !== expect) return (failed(`GET ${path}`, `status ${res.status}`), "");
    pass(`GET ${path}`);
    return html;
  } catch (e) {
    failed(`GET ${path}`, String(e));
    return "";
  }
}

async function firstSse(c: Client, path: string, until: (data: string) => boolean, ms = 8000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms);
  try {
    const res = await c.fetch(path, { signal: ctrl.signal });
    if (res.status !== 200 || !res.body) return `status ${res.status}`;
    const dec = new TextDecoder();
    let buf = "";
    const reader = res.body.getReader();
    for (let r = await reader.read(); !r.done; r = await reader.read()) {
      buf += dec.decode(r.value, { stream: true });
      for (const line of buf.split("\n"))
        if (line.startsWith("data: ") && until(line.slice(6))) return null;
    }
    return "stream ended";
  } catch {
    return "timed out";
  } finally {
    clearTimeout(timer);
    ctrl.abort();
  }
}

async function main() {
  console.log(`Smoke test against ${BASE}\n`);
  const guest = new Client();

  const root = await guest.fetch("/");
  if (root.status === 307 && /\/(en|gu|hi)$/.test(root.headers.get("location") ?? ""))
    pass("GET / redirects to a locale");
  else failed("GET /", `status ${root.status}`);

  let filmSlug = "",
    cinemaSlug = "";
  const showIds = new Set<string>();
  for (const l of LOCALES) {
    await page(guest, `/${l}`);
    const movies = await page(guest, `/${l}/movies`);
    filmSlug ||= movies.match(new RegExp(`/${l}/movies/([a-z0-9-]+)`))?.[1] ?? "";
    const cinemas = await page(guest, `/${l}/cinemas`);
    cinemaSlug ||= cinemas.match(new RegExp(`/${l}/cinemas/([a-z0-9-]+)`))?.[1] ?? "";
    const film = await page(guest, `/${l}/movies/${filmSlug}`);
    for (const m of film.matchAll(new RegExp(`/book/(${UUID})`, "g"))) showIds.add(m[1]);
    await page(guest, `/${l}/cinemas/${cinemaSlug}`);
    for (const p of ["offers", "help", "bookings", "bookings/lookup"])
      await page(guest, `/${l}/${p}`);
  }
  const missing = await guest.fetch("/en/movies/no-such-film");
  const missingHtml = await missing.text();
  if (missing.status === 404 || missingHtml.includes('name="robots" content="noindex"'))
    pass("unknown film renders not-found");
  else failed("unknown film", `status ${missing.status}`);

  let showId = "";
  let free: string[] = [];
  for (const id of showIds) {
    const res = await guest.fetch(`/api/shows/${id}/seats`);
    const map = (await res.json()) as { seats: { id: string; state: string }[] };
    free = map.seats
      .filter((s) => s.state === "available")
      .slice(0, 2)
      .map((s) => s.id);
    if (free.length === 2) {
      showId = id;
      pass("GET /api/shows/:id/seats", `${map.seats.length} seats`);
      break;
    }
  }
  if (!showId) return failed("find a show", "no show with 2 free seats on the film page");

  await page(guest, `/en/book/${showId}`);
  await page(guest, `/en/book/${showId}/checkout`);

  const live = firstSse(
    new Client(),
    `/api/shows/${showId}/live`,
    (d) => d.includes('"seats"') && d.includes(free[0]),
  );
  await new Promise((r) => setTimeout(r, 800));
  const hold = await guest.json("/api/holds", { showId, seatIds: free });
  if (hold.status === 200) pass("POST /api/holds");
  else return failed("POST /api/holds", `status ${hold.status} ${await hold.text()}`);
  const liveErr = await live;
  if (liveErr) failed("SSE /api/shows/:id/live relays the hold", liveErr);
  else pass("SSE /api/shows/:id/live relays the hold (LISTEN/NOTIFY)");

  const quote = await guest.json("/api/checkout/quote", { showId });
  if (quote.status === 200) pass("POST /api/checkout/quote");
  else failed("POST /api/checkout/quote", `status ${quote.status}`);

  const phone = "9876500000";
  const co = await guest.json("/api/checkout", {
    showId,
    contact: { name: "Smoke Test", phone, email: "smoke@example.com" },
  });
  const order = (await co.json()) as {
    bookingId: string;
    code: string;
    accessToken: string;
    payment: { orderId: string };
  };
  if (co.status !== 200)
    return failed("POST /api/checkout", `status ${co.status} ${JSON.stringify(order)}`);
  pass("POST /api/checkout", order.payment.orderId);

  const paid = await guest.json("/api/payments/test/complete", { orderId: order.payment.orderId });
  const paidBody = (await paid.json()) as { status?: string };
  if (paid.status === 200 && paidBody.status === "fulfilled")
    pass("POST /api/payments/test/complete", "fulfilled");
  else
    failed("POST /api/payments/test/complete", `status ${paid.status} ${JSON.stringify(paidBody)}`);

  const t = encodeURIComponent(order.accessToken);
  await page(guest, `/en/bookings/${order.bookingId}?t=${t}`);
  const view = await guest.fetch(`/api/bookings/${order.bookingId}?t=${t}`);
  if (view.status === 200) pass("GET /api/bookings/:id");
  else failed("GET /api/bookings/:id", `status ${view.status}`);
  for (const kind of ["pdf", "ics"]) {
    const r = await guest.fetch(`/api/tickets/${order.bookingId}/${kind}?t=${t}`);
    if (r.status === 200) pass(`GET /api/tickets/:id/${kind}`, r.headers.get("content-type") ?? "");
    else failed(`GET /api/tickets/:id/${kind}`, `status ${r.status}`);
  }
  const lookup = await guest.json("/api/bookings/lookup", { code: order.code, contact: phone });
  if (lookup.status === 200) pass("POST /api/bookings/lookup");
  else failed("POST /api/bookings/lookup", `status ${lookup.status}`);

  const chat = await guest.json("/api/chat", { message: "hi", locale: "en" });
  const lines = (await chat.text())
    .trim()
    .split("\n")
    .map((l) => JSON.parse(l) as { type: string; conversationId?: string });
  const conversationId = lines.find((l) => l.type === "meta")?.conversationId;
  if (chat.status === 200 && lines.some((l) => l.type === "done") && conversationId)
    pass("POST /api/chat", `${lines.length} events`);
  else failed("POST /api/chat", `status ${chat.status} ${JSON.stringify(lines.at(-1))}`);
  if (conversationId) {
    const err = await firstSse(guest, `/api/chat/${conversationId}/live`, (d) =>
      d.includes('"hello"'),
    );
    if (err) failed("SSE /api/chat/:id/live", err);
    else pass("SSE /api/chat/:id/live");
  }

  const cron = await guest.fetch("/api/cron/maintenance");
  if (cron.status === 401) pass("GET /api/cron/maintenance refuses without the secret");
  else failed("GET /api/cron/maintenance", `status ${cron.status} without a secret`);
  if (process.env.CRON_SECRET) {
    const r = await guest.fetch("/api/cron/maintenance", {
      headers: { authorization: `Bearer ${process.env.CRON_SECRET}` },
    });
    if (r.status === 200) pass("GET /api/cron/maintenance with the secret");
    else failed("GET /api/cron/maintenance with the secret", `status ${r.status}`);
  }

  const admin = new Client();
  await page(admin, "/admin/sign-in");
  const signIn = await admin.json("/api/auth/sign-in/email", {
    email: "admin@interval.test",
    password: PASSWORD,
  });
  if (signIn.status !== 200)
    return failed("admin sign-in", `status ${signIn.status} ${await signIn.text()}`);
  pass("admin sign-in");

  const screens = [
    "",
    "bookings",
    "shows",
    "films",
    "films/new",
    "cinemas",
    "cinemas/new",
    "offers",
    "pricing",
    "policy",
    "inbox",
    "check-in",
    "bot",
    "staff",
    "audit",
    "whatsapp",
  ];
  const html: Record<string, string> = {};
  for (const s of screens) html[s] = await page(admin, `/admin${s ? `/${s}` : ""}`);
  await page(admin, `/admin/bookings/${order.bookingId}`);
  const filmId = html.films.match(new RegExp(`/admin/films/(${UUID})`))?.[1];
  if (filmId) await page(admin, `/admin/films/${filmId}`);
  else failed("admin film detail", "no film link on /admin/films");
  const cinemaId = html.cinemas.match(new RegExp(`/admin/cinemas/(${UUID})`))?.[1];
  if (cinemaId) {
    const cinema = await page(admin, `/admin/cinemas/${cinemaId}`);
    const screenId = cinema.match(new RegExp(`/admin/cinemas/${cinemaId}/screens/(${UUID})`))?.[1];
    if (screenId) await page(admin, `/admin/cinemas/${cinemaId}/screens/${screenId}`);
    else failed("admin screen editor", "no screen link on the cinema page");
  } else failed("admin cinema detail", "no cinema link on /admin/cinemas");

  const inboxErr = await firstSse(admin, "/api/admin/inbox/stream", (d) => d.includes('"hello"'));
  if (inboxErr) failed("SSE /api/admin/inbox/stream", inboxErr);
  else pass("SSE /api/admin/inbox/stream");
  const anon = await guest.fetch("/api/admin/inbox/stream");
  if (anon.status === 401) pass("SSE /api/admin/inbox/stream refuses guests");
  else failed("SSE /api/admin/inbox/stream", `guest got ${anon.status}`);

  const simPhone = `9190000${String(Math.floor(Math.random() * 1e5)).padStart(5, "0")}`;
  const sim = await admin.json("/api/whatsapp/simulate", {
    phone: simPhone,
    message: { kind: "text", text: "hi" },
  });
  if (sim.status !== 202) failed("POST /api/whatsapp/simulate", `status ${sim.status}`);
  else {
    let replies = 0;
    for (let i = 0; i < 20 && !replies; i++) {
      await new Promise((r) => setTimeout(r, 500));
      const r = (await (await admin.fetch(`/api/whatsapp/simulate?phone=${simPhone}`)).json()) as {
        thread: { dir: string }[];
      };
      replies = r.thread.filter((m) => m.dir === "out").length;
    }
    if (replies) pass("WhatsApp simulator: after() pipeline replied", `${replies} message(s)`);
    else failed("WhatsApp simulator", "no reply within 10s");
  }

  const cancel = await guest.json(`/api/bookings/${order.bookingId}/cancel`, {
    confirm: true,
    token: order.accessToken,
  });
  if (cancel.status === 200) pass("POST /api/bookings/:id/cancel");
  else failed("POST /api/bookings/:id/cancel", `status ${cancel.status} ${await cancel.text()}`);
}

main()
  .catch((e) => failed("smoke", String(e)))
  .finally(() => {
    console.log(failures ? `\n${failures} failure(s)` : "\nAll checks passed");
    process.exit(failures ? 1 : 0);
  });
